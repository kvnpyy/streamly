// @vitest-environment happy-dom
/**
 * Mobile series pages use ShortEpisodeList for seasons with fewer than 24 episodes.
 * Auto scrollIntoView on the resume episode pulled the document to the list bottom.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VirtualEpisodeList } from "@/components/VirtualEpisodeList";

const VIEWPORT_W = 390;
const VIEWPORT_H = 844;

describe("VirtualEpisodeList document scroll", () => {
  let container: HTMLDivElement;
  let root: Root;
  let scrollIntoViewSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.resizeTo(VIEWPORT_W, VIEWPORT_H);
    window.scrollTo(0, 0);
    scrollIntoViewSpy = vi.spyOn(Element.prototype, "scrollIntoView");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    scrollIntoViewSpy.mockRestore();
    act(() => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
    window.scrollTo(0, 0);
  });

  async function renderResumeEpisodeScroll() {
    const hero = document.createElement("div");
    hero.setAttribute("data-testid", "series-hero");
    hero.style.height = "520px";
    document.body.insertBefore(hero, container);

    const description = document.createElement("p");
    description.setAttribute("data-testid", "series-description");
    description.textContent = "Show synopsis stays visible near the top.";
    document.body.insertBefore(description, container);

    const items = Array.from({ length: 12 }, (_, i) => ({
      id: `ep-${i + 1}`,
      label: `Episode ${i + 1}`,
    }));

    await act(async () => {
      root.render(
        <VirtualEpisodeList
          items={items}
          itemKey={(item) => item.id}
          scrollToIndex={items.length - 1}
          renderItem={(item) => (
            <div className="card p-3" style={{ minHeight: 96 }}>
              {item.label}
            </div>
          )}
        />
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    return description;
  }

  it("does not scrollIntoView when opening a season on a 390×844 viewport", async () => {
    await renderResumeEpisodeScroll();
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
    expect(window.scrollY).toBe(0);
  });

  it("keeps the description in the viewport after the list settles", async () => {
    const description = await renderResumeEpisodeScroll();
    const descRect = description.getBoundingClientRect();
    expect(descRect.top).toBeGreaterThanOrEqual(0);
    expect(descRect.top).toBeLessThan(VIEWPORT_H);
  });

  it("uses scrollIntoView only when scrollFocusIntoView is enabled (TV)", async () => {
    const items = Array.from({ length: 8 }, (_, i) => ({
      id: `ep-${i + 1}`,
      label: `Episode ${i + 1}`,
    }));
    await act(async () => {
      root.render(
        <VirtualEpisodeList
          items={items}
          itemKey={(item) => item.id}
          scrollToIndex={items.length - 1}
          scrollFocusIntoView
          renderItem={(item) => (
            <div className="card p-3" style={{ minHeight: 96 }}>
              {item.label}
            </div>
          )}
        />
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(scrollIntoViewSpy).toHaveBeenCalled();
    expect(window.scrollY).toBe(0);
  });
});