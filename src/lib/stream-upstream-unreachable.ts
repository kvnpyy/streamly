export const STREAM_UPSTREAM_STATE_HEADER = "x-stream-upstream";
export const STREAM_UPSTREAM_UNREACHABLE = "unreachable";

export const LIVE_UPSTREAM_UNREACHABLE_MESSAGE =
  "Your provider isn't letting Streamly's server connect to this channel, so it can't play here. Apps on your phone or TV connect to the provider directly, which is why it may still work there. Try another channel, or ask your provider if they block server connections.";

const UNREACHABLE_TTL_MS = 60_000;
const MAX_TRACKED = 2_000;
const RETRY_WINDOW_MS = 11_000;

const unreachableUntil = new Map<string, number>();

function viewerHostKey(host: string, viewer: string): string {
  return `${host.toLowerCase()}|${viewer}`;
}

export function markUpstreamUnreachable(
  host: string,
  viewer: string,
  now = Date.now()
): void {
  if (unreachableUntil.size >= MAX_TRACKED) {
    for (const [key, until] of unreachableUntil) {
      if (until <= now) unreachableUntil.delete(key);
    }
    if (unreachableUntil.size >= MAX_TRACKED) unreachableUntil.clear();
  }
  unreachableUntil.set(viewerHostKey(host, viewer), now + UNREACHABLE_TTL_MS);
}

export function upstreamRecentlyUnreachable(
  host: string,
  viewer: string,
  now = Date.now()
): boolean {
  const key = viewerHostKey(host, viewer);
  const until = unreachableUntil.get(key);
  if (until == null) return false;
  if (until <= now) {
    unreachableUntil.delete(key);
    return false;
  }
  return true;
}

export function clearUpstreamUnreachable(host: string, viewer: string): void {
  unreachableUntil.delete(viewerHostKey(host, viewer));
}

export function resetUpstreamUnreachableForTests(): void {
  unreachableUntil.clear();
}

export function shouldRetryUpstreamFetch(elapsedMs: number): boolean {
  return elapsedMs < RETRY_WINDOW_MS;
}

/** Speculative client HEAD preloads must not start the per-viewer upstream cooldown. */
export function shouldMarkUpstreamUnreachableOnFetchError(opts: {
  isHead: boolean;
  signalAborted: boolean;
}): boolean {
  return !opts.signalAborted && !opts.isHead;
}

export function responseSaysUpstreamUnreachable(
  status: number,
  stateHeader: string | null
): boolean {
  return status === 502 && stateHeader === STREAM_UPSTREAM_UNREACHABLE;
}

export function liveUnreachableShouldSurface(opts: {
  consecutive: number;
  startedPlaying: boolean;
}): boolean {
  return opts.consecutive >= (opts.startedPlaying ? 4 : 2);
}
