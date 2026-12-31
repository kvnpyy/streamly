import { adminJson } from "@/lib/admin-http";
import { searchUsersForAdminGrant } from "@/lib/stream-sources/grants";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const users = await searchUsersForAdminGrant(q);
  return adminJson({ users });
}