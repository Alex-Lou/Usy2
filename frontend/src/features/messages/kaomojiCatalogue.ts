import { startTransition, useEffect, useState } from "react";
import INDEX from "./kaomoji-data/index.json";

/**
 * (◕ᴗ◕) The big catalogue (kaomoji-data/, built by scripts/kaomoji_catalogue.py from kaomojiya's
 * collection, MIT, see kaomoji-data/NOTICE.md): 14 089 kaomoji in 68 French categories and 4
 * families, each with its way of living. The index comes at once (names, colours, counts); a
 * category's list only when asked (the drawer, a search); the whole once MemoChat is idle, to know
 * them in the bubbles. Nothing is fetched from elsewhere: it is part of the app, in pieces.
 */

export type Family = "Visages" | "Gestes" | "Animaux" | "Fêtes";
export const FAMILIES: Family[] = ["Visages", "Gestes", "Animaux", "Fêtes"];

export interface Category {
  id: string;
  group: Family;
  name: string;
  icon: string;
  /** Its colour, a hue (0-359). */
  h: number;
  /** Its own way of living (each kaomoji has its own, read from what it shows). */
  life: string;
  /** Words a search finds it by (with its name). */
  words: string;
  /** How many. */
  n: number;
}

/** A kaomoji and its way of living (run, hug, flip, sleep…). */
export type Entry = [string, string];

export const CATEGORIES = INDEX as Category[];
export const TOTAL = CATEGORIES.reduce((n, c) => n + c.n, 0);

const files = import.meta.glob<Entry[]>(["./kaomoji-data/*.json", "!./kaomoji-data/index.json"], { import: "default" });
const lists = new Map<string, Entry[]>();
const pending = new Map<string, Promise<Entry[]>>();

/* Who waits for more of it (the drawer, the bubbles): told when a list comes, or the whole. */
let version = 0;
const listeners = new Set<() => void>();
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};
/* The bubbles wait for the whole only (once): a list the drawer asks for must not draw the conversation again. */
const readers = new Set<() => void>();

/** A category's list, once here (undefined: not yet asked, or on its way). */
export const listOf = (id: string): Entry[] | undefined => lists.get(id);

/** The lists someone is looking at (the drawer, a search): their arrival draws again. */
const wanted = new Set<string>();

/**
 * A category's list, loaded once (its piece of the app). `quiet`: for the whole (loadAll), which
 * tells once at the end — 68 lists coming one by one must not draw the conversation 68 times.
 */
export function loadCategory(id: string, quiet = false): Promise<Entry[]> {
  const here = lists.get(id);
  if (here) return Promise.resolve(here);
  if (!quiet) wanted.add(id);
  let p = pending.get(id);
  if (!p) {
    const load = files[`./kaomoji-data/${id}.json`];
    p = (load ? load() : Promise.resolve([] as Entry[])).then((list) => {
      lists.set(id, list);
      pending.delete(id);
      if (wanted.has(id)) changed();
      return list;
    });
    pending.set(id, p);
  }
  return p;
}

/* ── The whole, to know them in a bubble: each kaomoji's category and way of living ── */

const known = new Map<string, { cat: Category; life: string }>();
/** By its first sign: the lengths a kaomoji starting with it may have (longest first). */
const starts = new Map<string, number[]>();
let whole: Promise<void> | null = null;
let ready = false;

/** Gives the phone back its hand a moment (a tap, a frame) between two slices of work. */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * All the categories, then the index of every kaomoji (once; MemoChat asks when idle). Indexed a
 * category at a time, the phone breathing in between: never a long freeze, then drawn again once.
 */
