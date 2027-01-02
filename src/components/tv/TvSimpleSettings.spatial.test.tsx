/**
 * @vitest-environment happy-dom
 */
import { TvSimpleSettings } from "@/components/tv/TvSimpleSettings";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
    activeSavedProviderAccountId: "a1",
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

function mockRect(top: number, left = 40): DOMRect {
  return {
    left,
    top,
    right: left + 280,
    bottom: top + 48,
    width: 280,
    height: 48,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function spatialGrid() {
  return document.querySelector<HTMLElement>(".tv-settings--subview");
}

describe("TvSimpleSettings menu spatial navigation", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as typeof fetch;
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          accounts: [{ id: "a1", label: "Demo playlist" }],
          activeAccountId: "a1",
        }),
        { status: 200 }
      )
    );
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

    playlists.getBoundingClientRect = () => mockRect(100);
    account.getBoundingClientRect = () => mockRect(240);

    playlists.focus();
    expect(document.activeElement).toBe(playlists);

    fireEvent.keyDown(nav, { key: "ArrowDown", bubbles: true });
    expect(document.activeElement).toBe(account);
  });

  it("returns to the menu and focuses the section that was opened", async () => {
    render(<TvSimpleSettings demoQuiet />);
    const nav = screen.getByRole("navigation", { name: /settings sections/i });
    fireEvent.click(within(nav).getAllByRole("button")[0]);
    expect(screen.getByRole("heading", { name: /playlists/i })).toBeTruthy();

    fireEvent.keyDown(screen.getByRole("button", { name: /settings menu/i }), {
      key: "Backspace",
      bubbles: true,
    });

    await waitFor(() => {
      const menu = screen.getByRole("navigation", { name: /settings sections/i });
      const playlistsTile = within(menu).getAllByRole("button")[0];
      expect(document.activeElement).toBe(playlistsTile);
    });
  });

  it("playlists subview focuses the first actionable control, then ArrowDown advances", async () => {
    render(<TvSimpleSettings />);
    fireEvent.click(screen.getByRole("button", { name: /playlists/i }));
    const back = screen.getByRole("button", { name: /settings menu/i });
    const addBtn = screen.getByRole("button", { name: /add playlist/i });
    const renameBtn = await screen.findByRole("button", { name: /rename/i });

    addBtn.getBoundingClientRect = () => mockRect(120);
    renameBtn.getBoundingClientRect = () => mockRect(220);

    await waitFor(() => {
      expect(document.activeElement).toBe(addBtn);
      expect(document.activeElement).not.toBe(back);
    });

    const grid = spatialGrid();
    expect(grid).toBeTruthy();
    fireEvent.keyDown(grid!, { key: "ArrowDown", bubbles: true });
    expect(document.activeElement).toBe(renameBtn);
  });

  it("navigates menu to playlists to add playlist with focus and ArrowDown", async () => {
    render(<TvSimpleSettings demoQuiet />);
    fireEvent.click(screen.getByRole("button", { name: /playlists/i }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /playlists/i })).toBeTruthy()
    );
    fireEvent.click(screen.getByRole("button", { name: /add playlist/i }));

    const serverTab = screen.getByRole("tab", { name: /server login/i });
    const serverInput = screen.getByPlaceholderText(/provider\.example/i);
    serverTab.getBoundingClientRect = () => mockRect(100);
    serverInput.getBoundingClientRect = () => mockRect(200);

    await waitFor(() => {
      expect(document.activeElement).toBe(serverTab);
      expect(document.activeElement).not.toBe(document.body);
    });

    const grid = spatialGrid();
    fireEvent.keyDown(grid!, { key: "ArrowDown", bubbles: true });
    expect(document.activeElement).toBe(serverInput);
  });

  it("account subview focuses the back button and Escape returns to the menu", async () => {
    render(<TvSimpleSettings demoQuiet />);
  const nav = screen.getByRole("navigation", { name: /settings sections/i });
  fireEvent.click(within(nav).getByRole("button", { name: /account/i }));

    await waitFor(() => {
      const back = screen.getByRole("button", { name: /settings menu/i });
      expect(document.activeElement).toBe(back);
    });

    const grid = spatialGrid();
    fireEvent.keyDown(grid!, { key: "Escape", bubbles: true });
    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: /settings sections/i })).toBeTruthy();
    });
  });

  it("add-playlist subview focuses past back and ArrowDown reaches the next control", async () => {
    render(<TvSimpleSettings demoQuiet demoInitialView="add-playlist" />);
    const back = screen.getByRole("button", { name: /settings menu/i });
    const serverTab = screen.getByRole("tab", { name: /server login/i });
    const serverInput = screen.getByPlaceholderText(/provider\.example/i);

    serverTab.getBoundingClientRect = () => mockRect(100);
    serverInput.getBoundingClientRect = () => mockRect(200);

    await waitFor(() => {
      expect(document.activeElement).toBe(serverTab);
      expect(document.activeElement).not.toBe(back);
    });

    const grid = spatialGrid();
    fireEvent.keyDown(grid!, { key: "ArrowDown", bubbles: true });
    expect(document.activeElement).toBe(serverInput);
  });
});