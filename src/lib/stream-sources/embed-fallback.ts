import { isAppleMobileWebKitDevice } from "@/lib/browser";
import { safeSessionStorage } from "@/lib/safe-web-storage";

export const EMBED_STALL_TIMEOUT_MS = 12_000;

export const BRAVE_MOBILE_HINT =
  "Brave on iPhone can block embedded players. Tap Open player to watch.";

export const BRAVE_SETUP_TITLE = "Brave needs a one-time setup to play this";

export const BRAVE_SETUP_BODY =
  "Continue opens the player full screen in this tab. Use Back to return to Streamly.";

export const EMBED_TEST_STORAGE_KEY = "streamly_embed_test_mode";

export type EmbedFrameVariant = "default" | "no-sandbox" | "relaxed-sandbox";

export const DEFAULT_EMBED_SANDBOX = "allow-scripts allow-same-origin allow-presentation";

export const RELAXED_EMBED_SANDBOX =
  "allow-scripts allow-same-origin allow-presentation allow-storage-access-by-user-activation allow-popups allow-popups-to-escape-sandbox allow-forms";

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
}): boolean {
  if (input.mixedBlocked) return false;
  return input.loaded && input.stallElapsed && !input.progressed;
}

export function isMobileWebKitBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  if (isAppleMobileWebKitDevice()) return true;
  const ua = navigator.userAgent || "";
  return /Android|Mobile/i.test(ua);
}

type BraveNavigator = Navigator & {
  brave?: { isBrave?: () => Promise<boolean> };
};

export async function detectBraveMobile(
  nav: BraveNavigator | undefined = typeof navigator === "undefined" ? undefined : navigator,
  mobile: () => boolean = isMobileWebKitBrowser
): Promise<boolean> {
  const check = nav?.brave?.isBrave;
  if (typeof check !== "function") return false;
  if (!mobile()) return false;
  try {
    return (await check.call(nav!.brave)) === true;
  } catch {
    return false;
  }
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

export function appendBraveMobileParam(proxyUrl: string): string {
  const sep = proxyUrl.includes("?") ? "&" : "?";
  if (/(?:^|[?&])bm=1(?:&|$)/.test(proxyUrl)) return proxyUrl;
  return `${proxyUrl}${sep}bm=1`;
}

export function selectEmbedFrameSrc(input: {
  directSrc: string;
  proxySrc?: string | null;
  braveMobile: boolean;
  activeVariant: EmbedFrameVariant;
}): { src: string; usingProxy: boolean } {
  if (
    input.braveMobile &&
    input.proxySrc &&
    input.activeVariant === "default"
  ) {
    return {
      src: appendBraveMobileParam(input.proxySrc),
      usingProxy: true,
    };
  }
  return { src: input.directSrc, usingProxy: false };
}

export function markBraveMobileProxyCookie(
  doc: Pick<Document, "cookie"> | undefined = typeof document === "undefined"
    ? undefined
    : document
): void {
  if (!doc) return;
  try {
    const secure =
      typeof window !== "undefined" && window.location.protocol === "https:"
        ? "; Secure"
        : "";
    doc.cookie = `streamly_brave_mobile=1; Path=/api/sources/embed-proxy/; SameSite=Lax${secure}`;
  } catch {}
}

export function openEmbedSameTab(
  url: string,
  win: Pick<Window, "location"> = window
): void {
  win.location.assign(url);
}

export type TopLevelOpenResult = "tab" | "same-window";

export function openEmbedTopLevel(
  url: string,
  win: Pick<Window, "open" | "location" | "document"> = window
): TopLevelOpenResult {
  let probe: Window | null = null;
  try {
    probe = win.open("about:blank", "_blank");
  } catch {
    probe = null;
  }
  if (!probe) {
    win.location.assign(url);
    return "same-window";
  }
  try {
    probe.opener = null;
  } catch {}
  const link = probe.document.createElement("a");
  link.href = url;
  link.referrerPolicy = "no-referrer";
  link.rel = "noopener";
  probe.document.body.appendChild(link);
  link.click();
  return "tab";
}
