// (⚗) Régression du moteur Mojilab : les vignettes des morceaux (Formes, Oreilles, Yeux) rendues à la
// suite par le moteur partagé, comme l'atelier, dans Chromium avec WebGL (logiciel, SwiftShader).
// Vérifie : 1. toutes différentes et non vides (plus de recettes que le cache de calques n'en garde) ;
// 2. contexte WebGL perdu sans que l'événement soit encore arrivé : dessinées à plat, toujours
// différentes (avant : toutes vides) ; 3. contexte rendu : à nouveau en matière.
// Lancer : cd frontend && node scripts/mojilab-engine-check.mjs (demande playwright et son Chromium).
import { build } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/features/mojilab/", import.meta.url));
const entry = `
import { StickerEngine } from "./render/engine";
import { PARTS } from "./parts";
const items = PARTS.filter((g) => ["Formes", "Oreilles", "Yeux"].includes(g.name)).flatMap((g) => g.parts.map((p) => p.make()));
const thumb = (it) => {
  const c = document.createElement("canvas");
  c.width = c.height = 112;
  StickerEngine.shared().render(c.getContext("2d"), 112, { v: 1, kind: "sticker", mat: "gummy", hue: 330, glow: false, neon: false, shadow: false, anim: "none", items: it }, 0, false);
  return c.toDataURL();
};
const ext = () => StickerEngine.shared().gl?.getExtension("WEBGL_lose_context");
window.check = {
  lit: () => ({ gl: !!StickerEngine.shared().gl, out: items.map(thumb) }),
  lost: () => { ext().loseContext(); return { out: items.map(thumb) }; },
  restore: () => window.__ext.restoreContext(),
  keep: () => { window.__ext = ext(); },
};`;
const out = await build({ stdin: { contents: entry, resolveDir: src, loader: "ts" }, bundle: true, write: false, format: "iife", logLevel: "warning" });

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright")); // require: NODE_PATH counts
} catch {
  console.error("playwright introuvable : npm i -D playwright (ou NODE_PATH vers une installation globale)");
  process.exit(2);
}
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
await page.setContent("<body></body>");
await page.addScriptTag({ content: out.outputFiles[0].text });

const blank = await page.evaluate(() => document.createElement("canvas").toDataURL.call(Object.assign(document.createElement("canvas"), { width: 112, height: 112 })));
let failed = false;
const expect = (name, urls) => {
  const ok = new Set(urls).size === urls.length && !urls.includes(blank);
  console.log(`${ok ? "ok " : "ÉCHEC"} ${name} : ${new Set(urls).size}/${urls.length} différentes${urls.includes(blank) ? ", dont des vides" : ""}`);
  failed ||= !ok;
};

const lit = await page.evaluate(() => window.check.lit());
if (!lit.gl) {
  console.error("WebGL absent dans ce Chromium : le test ne vérifierait que le dessin à plat");
  process.exit(2);
}
expect("en matière (WebGL)", lit.out);
await page.evaluate(() => window.check.keep());
expect("contexte perdu, avant son événement", (await page.evaluate(() => window.check.lost())).out);
await page.evaluate(() => window.check.restore());
await page.waitForTimeout(500);
const back = await page.evaluate(() => window.check.lit());
expect("contexte rendu", back.out);
if (!back.gl) {
  console.log("ÉCHEC contexte rendu : le moteur reste à plat");
  failed = true;
}
await browser.close();
process.exit(failed ? 1 : 0);
