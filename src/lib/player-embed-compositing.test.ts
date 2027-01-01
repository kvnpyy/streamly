import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { describe, expect, it } from "vitest";
import {
  EMBED_STAGE_DATA_ATTR,
  PLAYER_EMBED_PLAYBACK_ROOT_CLASS,
  readPlayerEmbedFlattenCss,
  TIZEN_SAMSUNG_BROWSER_UA,
  type EmbedCompositingViolation,
} from "./player-embed-compositing";

const TV_VIEWPORT = { width: 1920, height: 1080 };

function tvShellMarkup(opts: {
  flattenClass: boolean;
  shellStyle: string;
}) {
  const rootClass = opts.flattenClass ? PLAYER_EMBED_PLAYBACK_ROOT_CLASS : "";
  return `
    <div id="player-shell" class="${rootClass}"
      style="position:relative;width:1280px;height:720px;overflow:hidden;background:#000;${opts.shellStyle}">
      <div ${EMBED_STAGE_DATA_ATTR}="" style="position:absolute;inset:0">
        <iframe title="Embed playback" src="about:blank"
          style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>
      </div>
    </div>`;
}

function fixtureDocument(body: string, flattenCss: string) {
  return `<!DOCTYPE html>
<html lang="en" data-native-tv="true">
<head>
  <meta charset="utf-8" />
  <style>
    html, body { margin: 0; background: #06070b; }
    ${flattenCss}
  </style>
</head>
<body>${body}</body>
</html>`;
}

async function embedAncestorCompositingViolations(
  page: Page
): Promise<EmbedCompositingViolation[]> {
  return page.evaluate((stageAttr) => {
    const iframe = document.querySelector(
      `[${stageAttr}] iframe`
    ) as HTMLIFrameElement | null;
    if (!iframe) return [{ tag: "missing", prop: "transform", value: "no iframe" }];
    const hits: EmbedCompositingViolation[] = [];
    let node: HTMLElement | null = iframe.parentElement;
    while (node) {
      const style = window.getComputedStyle(node);
      const tag = node.tagName.toLowerCase();
      if (style.transform && style.transform !== "none") {
        hits.push({ tag, prop: "transform", value: style.transform });
      }
      if (style.filter && style.filter !== "none") {
        hits.push({ tag, prop: "filter", value: style.filter });
      }
      if (style.willChange && style.willChange !== "auto") {
        hits.push({ tag, prop: "will-change", value: style.willChange });
      }
      node = node.parentElement;
    }
    return hits;
  }, EMBED_STAGE_DATA_ATTR);
}

async function withTizenPage(run: (page: Page) => Promise<void>) {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  try {
    const context = await browser.newContext({
      userAgent: TIZEN_SAMSUNG_BROWSER_UA,
      viewport: TV_VIEWPORT,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await run(page);
    await context.close();
  } finally {
    await browser.close();
  }
}

describe("player embed compositing on Samsung Tizen TV layout", () => {
  it(
    "main-like: scaled player shell leaves compositing on embed iframe ancestors",
    async () => {
      const shell = tvShellMarkup({
        flattenClass: false,
        shellStyle:
          "transform: scale(1) translateZ(0); will-change: transform;",
      });
      await withTizenPage(async (page) => {
        await page.setContent(
          fixtureDocument(shell, ""),
          { waitUntil: "load" }
        );
        const violations = await embedAncestorCompositingViolations(page);
        expect(violations.some((v) => v.prop === "transform")).toBe(true);
      });
    },
    60_000
  );

  it(
    "fix: flatten CSS + playback root class removes compositing from embed ancestors",
    async () => {
      const flattenCss = readPlayerEmbedFlattenCss();
      expect(flattenCss).toContain(PLAYER_EMBED_PLAYBACK_ROOT_CLASS);
      const shell = tvShellMarkup({
        flattenClass: true,
        shellStyle:
          "transform: scale(0.96) translateY(20px); filter: blur(0px); will-change: transform;",
      });
      await withTizenPage(async (page) => {
        await page.setContent(fixtureDocument(shell, flattenCss), {
          waitUntil: "load",
        });
        const violations = await embedAncestorCompositingViolations(page);
        expect(violations).toEqual([]);
      });
    },
    60_000
  );

  it("Player applies the flatten class for embed VOD paths", () => {
    const player = readFileSync(
      path.join(process.cwd(), "src/components/Player.tsx"),
      "utf8"
    );
    expect(player).toContain("PLAYER_EMBED_PLAYBACK_ROOT_CLASS");
    expect(player).toMatch(/isEmbedVod\s*&&\s*PLAYER_EMBED_PLAYBACK_ROOT_CLASS/);
  });
});