/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { pickTvLivingRoomAutofocusTarget } from "@/lib/tv-living-room-autofocus";

describe("pickTvLivingRoomAutofocusTarget", () => {
  it("skips chrome bar tiles and picks the first content card", () => {
    document.body.innerHTML = `
      <div id="root">
        <header data-tv-chrome-bar>
          <a href="/app/live" data-tv-card-root>Live TV</a>
        </header>
        <div>
          <button type="button" data-tv-card-root>Play</button>
        </div>
      </div>
    `;
    const root = document.getElementById("root")!;
    const target = pickTvLivingRoomAutofocusTarget(root);
    expect(target?.textContent).toBe("Play");
  });
});