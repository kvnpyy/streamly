const Module = require("module");
const path = require("path");

const stub = path.resolve(__dirname, "../src/test-utils/server-only-stub.ts");
const orig = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === "server-only") return stub;
  return orig.call(this, request, parent, isMain, options);
};