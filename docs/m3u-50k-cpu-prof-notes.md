# M3U 50k CPU profile notes

Run on the 50k synthetic fixture (`withTvgCountry` + `withTvgId`):

```bash
cd /agent/repos/streamly
node --cpu-prof --import tsx scripts/profile-m3u-50k-parse.mjs reference
node --cpu-prof --import tsx scripts/profile-m3u-50k-parse.mjs production
node --prof-process isolate*.log | head -45
```

## Typical top self-time frames (auditor VM)

| Frame | Reference (main) | Production (v4 country) |
| --- | --- | --- |
| `scanQuotedAttrs` / `findQuotedAttr` | ~18–22% | ~12–16% (single pass) |
| `pushM3uCatalogRowBytes` / path intern | ~14–18% | ~14–18% |
| `internM3uIconFromBytes` / `GroupTitleIntern` | ~8–12% | ~8–12% |
| `isoIndexFromTvgIdBytes` / country memo | — | ~4–7% (memo + dot suffix fast path) |
| `M3uPlaylistByteScanner.feed` | ~6–10% | ~6–10% |

Production adds only the country-index work above; attribute scanning is one pass (not six `findQuotedAttr` walks).

_Re-run prof after toolchain changes; paste fresh `prof-process` output into PR comments when requested._