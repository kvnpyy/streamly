import { isEmbedSourceChallenged } from "@/lib/stream-sources/embed-challenged-storage";
import { parseEmbedChallengedMessage } from "@/lib/stream-sources/embed-events";
import { safeLocalStorage, safeSessionStorage } from "@/lib/safe-web-storage";

/**
 * Embed proxy usage (server + client):
 * - Proxy URL is minted in `toSharedPlaybackStreams` when embed playback, signed-in
 *   userId, `braveEmbedProxyEnabled` admin toggle, Sources mode, and per-source grant.
 * - Cloudflare-challenged sources are remembered in **localStorage** (app origin, 7-day TTL)
 *   after the proxy handoff page postMessages the parent; `embedSourceId` from resolve is
 *   compared to the message (no client-side proxy token decoding).
 * - Non-embed playlist URLs still use the Xtream stream proxy, not this route.
 */

export const EMBED_STALL_TIMEOUT_MS = 12_000;

export const EMBED_STALL_TITLE = "Playback is taking longer than expected";

export const EMBED_NEW_TAB_PANEL_TITLE = "This source plays in a new tab";

export const EMBED_NEW_TAB_PRIMARY_LABEL = "Play in new tab";

export const EMBED_TRY_IN_PLAYER_LABEL = "Try in player again";

export const EMBED_TEST_STORAGE_KEY = "streamly_embed_test_mode";

export type EmbedFrameVariant = "default" | "no-sandbox" | "relaxed-sandbox";

export type EmbedPlaybackMode = "iframe-proxy" | "iframe-direct" | "new-tab-panel";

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

export function resolveEmbedPlaybackMode(input: {
  proxySrc?: string | null;
  activeVariant: EmbedFrameVariant;
  sourceChallenged: boolean;
  forceProxyRetry?: boolean;
}): EmbedPlaybackMode {
  if (
    input.forceProxyRetry &&
    input.proxySrc &&
    input.activeVariant === "default"
  ) {
    return "iframe-proxy";
  }
  if (input.sourceChallenged) return "new-tab-panel";
  if (input.proxySrc && input.activeVariant === "default") return "iframe-proxy";
  return "iframe-direct";
}

export function shouldAttemptEmbedProxyRequest(input: {
  proxySrc?: string | null;
  activeVariant: EmbedFrameVariant;
  sourceChallenged: boolean;
  forceProxyRetry?: boolean;
}): boolean {
  return resolveEmbedPlaybackMode(input) === "iframe-proxy";
}

export function isEmbedSourceChallengedForPlayback(
  embedSourceId: string | null | undefined,
  storage: Pick<Storage, "getItem"> = safeLocalStorage
): boolean {
  return isEmbedSourceChallenged(embedSourceId, storage);
}

export function pickEmbedNewTabOpenUrl(input: {
  embedNewTabUrl?: string | null;
  directSrc: string;
}): string | null {
  const candidate = input.embedNewTabUrl?.trim();
  if (candidate?.startsWith("https:")) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:") return parsed.href;
    } catch {
      /* fall through */
    }
  }
  if (input.directSrc.startsWith("https:")) {
    try {
      return new URL(input.directSrc).href;
    } catch {
      return null;
    }
  }
  return null;
}

export function computeEmbedHandoffPanelDelayMs(
  proxyRespondedAtMs: number,
  panelVisibleAtMs: number
): number {
  return Math.max(0, panelVisibleAtMs - proxyRespondedAtMs);
}

export function tryEmbedProxyChallengedHandoff(input: {
  event: { origin: string; source: unknown; data: unknown };
  proxyOrigin: string | null;
  frameWindow: unknown;
  expectedSourceId: string | null;
  proxyRespondedAtMs: number | null;
  nowMs: number;
}): { delayMs: number | null } | null {
  if (!input.proxyOrigin || input.event.origin !== input.proxyOrigin) return null;
  if (input.event.source !== input.frameWindow) return null;
  const msg = parseEmbedChallengedMessage(input.event.data);
  if (!msg || !input.expectedSourceId || msg.sourceId !== input.expectedSourceId) {
    return null;
  }
  const delay =
    input.proxyRespondedAtMs != null
      ? computeEmbedHandoffPanelDelayMs(input.proxyRespondedAtMs, input.nowMs)
      : null;
  return { delayMs: delay };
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

/** @deprecated Use resolveEmbedPlaybackMode */
export function selectEmbedFrameSrc(input: {
  directSrc: string;
  proxySrc?: string | null;
  activeVariant: EmbedFrameVariant;
  skipProxyForSession?: boolean;
}): { src: string; usingProxy: boolean } {
  const mode = resolveEmbedPlaybackMode({
    proxySrc: input.proxySrc,
    activeVariant: input.activeVariant,
    sourceChallenged: input.skipProxyForSession === true,
  });
  if (mode === "iframe-proxy") {
    return { src: input.proxySrc!, usingProxy: true };
  }
  return { src: input.directSrc, usingProxy: false };
}