import "server-only";

import { NextResponse } from "next/server";

const ADMIN_CACHE = "no-store, private, max-age=0";

export function adminJson(
  body: unknown,
  init?: ResponseInit
): NextResponse {
  const res = NextResponse.json(body, init);
  res.headers.set("Cache-Control", ADMIN_CACHE);
  res.headers.set("Pragma", "no-cache");
  return res;
}