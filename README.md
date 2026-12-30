# Streamly — Self-Hosted IPTV Player

> A fast, modern web IPTV player for your own Xtream Codes subscription.
> Self-host it on a VPS, a home server, or just run it locally on your Mac/PC.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![Tailwind](https://img.shields.io/badge/Tailwind-v4-38BDF8?logo=tailwindcss)
![License](https://img.shields.io/badge/license-MIT-green)

---

## What is this?

Streamly is a full-featured IPTV front-end that works with any **Xtream Codes**-compatible IPTV provider. You bring your own subscription; Streamly is the player.

It lives in a browser tab but feels closer to a streaming app — Netflix-style shelves, a
custom HLS player, TV remote navigation, EPG guide, parental controls, and more.

**No ads. No tracking by default. Fully open source.**

**Live demo:** [iptvwebplayer.org](https://iptvwebplayer.org) · **Community:** [Discord](https://discord.gg/QGFKJt9t7A) · [Feedback & Ideas](https://github.com/kvnpyy/streamly/discussions/7) · [Changelog](https://iptvwebplayer.org/changelog)

---

## Featured guides

Practical write-ups on the live site — not just README bullets:

| Guide | Summary |
|-------|---------|
| [Best IPTV Web Player for Xtream Codes in 2026](https://iptvwebplayer.org/blog/best-iptv-web-player-xtream-codes-2026) | What “best” means for browser Xtream players — and where Streamly fits. |
| [How to Use an IPTV Web Player (No App Needed)](https://iptvwebplayer.org/blog/how-to-use-iptv-web-player) | Browser login with Xtream or M3U — no APK, no app store. |
| [Como usar o Streamly com Xtream Codes ou M3U](https://iptvwebplayer.org/blog/como-usar-streamly-xtream-m3u) | Guia rápido em português (Brasil): login no navegador, Xtream vs M3U, filmes e canais. |
| [How I Built a Full IPTV Frontend with Next.js 16 + Docker in One Weekend](https://iptvwebplayer.org/blog/nextjs-iptv-weekend-build) | Honest build log — proxy-first playback, Xtream client, HLS player, SQLite, Docker. |
| [Running Streamly on a $5 VPS (Real Numbers + Tips)](https://iptvwebplayer.org/blog/streamly-five-dollar-vps) | Monthly costs, RAM/bandwidth reality, deploy timings, when cheap hosting works. |
| [How to Self-Host Streamly: Docker Setup](https://iptvwebplayer.org/blog/how-to-self-host-streamly) | Step-by-step Compose, secrets, volumes, HTTPS, and backups. |
| [Xtream Codes vs M3U in 2026](https://iptvwebplayer.org/blog/xtream-codes-vs-m3u) | Which format to use day-to-day and why both stay in Streamly. |

**[All guides →](https://iptvwebplayer.org/blog)** · **[What's new (changelog) →](https://iptvwebplayer.org/changelog)**

---

## What's new

**Latest release: [v0.3.0](https://iptvwebplayer.org/changelog)** (June 2026)

- **Smart TV setup** at [/tv](https://iptvwebplayer.org/tv) — QR + PIN pairing
- **GitHub Discussions** — [Feedback & Ideas](https://github.com/kvnpyy/streamly/discussions/7)
- **CHANGELOG.md** + live [/changelog](https://iptvwebplayer.org/changelog) page

See the full **[changelog](./CHANGELOG.md)** or **[iptvwebplayer.org/changelog](https://iptvwebplayer.org/changelog)** for earlier releases.

---

## Features

| | |
|---|---|
| 📺 **Live TV** | Channels grouped by category, EPG guide, region filter |
| 🎬 **Movies** | Poster grid, ratings, plot, cast, sortable & searchable |
| 🍿 **Series** | Full seasons & episodes with artwork and auto-resume |
| 🔍 **Global search** | Channels, movies, and series — `⌘K` to open |
| ❤️ **Favorites & Continue Watching** | Persisted locally per account |
| 📡 **Three-tier EPG** | Provider → provider full-schedule → iptv-org public XMLTV fallback |
| 🎥 **Custom HLS player** | Quality selector, PiP, fullscreen, keyboard & TV remote shortcuts |
| 📱 **Responsive** | iPhone/iPad, desktop, and Samsung/LG TV browsers |
| 🛰️ **Built-in proxy** | Solves CORS, mixed-content, and HLS manifest rewriting |
| 🛡️ **Parental controls** | Hide adult categories with optional PIN |
| 🎨 **Dark, modern UI** | 2026 glassmorphism, soft gradients, skeleton loaders |

---

## Screenshots

**Home — Continue Watching shelf + library stats**
![Home](public/screenshots/home.png)

**Live TV — Netflix-style category shelves with EPG "now playing" data**
![Live TV](public/screenshots/live.png)

**Movies — discovery shelves (Continue Watching, Top Rated) + poster grid**
![Movies](public/screenshots/movies.jpeg)

**Series — Top Rated and Newly Added shelves**
![Series](public/screenshots/series.png)

**Series detail — poster, plot, cast, and episode list**
![Series detail](public/screenshots/series-detail.png)

**Settings — TV pairing via PIN (sign in once on desktop, link the TV with a 6-digit code)**
![TV Pairing](public/screenshots/settings.png)

---

## Self-hosting — quick start

### Option A: run locally (Mac / Linux / Windows WSL)

```bash
git clone https://github.com/kvnpyy/streamly.git
cd streamly
npm install
cp .env.example .env        # fill in AUTH_SECRET and STREAM_SESSION_SECRET at minimum
npm run dev                 # http://localhost:3000
```

Open `http://localhost:3000`, enter your Xtream Codes credentials, and start watching.

### Option B: production build (VPS / home server)

```bash
npm install
cp .env.example .env        # edit .env — see Environment section below
npm run build
npm start                   # or: pm2 start npm -- start
```

Then put Nginx or Cloudflare in front for HTTPS.

A ready-made **systemd service** is in `scripts/systemd/stream.service`.  
A scripted Ubuntu bootstrap (installs Node, sets up the service, etc.) is in
`scripts/vps-bootstrap.sh`.

### Option C: Docker / Docker Compose

A `Dockerfile` and `docker-compose.yml` are included. On first request the app
creates `stream.db` under the data volume **and** applies the core SQLite schema
(including the `users` table) — no separate `db:push` step is required for a
fresh install.

```bash
# 1. Copy and fill in required env vars
cp .env.example .env

# 2. Build and start
docker compose up -d

# App is now at http://localhost:3000
```

Or build the image manually:

```bash
docker build -t streamly .
docker run -d -p 3000:3000 \
  -v streamly_data:/app/data \
  -e AUTH_SECRET=your_secret \
  -e STREAM_SESSION_SECRET=your_secret \
  streamly
```

---

## Environment variables

Copy `.env.example` and fill in at minimum:

| Variable | Required | Description |
|---|---|---|
| `AUTH_SECRET` | ✅ | NextAuth session signing key (`openssl rand -base64 32`) |
| `STREAM_SESSION_SECRET` | ✅ | Encrypts HttpOnly IPTV session cookies (32+ chars) |
| `DATABASE_URL` | — | SQLite path (default: `file:./data/stream.db`) |
| `RESEND_API_KEY` | production | Email for sign-up verification & password reset |
| `EMAIL_FROM` | production | Sender address Resend accepts |
| `TMDB_API_TOKEN` | optional | [TMDB](https://www.themoviedb.org/settings/api) free read token — artwork on channel cards + **Trending this week** discovery shelves |
| `BALLDONTLIE_API_KEY` | optional | [BALLDONTLIE](https://www.balldontlie.io/) free MMA events API — **Fight night & events** live shelf (5 req/min on free tier) |
| `NEXT_PUBLIC_DISCOVERY_SHELVES` | optional | Set to `0` to disable discovery shelves (enabled by default) |
| `DISCOVERY_CRON_SECRET` | optional | Protects `POST /api/discovery/sync-tmdb` and `sync-sports` when set |
| `NEXT_PUBLIC_DISCOVERY_REGION` | optional | Region code for **Trending in …** home shelf (default `US`) |
| `NEXT_PUBLIC_GA_ID` | optional | GA4 measurement ID — only loads on allowed hostnames; leave unset on forks/self-host |
| `NEXT_PUBLIC_GA_ALLOWED_HOSTS` | optional | Comma-separated hostnames allowed to send GA (default: `iptvwebplayer.org,www.iptvwebplayer.org`) |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | optional | Legacy alias for `NEXT_PUBLIC_GA_ID` |
| `STREAM_VOD_TRANSCODE` + `NEXT_PUBLIC_VOD_TRANSCODE` | optional | Server-side MKV → HLS via **ffmpeg** (see below) |

See `.env.example` for the full list with comments.

### MKV / HEVC movies & series (optional)

Many Xtream panels serve **MKV** with codecs browsers cannot play. When both
`STREAM_VOD_TRANSCODE=1` and `NEXT_PUBLIC_VOD_TRANSCODE=1` are set and **ffmpeg**
is on the server (`apt install ffmpeg`), `/api/stream` can remux/transcode VOD to
HLS on demand. TV browsers start the boost automatically for MKV-like containers;
desktop/mobile try native playback first, then fall back on decode errors or long stalls.

---

## Architecture

```
src/
  app/
    api/
      xtream/        Xtream Codes JSON proxy
      stream/        HLS + VOD media proxy (manifest rewriting + optional MKV transcode)
      img/           Poster/logo proxy with caching
      external-epg/  Public XMLTV fallback (epg.pw / iptv-org)
      artwork/       TMDB artwork proxy (server-side cached)
    app/             Authenticated shell
      live/          Live TV (Netflix-style shelves + list + EPG guide)
      movies/        Movies grid + detail
      series/        Series grid + seasons/episodes detail
      favorites/     Saved items
      search/        Global search
      settings/      Account + data management
    login/           Login / register
  components/
    Player.tsx       Custom HLS-aware video player overlay
    TvLiveBrowse     TV browser shelf layout with spatial D-pad navigation
    WebLiveBrowse    Web/mobile shelf layout
    MediaCard        Poster card with initials fallback
    LiveChannelTile  Live channel row with EPG
    TvCategoryView   Full-screen "See all" overlay for TV
  lib/
    xtream.ts        Typed Xtream Codes API client
    hooks.ts         useChannelEPG — three-tier EPG chain
    channel-meta.ts  Heuristic channel name → country/network/flag parser
    external-epg.ts  Server-side iptv-org XMLTV download + fuzzy matcher
    epg-local-cache  localStorage-backed EPG cache (30 min TTL)
  store/
    auth.ts          Credentials + account (Zustand, persisted)
    preferences.ts   Favorites, recents, parental lock (Zustand, persisted)
    player.ts        Player overlay state
```

**Stack:** Next.js 16 · React 19 · Tailwind CSS v4 · HLS.js · Zustand · TanStack Query · Drizzle ORM · SQLite · Framer Motion

---

## EPG (Electronic Program Guide)

Live channels get "now playing" data from a three-tier fallback chain:

1. **Provider short EPG** — `get_short_epg` from your Xtream panel
2. **Provider full schedule** — `get_simple_data_table` (catches panels that omit `epg_channel_id`)
3. **Public XMLTV fallback** — [epg.pw](https://epg.pw/) (iptv-org data) when the provider has no data and the channel name implies a country code

Results are cached in localStorage for 30 minutes so subsequent page opens are instant.

---

## Keyboard shortcuts

| Action | Key |
|---|---|
| Open search | `⌘K` / `Ctrl+K` |
| Play / pause | `Space` or `K` |
| Seek ±10 s | `←` `→` |
| Flip channel (Live TV) | `↑` `↓` |
| Mute | `M` |
| Fullscreen | `F` |
| Picture-in-picture | `P` |
| Close player | `Esc` / Back button |

---

## TV browser support

Streamly has a dedicated TV layout (detected automatically) optimised for:
- Samsung Internet (Tizen)
- LG webOS browser
- Amazon Fire TV Silk browser

Features: spatial D-pad navigation, large touch targets, hardware Back button exits fullscreen/player, region-filtered shelves.

---

## Contributing

PRs and issues welcome. Run `npm run dev` to get started. Please run
`npm run predeploy` (lint + build) before opening a PR.

- **Ideas & feedback** → [GitHub Discussions — Feedback & Ideas](https://github.com/kvnpyy/streamly/discussions/7) (no issue required)
- **Bugs** → [GitHub Issues](https://github.com/kvnpyy/streamly/issues)
- **Chat** → [Discord](https://discord.gg/QGFKJt9t7A)

---

## License

MIT — see [LICENSE](./LICENSE).

---

## Disclaimer

Streamly is a player. It does not provide, host, or distribute any IPTV content.
You are responsible for using it only with content you have the right to access.
