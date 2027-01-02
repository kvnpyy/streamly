/**
 * @vitest-environment happy-dom
 */
import { ProviderAccountsPanel } from "@/components/ProviderAccountsPanel";
import { M3U_PORTAL_URL_PARSE_ERROR } from "@/lib/resolve-provider-creds-input";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated", data: { user: { email: "u@example.test" } } }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/store/auth", () => ({
  useAuth: (sel: (s: object) => unknown) =>
    sel({
      setCreds: vi.fn(),
      setAccount: vi.fn(),
      creds: null,
    }),
  writeAuthSessionBridge: vi.fn(),
}));

vi.mock("@/store/preferences", () => ({
  usePrefs: (sel: (s: object) => unknown) => {
    const state = {
      activeSavedProviderAccountId: null,
      setActiveSavedProviderAccountId: vi.fn(),
    };
    return sel(state);
  },
}));

vi.mock("@/lib/analytics", () => ({
  trackPlaylistAdded: vi.fn(),
}));

describe("ProviderAccountsPanel M3U link", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as typeof fetch;
    fetchMock.mockImplementation(async (input: RequestInfo) => {
      const url = String(input);
      if (url.includes("/api/provider-accounts") && !url.includes("/activate")) {
        if (url.endsWith("/api/provider-accounts") || url.match(/\/api\/provider-accounts$/)) {
          return new Response(JSON.stringify({ accounts: [], activeAccountId: null }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
      }
      if (url.match(/\/api\/provider-accounts$/)) {
        return new Response(JSON.stringify({ accounts: [], activeAccountId: null }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ accounts: [] }), { status: 200 });
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows Server login and M3U link tabs in the add playlist form", async () => {
    render(<ProviderAccountsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /add playlist/i }));
    expect(screen.getByRole("tab", { name: /server login/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /m3u link/i })).toBeTruthy();
  });

  it("accepts a plain M3U URL without username/password params", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST" && url.includes("/api/provider-accounts")) {
        return new Response(JSON.stringify({ id: "acc-plain" }), { status: 200 });
      }
      if (url.includes("/activate")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ accounts: [], activeAccountId: null }), {
        status: 200,
      });
    });

    render(<ProviderAccountsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /add playlist/i }));
    fireEvent.click(screen.getByRole("tab", { name: /m3u link/i }));
    fireEvent.change(screen.getByPlaceholderText(/get\.php/i), {
      target: { value: "http://example.test/playlist.m3u" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^add playlist$/i }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        (c) => String(c[0]).includes("/api/provider-accounts") && c[1]?.method === "POST"
      );
      expect(post).toBeTruthy();
      const body = JSON.parse(String(post?.[1]?.body));
      expect(body.creds).toMatchObject({
        kind: "plain-m3u",
        playlistUrl: "http://example.test/playlist.m3u",
      });
    });
  });

  it("shows an inline parse error for an invalid M3U link", async () => {
    render(<ProviderAccountsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /add playlist/i }));
    fireEvent.click(screen.getByRole("tab", { name: /m3u link/i }));
    fireEvent.change(screen.getByPlaceholderText(/get\.php/i), {
      target: { value: "not-a-valid-url" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^add playlist$/i }));
    await waitFor(() => {
      expect(screen.getByText(M3U_PORTAL_URL_PARSE_ERROR)).toBeTruthy();
    });
    const posts = fetchMock.mock.calls.filter(
      (c) => String(c[0]).includes("/api/provider-accounts") && c[1]?.method === "POST"
    );
    expect(posts.length).toBe(0);
  });

  it("posts parsed creds when a valid M3U link is submitted", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST" && url.includes("/api/provider-accounts")) {
        return new Response(JSON.stringify({ id: "acc-1" }), { status: 200 });
      }
      if (url.includes("/activate")) {
        return new Response(
          JSON.stringify({
            creds: {
              server: "http://example.test",
              username: "demo",
              password: "secret",
            },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ accounts: [], activeAccountId: null }), {
        status: 200,
      });
    });

    render(<ProviderAccountsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /add playlist/i }));
    fireEvent.click(screen.getByRole("tab", { name: /m3u link/i }));
    fireEvent.change(screen.getByPlaceholderText(/get\.php/i), {
      target: {
        value: "http://example.test/get.php?username=demo&password=secret",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /^add playlist$/i }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        (c) => String(c[0]).includes("/api/provider-accounts") && c[1]?.method === "POST"
      );
      expect(post).toBeTruthy();
      const body = JSON.parse(String(post?.[1]?.body));
      expect(body.creds).toEqual({
        kind: "xtream",
        playlistUrl: "",
        server: "http://example.test",
        username: "demo",
        password: "secret",
      });
    });
  });
});