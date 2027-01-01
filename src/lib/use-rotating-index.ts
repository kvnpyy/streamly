"use client";

import { useSyncExternalStore } from "react";

function subscribeRotation(intervalMs: number, callback: () => void) {
  const id = setInterval(callback, intervalMs);
  return () => clearInterval(id);
}

function rotationSnapshot(intervalMs: number) {
  return Math.floor(Date.now() / intervalMs);
}

/** Rotating shelf index without useEffect — safe for product components. */
export function useRotatingIndex(
  count: number,
  intervalMs = 10_000,
  disabled = false
): number {
  const subscribe = (cb: () => void) =>
    disabled ? () => {} : subscribeRotation(intervalMs, cb);
  const getSnapshot = () => (disabled ? 0 : rotationSnapshot(intervalMs));
  const tick = useSyncExternalStore(subscribe, getSnapshot, () => 0);
  if (disabled || count <= 0) return 0;
  return tick % count;
}