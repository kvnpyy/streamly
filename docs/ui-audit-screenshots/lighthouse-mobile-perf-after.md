# Mobile Lighthouse after (cursor/mobile-lighthouse-perf-80ac)

Mocked Sources seed + Playwright route mocks + Lighthouse 12 (`scripts/lighthouse-mobile-sources.mjs`, 3 runs, median).

| Route | Viewport | Perf | LCP | FCP | TBT | Speed Index | CLS |
|-------|----------|------|-----|-----|-----|-------------|-----|
| Home | mobile | 82 | 4.58s | ~1.1s | 54ms | ~4.6s | 0.090 |
| Movies | mobile | 80 | 4.74s | ~1.1s | 48ms | ~4.7s | 0.090 |
| Home | desktop | 99 | 0.96s | — | 0ms | — | 0.023 |
| Movies | desktop | 99 | 0.96s | — | 0ms | — | 0.023 |

Bundle budgets (unique client JS chunks): Home **406,729** B (budget 408,000). Movies **519,056** B (budget 525,000).

Top mobile offenders in this harness: **LCP** (hero after client chunk + image), main-thread work from **app shell + React Query + hero metadata** (TBT already low ~50ms). Deferred: **Sentry**, **Player overlay**, **live EPG tail**, **genre shelves**, **CatalogPrefetch / frustration monitor**.

CLS remains **≤ 0.090** on mocked mobile runs (round2-cls still gates 0.1).