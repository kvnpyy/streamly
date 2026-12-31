# UI audit screenshots

| Folder | Contents |
|--------|----------|
| `after/` | Captured on this branch (`cursor/netflix-vod-uiux-80ac`) with mocked IPTV + catalog APIs. |
| `before/` | Capture from `main` with the same script (baseline UI without billboard heroes). |

```bash
npm run dev
node scripts/ui-audit-screenshots.mjs --phase after   # on feature branch
# optional baseline:
git worktree add ../streamly-main main && cd ../streamly-main
npm ci && npm run dev -- -p 3001
cd - && P0_TEST_BASE_URL=http://127.0.0.1:3001 node scripts/ui-audit-screenshots.mjs --phase before
```