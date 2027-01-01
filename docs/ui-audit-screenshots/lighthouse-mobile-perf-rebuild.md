# PR #59 clean rebuild (base `origin/main` @ 37a38d3)

Mobile Lighthouse (`ROUND2_PERF_FAKE_INITIAL=1`, `P0_TEST_BASE_URL=http://127.0.0.1:3025`, 3-run medians, realistic hero `/audit-fixtures/hero-w1280.jpg` ~445 KB).

| Route | Before (median) | After (median) | LCP after |
|-------|-----------------|--------------|-----------|
| Home | **88** (failed audit @ `39c0d3d`); **70–74** (main report @ e40dec8) | **96** | **2.71s** |
| Movies | **62–70** (main report) | **99** | **2.11s** |

Route JS (unique client chunks, post-build @ `3c2e288`): `/app/page` **409 277** B (budget 410 000; main **514 736**), `/app/movies/page` **522 061** B (budget 525 000; main **624 166**).

Key LCP fix: keep `CatalogBillboardHero` on the lazy dashboard chunk; do not static-import `HomePageLight` (and the full dashboard) into `HomePageClient` on mobile. TV still uses dynamic `HomePageLight` with sync `SourcesHomeDashboard` when `sourcesHomeFromServer`.

`useEffect(` count: **227** (matches main). `Player.tsx`: no diff vs main.