#!/usr/bin/env node
// (◕ᴗ◕) The kaomoji and the Cybwuji of MemoChat, for WuOS's keyboard (its suggestions bar): written
// next to a web build, so the server publishes them at https://<domain>/kaomoji.json at each deployment.
//   node scripts/kaomoji-export.mjs dist
// Read from MemoChat's own lists (kaomoji.ts, cybwuji/codes.ts, through Vite: they use its JSON and
// glob imports), never copied by hand. The same rules as MemoChat's suggestFor() / applySuggestion():
// - a word (the last one written, lower-cased, accents kept) found in a mood's « words »: its first
//   « suggested » kaomoji, the word replaced by the one taken, then a space;
// - one of the « begun.signs », alone or after a space: the « begun.kaomoji », that sign replaced.
// A Cybwuji is its « code », drawn by MemoChat only when it is the whole message.
// « version »: changes only when the content does.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";

const [dist] = process.argv.slice(2);
if (!dist) {
  console.error("usage: node scripts/kaomoji-export.mjs <build dir>");
  process.exit(1);
}

const MAX_BYTES = 2_000_000; // agreed with WuOS: the keyboard keeps a copy

const vite = await createServer({ appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false } });
let kaomoji, cybwuji;
try {
  kaomoji = await vite.ssrLoadModule("/src/features/messages/kaomoji.ts");
  cybwuji = await vite.ssrLoadModule("/src/features/messages/cybwuji/codes.ts");
} finally {
  await vite.close();
}

const content = {
  moods: kaomoji.MOODS.map((m) => ({ id: m.id, name: m.name, words: m.words, kaomoji: m.list })),
  suggested: kaomoji.SUGGESTED,
  begun: { signs: kaomoji.BEGUN_SIGNS, kaomoji: kaomoji.BEGUN },
  cybwuji: cybwuji.CAST.map((c) => ({
    who: c.id,
    name: c.name,
    gestures: cybwuji.gesturesOf(c.id).map((g) => ({ id: g, name: cybwuji.GESTURE_WORDS[g], words: [cybwuji.GESTURE_WORDS[g]], code: cybwuji.codeOf(c.id, g) })),
  })),
  notice: readFileSync("src/features/messages/kaomoji-data/NOTICE.md", "utf8"),
};

// Fail fast: WuOS must never get a broken list.
const fail = (why) => {
  console.error(`kaomoji-export : ${why}`);
  process.exit(1);
};
if (!content.moods.length || content.moods.some((m) => !m.id || !m.words.length || !m.kaomoji.length)) fail("une humeur vide");
if (!content.begun.signs.length || !content.begun.kaomoji.length) fail("pas de kaomoji commencé");
if (content.cybwuji.some((c) => c.gestures.some((g) => !cybwuji.isCybwuji(g.code)))) fail("un code Cybwuji inconnu");

const version = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 16);
const json = JSON.stringify({ format: 1, version, ...content }) + "\n";
if (Buffer.byteLength(json) > MAX_BYTES) fail(`trop gros (${Buffer.byteLength(json)} octets)`);
writeFileSync(join(dist, "kaomoji.json"), json);
console.log(`kaomoji.json ${version} : ${content.moods.length} humeurs, ${content.cybwuji.length} Cybwuji`);
