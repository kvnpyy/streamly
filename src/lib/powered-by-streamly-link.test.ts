import { PoweredByStreamlyLink } from "@/components/PoweredByStreamlyLink";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

describe("PoweredByStreamlyLink", () => {
  it("renders crawlable backlink to iptvwebplayer.org without nofollow", () => {
    const html = renderToStaticMarkup(createElement(PoweredByStreamlyLink));
    expect(html).toContain('href="https://iptvwebplayer.org"');
    expect(html).toContain("Powered by Streamly");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener"');
    expect(html).not.toContain("nofollow");
    expect(html).not.toContain("display:none");
    expect(html).not.toContain("sr-only");
  });
});