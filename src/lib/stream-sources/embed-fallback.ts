import { safeSessionStorage } from "@/lib/safe-web-storage";

export const EMBED_STALL_TIMEOUT_MS = 12_000;

export const EMBED_STALL_TITLE = "Playback is taking longer than expected";

export const EMBED_TEST_STORAGE_KEY = "streamly_embed_test_mode";

export type EmbedFrameVariant = "default" | "no-sandbox" | "relaxed-sandbox";

export const DEFAULT_EMBED_SANDBOX = "allow-scripts allow-same-origin allow-presentation";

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
  return { sandbox: DEFAULT_EMBED_SANDBOX, referrerPolicy: "no-referrer" };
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

type MinimalStorage = Pick<Storage, "getItem" | "setItem">;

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
}): { src: string; usingProxy: boolean } {
  if (input.proxySrc && input.activeVariant === "default") {
    return {
      src: input.proxySrc,
      usingProxy: true,
    };
  }
  return { src: input.directSrc, usingProxy: false };
}