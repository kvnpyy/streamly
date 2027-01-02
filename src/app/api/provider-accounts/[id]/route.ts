import { auth } from "@/auth";
import { getDb } from "@/db";
import { iptvProviderAccounts } from "@/db/schema";
import {
  clearUserActiveIptvProviderIfMatches,
  setUserActiveIptvProviderAccountId,
} from "@/lib/active-iptv-provider";
import {
  attachSessionCookie,
  SessionCookieEncodeError,
} from "@/lib/auth-session-cookie";
import {
  decryptProviderCredentials,
  encryptProviderCredentials,
  ProviderCryptoError,
} from "@/lib/provider-account-crypto";
import {
  type IptvPlaylistCredentials,
  iptvPlaylistCredentialsEqual,
  isPlainM3uPlaylistCredentials,
  normalizeIptvPlaylistCredentials,
} from "@/lib/iptv-provider-creds";
import { purgeLiveCatalogCacheForPlaylist } from "@/lib/live-catalog-server-cache";
import { verifyIptvPlaylistCredentials } from "@/lib/iptv-playlist-server";
import { recordIptvApiError } from "@/lib/iptv-api-error-metrics";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteCtx = { params: Promise<{ id: string }> };

function mergeCredsPatch(
  existing: IptvPlaylistCredentials,
  patch: {
    server?: string;
    username?: string;
    password?: string;
    playlistUrl?: string;
    kind?: string;
  }
): IptvPlaylistCredentials | null {
  if (patch.kind === "plain-m3u" || isPlainM3uPlaylistCredentials(existing)) {
    const url =
      typeof patch.playlistUrl === "string" && patch.playlistUrl.trim()
        ? patch.playlistUrl.trim()
        : isPlainM3uPlaylistCredentials(existing)
          ? existing.playlistUrl
          : "";
    return normalizeIptvPlaylistCredentials({
      kind: "plain-m3u",
      playlistUrl: url,
    });
  }
  const base = existing;
  if (!isPlainM3uPlaylistCredentials(base)) {
    return normalizeIptvPlaylistCredentials({
      kind: "xtream",
      server:
        typeof patch.server === "string" && patch.server.trim()
          ? patch.server.trim()
          : base.server,
      username:
        typeof patch.username === "string" && patch.username.trim()
          ? patch.username.trim()
          : base.username,
      password:
        typeof patch.password === "string" && patch.password
          ? patch.password
          : base.password,
    });
  }
  return null;
}

/** Return label + non-secret connection fields for the edit form. */
export async function GET(_req: NextRequest, ctx: RouteCtx) {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;

  const rows = await getDb()
    .select()
    .from(iptvProviderAccounts)
    .where(
      and(eq(iptvProviderAccounts.id, id), eq(iptvProviderAccounts.userId, uid))
    )
    .limit(1);
  const row = rows[0];
  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let creds;
  try {
    creds = decryptProviderCredentials(uid, id, row.payload);
  } catch (e) {
    if (e instanceof ProviderCryptoError) {
      return NextResponse.json({ error: e.message }, { status: 503 });
    }
    throw e;
  }
  if (!creds) {
    return NextResponse.json(
      { error: "Could not decrypt stored credentials." },
      { status: 500 }
    );
  }

  if (isPlainM3uPlaylistCredentials(creds)) {
    return NextResponse.json({
      id: row.id,
      label: row.label,
      kind: "plain-m3u",
      playlistUrl: creds.playlistUrl,
    });
  }
  return NextResponse.json({
    id: row.id,
    label: row.label,
    kind: "xtream",
    server: creds.server,
    username: creds.username,
  });
}

