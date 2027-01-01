/**
 * DOM checks for UI audit screenshots (Playwright page.evaluate).
 */

export const BILLBOARD_HERO_PAGES = new Set(["movies", "series"]);

export const SERIES_DETAIL_PAGE = "series-detail-sources";

/**
 * @param {import('playwright').Page} page
 * @param {{ pageName: string; viewportHeight: number }} ctx
 */
export async function assertUiAuditPage(page, ctx) {
  const issues = [];

  if (ctx.pageName === SERIES_DETAIL_PAGE) {
    const picker = await page.locator("[data-catalog-season-picker]").isVisible();
    const episodeRow = await page
      .locator("[data-catalog-episode-row]")
      .first()
      .isVisible();
    if (!picker) issues.push("series-detail-sources: season picker not visible");
    if (!episodeRow) issues.push("series-detail-sources: no episode row visible");
    const catalogHero = await page.locator("[data-catalog-detail-hero]").isVisible();
    if (!catalogHero) {
      issues.push("series-detail-sources: CatalogDetailHero (fullBleed) not visible");
    }
    const detailBackdrop = await page.evaluate(async () => {
      const section = document.querySelector("[data-catalog-detail-hero]");
      if (!section) return { ok: false };
      const rect = section.getBoundingClientRect();
      const img = section.querySelector("[data-catalog-detail-backdrop]");
      let backdropOk = false;
      if (img instanceof HTMLImageElement) {
        if (img.complete && img.naturalWidth > 0) backdropOk = true;
        else {
          await new Promise((resolve) => {
            const done = () => resolve(undefined);
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
            setTimeout(done, 4000);
          });
          backdropOk = img.naturalWidth > 0;
        }
      }
      if (!backdropOk) {
        const bg = getComputedStyle(section).backgroundImage;
        if (
          bg &&
          bg !== "none" &&
          (bg.includes("backdrop-hero") || bg.includes("audit-fixtures"))
        ) {
          backdropOk = true;
        }
      }
      const heightRatio = rect.height / window.innerHeight;
      return { ok: backdropOk && heightRatio >= 0.45, backdropOk, heightRatio };
    });
    if (!detailBackdrop.backdropOk) {
      issues.push("series-detail-sources: detail hero backdrop not loaded");
    }
    if (detailBackdrop.heightRatio < 0.45) {
      issues.push(
        `series-detail-sources: detail hero height ${(detailBackdrop.heightRatio * 100).toFixed(1)}% < 45% viewport`
      );
    }
    const castVisible = await page
      .locator("[data-catalog-cast-row] figure, [data-catalog-cast-row] .chip")
      .first()
      .isVisible();
    if (!castVisible) {
      issues.push("series-detail-sources: cast row has no visible cast entry");
    }
    const moreVisible = await page
      .locator("[data-catalog-more-like-this] a[href*='/app/series/tt']")
      .first()
      .isVisible();
    if (!moreVisible) {
      issues.push("series-detail-sources: More like this row has no linked item");
    }
    const unaired = await page.getByText(/Unaired future/i).count();
    if (unaired > 0) {
      issues.push("series-detail-sources: unaired episode still visible");
    }
  }

  if (BILLBOARD_HERO_PAGES.has(ctx.pageName)) {
    const hero = await page.evaluate(async () => {
      const section =
        document.querySelector("[data-catalog-billboard-hero]") ||
        document.querySelector("[data-catalog-detail-hero]");
      if (!section) {
        return { ok: false, reason: "no hero section" };
      }
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      const img = section.querySelector(
        "[data-catalog-billboard-backdrop], [data-catalog-detail-backdrop]"
      );
      let backdropOk = false;
      if (img instanceof HTMLImageElement) {
        if (img.complete && img.naturalWidth > 0) backdropOk = true;
        else {
          await new Promise((resolve) => {
            const done = () => resolve(undefined);
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
            setTimeout(done, 4000);
          });
          backdropOk = img.naturalWidth > 0;
        }
      }
      if (!backdropOk) {
        const bg = getComputedStyle(section).backgroundImage;
        if (
          bg &&
          bg !== "none" &&
          (bg.includes("backdrop-hero") ||
            bg.includes("audit-fixtures") ||
            bg.includes("/api/img?"))
        ) {
          backdropOk = true;
        }
      }
      if (!backdropOk) {
        const attr =
          section.getAttribute("data-catalog-billboard-backdrop-src") ||
          section.getAttribute("data-catalog-detail-backdrop-src");
        if (attr && attr.includes("audit-fixtures")) backdropOk = true;
      }
      const heightRatio = rect.height / vh;
      return {
        ok: backdropOk && heightRatio >= 0.549,
        backdropOk,
        heightRatio,
        heightPx: rect.height,
        vh,
      };
    });
    if (!hero.backdropOk) {
      issues.push(
        `${ctx.pageName}: hero backdrop not loaded (naturalWidth>0 or non-gradient background)`
      );
    }
    if (hero.heightRatio < 0.55) {
      issues.push(
        `${ctx.pageName}: hero height ${(hero.heightRatio * 100).toFixed(1)}% < 55% viewport (${hero.heightPx}px / ${hero.vh}px)`
      );
    }
  }

  return issues;
}