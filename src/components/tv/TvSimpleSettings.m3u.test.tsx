/**
 * @vitest-environment happy-dom
 */
import { TvSimpleSettings } from "@/components/tv/TvSimpleSettings";
import { M3U_PORTAL_URL_PARSE_ERROR } from "@/lib/resolve-provider-creds-input";
import { pickSpatialFocus } from "@/lib/tv-spatial-nav";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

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

describe("TvSimpleSettings add playlist M3U", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as typeof fetch;
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ accounts: [], activeAccountId: null }), {
        status: 200,
      })
    );
  });

  afterEach(() => {
    cleanup();
  });

  async function openAddPlaylist() {
    render(<TvSimpleSettings />);
    fireEvent.click(screen.getByRole("button", { name: /playlists/i }));
    await waitFor(() => screen.getByRole("button", { name: /add playlist/i }));
    fireEvent.click(screen.getByRole("button", { name: /add playlist/i }));
    await waitFor(() => screen.getByRole("heading", { name: /add playlist/i }));
  }

  it("exposes M3U link mode with D-pad focusable controls", async () => {
    await openAddPlaylist();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(
      expect.arrayContaining(["Server login", "M3U link"])
    );
    for (const tab of tabs) {
      expect(tab.getAttribute("data-tv-card-root")).not.toBeNull();
    }
    const m3uTab = screen.getByRole("tab", { name: /m3u link/i });
    const serverTab = screen.getByRole("tab", { name: /server login/i });
    serverTab.getBoundingClientRect = () =>
      ({
        left: 200,
        top: 0,
        right: 320,
        bottom: 48,
        width: 120,
        height: 48,
        x: 200,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    m3uTab.getBoundingClientRect = () =>
      ({
        left: 340,
        top: 0,
        right: 460,
        bottom: 48,
        width: 120,
        height: 48,
        x: 340,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    serverTab.focus();
    expect(pickSpatialFocus(serverTab, [serverTab, m3uTab], "right")).toBe(m3uTab);
  });

  it("shows a parse error for invalid M3U input on TV", async () => {
    await openAddPlaylist();
    fireEvent.click(screen.getByRole("tab", { name: /m3u link/i }));
    fireEvent.change(screen.getByPlaceholderText(/get\.php/i), {
      target: { value: "http://example.test/bad.m3u" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save & use playlist/i }));
    await waitFor(() => {
      expect(screen.getByText(M3U_PORTAL_URL_PARSE_ERROR)).toBeTruthy();
    });
  });
});