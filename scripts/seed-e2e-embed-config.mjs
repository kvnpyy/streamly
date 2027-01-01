/**
 * Seeds stream source + grants so e2e embed playback works without admin HTTP (403 when STREAMLY_ADMIN_EMAILS unset on dev).
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const dbPath = process.env.SQLITE_PATH ?? path.join(root, "data", "stream.db");

const email = (process.env.E2E_EMAIL ?? "demo-admin@streamly.test").trim().toLowerCase();
const embedScheme = process.env.EMBED_SCHEME ?? "http";
const embedBase =
  process.env.EMBED_REPRO_HTTP_BASE ??
  (embedScheme === "https" ? "https://media.local:8443" : "http://media.local:8080");
const gated = process.env.EMBED_REPRO_GATED === "1";
const moviePath = gated ? "/embed/gated/movie/{tmdbId}" : "/embed/movie/{tmdbId}";
const tvPath = gated
  ? "/embed/gated/tv/{tmdbId}/{season}/{episode}"
  : "/embed/tv/{tmdbId}/{season}/{episode}";

const SOURCE_ID = "repro-embed";
const sourcesPayload = {
  sources: [
    {
      id: SOURCE_ID,
      name: "Local embed test",
      enabled: true,
      baseUrl: "",
      protocol: "embed_player",
      embedMovieUrlTemplate: `${embedBase}${moviePath}`,
      embedTvUrlTemplate: `${embedBase}${tvPath}`,
      sortOrder: 0,
    },
  ],
};

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
if (!user?.id) {
  throw new Error(`Missing user ${email}; run ensure-e2e-stream-account first`);
}
const userId = user.id;
const now = Date.now();

const upsertSetting = db.prepare(
  `INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)
   ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
);
upsertSetting.run("admin_stream_sources", JSON.stringify(sourcesPayload), now);
upsertSetting.run(
  "admin_stream_sources_options",
  JSON.stringify({
    iptvFallbackEnabled: false,
    braveEmbedProxyEnabled: process.env.EMBED_REPRO_PROXY !== "0",
  }),
  now
);

db.prepare(
  `INSERT INTO stream_source_grants (source_id, user_id, granted_by_user_id, granted_at)
   VALUES (?, ?, ?, ?)
   ON CONFLICT(source_id, user_id) DO UPDATE SET granted_at = excluded.granted_at`
).run(SOURCE_ID, userId, userId, now);

db.prepare(
  `INSERT INTO stream_sources_user_mode (user_id, enabled, enabled_by_user_id, updated_at)
   VALUES (?, 1, ?, ?)
   ON CONFLICT(user_id) DO UPDATE SET enabled = 1, updated_at = excluded.updated_at`
).run(userId, userId, now);

console.log("[seed-e2e-embed-config] stream source + grants ready");