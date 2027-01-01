/** Tailwind `md` — mobile-only series detail layout and scroll rules. */
export const SERIES_DETAIL_MOBILE_MEDIA = "(max-width: 767px)";

export function subscribeSeriesDetailMobile(cb: () => void): () => void {
  const mq = window.matchMedia(SERIES_DETAIL_MOBILE_MEDIA);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function isSeriesDetailMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(SERIES_DETAIL_MOBILE_MEDIA).matches;
}

export function seriesDetailMobileViewportServerSnapshot(): boolean {
  return false;
}