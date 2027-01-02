/**
 * Browser client for `/api/provider-accounts` saved Xtream identities.
 */

import {
  clearInflightJsonFetchCache,
  dedupeInflightJsonFetch,
} from "@/lib/inflight-json-fetch";
import { fetchIptvSessionCredsFromApi } from "@/lib/restore-saved-providers";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import type { AuthResponse } from "@/lib/xtream-types";

export type SavedProviderAccountRow = {
  id: string;
  label: string;
  createdAt?: string | Date;
};

export type SavedProviderAccountsResult = {
  accounts: SavedProviderAccountRow[];
  activeAccountId: string | null;
};

export type SavedProviderAccountDetail =
  | {
      id: string;
      label: string;
      kind: "xtream";
      server: string;
      username: string;
    }
  | {
      id: string;
      label: string;
      kind: "plain-m3u";
      playlistUrl: string;
    };

const origin =
  typeof window !== "undefined" ? window.location.origin : "";

export async function fetchSavedProviderAccounts(): Promise<SavedProviderAccountsResult> {
  const key = `provider-accounts:${origin || "server"}`;
  return dedupeInflightJsonFetch(key, async () => {
    const r = await fetch(`${origin}/api/provider-accounts`, {
      credentials: "include",
      cache: "no-store",
    });
    const data = (await r.json().catch(() => ({}))) as {
      accounts?: SavedProviderAccountRow[];
      activeAccountId?: string | null;
      error?: string;
    };
    if (!r.ok) {
      throw new Error(data.error || `Could not load accounts (${r.status}).`);
    }
    return {
      accounts: data.accounts ?? [],
      activeAccountId:
        typeof data.activeAccountId === "string" && data.activeAccountId
          ? data.activeAccountId
          : null,
    };
  });
}

export async function fetchSavedProviderAccount(
  id: string
): Promise<SavedProviderAccountDetail> {
  const r = await fetch(
    `${origin}/api/provider-accounts/${encodeURIComponent(id)}`,
    { credentials: "include", cache: "no-store" }
  );
  const data = (await r.json().catch(() => ({}))) as SavedProviderAccountDetail & {
    error?: string;
  };
  if (!r.ok) {
    throw new Error(data.error || `Could not load account (${r.status}).`);
  }
  return data;
}

export async function updateSavedProviderAccount(
  id: string,
  body: {
    label?: string;
    creds?: IptvPlaylistCredentials | Record<string, unknown>;
  }
): Promise<void> {
  const r = await fetch(
    `${origin}/api/provider-accounts/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  const data = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) {
    throw new Error(data.error || `Update failed (${r.status}).`);
  }
}

/**
 * Activate a saved server-side account (sets playback cookie), sync Zustand
 * creds/account from `/api/iptv/session`.
 */
export async function activateSavedProviderAccount(
  id: string
): Promise<{ creds: IptvPlaylistCredentials; account: AuthResponse | null }> {
  const r = await fetch(
    `${origin}/api/provider-accounts/${encodeURIComponent(id)}/activate`,
    { method: "POST", credentials: "include" }
  );
  const data = (await r.json().catch(() => ({}))) as {
    error?: string;
    account?: AuthResponse;
  };
  if (!r.ok) {
    throw new Error(data.error || `Activate failed (${r.status}).`);
  }

  clearInflightJsonFetchCache(`iptv-session:${origin}`);
  const creds = await fetchIptvSessionCredsFromApi(origin);
  if (!creds) {
    throw new Error("Cookie session missing after activate.");
  }
  return { creds, account: data.account ?? null };
}
