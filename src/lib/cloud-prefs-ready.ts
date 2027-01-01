/** Signals that local prefs + first cloud favorites/watch-state pull have settled. */

let ready = false;
const listeners = new Set<() => void>();

export function setCloudPrefsReady(next: boolean): void {
  if (ready === next) return;
  ready = next;
  for (const cb of listeners) cb();
}

export function getCloudPrefsReady(): boolean {
  return ready;
}

export function subscribeCloudPrefsReady(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => listeners.delete(onStoreChange);
}

export function resetCloudPrefsReadyForTests(): void {
  ready = false;
}