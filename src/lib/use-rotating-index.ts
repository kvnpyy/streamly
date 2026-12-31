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
export function useRotatingIndex(count: number, intervalMs = 10_000): number {
  const subscribe = (cb: () => void) => subscribeRotation(intervalMs, cb);
  const getSnapshot = () => rotationSnapshot(intervalMs);
  const tick = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (count <= 0) return 0;
  return tick % count;
}