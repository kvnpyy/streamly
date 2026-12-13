/**
 * Browser storage that never throws.
 *
 * Some embedded browsers (e.g. Android TV-box WebViews) expose
 * `window.localStorage` as `null`; others throw on access (Safari private
 * mode, blocked cookies) or on write (quota). In those cases reads and writes
 * fall back to an in-memory Map so settings still stick for the page session.
 */

export type WebStorageKind = "localStorage" | "sessionStorage";

function resolveStorage(kind: WebStorageKind): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window[kind] ?? null;
  } catch {
    return null;
  }
}

/** Storage-compatible wrapper around `window[kind]` with a memory fallback. */
export function createSafeStorage(kind: WebStorageKind): Storage {
  const memory = new Map<string, string>();
  /** Keys whose last write only landed in memory (real write threw). */
  const memoryOnly = new Set<string>();

  return {
    get length() {
      const store = resolveStorage(kind);
      if (store) {
        try {
          return store.length;
        } catch {
          /* fall back to memory */
        }
      }
      return memory.size;
    },
    key(index: number): string | null {
      const store = resolveStorage(kind);
      if (store) {
        try {
          return store.key(index);
        } catch {
          /* fall back to memory */
        }
      }
      return Array.from(memory.keys())[index] ?? null;
    },
    getItem(key: string): string | null {
      const store = resolveStorage(kind);
      if (store) {
        try {
          const real = store.getItem(key);
          if (!memoryOnly.has(key)) return real;
        } catch {
          /* fall back to memory */
        }
      }
      return memory.has(key) ? (memory.get(key) as string) : null;
    },
    setItem(key: string, value: string): void {
      const stringValue = String(value);
      const store = resolveStorage(kind);
      if (store) {
        try {
          store.setItem(key, stringValue);
          memoryOnly.delete(key);
          memory.delete(key);
          return;
        } catch {
          /* quota / blocked — keep it in memory */
        }
      }
      memory.set(key, stringValue);
      if (store) memoryOnly.add(key);
    },
    removeItem(key: string): void {
      memory.delete(key);
      memoryOnly.delete(key);
      const store = resolveStorage(kind);
      if (!store) return;
      try {
        store.removeItem(key);
      } catch {
        /* noop */
      }
    },
    clear(): void {
      memory.clear();
      memoryOnly.clear();
      const store = resolveStorage(kind);
      if (!store) return;
      try {
        store.clear();
      } catch {
        /* noop */
      }
    },
  };
}

/** Safe `localStorage`: never throws, falls back to memory. */
export const safeLocalStorage: Storage = createSafeStorage("localStorage");

/** Safe `sessionStorage`: never throws, falls back to memory. */
export const safeSessionStorage: Storage = createSafeStorage("sessionStorage");
