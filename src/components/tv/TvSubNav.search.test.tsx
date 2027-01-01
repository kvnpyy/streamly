/**
 * @vitest-environment happy-dom
 */
import { TvSubNav } from "@/components/tv/TvSubNav";
import { TV_NAV_SEARCH_SELECTOR } from "@/lib/tv-nav-search-focus";
import { pickSpatialFocus } from "@/lib/tv-spatial-nav";
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app/movies",
  useRouter: () => ({ prefetch: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
  }) => createElement("a", { href, ...props }, children),
}));

function renderTvSubNav() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(createElement(TvSubNav));
  });
  return host;
}

describe("TvSubNav TV search entry", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders a focusable search control in the TV sub-nav", () => {
    const host = renderTvSubNav();
    const search = host.querySelector<HTMLAnchorElement>(TV_NAV_SEARCH_SELECTOR);
    expect(search).toBeTruthy();
    expect(search?.href).toMatch(/\/app\/search$/);
    expect(search?.getAttribute("tabindex")).not.toBe("-1");
    search?.focus();
    expect(document.activeElement).toBe(search);
  });

  it("lets D-pad move focus from an adjacent nav action onto search", () => {
    const host = renderTvSubNav();
    const actions = host.querySelectorAll<HTMLElement>("[data-tv-card-root]");
    const search = host.querySelector<HTMLElement>(TV_NAV_SEARCH_SELECTOR);
    const settings = [...actions].find((el) =>
      el.getAttribute("href")?.includes("/app/settings")
    );
    expect(search).toBeTruthy();
    expect(settings).toBeTruthy();
  if (!search || !settings) return;
    const rect = (left: number): DOMRect =>
      ({
        left,
        top: 0,
        right: left + 96,
        bottom: 48,
        width: 96,
        height: 48,
        x: left,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    settings.getBoundingClientRect = () => rect(320);
    search.getBoundingClientRect = () => rect(200);
    settings.focus();
    const next = pickSpatialFocus(settings, [search, settings], "left");
    expect(next).toBe(search);
  });
});