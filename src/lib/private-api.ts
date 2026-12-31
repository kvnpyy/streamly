import "server-only";

import { NextResponse } from "next/server";

const PRIVATE_CACHE = "no-store, private, max-age=0";

export function privateJson(body: unknown, init?: ResponseInit): NextResponse {
  const res = NextResponse.json(body, init);
  res.headers.set("Cache-Control", PRIVATE_CACHE);
  res.headers.set("Pragma", "no-cache");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}