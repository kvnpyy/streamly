# Streamly UI audit — January 2027

Audit target: Netflix-level polish for **Movies**, **TV Shows** (IPTV VOD + Sources catalog), and **Live TV** on desktop (1440×900), mobile (390×844), and TV browsers (1920×1080, 10-foot UI).

Screenshots: `docs/ui-audit-screenshots/before/` (pre-change baseline from `main`) and `docs/ui-audit-screenshots/after/` (this PR). Capture with:

```bash
npm run dev
# another terminal:
node scripts/ui-audit-screenshots.mjs --phase before   # on main
node scripts/ui-audit-screenshots.mjs --phase after  # on this branch
```

## Movies & TV Shows (before)

| Area | Issue |
|------|--------|
| Hero | No top billboard; pages opened with a small text header only. |
| Shelves | Horizontal rows existed but card widths jumped between breakpoints; weak focus affordance on TV. |
| Detail | Sources mode used a flat poster + text grid; IPTV detail backdrop was faint (25% opacity) and poster-led. |
| Loading | Full-grid skeleton without hero placeholder → noticeable layout shift when shelves appeared. |
| Metadata | Cinemeta led enrichment; TMDB only filled gaps when token was set. |
| Mobile | Genre bar + header stack consumed vertical space before content; touch targets on card actions were 32px. |
| TV | Hover-only “More info” on play cards; no rotating featured title. |

## Movies & TV Shows (after)

- **Catalog billboard** — full-width hero with backdrop gradient, rating, genres, synopsis (via `/api/catalog/metadata`), Play + More info; rotates featured titles from shelves (`useSyncExternalStore`, no `useEffect`).
- **Sources browse** — same hero on `/app/movies` and `/app/series` when shelves load.
- **Shelves** — consistent `2:3` poster width (`clamp`), snap scrolling, focus/hover scale on cards, 44px favourite/info controls on mobile.
- **Detail** — `CatalogDetailHero` full-bleed backdrop for Sources titles; IPTV retains enriched metadata with stronger hierarchy.
- **TMDB primary** — production already has `TMDB_API_TOKEN`; `/api/catalog/metadata` resolves TMDB and Cinemeta in parallel, then merges with TMDB art/copy/backdrops first (`mergeMetadataTmdbPrimary`). Without a token, resolution stays Cinemeta-only.

Lighthouse was not run in CI for this PR (screenshots use mocked IPTV). Run it locally against a seeded session if you need performance score and CLS.

## Live TV (before)

| Area | Issue |
|------|--------|
| Browse | Text-only header; no featured channel/moment at top of grid browse. |
| Categories | Desktop sidebar vs mobile modal OK but no visual anchor when “All channels” selected. |
| Guide / EPG | Rows virtualized (`@tanstack/react-virtual`) — good — but focus rings easy to miss on channel cells. |
| Now & next | Present on tiles; programme art optional via TMDB search per tile. |
| Favourites | Heart hidden until hover on desktop — poor for touch and TV. |
| Channel zap | Player already maps Arrow Up/Down and Channel ± to flip playlist; not obvious in browse UI. |
| Mini / preview | Full-screen player only; Picture-in-Picture in player chrome, no inline browse preview. |
| Mobile | Dense channel list; category rail below header. |

## Live TV (after)

- **Live spotlight hero** — featured recent (or first) channel with TMDB programme backdrop when available, Watch live + Favourite (44px).
- **Channel tiles** — visible focus ring; favourite/play controls use 44px targets and stay visible on touch / `focus-within`.
- **EPG** — unchanged virtualization (no pipeline changes); audit confirms overscan=2 and per-row EPG still lazy via `useInView`.
- **Channel switching** — flip playlist retained; **browse page** now handles channel up/down while live playback is open (`useLiveBrowseChannelZap`).
- **Shelf batch safety** — `shelfBatchToMeta` guards missing `preview` arrays (fixes desktop live browse crash in audit mocks).

### Remaining gaps (follow-up)

- Inline mini-player on browse while fullscreen player is open (PiP API exists on player only).
- EPG horizontal time-axis virtualization for 24h+ grids on very wide guides.

## Test coverage added

- `src/lib/catalog-billboard.test.ts`
- `src/lib/live-catalog-shelf-batch.test.ts`
- `src/lib/vod-metadata/tmdb-enrich.test.ts` (`mergeMetadataTmdbPrimary`)
- `src/lib/vod-metadata/resolve-server.test.ts`
- `src/components/catalog/CatalogBillboardHero.test.tsx`
- `src/components/catalog/CatalogSeasonPicker.test.tsx`
- `scripts/ui-audit-tv-navigation.mjs` (`npm run test:ui-audit-tv`)