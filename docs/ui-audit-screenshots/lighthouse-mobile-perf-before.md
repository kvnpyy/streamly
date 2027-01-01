# Mobile Lighthouse baseline (main @ e40dec8, user report)

Seeded signed-in Sources UI with saved provider (production-style session).

| Route | Mobile perf (median) | Notes |
|-------|---------------------|--------|
| Home `/app` | 70–74 | LCP bound; heavy client home + player shell |
| Movies `/app/movies` | 62–70 | Movies IPTV bundle on Sources path |

Desktop Home ~96 (must not regress).

Bundle reference (production build, client JS via manifests): Home ~413 KB, Movies ~596 KB unique chunks before this PR.