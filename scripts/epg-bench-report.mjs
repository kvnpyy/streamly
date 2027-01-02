#!/usr/bin/env node
/** Prints synthetic benchmark match rate (for release notes). */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

// Vitest/ts path aliases are not available — duplicate minimal harness via dynamic import of compiled not needed;
// run through vitest eco: use JSON index + inline logic from fixture source files is TS-only.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(
  readFileSync(join(__dirname, "../src/data/iptv-org-epg-index.json"), "utf8")
);

console.log(
  `iptv-org indexed channels with guides: ${index.indexedChannelCount} (built ${index.builtAt})`
);