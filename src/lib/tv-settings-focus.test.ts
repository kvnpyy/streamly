/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import {
  pickTvSettingsMenuAutofocusTarget,
  pickTvSettingsSubviewAutofocusTarget,
} from "@/lib/tv-settings-focus";

function mkBtn(attrs: Record<string, string>) {
  const el = document.createElement("button");
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

describe("tv settings focus targets", () => {
  it("prefers a non-back control but falls back to the back button", () => {
    const root = document.createElement("div");
    root.append(
      mkBtn({ "data-tv-card-root": "true", "data-tv-settings-back": "true" }),
      mkBtn({ "data-tv-card-root": "true" })
    );
    const first = pickTvSettingsSubviewAutofocusTarget(root);
    expect(first).toBe(root.children[1]);
  });

  it("focuses the back control when it is the only focusable card", () => {
    const root = document.createElement("div");
    root.append(
      mkBtn({ "data-tv-card-root": "true", "data-tv-settings-back": "true" })
    );
    expect(pickTvSettingsSubviewAutofocusTarget(root)).toBe(root.children[0]);
  });

  it("restores a specific menu tile when requested", () => {
    const root = document.createElement("div");
    root.append(
      mkBtn({
        "data-tv-card-root": "true",
        "data-tv-settings-menu-item": "playlists",
      }),
      mkBtn({
        "data-tv-card-root": "true",
        "data-tv-settings-menu-item": "parental",
      })
    );
    const parental = pickTvSettingsMenuAutofocusTarget(root, "parental");
    expect(parental).toBe(root.children[1]);
  });
});