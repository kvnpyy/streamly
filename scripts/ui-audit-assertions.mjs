/**
 * DOM checks for UI audit screenshots (Playwright page.evaluate).
 */

export const BILLBOARD_HERO_PAGES = new Set(["movies", "series"]);

export const SERIES_DETAIL_PAGE = "series-detail-sources";
export const MOVIE_DETAIL_SOURCES_PAGE = "movie-detail-sources";

/** Stable assertion labels (match failure messages / checklist). */
export const UI_AUDIT_ASSERTIONS = {
  BILLBOARD_BACKDROP_LOADED: "hero backdrop not loaded",
  BILLBOARD_MIN_HEIGHT_55VH: "hero height",
  SERIES_SEASON_PICKER: "series-detail-sources: season picker not visible",
  SERIES_EPISODE_ROW: "series-detail-sources: no episode row visible",
  SERIES_DETAIL_HERO: "series-detail-sources: CatalogDetailHero",
  MOVIE_CAST_ROW: "movie-detail-sources: cast row has no visible cast entry",
  MOVIE_MORE_LIKE_THIS: "movie-detail-sources: More like this row has no linked item",
  SERIES_CAST_ROW: "series-detail-sources: cast row has no visible cast entry",
  SERIES_MORE_LIKE_THIS: "series-detail-sources: More like this row has no linked item",
  CONSOLE_ERROR: "console",
  PAGE_ERROR: "pageerror",
  NO_DEV_OVERLAY: "next-dev-overlay",
};

async function assertCatalogDetailRich(page, pageName, kind) {
  const issues = [];
  const castCount = await page
    .locator("[data-catalog-cast-row] figure, [data-catalog-cast-row] .chip")
    .count();
  if (castCount < 1) {
    issues.push(`${pageName}: cast row has no visible cast entry`);
  }
  const href = kind === "movie" ? "/app/movies/tt" : "/app/series/tt";
  const moreCount = await page
    .locator(`[data-catalog-more-like-this] a[href*='${href}']`)
    .count();
  if (moreCount < 1) {
    issues.push(`${pageName}: More like this row has no linked item`);
  }
  await assertNoDevOverlay(page, issues, pageName);
  return issues;
}

async function assertNoDevOverlay(page, issues, label) {
  const overlay = await page.getByText(/Issues$/).count();
  const nextPortal = await page.locator("[data-nextjs-dialog]").count();
  if (overlay > 0 || nextPortal > 0) {
    issues.push(`${label}: ${UI_AUDIT_ASSERTIONS.NO_DEV_OVERLAY} detected`);
  }
}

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
    const castCount = await page
      .locator("[data-catalog-cast-row] figure, [data-catalog-cast-row] .chip")
      .count();
    if (castCount < 1) {
      issues.push("series-detail-sources: cast row has no visible cast entry");
    }
    const moreCount = await page
      .locator("[data-catalog-more-like-this] a[href*='/app/series/tt']")
      .count();
    if (moreCount < 1) {
      issues.push("series-detail-sources: More like this row has no linked item");
    }
    const unaired = await page.getByText(/Unaired future/i).count();
    if (unaired > 0) {
      issues.push("series-detail-sources: unaired episode still visible");
    }
    await assertNoDevOverlay(page, issues, ctx.pageName);
  }

  if (ctx.pageName === MOVIE_DETAIL_SOURCES_PAGE) {
    issues.push(...(await assertCatalogDetailRich(page, ctx.pageName, "movie")));
    const catalogHero = await page.locator("[data-catalog-detail-hero]").isVisible();
    if (!catalogHero) {
      issues.push("movie-detail-sources: CatalogDetailHero (fullBleed) not visible");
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
    await assertNoDevOverlay(page, issues, ctx.pageName);
  }

  if (
    !BILLBOARD_HERO_PAGES.has(ctx.pageName) &&
    ctx.pageName !== SERIES_DETAIL_PAGE &&
    ctx.pageName !== MOVIE_DETAIL_SOURCES_PAGE
  ) {
    await assertNoDevOverlay(page, issues, ctx.pageName);
  }

  return issues;
}