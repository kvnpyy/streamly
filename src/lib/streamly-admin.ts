import "server-only";

import { auth } from "@/auth";
import { logAdminAction } from "@/lib/admin-audit-log";
import { adminJson } from "@/lib/admin-http";
import { limitAdminMutation } from "@/lib/admin-rate-limit";
import { clientIpFromRequest } from "@/lib/request-client-ip";
import {
  resolveStreamlyAdminFromDb,
  type StreamlyAdminContext,
} from "@/lib/streamly-admin-resolve";
import { assertSameOriginMutation } from "@/lib/same-origin-mutation";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export { isStreamlyAdminEmail, parseStreamlyAdminEmails } from "@/lib/streamly-admin-allowlist";
export {
  resolveStreamlyAdminFromDb,
  type StreamlyAdminContext,
} from "@/lib/streamly-admin-resolve";

export async function requireStreamlyAdmin(): Promise<
  StreamlyAdminContext | NextResponse
> {
  const session = await auth();
  const admin = await resolveStreamlyAdminFromDb(session);
  if (!admin) {
    if (!session?.user?.id) {
      return adminJson({ error: "Unauthorized" }, { status: 401 });
    }
    return adminJson({ error: "Forbidden" }, { status: 403 });
  }
  return admin;
}

export async function requireStreamlyAdminMutation(
  req: NextRequest,
  action: string
): Promise<StreamlyAdminContext | NextResponse> {
  const sameOrigin = assertSameOriginMutation(req);
  if (!sameOrigin.ok) {
    return adminJson({ error: "Forbidden" }, { status: 403 });
  }

  const ip = clientIpFromRequest(req);
  const limited = limitAdminMutation(ip);
  if (!limited.ok) {
    return adminJson(
      { error: "Too many requests" },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      }
    );
  }

  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;

  logAdminAction({
    email: gate.email,
    userId: gate.userId,
    action,
  });

  return gate;
}