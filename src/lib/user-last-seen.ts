import "server-only";

import { getDb } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

const THROTTLE_MS = 15 * 60_000;

export async function touchUserLastSeen(userId: string): Promise<void> {
  const now = Date.now();
  const rows = await getDb()
    .select({ lastSeenAt: users.lastSeenAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const prev = rows[0]?.lastSeenAt?.getTime();
  if (prev != null && now - prev < THROTTLE_MS) return;
  await getDb()
    .update(users)
    .set({ lastSeenAt: new Date(now) })
    .where(eq(users.id, userId));
}