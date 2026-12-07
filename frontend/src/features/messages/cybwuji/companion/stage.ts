import { loadFont } from "../../../../lib/fonts";

type FontKey = NonNullable<Parameters<typeof loadFont>[0]>;

/*
 * (✦) What the companions do to the conversation itself, beyond their bodies (stunts): a tint over the
 * whole screen (night, full moon, jelly, sunshine, a flash of lightning), a word struck out and
 * written again in their own hand, the header (the photo and the name) to sit on. Nothing is ever
 * changed for real: overlays and the browser's highlights (the text stays as it is under them), all
 * taken off after a few seconds, or at once when the companion is caught or goes.
 */

export type ScreenKind = "night" | "moon" | "jelly" | "sun" | "flash";

/** Where the header's photo and name are, in the layer's px (they are above it: negative y). */
export interface HeaderSpots {
  photo: DOMRect | null;
  name: DOMRect | null;
}

interface Rewrite {
  range: Range;
  host: HTMLElement;
  el: HTMLElement;
  t: number;
  life: number;
}

/** The words struck (cybwuji.css ::highlight(cyb-strike)), then rubbed out (::highlight(cyb-erase)): the text itself never changes. */
interface RangeSet {
  add(r: Range): void;
  delete(r: Range): void;
}
const registry = typeof CSS !== "undefined" && "highlights" in CSS ? (CSS as unknown as { highlights: Map<string, RangeSet> }).highlights : null;
const HighlightOf = (globalThis as unknown as { Highlight?: new () => RangeSet }).Highlight;
let STRIKE: RangeSet | null = null, ERASE: RangeSet | null = null;
function sets(): boolean {
  if (!registry || !HighlightOf) return false;
  if (!STRIKE) registry.set("cyb-strike", (STRIKE = new HighlightOf()));
  if (!ERASE) registry.set("cyb-erase", (ERASE = new HighlightOf()));
  return true;
}

export class Stage {
  private tints: { el: HTMLElement; t: number; life: number }[] = [];
  private rewrites: Rewrite[] = [];
  private marked: { el: Element; cls: string; t: number }[] = [];

  constructor(private layer: HTMLElement, private hue: () => string) {}

  private box(): HTMLElement {
    return this.layer.parentElement ?? this.layer;
  }

  /** A tint over the whole conversation for s seconds (it comes and goes softly). */
  screen(kind: ScreenKind, s: number): void {
    const el = document.createElement("div");
    el.className = `cyb-screen cyb-screen--${kind}`;
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("--cyb-pet-h", this.hue());
    this.box().appendChild(el);
    requestAnimationFrame(() => el.classList.add("cyb-screen--on"));
    this.tints.push({ el, t: 0, life: s });
  }

  /** A class on an element of the page (a bubble, the list, the photo) for s seconds. */
  mark(el: Element | null, cls: string, s: number): void {
    if (!el) return;
    (el as HTMLElement).style.setProperty("--cyb-pet-h", this.hue());
    el.classList.add(cls);
    this.marked.push({ el, cls, t: s });
  }

