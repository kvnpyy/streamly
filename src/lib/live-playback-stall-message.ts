import { chromiumWalletExtensionPlaybackHint } from "@/lib/browser";
import { detectLiveDeviceClass } from "@/lib/live-session-health";

export function buildLiveStartupStallErrorMessage(opts?: {
  userAgent?: string;
  narrowViewport?: boolean;
}): string {
  const ua =
    opts?.userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent || "" : "");
  const narrow =
    opts?.narrowViewport ??
    (typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 768px)").matches);
  const device = detectLiveDeviceClass(ua, narrow);
  const extensionHint = chromiumWalletExtensionPlaybackHint();

  if (device === "tv" || device === "silk") {
    return (
      "This channel didn't start after several retries. If you were just watching on another " +
      "device, wait a moment and tap Try again — some providers allow only one stream at a time. " +
      "The channel may also be offline at your provider. Tap Try again, or copy the stream URL for VLC."
    );
  }

  const ext = extensionHint ? ` ${extensionHint}` : "";
  return (
    `This channel didn't start after several retries. It may be offline at your provider, or ` +
    `playback may be blocked by a browser extension.${ext} Tap Try again, use Incognito with ` +
    `extensions off, or copy the stream URL for VLC.`
  );
}