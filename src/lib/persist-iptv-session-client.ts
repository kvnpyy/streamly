import { trackPlaylistAdded } from "@/lib/analytics";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { providerLabelFromCreds } from "@/lib/provider-account-label";
import { pollStreamSession } from "@/lib/poll-stream-session";
import { usePrefs } from "@/store/preferences";

/**
 * After Xtream auth succeeds in the browser: save to server (Streamly account)
 * or device session cookie. Call only from explicit user connect flows — never
 * from session bootstrap (stale device cookies must not overwrite server creds).
 */
export async function persistIptvAfterBrowserLogin(
  creds: IptvPlaylistCredentials,
  opts?: { playlistType?: "xtream" | "m3u" }
): Promise<void> {
  const origin = window.location.origin;
  const streamUser = await pollStreamSession();

  if (streamUser?.user?.id) {
    const pa = await fetch(`${origin}/api/provider-accounts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        label: providerLabelFromCreds(creds),
        creds,
      }),
    });
    const paJson = (await pa.json().catch(() => ({}))) as {
      error?: string;
      id?: string;
    };
    if (!pa.ok) {
      throw new Error(
        paJson.error || `Could not save provider on the server (${pa.status}).`
      );
    }
    if (typeof paJson.id === "string") {
      usePrefs.getState().setActiveSavedProviderAccountId(paJson.id);
      trackPlaylistAdded(opts?.playlistType ?? "xtream");
      // Broadcast to any mounted PlaylistSwitcher / ProviderAccountsPanel
      // so they refetch without needing access to the QueryClient here.
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("provider-account-saved"));
      }
    }
  } else {
    const sess = await fetch(`${origin}/api/iptv/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ creds }),
    });
    if (!sess.ok) {
      throw new Error(
        `Could not save session on this device (${sess.status}). Try again.`
      );
    }
  }
}
