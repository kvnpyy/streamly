import { afterEach, describe, expect, it } from "vitest";
import { createSafeStorage } from "./safe-web-storage";

function fakeStorage(opts: { throwOnWrite?: boolean; throwOnRead?: boolean } = {}) {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      getItem: (k: string) => {
        if (opts.throwOnRead) throw new Error("SecurityError");
        return map.has(k) ? (map.get(k) as string) : null;
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
      setItem: (k: string, v: string) => {
        if (opts.throwOnWrite) throw new Error("QuotaExceededError");
        map.set(k, String(v));
      },
    } as Storage,
  };
}

function setWindow(value: unknown) {
  (globalThis as { window?: unknown }).window = value;
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe("createSafeStorage", () => {
  it("uses real storage when it works", () => {
    const fake = fakeStorage();
    setWindow({ localStorage: fake.storage });
    const safe = createSafeStorage("localStorage");
    safe.setItem("iptv-prefs", "{\"a\":1}");
    expect(fake.map.get("iptv-prefs")).toBe('{"a":1}');
    expect(safe.getItem("iptv-prefs")).toBe('{"a":1}');
    safe.removeItem("iptv-prefs");
    expect(safe.getItem("iptv-prefs")).toBeNull();
    expect(fake.map.size).toBe(0);
  });

  it("falls back to memory when window.localStorage is null (Android TV WebView)", () => {
    setWindow({ localStorage: null });
    const safe = createSafeStorage("localStorage");
    expect(() => safe.setItem("iptv-prefs", "comfort")).not.toThrow();
    expect(safe.getItem("iptv-prefs")).toBe("comfort");
    expect(() => safe.removeItem("iptv-prefs")).not.toThrow();
    expect(safe.getItem("iptv-prefs")).toBeNull();
  });

  it("falls back to memory when accessing storage throws", () => {
    setWindow({
      get sessionStorage(): Storage {
        throw new Error("SecurityError");
      },
    });
    const safe = createSafeStorage("sessionStorage");
    expect(() => safe.setItem("k", "v")).not.toThrow();
    expect(safe.getItem("k")).toBe("v");
    expect(safe.length).toBe(1);
    expect(safe.key(0)).toBe("k");
  });

  it("falls back to memory when setItem throws (quota)", () => {
    const fake = fakeStorage({ throwOnWrite: true });
    setWindow({ localStorage: fake.storage });
    const safe = createSafeStorage("localStorage");
    expect(() => safe.setItem("k", "v")).not.toThrow();
    expect(safe.getItem("k")).toBe("v");
  });

  it("works without a window (server render)", () => {
    const safe = createSafeStorage("localStorage");
    expect(safe.getItem("missing")).toBeNull();
    safe.setItem("k", "v");
    expect(safe.getItem("k")).toBe("v");
    safe.clear();
    expect(safe.getItem("k")).toBeNull();
  });

  it("keeps local and session memory separate", () => {
    setWindow({ localStorage: null, sessionStorage: null });
    const local = createSafeStorage("localStorage");
    const session = createSafeStorage("sessionStorage");
    local.setItem("shared", "local");
    session.setItem("shared", "session");
    expect(local.getItem("shared")).toBe("local");
    expect(session.getItem("shared")).toBe("session");
  });
});
