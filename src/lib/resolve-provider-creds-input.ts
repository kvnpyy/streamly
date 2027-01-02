import { tryParseM3uPortalUrl } from "@/lib/provider-account-label";
import { normalizeServer } from "@/lib/utils";

export type ProviderCredsConnectMode = "xtream" | "m3u";

export const M3U_PORTAL_URL_PARSE_ERROR =
  "Could not parse M3U URL. It must include username and password params.";

export type ResolvedProviderCreds = {
  server: string;
  username: string;
  password: string;
};

export function resolveProviderCredsInput(input: {
  mode: ProviderCredsConnectMode;
  server: string;
  username: string;
  password: string;
  m3uUrl: string;
  /** When false, password may be omitted (edit flows). */
  requirePassword?: boolean;
}): { ok: true; creds: ResolvedProviderCreds } | { ok: false; error: string } {
  const requirePassword = input.requirePassword !== false;

  if (input.mode === "m3u") {
    const parsed = tryParseM3uPortalUrl(input.m3uUrl);
    if (!parsed) {
      return { ok: false, error: M3U_PORTAL_URL_PARSE_ERROR };
    }
    return { ok: true, creds: parsed };
  }

  const server = normalizeServer(input.server);
  const username = input.username.trim();
  const password = input.password;

  if (!server) {
    return { ok: false, error: "Server URL is required." };
  }
  if (!username) {
    return { ok: false, error: "Username is required." };
  }
  if (requirePassword && !password) {
    return { ok: false, error: "Username and password are required." };
  }

  const creds: ResolvedProviderCreds = { server, username, password };
  return { ok: true, creds };
}