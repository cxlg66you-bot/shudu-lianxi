import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  ["index.html", "text/html; charset=utf-8"],
  ["404.html", "text/html; charset=utf-8"],
  ["_headers", "text/plain; charset=utf-8"],
  ["manifest.webmanifest", "application/manifest+json"],
  ["assets/favicon.svg", "image/svg+xml"],
  ["css/app.css", "text/css; charset=utf-8"],
  ["js/app.js", "text/javascript; charset=utf-8"],
  ["js/engine.js", "text/javascript; charset=utf-8"],
  ["css/lianxi-sync.css", "text/css; charset=utf-8"],
  ["js/lianxi-sync.js", "text/javascript; charset=utf-8"],
];

const out = files.map(([rel, contentType]) => {
  const buf = readFileSync(join(root, rel));
  return {
    path: "/" + rel.replaceAll("\\", "/"),
    hash: createHash("md5").update(buf).digest("hex"),
    contentType,
    size: buf.length,
    base64: buf.toString("base64"),
  };
});
const dest = "/tmp/shudu-deploy-files.json";
writeFileSync(dest, JSON.stringify(out));
console.log(out.map(({ path, hash, size, contentType }) => ({ path, hash, size, contentType })));
console.log("wrote", dest, "bytes", statSync(dest).size);
