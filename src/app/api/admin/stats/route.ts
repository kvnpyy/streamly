import { gatherAdminDashboardStats } from "@/lib/admin-stats";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  const stats = await gatherAdminDashboardStats();
  return NextResponse.json({ ok: true, ...stats, time: new Date().toISOString() });
}