  /**
   * A word of that bubble (or one letter: « letter »), struck, then rubbed out (it stays there,
   * only unseen), then written again by its hand in its own font; for s seconds. False: no word, or
   * this phone has no highlights (then nothing is done).
   */
  rewrite(bubble: Element, font: FontKey, s: number, how: { letter?: boolean; text?: (word: string) => string } = {}): { x: number; y: number } | null {
    if (!sets()) return null;
    const words: Range[] = [];
    const walk = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const text = node.textContent ?? "";
      for (const m of text.matchAll(/[\p{L}]{3,}/gu)) {
        const r = document.createRange();
        const at = m.index ?? 0;
        if (how.letter) r.setStart(node, at + 1), r.setEnd(node, at + 2);
        else r.setStart(node, at), r.setEnd(node, at + m[0].length);
        words.push(r);
      }
    }
    if (!words.length) return null;
    const range = words[Math.floor(Math.random() * words.length)];
    const word = range.toString();
    loadFont(font);
    const el = document.createElement("span");
    el.className = `cyb-rewrite cyb-rewrite--${font}`;
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("--cyb-pet-h", this.hue());
    el.textContent = how.letter ? "" : (how.text ?? ((w) => w))(word); // (text, never markup)
    const host = (bubble.closest("[data-cyb-name]") ? bubble.closest(".msg-app") : null) as HTMLElement | null ?? this.box(); // (the header's name: over the whole conversation)
    host.appendChild(el);
    STRIKE!.add(range);
    this.rewrites.push({ range, host, el, t: 0, life: s });
    this.place(this.rewrites[this.rewrites.length - 1]);
    const r = range.getBoundingClientRect(), b = this.box().getBoundingClientRect();
    return { x: r.left - b.left + r.width / 2, y: r.top - b.top };
  }

  private place(w: Rewrite) {
    const r = w.range.getBoundingClientRect(), b = w.host.getBoundingClientRect();
    w.el.style.left = `${r.left - b.left}px`;
    w.el.style.top = `${r.top - b.top}px`;
    w.el.style.minWidth = `${r.width}px`;
    w.el.style.height = `${r.height}px`;
  }

  /** Where the header's photo and name are, from the layer (null when not there). */
  header(): HeaderSpots {
    const app = this.layer.closest(".msg-app"), l = this.layer.getBoundingClientRect();
    const at = (sel: string) => {
      const r = app?.querySelector(sel)?.getBoundingClientRect();
      return r && r.width ? new DOMRect(r.left - l.left, r.top - l.top, r.width, r.height) : null;
    };
    return { photo: at("[data-cyb-photo]"), name: at("[data-cyb-name]") };
  }
  headerEl(which: "photo" | "name"): Element | null {
    return this.layer.closest(".msg-app")?.querySelector(which === "photo" ? "[data-cyb-photo]" : "[data-cyb-name]") ?? null;
  }

  /** Each image: what is due goes (the rewritten words follow their bubble when the list scrolls). */
  step(dt: number): void {
    for (let i = this.tints.length - 1; i >= 0; i--) {
      const t = this.tints[i];
      t.t += dt;
      if (t.t > t.life && t.el.classList.contains("cyb-screen--on")) t.el.classList.remove("cyb-screen--on");
      if (t.t > t.life + 1) {
        t.el.remove();
        this.tints.splice(i, 1);
      }
    }
    for (let i = this.rewrites.length - 1; i >= 0; i--) {
      const w = this.rewrites[i];
      w.t += dt;
      if (w.t > 0.6 && !w.el.classList.contains("cyb-rewrite--write")) { // struck… then rubbed out, and written again
        STRIKE?.delete(w.range);
        ERASE?.add(w.range);
        w.el.classList.add("cyb-rewrite--write");
      }
      if (w.t > w.life) this.unwrite(i);
      else if (w.range.startContainer.isConnected) this.place(w);
      else this.unwrite(i);
    }
    for (let i = this.marked.length - 1; i >= 0; i--) {
      const m = this.marked[i];
      if ((m.t -= dt) <= 0) {
        m.el.classList.remove(m.cls);
        this.marked.splice(i, 1);
      }
    }
  }
  private unwrite(i: number) {
    const w = this.rewrites[i];
    STRIKE?.delete(w.range);
    ERASE?.delete(w.range);
    w.el.remove();
    this.rewrites.splice(i, 1);
  }

  /** Everything off at once (caught, gone, stopped). */
  clear(): void {
    this.tints.forEach((t) => t.el.remove());
    this.tints = [];
    while (this.rewrites.length) this.unwrite(0);
    this.marked.forEach((m) => m.el.classList.remove(m.cls));
    this.marked = [];
  }
}
