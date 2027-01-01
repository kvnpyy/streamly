import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  EMBED_STAGE_DATA_ATTR,
  PLAYER_EMBED_PLAYBACK_ROOT_CLASS,
} from "./player-embed-compositing";

const root = process.cwd();
const globalsCss = readFileSync(
  path.join(root, "src/app/globals.css"),
  "utf8"
);
const playerTsx = readFileSync(
  path.join(root, "src/components/Player.tsx"),
  "utf8"
);
const embedSurface = readFileSync(
  path.join(root, "src/components/player/PlayerEmbedSurface.tsx"),
  "utf8"
);

describe("embed player compositing shift-left (Tizen / TV)", () => {
  it("documents flattening rules for the embed playback subtree", () => {
    expect(globalsCss).toContain(`.${PLAYER_EMBED_PLAYBACK_ROOT_CLASS}`);
    expect(globalsCss).toContain(`[${EMBED_STAGE_DATA_ATTR}] iframe`);
    expect(globalsCss).toMatch(
      new RegExp(
        `\\.${PLAYER_EMBED_PLAYBACK_ROOT_CLASS}[\\s\\S]*transform:\\s*none\\s*!important`
      )
    );
    expect(globalsCss).toMatch(
      new RegExp(
        `\\.${PLAYER_EMBED_PLAYBACK_ROOT_CLASS}[\\s\\S]*filter:\\s*none\\s*!important`
      )
    );
  });

  it("applies the flattening class and avoids scale motion on embed VOD", () => {
    expect(playerTsx).toContain("PLAYER_EMBED_PLAYBACK_ROOT_CLASS");
    expect(playerTsx).toContain("appleMobileWebKit || isEmbedVod");
    expect(playerTsx).toContain("instantPlayerTransition || isEmbedVod");
  });

  it("supports embed fullscreen without a hidden <video> element", () => {
    expect(playerTsx).toContain("[data-embed-stage] iframe");
    expect(playerTsx).toMatch(/embedFrame[\s\S]*requestDomFullscreen/);
  });

  it("eager-loads the iframe and mounts immediately on native TV UAs", () => {
    expect(embedSurface).toContain('loading="eager"');
    expect(embedSurface).toContain("useNativeTvUa");
    expect(embedSurface).toMatch(/nativeTv[\s\S]*setInView\(true\)/);
  });

  it("does not backdrop-blur the embed stall overlay", () => {
    expect(embedSurface).not.toContain("backdrop-blur");
  });
});