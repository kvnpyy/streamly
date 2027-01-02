#!/usr/bin/env node
/**
 * Aggregate V8 .heapsnapshot self_size by node name (top retainers).
 * Usage: node scripts/analyze-heapsnapshot-top.mjs path/to/file.heapsnapshot
 */
import { readFileSync } from "node:fs";

const path = process.argv[2];
if (!path) {
  console.error("Usage: node analyze-heapsnapshot-top.mjs <file.heapsnapshot>");
  process.exit(1);
}

const raw = readFileSync(path, "utf8");
const snap = JSON.parse(raw);
const meta = snap.snapshot.meta;
const fields = meta.node_fields;
const types = meta.node_types;
const typeIdx = fields.indexOf("type");
const nameIdx = fields.indexOf("name");
const sizeIdx = fields.indexOf("self_size");
const nf = fields.length;
const nodes = snap.nodes;
const strings = snap.strings;

const typeName = (t) => {
  if (Array.isArray(types[0])) {
    return types[0][t] ?? `t${t}`;
  }
  return String(t);
};

const byKey = new Map();
for (let i = 0; i < nodes.length; i += nf) {
  const t = nodes[i + typeIdx];
  const name = strings[nodes[i + nameIdx]] ?? "";
  const size = nodes[i + sizeIdx];
  if (!size) continue;
  const key = `${typeName(t)}\t${name.slice(0, 96)}`;
  const prev = byKey.get(key) ?? 0;
  byKey.set(key, prev + size);
}

const top = [...byKey.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 30)
  .map(([k, bytes]) => ({
    key: k,
    mb: +(bytes / 1024 / 1024).toFixed(2),
  }));

const totalMb = +(
  [...byKey.values()].reduce((a, b) => a + b, 0) /
  1024 /
  1024
).toFixed(2);
console.log(JSON.stringify({ path, totalSelfSizeMb: totalMb, top }, null, 2));