import { handlers } from "@/auth";
import { limitAuthRoute } from "@/lib/auth-rate-limit";
import { clientIpFromRequest } from "@/lib/request-client-ip";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

async function rateLimitSignInAttempt(req: NextRequest): Promise<NextResponse | null> {
  const ip = clientIpFromRequest(req);
  const limited = limitAuthRoute("nextauth_credentials", ip, {
    windowMs: 900_000,
    maxRequests: 30,
  });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      }
    );
  }
  return null;
}

export async function GET(req: NextRequest) {
  return handlers.GET(req);
}

export async function POST(req: NextRequest) {
  const blocked = await rateLimitSignInAttempt(req);
  if (blocked) return blocked;
  return handlers.POST(req);
}