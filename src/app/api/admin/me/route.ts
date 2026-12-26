import { auth } from "@/auth";
import { isStreamlyAdminEmail } from "@/lib/streamly-admin";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Whether the signed-in user may open the Admin Panel (UI gating only). */
export async function GET() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isStreamlyAdminEmail(email)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, admin: true });
}