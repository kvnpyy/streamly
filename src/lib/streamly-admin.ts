import "server-only";

import { auth } from "@/auth";
import { isStreamlyAdminEmail } from "@/lib/streamly-admin-allowlist";
import type { Session } from "next-auth";
import { NextResponse } from "next/server";

export { isStreamlyAdminEmail, parseStreamlyAdminEmails } from "@/lib/streamly-admin-allowlist";

export function isStreamlyAdminSession(session: Session | null): boolean {
  return isStreamlyAdminEmail(session?.user?.email);
}

export type StreamlyAdminContext = {
  session: Session;
  email: string;
  userId: string;
};

export async function requireStreamlyAdmin(): Promise<
  StreamlyAdminContext | NextResponse
> {
  const session = await auth();
  const uid = session?.user?.id;
  const email = session?.user?.email;
  if (!uid || !email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isStreamlyAdminEmail(email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return { session, email, userId: uid };
}