import "server-only";

import { getDb } from "@/db";
import { users } from "@/db/schema";
import { isStreamlyAdminEmail } from "@/lib/streamly-admin-allowlist";
import type { Session } from "next-auth";
import { eq } from "drizzle-orm";

export type StreamlyAdminContext = {
  session: Session;
  email: string;
  userId: string;
};

export async function resolveStreamlyAdminFromDb(
  session: Session | null
): Promise<StreamlyAdminContext | null> {
  const uid = session?.user?.id;
  if (!uid) return null;

  const rows = await getDb()
    .select({
      id: users.id,
      email: users.email,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.id, uid))
    .limit(1);
  const row = rows[0];
  if (!row?.emailVerifiedAt) return null;
  if (!isStreamlyAdminEmail(row.email)) return null;

  const claim = session?.user?.email?.trim().toLowerCase();
  const dbEmail = row.email.trim().toLowerCase();
  if (claim && claim !== dbEmail) return null;

  return {
    session: session as Session,
    email: row.email,
    userId: row.id,
  };
}