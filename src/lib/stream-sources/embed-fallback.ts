import { safeSessionStorage } from "@/lib/safe-web-storage";

/**
 * Embed proxy usage (server + client):
 * - Proxy URL is minted in `toSharedPlaybackStreams` when embed playback, signed-in
 *   userId, `braveEmbedProxyEnabled` admin toggle, Sources mode, and per-source grant.
 * - There is no Brave-only gate on the server; desktop and mobile both get `embedProxyUrl`
 *   when those conditions hold. The iframe prefers the proxy in default variant until
 *   sessionStorage marks the source for direct playback after an edge handoff.
 * - Non-embed playlist URLs still use the Xtream stream proxy, not this route.
 */
export const EMBED_DIRECT_SESSION_PREFIX = "streamly_embed_direct:";

export const EMBED_STALL_TIMEOUT_MS = 12_000;

export const EMBED_STALL_TITLE = "Playback is taking longer than expected";

export const EMBED_TEST_STORAGE_KEY = "streamly_embed_test_mode";

export type EmbedFrameVariant = "default" | "no-sandbox" | "relaxed-sandbox";

export const DEFAULT_EMBED_SANDBOX =
  "allow-scripts allow-same-origin allow-presentation allow-forms";

export const RELAXED_EMBED_SANDBOX =
  "allow-scripts allow-same-origin allow-presentation allow-storage-access-by-user-activation";

export type EmbedFrameAttrs = {
  sandbox?: string;
  referrerPolicy: "no-referrer" | "strict-origin-when-cross-origin";
};

export function embedFrameAttrs(variant: EmbedFrameVariant): EmbedFrameAttrs {
  if (variant === "no-sandbox") {
    return { referrerPolicy: "no-referrer" };
  }
  if (variant === "relaxed-sandbox") {
    return {
      sandbox: RELAXED_EMBED_SANDBOX,
      referrerPolicy: "strict-origin-when-cross-origin",
    };
  }
  return {
    sandbox: DEFAULT_EMBED_SANDBOX,
    referrerPolicy: "strict-origin-when-cross-origin",
  };
}

type MinimalStorage = Pick<Storage, "getItem" | "setItem">;

export function embedDirectSessionKey(sourceId: string): string {
  return `${EMBED_DIRECT_SESSION_PREFIX}${sourceId}`;
}

export function embedProxyTokenFromProxySrc(proxySrc: string): string | null {
  const match = proxySrc.match(/\/embed-proxy\/([^/?#]+)/);
  return match?.[1] ?? null;
}

export function sourceIdFromEmbedProxyToken(token: string): string | null {
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  try {
    const encoded = token.slice(0, dot);
    const json =
      typeof Buffer !== "undefined"
        ? Buffer.from(encoded, "base64url").toString("utf8")
        : (() => {
            const b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
            const pad =
              b64.length % 4 === 0 ? b64 : b64 + "=".repeat(4 - (b64.length % 4));
            return atob(pad);
          })();
    const parsed = JSON.parse(json) as { s?: unknown };
    return typeof parsed.s === "string" && parsed.s ? parsed.s : null;
  } catch {
    return null;
  }
}

export function embedSessionPrefersDirectEmbed(
  proxySrc: string | null | undefined,
  storage: MinimalStorage = safeSessionStorage
): boolean {
  if (!proxySrc) return false;
  const token = embedProxyTokenFromProxySrc(proxySrc);
  if (!token) return false;
  const sourceId = sourceIdFromEmbedProxyToken(token);
  if (!sourceId) return false;
  return storage.getItem(embedDirectSessionKey(sourceId)) === "1";
}

export function embedStallOverlayVisible(input: {
  loaded: boolean;
  progressed: boolean;
  stallElapsed: boolean;
  mixedBlocked: boolean;
  stallRetryCount: number;
}): boolean {
  if (input.mixedBlocked) return false;
  if (!input.loaded || !input.stallElapsed || input.progressed) return false;
  return input.stallRetryCount >= 1;
}

export function embedStallShouldAutoRetry(input: {
  stallElapsed: boolean;
  progressed: boolean;
  stallRetryCount: number;
}): boolean {
  return input.stallElapsed && !input.progressed && input.stallRetryCount === 0;
}

export function embedTestRequested(search: string): boolean {
  return new URLSearchParams(search).get("embedTest") === "1";
}

export function syncEmbedTestSessionFlag(
  search: string,
  storage: MinimalStorage = safeSessionStorage
): boolean {
  if (embedTestRequested(search)) {
    storage.setItem(EMBED_TEST_STORAGE_KEY, "1");
    return true;
  }
  return storage.getItem(EMBED_TEST_STORAGE_KEY) === "1";
}

export function embedTestPanelVisible(input: {
  requested: boolean;
  isAdmin: boolean;
}): boolean {
  return input.requested && input.isAdmin;
}

export function selectEmbedFrameSrc(input: {
  directSrc: string;
  proxySrc?: string | null;
  activeVariant: EmbedFrameVariant;
  skipProxyForSession?: boolean;
}): { src: string; usingProxy: boolean } {
  if (
    input.proxySrc &&
    input.activeVariant === "default" &&
    input.skipProxyForSession !== true
  ) {
    return {
      src: input.proxySrc,
      usingProxy: true,
    };
  }
  return { src: input.directSrc, usingProxy: false };
}