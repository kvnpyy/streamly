import "server-only";

import { getDb } from "@/db";
import { streamSourcesUserMode } from "@/db/schema";
import {
  grantedSourceIdsForUser,
  userHasAnyStreamSourceGrant,
} from "@/lib/stream-sources/grants";
import { listAdminStreamSources } from "@/lib/stream-sources/store";
import { resolveStreamlyAdminFromDb } from "@/lib/streamly-admin-resolve";
import type { Session } from "next-auth";
import { eq } from "drizzle-orm";

export async function readSourcesModeEnabled(userId: string): Promise<boolean> {
  const row = await getDb()
    .select({ enabled: streamSourcesUserMode.enabled })
    .from(streamSourcesUserMode)
    .where(eq(streamSourcesUserMode.userId, userId))
    .get();
  return Boolean(row?.enabled);
}

export async function setSourcesModeForUser(input: {
  userId: string;
  enabled: boolean;
  enabledByUserId: string;
}): Promise<void> {
  await getDb()
    .insert(streamSourcesUserMode)
    .values({
      userId: input.userId,
      enabled: input.enabled,
      enabledByUserId: input.enabledByUserId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: streamSourcesUserMode.userId,
      set: {
        enabled: input.enabled,
        enabledByUserId: input.enabledByUserId,
        updatedAt: new Date(),
      },
    });
}

async function userEligibleForSourcesMode(session: Session | null): Promise<boolean> {
  if (!session?.user?.id) return false;
  const admin = await resolveStreamlyAdminFromDb(session);
  if (admin) {
    const sources = await listAdminStreamSources();
    return sources.some((s) => s.enabled);
  }
  return userHasAnyStreamSourceGrant(session.user.id);
}

async function readSourcesModeRow(
  userId: string
): Promise<boolean | null> {
  const row = await getDb()
    .select({ enabled: streamSourcesUserMode.enabled })
    .from(streamSourcesUserMode)
    .where(eq(streamSourcesUserMode.userId, userId))
    .get();
  if (!row) return null;
  return Boolean(row.enabled);
}

export async function resolveSourcesModeActive(
  session: Session | null
): Promise<boolean> {
  if (!session?.user?.id) return false;
  if (!(await userEligibleForSourcesMode(session))) return false;
  const stored = await readSourcesModeRow(session.user.id);
  if (stored != null) return stored;
  const admin = await resolveStreamlyAdminFromDb(session);
  if (admin) return false;
  return userHasAnyStreamSourceGrant(session.user.id);
}

export async function enableSourcesModeFromGrant(
  userId: string,
  grantedByUserId: string
): Promise<void> {
  await setSourcesModeForUser({ userId, enabled: true, enabledByUserId: grantedByUserId });
}

export async function disableSourcesModeIfNoGrants(
  userId: string,
  actorUserId: string
): Promise<void> {
  if (await userHasAnyStreamSourceGrant(userId)) return;
  await setSourcesModeForUser({ userId, enabled: false, enabledByUserId: actorUserId });
}

export type GrantedSourceLabel = {
  id: string;
  name: string;
};

export async function listGrantedSourceLabelsForSession(
  session: Session | null
): Promise<GrantedSourceLabel[]> {
  if (!session?.user?.id) return [];
  const all = await listAdminStreamSources();
  const enabled = all.filter((s) => s.enabled && s.name);
  const admin = await resolveStreamlyAdminFromDb(session);
  if (admin) {
    return enabled.map((s) => ({ id: s.id, name: s.name }));
  }
  const granted = new Set(await grantedSourceIdsForUser(session.user.id));
  return enabled
    .filter((s) => granted.has(s.id))
    .map((s) => ({ id: s.id, name: s.name }));
}