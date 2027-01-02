# Signed-in Lighthouse (audit harness)

Harness: `scripts/lighthouse-signed-in.mjs` — Streamly account sign-in, reused browser context, `ROUND2_PERF_FAKE_INITIAL=1`, hero `/audit-fixtures/hero-poster-1280x1920.jpg`, `disableStorageReset: true` (same as a persistent signed-in session), 3-run medians. Production build + `next start` with `STREAMLY_ADMIN_EMAILS=demo-admin@streamly.test`.

Compare baseline: `main` at `d70817b` with the same round2 fixture hook + mock session cookie (Main keeps its home client; PR ships IPTV blank-gap + SSR hero fixes).

## Medians (performance score / LCP / CLS)

| Route | Preset | main `d70817b` | PR (this branch) |
| --- | --- | --- | --- |
| Home | Mobile | 98 / 1.36s / 0.090 | 98 / 1.51s / 0.090 |
| Movies | Mobile | 98 / 1.50s / 0.090 | 98 / 1.51s / 0.090 |
| Home | Desktop | 100 / 0.41s / 0.023 | 100 / 0.37s / 0.023 |
| Movies | Desktop | 100 / 0.37s / 0.023 | 100 / 0.40s / 0.023 |

LCP element in Lighthouse reports often still anchors on login chrome text during navigation; wait for `[data-sources-home-server-preview]` on `/app` before each run. Mobile CLS stays ~0.09 (nav reserve + shell padding); target ≤0.05 not reached on this VM.

## First paint (30ms frames, 1.5s)

`scripts/home-sources-first-paint-dom.mjs` — sources + IPTV at 390×844 and 1440×900: passes on PR (no library flash, no powered-only blank). At `1e082ad`, IPTV used `dynamic(..., { loading: () => null })` for `HomePageLight`, which caused the powered-only gap; fixed with `HomePageLightDeferred` + `loading: () => <HomeStaticShell />`.

## Honest goal vs audit @ `1e082ad`

Cold first Lighthouse pass per URL can still be ~10s LCP on this runner; medians after signed-in reuse are **not** comparable to the auditor’s 77/64 scores without matching their exact cold-run policy. On this harness, PR **matches or beats** main on score and is within ~0.15s LCP on mobile; **90+ mobile** is reached on median runs here. CLS regression vs main (~0.02 on auditor) is **not** fully closed (0.09 both).