export function loadAll(): Promise<void> {
  if (!whole) {
    whole = (async () => {
      await Promise.all(CATEGORIES.map((c) => loadCategory(c.id, true)));
      const lengths = new Map<string, Set<number>>();
      for (const c of CATEGORIES) {
        for (const [k, life] of lists.get(c.id) ?? []) {
          if (known.has(k)) continue;
          known.set(k, { cat: c, life });
          const first = String.fromCodePoint(k.codePointAt(0)!);
          if (!lengths.has(first)) lengths.set(first, new Set());
          lengths.get(first)!.add(k.length);
        }
        await breathe();
      }
      lengths.forEach((ls, first) => starts.set(first, [...ls].sort((a, b) => b - a)));
      ready = true;
      changed();
      readers.forEach((l) => l());
    })();
  }
  return whole;
}

/** The whole is here: the bubbles know every kaomoji of it. */
export const catalogueReady = () => ready;

/** Whether the whole is here; drawn again once when it comes (as a transition, the finger first). */
export function useCatalogueWhole(): boolean {
  const [here, setHere] = useState(ready);
  useEffect(() => {
    const l = () => startTransition(() => setHere(true));
    readers.add(l);
    if (ready) l();
    return () => void readers.delete(l);
  }, []);
  return here;
}

/** Its category and way of living, if it is one of the catalogue's (and the whole is here). */
export const catalogueOf = (k: string) => known.get(k);

/**
 * The catalogue's kaomoji in a text, as [start, end) (the longest at each place, none overlapping).
 * Nothing until the whole is here.
 */
export function catalogueSpans(text: string): [number, number][] {
  const out: [number, number][] = [];
  if (!ready) return out;
  let i = 0;
  while (i < text.length) {
    const first = String.fromCodePoint(text.codePointAt(i)!);
    const step = first.length;
    const ls = starts.get(first);
    let found = 0;
    if (ls) for (const l of ls) if (i + l <= text.length && known.has(text.slice(i, i + l))) { found = l; break; }
    if (found) {
      out.push([i, i + found]);
      i += found;
    } else i += step;
  }
  return out;
}

/**
 * How far the catalogue has come (to draw again when more of it is here). Drawn again as a
 * transition: what the finger does first, the colours of the kaomoji after.
 */
export function useCatalogue(): number {
  const [v, setV] = useState(version);
  useEffect(() => {
    const l = () => startTransition(() => setV(version));
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, []);
  return v;
}
export const catalogueVersion = () => version;

/* ── The search, in French ── */

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Words that call for a way of living, across every category (« court » finds all that run). */
const LIFE_WORDS: Record<string, string> = {
  court: "run", cours: "run", courir: "run", vite: "run", marche: "walk", calin: "hug", serre: "hug", bisou: "kiss", bisous: "kiss",
  table: "flip", dort: "sleep", dodo: "sleep", nuit: "sleep", pleure: "cry", larme: "cry", danse: "dance", chat: "cat", coucou: "wave",
  salut: "wave", bravo: "clap", muscle: "flex", force: "flex", pardon: "bow", merci: "bow", magie: "magic", miam: "chew", mange: "chew",
  rougit: "blush", timide: "blush", rire: "laugh", mdr: "laugh", peur: "tremble", colere: "rage", cache: "peek", vole: "fly", nage: "swim",
  ours: "bear", chien: "dog", lapin: "bunny", coeur: "love", amour: "love", oui: "nod", pense: "think",
};

/** The categories a search finds (by name or word), and the way of living it calls for, if any. */
export function search(query: string): { cats: Category[]; life: string | null } {
  const q = plain(query.trim());
  if (!q) return { cats: [], life: null };
  const cats = CATEGORIES.filter((c) => plain(c.name).includes(q) || plain(c.words).split(/\s+/).some((w) => w.startsWith(q)));
  const life = Object.entries(LIFE_WORDS).find(([w]) => w.startsWith(q) && q.length >= 3)?.[1] ?? null;
  return { cats, life };
}

/** Every kaomoji of the catalogue living that way, but those of `except` (the whole must be here). */
export function livingAs(life: string, except: Set<string>): { k: string; cat: Category }[] {
  const out: { k: string; cat: Category }[] = [];
  known.forEach((v, k) => {
    if (v.life === life && !except.has(v.cat.id)) out.push({ k, cat: v.cat });
  });
  return out;
}
