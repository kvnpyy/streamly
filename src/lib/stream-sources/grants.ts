import "server-only";

import { getDb } from "@/db";
import { streamSourceGrants, users } from "@/db/schema";
import { resolveStreamlyAdminFromDb } from "@/lib/streamly-admin-resolve";
import type { StreamSourceGrantView } from "@/lib/stream-sources/types";
import type { Session } from "next-auth";
import { and, eq, inArray, like } from "drizzle-orm";

export async function listGrantsForSource(
  sourceId: string
): Promise<StreamSourceGrantView[]> {
  const rows = await getDb()
    .select({
      userId: streamSourceGrants.userId,
      email: users.email,
      name: users.name,
      grantedByUserId: streamSourceGrants.grantedByUserId,
      grantedAt: streamSourceGrants.grantedAt,
    })
    .from(streamSourceGrants)
    .innerJoin(users, eq(streamSourceGrants.userId, users.id))
    .where(eq(streamSourceGrants.sourceId, sourceId));

  const grantorIds = [...new Set(rows.map((r) => r.grantedByUserId))];
  const grantorEmail = new Map<string, string>();
  if (grantorIds.length) {
    const grantors = await getDb()
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(inArray(users.id, grantorIds));
    for (const g of grantors) grantorEmail.set(g.id, g.email);
  }

  return rows.map((r) => ({
    userId: r.userId,
    email: r.email,
    name: r.name,
    grantedByUserId: r.grantedByUserId,
    grantedByEmail: grantorEmail.get(r.grantedByUserId) ?? "",
    grantedAt: r.grantedAt.toISOString(),
  }));
}

export async function grantSourceToUser(input: {
  sourceId: string;
  userId: string;
  grantedByUserId: string;
}): Promise<void> {
  await getDb()
    .insert(streamSourceGrants)
    .values({
      sourceId: input.sourceId,
      userId: input.userId,
      grantedByUserId: input.grantedByUserId,
      grantedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [streamSourceGrants.sourceId, streamSourceGrants.userId],
      set: {
        grantedByUserId: input.grantedByUserId,
        grantedAt: new Date(),
      },
    });
}

export async function revokeSourceFromUser(
  sourceId: string,
  userId: string
): Promise<boolean> {
  const before = await getDb()
    .select({ sourceId: streamSourceGrants.sourceId })
    .from(streamSourceGrants)
    .where(
      and(
        eq(streamSourceGrants.sourceId, sourceId),
        eq(streamSourceGrants.userId, userId)
      )
    )
    .get();
  if (!before) return false;
  await getDb()
    .delete(streamSourceGrants)
    .where(
      and(
        eq(streamSourceGrants.sourceId, sourceId),
        eq(streamSourceGrants.userId, userId)
      )
    );
  return true;
}

export async function grantedSourceIdsForUser(userId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ sourceId: streamSourceGrants.sourceId })
    .from(streamSourceGrants)
    .where(eq(streamSourceGrants.userId, userId));
  return rows.map((r) => r.sourceId);
}

export async function userHasAnyStreamSourceGrant(userId: string): Promise<boolean> {
  const row = await getDb()
    .select({ sourceId: streamSourceGrants.sourceId })
    .from(streamSourceGrants)
    .where(eq(streamSourceGrants.userId, userId))
    .limit(1)
    .get();
  return Boolean(row);
}

export async function resolveCanUseStreamSources(
  session: Session | null
): Promise<boolean> {
  if (!session?.user?.id) return false;
  const admin = await resolveStreamlyAdminFromDb(session);
  if (admin) return true;
  return userHasAnyStreamSourceGrant(session.user.id);
}

export async function userMayResolveSource(
  session: Session | null,
  sourceId: string
): Promise<boolean> {
  if (!session?.user?.id) return false;
  return userMayResolveSourceForUser(session.user.id, sourceId);
}

export async function userMayResolveSourceForUser(
  userId: string,
  sourceId: string
): Promise<boolean> {
  const pseudoSession = { user: { id: userId } } as Session;
  const admin = await resolveStreamlyAdminFromDb(pseudoSession);
  if (admin) return true;
  const row = await getDb()
    .select({ sourceId: streamSourceGrants.sourceId })
    .from(streamSourceGrants)
    .where(
      and(
        eq(streamSourceGrants.sourceId, sourceId),
        eq(streamSourceGrants.userId, userId)
      )
    )
    .get();
  return Boolean(row);
}

export async function searchUsersForAdminGrant(
  query: string,
  limit = 12
): Promise<Array<{ id: string; email: string; name: string | null }>> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const pattern = `%${q}%`;
  const rows = await getDb()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
    })
    .from(users)
    .where(like(users.email, pattern))
    .limit(limit);
  return rows;
}