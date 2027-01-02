import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const stubUrl = pathToFileURL(
  path.join(root, "src/test-utils/server-only-stub.ts")
).href;

register("./server-only-stub-hook.mjs", import.meta.url, { data: { stubUrl } });