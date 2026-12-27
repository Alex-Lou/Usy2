// (⚗) Régression du moteur Mojilab : les vignettes des morceaux (Formes, Oreilles, Yeux) rendues à la
// suite par le moteur partagé, comme l'atelier, dans Chromium avec WebGL (logiciel, SwiftShader).
// Vérifie : 1. toutes différentes et non vides (plus de recettes que le cache de calques n'en garde) ;
// 2. contexte WebGL perdu sans que l'événement soit encore arrivé : dessinées à plat, toujours
// différentes (avant : toutes vides) ; 3. contexte rendu : à nouveau en matière.
// Traits à matière propre (recette v2), à chaque étape : 4. tous du même look propre = dessinés dans
// ce look (avant : dans celui du sticker) ; 5. plusieurs looks : jamais vides (contexte perdu compris) ;
// 6. plus de 8 looks : tout dans le look du sticker, au plus 8 textures de looks.
// Lancer : cd frontend && npm run check:mojilab (Chromium : npx playwright install chromium). En CI (ci.yml).
import { build } from "esbuild";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/features/mojilab/", import.meta.url));
const entry = `
import { StickerEngine } from "./render/engine";
import { circ, PARTS } from "./parts";
import { pack } from "./render/recipe";
const items = PARTS.filter((g) => ["Formes", "Oreilles", "Yeux"].includes(g.name)).flatMap((g) => g.parts.map((p) => p.make()));
const thumb = (it) => {
  const c = document.createElement("canvas");
  c.width = c.height = 112;
  StickerEngine.shared().render(c.getContext("2d"), 112, { v: 1, kind: "sticker", mat: "gummy", hue: 330, glow: false, neon: false, shadow: false, anim: "none", items: it }, 0, false);
  return c.toDataURL();
};
const draw = (r) => {
  const c = document.createElement("canvas");
  c.width = c.height = 112;
  StickerEngine.shared().render(c.getContext("2d"), 112, r, 0, false);
  return c;
};
// Mean gap per channel (0..255): the same drawing on other canvases may differ a little at the edges
// (antialiasing, by canvas, in some Chromium), a different look by far more.
const gap = (a, b) => {
  const x = a.getContext("2d").getImageData(0, 0, 112, 112).data, y = b.getContext("2d").getImageData(0, 0, 112, 112).data;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += Math.abs(x[i] - y[i]);
  return s / x.length;
};
const base = { v: 1, kind: "sticker", mat: "gummy", hue: 330, glow: false, neon: false, shadow: false, anim: "none" };
const blobs = (n, look) => Array.from({ length: n }, (_, i) => ({ k: "fill", l: "mat", p: pack(circ(0.2 + (i % 4) * 0.2, 0.25 + Math.floor(i / 4) * 0.25, 0.09)), w: 0, ...look(i) }));
const looks = () => {
  const ownAll = draw({ ...base, v: 2, items: blobs(4, () => ({ m: "chrome", h: 200 })) });
  const asSticker = draw({ ...base, mat: "chrome", hue: 200, items: blobs(4, () => ({})) });
  const sticker = draw({ ...base, items: blobs(4, () => ({})) });
  const several = draw({ ...base, v: 2, items: blobs(4, (i) => (i % 2 ? { m: "chrome", h: 200 } : {})) });
  const tooMany = draw({ ...base, v: 2, items: blobs(12, (i) => (i ? { m: "chrome", h: i * 20 } : {})) });
  const tooManyAsBase = draw({ ...base, items: blobs(12, () => ({})) });
  const tooManyOwn = draw({ ...base, mat: "chrome", hue: 100, items: blobs(12, () => ({})) });
  return {
    ownAllVsAsSticker: gap(ownAll, asSticker),
    ownAllVsSticker: gap(ownAll, sticker),
    severalVsSticker: gap(several, sticker),
    severalVsAsSticker: gap(several, asSticker),
    tooManyVsBase: gap(tooMany, tooManyAsBase),
    tooManyVsOther: gap(tooMany, tooManyOwn),
    textures: StickerEngine.shared().lookTextures.length,
  };
};
const ext = () => StickerEngine.shared().gl?.getExtension("WEBGL_lose_context");
window.check = {
  lit: () => ({ gl: !!StickerEngine.shared().gl, out: items.map(thumb), looks: looks() }),
  lost: () => { ext().loseContext(); return { out: items.map(thumb), looks: looks() }; },
  restore: () => window.__ext.restoreContext(),
  keep: () => { window.__ext = ext(); },
};`;
const out = await build({ stdin: { contents: entry, resolveDir: src, loader: "ts" }, bundle: true, write: false, format: "iife", logLevel: "warning" });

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

const expectLooks = (name, l) => {
  const same = (d) => d < 0.5, apart = (d) => d > 1.5;
  const f = (d) => d.toFixed(2);
  const checks = [
    [`un même look propre partout = ce look (écarts ${f(l.ownAllVsAsSticker)} / ${f(l.ownAllVsSticker)})`, same(l.ownAllVsAsSticker) && apart(l.ownAllVsSticker)],
    [`plusieurs looks : dessinés (écarts ${f(l.severalVsSticker)} / ${f(l.severalVsAsSticker)})`, apart(l.severalVsSticker) && apart(l.severalVsAsSticker)],
    [`plus de 8 looks : look du sticker (écarts ${f(l.tooManyVsBase)} / ${f(l.tooManyVsOther)})`, same(l.tooManyVsBase) && apart(l.tooManyVsOther)],
    [`au plus 8 textures de looks (${l.textures})`, l.textures <= 8],
  ];
  for (const [what, ok] of checks) {
    console.log(`${ok ? "ok " : "ÉCHEC"} ${name}, ${what}`);
    failed ||= !ok;
  }
};

const lit = await page.evaluate(() => window.check.lit());
if (!lit.gl) {
  console.error("WebGL absent dans ce Chromium : le test ne vérifierait que le dessin à plat");
  process.exit(2);
}
expect("en matière (WebGL)", lit.out);
expectLooks("en matière (WebGL)", lit.looks);
await page.evaluate(() => window.check.keep());
const lost = await page.evaluate(() => window.check.lost());
expect("contexte perdu, avant son événement", lost.out);
expectLooks("contexte perdu", lost.looks);
await page.evaluate(() => window.check.restore());
await page.waitForTimeout(500);
const back = await page.evaluate(() => window.check.lit());
expect("contexte rendu", back.out);
expectLooks("contexte rendu", back.looks);
if (!back.gl) {
  console.log("ÉCHEC contexte rendu : le moteur reste à plat");
  failed = true;
}
await browser.close();
process.exit(failed ? 1 : 0);
