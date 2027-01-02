import { describe, expect, it } from "vitest";
import {
  EMBED_CHALLENGED_STORAGE_KEY,
  isEmbedSourceChallenged,
  markEmbedSourceChallenged,
} from "./embed-challenged-storage";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  };
}

describe("embed challenged localStorage", () => {
  it("remembers a source until expiry", () => {
    const storage = memoryStorage();
    const now = 1_000_000;
    markEmbedSourceChallenged("src-a", storage, now, 60_000);
    expect(isEmbedSourceChallenged("src-a", storage, now + 30_000)).toBe(true);
    expect(isEmbedSourceChallenged("src-a", storage, now + 120_000)).toBe(false);
    expect(storage.getItem(EMBED_CHALLENGED_STORAGE_KEY)).toBeTruthy();
  });
});