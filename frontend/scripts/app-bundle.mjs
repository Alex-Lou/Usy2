#!/usr/bin/env node
// MemoChat's live updates (see src/lib/appUpdate.ts). Stamps a web build with its version, the
// hash of its index.html (which names every other file) and of boot.js (the one it names unhashed),
// and can zip it for the server:
//   node scripts/app-bundle.mjs dist          → dist/app-version.json (the copy inside the APK)
//   node scripts/app-bundle.mjs dist-app out  → the same, plus out/<version>.zip and out/bundle.json
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [dist, out] = process.argv.slice(2);
if (!dist) {
  console.error("usage: node scripts/app-bundle.mjs <build dir> [output dir]");
  process.exit(1);
}

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const version = sha256(Buffer.concat([readFileSync(join(dist, "index.html")), readFileSync(join(dist, "boot.js"))])).slice(0, 16);
writeFileSync(join(dist, "app-version.json"), JSON.stringify({ version }) + "\n");

if (out) {
  mkdirSync(out, { recursive: true });
  const zip = resolve(out, `${version}.zip`);
  // Only what the app runs: the page and its files (not the website's icons, manifest or service worker).
  execFileSync("zip", ["-qr", zip, "index.html", "boot.js", "app-version.json", "assets"], { cwd: dist });
  const bundle = { version, url: `/app/${version}.zip`, checksum: sha256(readFileSync(zip)) };
  writeFileSync(join(out, "bundle.json"), JSON.stringify(bundle) + "\n");
}
console.log(`MemoChat bundle ${version}`);