export async function PATCH(req: NextRequest, ctx: RouteCtx) {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const b = body as {
    label?: string;
    creds?: {
      kind?: string;
      server?: string;
      username?: string;
      password?: string;
      playlistUrl?: string;
    };
  };

  const rows = await getDb()
    .select()
    .from(iptvProviderAccounts)
    .where(
      and(eq(iptvProviderAccounts.id, id), eq(iptvProviderAccounts.userId, uid))
    )
    .limit(1);
  const row = rows[0];
  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let existingCreds;
  try {
    existingCreds = decryptProviderCredentials(uid, id, row.payload);
  } catch (e) {
    if (e instanceof ProviderCryptoError) {
      return NextResponse.json({ error: e.message }, { status: 503 });
    }
    throw e;
  }
  if (!existingCreds) {
    return NextResponse.json(
      { error: "Could not decrypt stored credentials." },
      { status: 500 }
    );
  }

  const nextLabel =
    typeof b.label === "string" && b.label.trim()
      ? b.label.trim().slice(0, 120)
      : row.label;

  const hasCredsPatch = b.creds && typeof b.creds === "object";
  const nextCreds = hasCredsPatch
    ? mergeCredsPatch(existingCreds, b.creds ?? {})
    : existingCreds;

  if (!nextCreds) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 400 });
  }

  const labelChanged = nextLabel !== row.label;
  const credsChanged = !iptvPlaylistCredentialsEqual(nextCreds, existingCreds);

  if (!labelChanged && !credsChanged) {
    return NextResponse.json({ ok: true });
  }

  let accountResponse;
  if (credsChanged) {
    await purgeLiveCatalogCacheForPlaylist(existingCreds);
    const verified = await verifyIptvPlaylistCredentials(nextCreds);
    if (!verified.ok) {
      recordIptvApiError("provider_verify_failed");
      const status = verified.error.includes("rejected") ? 401 : 502;
      return NextResponse.json({ error: verified.error }, { status });
    }
    accountResponse = verified.account;

    const siblingRows = await getDb()
      .select()
      .from(iptvProviderAccounts)
      .where(eq(iptvProviderAccounts.userId, uid));

    for (const sibling of siblingRows) {
      if (sibling.id === id) continue;
      const decoded = decryptProviderCredentials(uid, sibling.id, sibling.payload);
      if (!decoded) continue;
      if (iptvPlaylistCredentialsEqual(decoded, nextCreds)) {
        return NextResponse.json(
          { error: "Another saved playlist already uses these connection details." },
          { status: 409 }
        );
      }
    }
  }

  const now = new Date();
  const updates: {
    label?: string;
    payload?: string;
    updatedAt: Date;
  } = { updatedAt: now };

  if (labelChanged) {
    updates.label = nextLabel;
  }

  if (credsChanged) {
    try {
      updates.payload = encryptProviderCredentials(uid, id, nextCreds);
    } catch (e) {
      if (e instanceof ProviderCryptoError) {
        return NextResponse.json({ error: e.message }, { status: 503 });
      }
      throw e;
    }
  }

  await getDb()
    .update(iptvProviderAccounts)
    .set(updates)
    .where(
      and(eq(iptvProviderAccounts.id, id), eq(iptvProviderAccounts.userId, uid))
    );

  if (credsChanged) {
    await setUserActiveIptvProviderAccountId(uid, id);
    try {
      const res = NextResponse.json({
        ok: true,
        account: accountResponse,
      });
      attachSessionCookie(res, req, nextCreds);
      return res;
    } catch (e) {
      if (e instanceof SessionCookieEncodeError) {
        return NextResponse.json(
          {
            error:
              "Server cannot set playback session cookie. Set STREAM_SESSION_SECRET (≥16 characters).",
          },
          { status: 503 }
        );
      }
      throw e;
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx) {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;

  const existing = await getDb()
    .select()
    .from(iptvProviderAccounts)
    .where(
      and(eq(iptvProviderAccounts.id, id), eq(iptvProviderAccounts.userId, uid))
    )
    .limit(1);
  const row = existing[0];
  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const existingCreds = decryptProviderCredentials(uid, id, row.payload);
  if (existingCreds) {
    await purgeLiveCatalogCacheForPlaylist(existingCreds);
  }

  await getDb()
    .delete(iptvProviderAccounts)
    .where(
      and(eq(iptvProviderAccounts.id, id), eq(iptvProviderAccounts.userId, uid))
    );

  await clearUserActiveIptvProviderIfMatches(uid, id);
  return NextResponse.json({ ok: true });
}
