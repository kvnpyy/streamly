/**
 * @vitest-environment happy-dom
 */
import { TvSimpleSettings } from "@/components/tv/TvSimpleSettings";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/app/settings",
}));

vi.mock("@/components/TvBrowserProvider", () => ({
  useTvBrowser: () => true,
}));

vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated" }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/store/auth", () => ({
  useAuth: (sel?: (s: object) => unknown) => {
    const state = {
      creds: null,
      account: null,
      setCreds: vi.fn(),
      setAccount: vi.fn(),
    };
    return sel ? sel(state) : state;
  },
  writeAuthSessionBridge: vi.fn(),
}));

vi.mock("@/store/preferences", () => {
  const prefsState = {
    activeSavedProviderAccountId: null,
    setActiveSavedProviderAccountId: vi.fn(),
    hideAdult: false,
    setHideAdult: vi.fn(),
    clearRecents: vi.fn(),
  };
  return {
    usePrefs: (sel?: (s: typeof prefsState) => unknown) =>
      sel ? sel(prefsState) : prefsState,
  };
});

describe("TvSimpleSettings menu spatial navigation", () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ accounts: [], activeAccountId: null }), {
        status: 200,
      })
    ) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
  });

  it("moves focus between menu tiles with ArrowDown", () => {
    render(<TvSimpleSettings demoQuiet />);
    const nav = screen.getByRole("navigation", { name: /settings sections/i });
    const tiles = within(nav).getAllByRole("button");
    const playlists = tiles[0];
    const account = tiles[1];

    const rect = (top: number): DOMRect =>
      ({
        left: 40,
        top,
        right: 360,
        bottom: top + 120,
        width: 320,
        height: 120,
        x: 40,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;

    playlists.getBoundingClientRect = () => rect(100);
    account.getBoundingClientRect = () => rect(240);

    playlists.focus();
    expect(document.activeElement).toBe(playlists);

    fireEvent.keyDown(nav, { key: "ArrowDown", bubbles: true });
    expect(document.activeElement).toBe(account);
  });

  it("returns to the menu when the TV back key is pressed in a sub-view", () => {
    render(<TvSimpleSettings demoQuiet />);
    fireEvent.click(screen.getByRole("button", { name: /playlists/i }));
    expect(screen.getByRole("heading", { name: /playlists/i })).toBeTruthy();

    fireEvent.keyDown(screen.getByRole("button", { name: /settings menu/i }), {
      key: "Backspace",
      bubbles: true,
    });
    expect(screen.getByRole("navigation", { name: /settings sections/i })).toBeTruthy();
  });
});