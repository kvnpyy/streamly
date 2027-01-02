import { auth } from "@/auth";
import { getDb } from "@/db";
import { iptvProviderAccounts, users } from "@/db/schema";
import {
  readUserActiveIptvProviderAccountId,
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
  iptvPlaylistCredentialsEqual,
  normalizeIptvPlaylistCredentials,
} from "@/lib/iptv-provider-creds";
import { verifyIptvPlaylistCredentials } from "@/lib/iptv-playlist-server";
import { recordIptvApiError } from "@/lib/iptv-api-error-metrics";
import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  const uidOrRes = await requireStreamUserId(session?.user?.id);
  if (uidOrRes instanceof NextResponse) return uidOrRes;
  const uid = uidOrRes;

  const rows = await getDb()
    .select({
      id: iptvProviderAccounts.id,
      label: iptvProviderAccounts.label,
      createdAt: iptvProviderAccounts.createdAt,
    })
    .from(iptvProviderAccounts)
    .where(eq(iptvProviderAccounts.userId, uid))
    .orderBy(desc(iptvProviderAccounts.updatedAt));

  const activeAccountId = await readUserActiveIptvProviderAccountId(uid);

  return NextResponse.json({ accounts: rows, activeAccountId });
}

async function requireStreamUserId(
  uid: string | undefined
): Promise<NextResponse | string> {
  if (!uid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const row = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, uid))
    .limit(1);
  if (!row[0]) {
    return NextResponse.json(
      { error: "Session expired. Please sign in again." },
      { status: 401 }
    );
  }
  return uid;
}

/** Verify playlist creds, encrypt at rest, save, and set playback cookie. */
export async function POST(req: NextRequest) {
  const session = await auth();
  const uidOrRes = await requireStreamUserId(session?.user?.id);
  if (uidOrRes instanceof NextResponse) return uidOrRes;
  const uid = uidOrRes;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const b = body as {
    label?: string;
    creds?: unknown;
  };
  const creds = normalizeIptvPlaylistCredentials(b.creds);
  const label =
    typeof b.label === "string" && b.label.trim()
      ? b.label.trim().slice(0, 120)
      : "IPTV provider";

  if (!creds) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 400 });
  }

  const verified = await verifyIptvPlaylistCredentials(creds);
  if (!verified.ok) {
    recordIptvApiError("provider_verify_failed");
    const status = verified.error.includes("rejected") ? 401 : 502;
    return NextResponse.json({ error: verified.error }, { status });
  }
  const accountResponse = verified.account;

  const existingRows = await getDb()
    .select()
    .from(iptvProviderAccounts)
    .where(eq(iptvProviderAccounts.userId, uid));

  let existingId: string | null = null;
  for (const row of existingRows) {
    const decoded = decryptProviderCredentials(uid, row.id, row.payload);
    if (!decoded) continue;
    if (iptvPlaylistCredentialsEqual(decoded, creds)) {
      existingId = row.id;
      break;
    }
  }

  const now = new Date();

  if (existingId) {
    // Update the existing row (password may have changed; refresh payload).
    let updatedPayload: string;
    try {
      updatedPayload = encryptProviderCredentials(uid, existingId, creds);
    } catch (e) {
      if (e instanceof ProviderCryptoError) {
        return NextResponse.json({ error: e.message }, { status: 503 });
      }
      throw e;
    }
    await getDb()
      .update(iptvProviderAccounts)
      .set({ payload: updatedPayload, updatedAt: now })
      .where(eq(iptvProviderAccounts.id, existingId));

    await setUserActiveIptvProviderAccountId(uid, existingId);

    try {
      const res = NextResponse.json({ id: existingId, label, account: accountResponse });
      attachSessionCookie(res, req, creds);
      return res;
    } catch (e) {
      if (e instanceof SessionCookieEncodeError) {
        return NextResponse.json(
          { error: "Server cannot set playback session cookie. Set STREAM_SESSION_SECRET (≥16 characters)." },
          { status: 503 }
        );
      }
      throw e;
    }
  }

  const id = randomUUID();
  let payload: string;
  try {
    payload = encryptProviderCredentials(uid, id, creds);
  } catch (e) {
    if (e instanceof ProviderCryptoError) {
      return NextResponse.json({ error: e.message }, { status: 503 });
    }
    throw e;
  }

  try {
    await getDb().insert(iptvProviderAccounts).values({
      id,
      userId: uid,
      label,
      payload,
      createdAt: now,
      updatedAt: now,
    });
  } catch (e) {
    if (
      e instanceof Error &&
      ((e as Error & { code?: string }).code === "SQLITE_CONSTRAINT_FOREIGNKEY" ||
        e.message.includes("FOREIGN KEY"))
    ) {
      // Stale JWT — user row no longer in DB. Tell client to re-authenticate.
      return NextResponse.json(
        { error: "Session expired. Please sign in again." },
        { status: 409 }
      );
    }
    throw e;
  }

  await setUserActiveIptvProviderAccountId(uid, id);

  try {
    const res = NextResponse.json({
      id,
      label,
      account: accountResponse,
    });
    attachSessionCookie(res, req, creds);
    return res;
  } catch (e) {
    if (e instanceof SessionCookieEncodeError) {
      await getDb().delete(iptvProviderAccounts).where(eq(iptvProviderAccounts.id, id));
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
