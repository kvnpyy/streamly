import { auth } from "@/auth";
import { getDb } from "@/db";
import { userProviderBrowsePrefs } from "@/db/schema";
import { isValidProviderAccountKey } from "@/lib/favorites-sync";
import {
  mergeSyncedCategoryVisibility,
  sanitizeSyncedCategoryVisibility,
  type SyncedCategoryVisibility,
} from "@/lib/category-visibility-sync";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

/** Same stale-JWT case as favorites: the user row is gone, so skip cloud sync. */
function isForeignKeyError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as Error & { code?: string }).code;
  return (
    code === "SQLITE_CONSTRAINT_FOREIGNKEY" ||
    err.message.includes("FOREIGN KEY")
  );
}

function parseStored(json: string | undefined): SyncedCategoryVisibility {
  if (!json) return {};
  try {
    return sanitizeSyncedCategoryVisibility(JSON.parse(json));
  } catch {
    return {};
  }
}

/** Load the synced category-visibility picks for the signed-in user + Xtream login. */
export async function GET(req: NextRequest) {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid) return unauthorized();

  const accountKey = req.nextUrl.searchParams.get("accountKey")?.trim() ?? "";
  if (!isValidProviderAccountKey(accountKey)) {
    return badRequest("Invalid accountKey");
  }

  const rows = await getDb()
    .select({ json: userProviderBrowsePrefs.categoryVisibilityJson })
    .from(userProviderBrowsePrefs)
    .where(
      and(
        eq(userProviderBrowsePrefs.userId, uid),
        eq(userProviderBrowsePrefs.providerAccountKey, accountKey)
      )
    )
    .limit(1);

  return NextResponse.json({ categoryVisibility: parseStored(rows[0]?.json) });
}

/**
 * Save category-visibility picks. Only the kinds sent are changed, so a device
 * with an out-of-date copy of another kind cannot overwrite it.
 */
export async function PUT(req: NextRequest) {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return badRequest("Invalid JSON");
  }

  const b = body as { accountKey?: unknown; categoryVisibility?: unknown };
  const accountKey =
    typeof b.accountKey === "string" ? b.accountKey.trim() : "";
  if (!isValidProviderAccountKey(accountKey)) {
    return badRequest("Invalid accountKey");
  }
  const incoming = sanitizeSyncedCategoryVisibility(b.categoryVisibility);

  const existing = await getDb()
    .select({ json: userProviderBrowsePrefs.categoryVisibilityJson })
    .from(userProviderBrowsePrefs)
    .where(
      and(
        eq(userProviderBrowsePrefs.userId, uid),
        eq(userProviderBrowsePrefs.providerAccountKey, accountKey)
      )
    )
    .limit(1)
    .get();

  const merged = mergeSyncedCategoryVisibility(
    parseStored(existing?.json),
    incoming
  );
  const json = JSON.stringify(merged);
  const now = new Date();

  try {
    await getDb()
      .insert(userProviderBrowsePrefs)
      .values({
        userId: uid,
        providerAccountKey: accountKey,
        categoryVisibilityJson: json,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          userProviderBrowsePrefs.userId,
          userProviderBrowsePrefs.providerAccountKey,
        ],
        set: { categoryVisibilityJson: json, updatedAt: now },
      });
  } catch (err) {
    if (isForeignKeyError(err)) {
      return NextResponse.json(
        { ok: false, synced: false, reason: "user_not_found" },
        { status: 409 }
      );
    }
    throw err;
  }

  return NextResponse.json({ ok: true, categoryVisibility: merged });
}
