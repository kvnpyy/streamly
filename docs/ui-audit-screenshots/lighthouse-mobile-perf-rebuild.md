# PR #59 audit fixes (realistic hero harness)

Signed-in session cookie (`applyRound2SessionCookie`), `ROUND2_PERF_FAKE_INITIAL=1`, hero `/audit-fixtures/hero-w1280.jpg` (~445 KB), `P0_TEST_BASE_URL` production build, 3-run medians.

## Lighthouse before/after (audit box vs this branch)

| Route | Metric | Main (audit) | PR (after fix) |
|-------|--------|--------------|----------------|
| Home mobile | Perf | 73 | **96** |
| Home mobile | LCP | 5.10s | **2.71s** |
| Home mobile | CLS | 0.016 | **0** |
| Movies mobile | Perf | 75 | **97** |
| Movies mobile | LCP | 5.48s | **2.56s** |
| Home desktop | Perf | 86 | **100** |
| Home desktop | LCP | 1.12s | **0.65s** |
| Movies desktop | Perf | 96 | **100** |
| Movies desktop | LCP | 1.06s (approx) | **0.69s** |

Reference failed PR head `3c2e288`: perf **76** / LCP **6.46s** home mobile (library flash + lazy shell).

## First paint (60ms after navigation)

`scripts/home-sources-first-paint-dom.mjs` — mobile 390 + desktop 1440: no `Your library`; spinner or Sources shelves/server preview only.

```
home-sources-first-paint mobile-390 OK { shellSpinner: 1 }
home-sources-first-paint desktop-1440 OK { shellSpinner: 1 }
```

Route JS (budgets unchanged): `/app/page` ~422 626 B (cap 424 000), `/app/movies/page` ~537 165 B (cap 538 000).