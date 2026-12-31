/**
 * Ensures the default e2e Streamly account exists and can sign in (verified email).
 */
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const dbPath = process.env.SQLITE_PATH ?? path.join(root, "data", "stream.db");

const email = (process.env.E2E_EMAIL ?? "demo-admin@streamly.test").trim().toLowerCase();
const password = process.env.E2E_PASSWORD ?? "TestPass123!";

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
const now = Date.now();
const hash = bcrypt.hashSync(password, 12);
const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
if (existing) {
  db.prepare(
    "UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE email = ?"
  ).run(hash, now, email);
} else {
  db.prepare(
    `INSERT INTO users (id, email, password_hash, email_verified_at, marketing_opt_in, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`
  ).run(randomUUID(), email, hash, now, now);
}
console.log(`[ensure-e2e-stream-account] ready: ${email}`);