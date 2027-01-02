/**
 * @vitest-environment happy-dom
 */
import { WebSettingsPage } from "@/components/settings/WebSettingsPage";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("section=playlists");

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
  usePathname: () => "/app/settings",
  useSearchParams: () => searchParams,
}));

vi.mock("@/components/TvBrowserProvider", () => ({
  useTvBrowser: () => false,
}));

vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated", data: { user: { id: "u1" } } }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/store/auth", () => ({
  useAuth: () => ({ creds: null, account: null }),
}));

vi.mock("@/store/preferences", () => {
  const state = {
    favorites: [],
    recents: [],
    clearRecents: vi.fn(),
    hideAdult: false,
    setHideAdult: vi.fn(),
    parentalPin: null,
    setParentalPin: vi.fn(),
    parentalUnlocked: false,
    unlockParental: vi.fn(),
    lockParental: vi.fn(),
    comfortTvBrowsing: false,
    setComfortTvBrowsing: vi.fn(),
    resetAllPrefs: vi.fn(),
    persist: { clearStorage: vi.fn() },
  };
  return {
    usePrefs: (sel?: (s: typeof state) => unknown) =>
      sel ? sel(state) : state,
  };
});

describe("WebSettingsPage deep links", () => {
  afterEach(() => {
    cleanup();
    searchParams = new URLSearchParams("section=playlists");
  });

  it("opens the playlists section when ?section=playlists is present", () => {
    render(<WebSettingsPage />);
    expect(screen.getByRole("heading", { name: /saved playlists/i })).toBeTruthy();
    const navItem = screen.getAllByRole("button", { name: /playlists/i })[0];
    expect(navItem.className).toContain("settings-nav__item--active");
  });

  it("tucks provider fields under a Connection details expander on account", () => {
    searchParams = new URLSearchParams("section=account");
    render(<WebSettingsPage />);
    expect(screen.getByText(/signed in as/i)).toBeTruthy();
    const details = screen.getByText("Connection details").closest("details");
    expect(details).toBeTruthy();
    expect(details?.querySelector("dt")?.textContent).toBe("Server");
  });
});