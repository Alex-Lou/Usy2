import { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { linkPills } from "./linkPills";
import { Icon } from "../../components/ui/Icon";
import { useBackCloses } from "../../lib/useBackCloses";
import { onMemoryTrim } from "../../lib/memory";
import { usePageVisible } from "../../hooks/usePageVisible";
import { ApiError } from "../../lib/api/client";
import {
  buildKao, catalogueLook, chosenFor, familyOf, HUES2, kaomojiSpans, LIVES2, lookOf, PIECES, readFavourites, readRecent, recognition, strongKao,
  type Look,
} from "./kaomoji";
import {
  CATEGORIES, catalogueVersion, FAMILIES, livingAs, listOf, loadAll, loadCategory, search, TOTAL, useCatalogue,
  type Category, type Entry, type Family,
} from "./kaomojiCatalogue";
import { anatomy, lifeOf } from "./kaomojiAnatomy";
import { EXITS, exitOf, isExit } from "./kaomojiExits";
import { addOurs, refreshOurs, removeOurs, useOurs } from "./kaomojiOurs";

/**
 * Alive once it is seen: a kaomoji out of sight (up in the history, down in the drawer) stays still
 * (messages.css: .kao[data-live]), so hundreds of them cost the phone nothing. One watcher for all.
 * Seen, it plays its few turns, then rests for good: seen again (scrolled back to), it does not
 * play again; only a touch does (KaomojiBurst).
 */
let sight: IntersectionObserver | null = null;
function watchAlive(el: Element): () => void {
  if (typeof IntersectionObserver === "undefined") {
    el.setAttribute("data-live", "");
    return () => {};
  }
  sight ??= new IntersectionObserver(
    (seen) =>
      seen.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.setAttribute("data-live", "");
        sight?.unobserve(e.target); // played once: not again when seen again
      }),
    { rootMargin: "40px" },
  );
  const watcher = sight;
  watcher.observe(el);
  return () => watcher.unobserve(el);
}

/** Its signs, each in its part (the first mouth sign marked: a kiss leaves from it); in all colours, each its hue. */
function partsOf(k: string, rainbow = false, hue = 0): { sign: string; cls: string | null; h?: number }[] {
  const { signs, roles } = anatomy(k);
  let eyes = 0;
  let mouth = false;
  return signs.map((sign, i) => {
    const r = roles[i];
    if (r === "s") return { sign, cls: null };
    const h = rainbow ? (hue + i * 37) % 360 : undefined;
    let cls = `kao-p kao-p-${r}`;
    if (r === "e" && ++eyes === 2) cls += " kao-p-e2";
    if (r === "al" || r === "ar") cls += " kao-p-a";
    if (r === "m" && !mouth) {
      mouth = true;
      cls += " kao-p-m1";
    }
    return { sign, cls, h };
  });
}

/** Its classes: the way it lives (the old ways read as the new), and no right arm (the left one waves). */
const kaoClass = (k: string, look: Look) => {
  const family = familyOf(look.mood);
  return `kao kao-l-${lifeOf(k, look.body)}${anatomy(k).roles.includes("ar") ? "" : " kao-noar"}${look.rainbow ? " kao-rainbow" : ""}${
    family ? ` kao-f-${family}${strongKao(k) ? " kao-strong" : ""}` : ""
  }`;
};

/**
 * A kaomoji in its colour, alive its way while on the screen, part by part (its arms, eyes, mouth,
 * hearts…, messages.css: .kao-l-* and .kao-p-*); still plain text (selected and copied as written).
 */
export function Kao({ k, look, className = "" }: { k: string; look?: Look; className?: string }) {
  const l = look ?? lookOf(k);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => (ref.current ? watchAlive(ref.current) : undefined), []);
  const parts = useMemo(() => partsOf(k, l.rainbow, l.hue), [k, l.rainbow, l.hue]);
  return (
    <span ref={ref} className={`${kaoClass(k, l)} ${className}`} style={{ "--h": l.hue } as CSSProperties} data-kao={k}>
      {parts.map((p, i) => (p.cls ? <i key={i} className={p.cls} style={p.h === undefined ? undefined : ({ "--h": p.h } as CSSProperties)}>{p.sign}</i> : p.sign))}
    </span>
  );
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** The same, as markup (KaomojiBurst draws it big, alive at once); `wrap` puts each part in its own box. */
export function kaoHtml(k: string, look: Look, wrap?: (inner: string, i: number) => string): string {
  const inner = partsOf(k, look.rainbow, look.hue).map((p, i) => {
    const sign = p.cls ? `<i class="${p.cls}"${p.h === undefined ? "" : ` style="--h:${p.h}"`}>${escapeHtml(p.sign)}</i>` : escapeHtml(p.sign);
    return wrap ? wrap(sign, i) : sign;
  });
  return `<span class="${kaoClass(k, look)}" data-live style="--h:${look.hue}">${inner.join("")}</span>`;
}

/**
 * A tile's kaomoji: still, plain text in its colour (no part, no watcher: the drawer shows hundreds).
 * The drawer's turn (useTurns) makes one at a time live a moment, in the empty box beside it.
 */
function StillKao({ k, look }: { k: string; look?: Look }) {
  const l = look ?? lookOf(k);
  if (l.rainbow) return <Kao k={k} look={l} className="max-w-full overflow-hidden" />;
  return (
    <>
      <span className="kao kao-still max-w-full overflow-hidden" data-kao={k} data-life={lifeOf(k, l.body)} style={{ "--h": l.hue } as CSSProperties}>
        {k}
      </span>
      <span className="kao-turn" aria-hidden="true" />
    </>
  );
}

/** How long a tile lives its turn, and how often another one does. */
const TURN_MS = 2600;

/**
 * One tile at a time lives a moment (its way, a few beats), the others stay still: the drawer looks
 * alive for the cost of one kaomoji, whatever its size. Nothing when the phone asks for less motion.
 */
function useTurns(root: RefObject<HTMLDivElement>, on: boolean) {
  const visible = usePageVisible();
  useEffect(() => {
    if (!on || !visible || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let box: HTMLElement | null = null;
    const stop = () => {
      box?.closest(".kao-tile")?.classList.remove("kao-tile--turn");
      box?.replaceChildren();
      box = null;
    };
    const t = window.setInterval(() => {
      stop();
      const body = root.current;
      if (!body || document.hidden) return;
      const view = body.getBoundingClientRect();
      const seen = [...body.querySelectorAll<HTMLElement>(".kao-still")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.bottom > view.top && r.top < view.bottom;
      });
      const one = seen[Math.floor(Math.random() * seen.length)];
      const slot = one?.nextElementSibling as HTMLElement | null;
      if (!one || !slot) return;
      slot.innerHTML = kaoHtml(one.dataset.kao ?? "", { hue: Number(one.style.getPropertyValue("--h")), body: one.dataset.life ?? "", mood: null });
      one.closest(".kao-tile")?.classList.add("kao-tile--turn");
      box = slot;
    }, TURN_MS);
    return () => {
      window.clearInterval(t);
      stop();
    };
  }, [root, on, visible]);
}

/** A tall drawer's row of tiles (px, with its gap), to hold the place of tiles not drawn yet. */
const ROW = 51;

/** A mood's tiles in the tall drawer, drawn once they come near (the drawer holds hundreds). */
function Later({ root, rows, children }: { root: RefObject<HTMLDivElement>; rows: number; children: () => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    if (typeof IntersectionObserver === "undefined") return setNear(true);
    const io = new IntersectionObserver((seen) => {
      if (seen.some((e) => e.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    }, { root: root.current, rootMargin: "320px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near, root]);
  return <div ref={ref} style={near ? undefined : { minHeight: rows * ROW }}>{near && children()}</div>;
}

const ATELIER = "atelier";
const NOUS = "nous";
const RECENT = "recent";
const FAVS = "favs";
const SPECIAL = new Set([ATELIER, NOUS, RECENT, FAVS]);
/** How many tiles at first: a section in the tall drawer, a category alone (then « Encore »). */
const IN_SECTION = 12;
const FIRST_PAGE = 30;
/** Of them, the ones the half drawer shows (drawn first, the others a frame later). */
const FIRST_SEEN = 12;
const NEXT_PAGE = 60;

/** A category's kaomoji: the ones chosen by hand first, then the big catalogue's (each once). */
function merged(c: Category): Entry[] {
  const list = listOf(c.id) ?? [];
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const k of chosenFor(c.id)) if (!seen.has(k)) { seen.add(k); out.push([k, lookOf(k).body || c.life]); }
  for (const e of list) if (!seen.has(e[0])) { seen.add(e[0]); out.push(e); }
  return out;
}

const idle = () =>
  new Promise<void>((r) => {
    const ric = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(() => r(), { timeout: 600 });
    else window.setTimeout(r, 50);
  });

/**
 * The drawer's signs met before it opens: its tabs and its first tiles laid out once, hidden, a few
 * at a time while the phone is idle. Finding the fonts of rare signs (ʕ ᴥ ಠ ┻ ｡…) was most of a
 * first opening; after this, the first opening costs what the next ones do. Once per app start.
 */
let warmed = false;
export async function warmKaomoji(): Promise<void> {
  if (warmed) return;
  warmed = true;
  const first = CATEGORIES.find((c) => c.group === FAMILIES[0]);
  if (first) await loadCategory(first.id, true);
  const tiles = first ? merged(first).slice(0, FIRST_PAGE).map(([k]) => k) : [];
  const texts: [string, number][] = [
    [CATEGORIES.map((c) => `${c.icon} ${c.name}`).join(" "), 700],
    [[...readRecent(), ...readFavourites()].join(" "), 600],
  ];
  for (let i = 0; i < tiles.length; i += 10) texts.push([tiles.slice(i, i + 10).join(" "), 600]);
  const box = document.createElement("div");
  box.className = "kao-warm";
  box.setAttribute("aria-hidden", "true");
  document.body.appendChild(box);
  try {
    for (const [text, weight] of texts) {
      if (!text) continue;
      await idle();
      const line = document.createElement("p");
      line.style.fontWeight = String(weight);
      line.textContent = text;
      box.appendChild(line);
      void box.offsetHeight; // laid out now: its fonts are found
    }
  } finally {
    box.remove();
  }
}

/**
 * (◕ᴗ◕) The drawer. Half the screen at first; pulled up by its handle (or touched), nearly all of it,
 * with a search. 14 000 kaomoji in 4 families (Visages, Gestes, Animaux, Fêtes) and 68 categories,
 * each in its colour; a category's list comes only when it is looked at (kaomojiCatalogue.ts), and is
 * drawn a page at a time. « ✎ Créer » (first, so it is seen): the workshop; « ★ Les nôtres »: what
 * either of the two made there. {@code startTab} "atelier": opened on it, tall (« ✎ Créer » in Options).
 */
export function KaomojiDrawer({ onPick, onClose, partnerName, startTab }: {
  onPick: (k: string) => void;
  /** {@code typing}: closed by its ✕, back to writing (the keyboard comes back); else by a touch beside it, the back button, a swipe. */
  onClose: (typing?: boolean) => void;
  partnerName: string;
  startTab?: "atelier";
}) {
  useBackCloses(true, () => onClose()); // the phone's back button closes it (never leaves the conversation)
  const ours = useOurs();
  useEffect(() => void refreshOurs(), []);
  useCatalogue(); // drawn again as lists come
  const recent = useMemo(readRecent, []);
  const favs = useMemo(readFavourites, []);
  const [tall, setTall] = useState(startTab === "atelier");
  const [family, setFamily] = useState<Family>("Visages");
  const familyCats = CATEGORIES.filter((c) => c.group === family);
  const [tab, setTab] = useState<string>(() => (startTab === "atelier" ? ATELIER : ours.length ? NOUS : recent.length ? RECENT : familyCats[0].id));
  /** Tall: one category alone (« Tout voir »), else every category of the family one after the other. */
  const [one, setOne] = useState<string | null>(null);
  const [shown, setShown] = useState(FIRST_PAGE);
  const [query, setQuery] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const tabsRow = useRef<HTMLDivElement>(null);
  // The sheet first (it slides up at once), the tiles one sees a frame later, the others the next:
  // the touch is answered at once. 0: the sheet alone, 1: the first tiles, 2: all of them.
  const [filled, setFilled] = useState(0);
  useEffect(() => {
    if (filled >= 2) return;
    const id = requestAnimationFrame(() => startTransition(() => setFilled((f) => f + 1)));
    return () => cancelAnimationFrame(id);
  }, [filled]);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Pulled by its handle: it follows the finger, then settles (tall, half, or closed).
  const drag = useRef<{ y: number; h: number } | null>(null);
  const [dragH, setDragH] = useState<number | null>(null);
  const grab = {
    onPointerDown: (e: ReactPointerEvent) => {
      (e.target as Element).setPointerCapture?.(e.pointerId);
      drag.current = { y: e.clientY, h: sheet.current?.offsetHeight ?? 0 };
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (!drag.current) return;
      const h = drag.current.h - (e.clientY - drag.current.y);
      if (Math.abs(e.clientY - drag.current.y) > 6) setDragH(Math.max(140, Math.min(window.innerHeight * 0.94, h)));
    },
    onPointerUp: (e: ReactPointerEvent) => {
      const start = drag.current;
      drag.current = null;
      setDragH(null);
      if (!start) return;
      const dy = e.clientY - start.y;
      if (Math.abs(dy) < 6) setTall((t) => !t);
      else if (dy < -40) setTall(true);
      else if (dy > 60) {
        if (tall) setTall(false);
        else onClose();
      }
    },
  };

  const special = SPECIAL.has(tab);
  // What is typed shows at once; the tiles it finds come right after, without holding the finger.
  const asked = useDeferredValue(query);
  const found = tall && !special && asked.trim() ? search(asked) : null;
  const sections = tall && !special && !one && !found;
  // A search for a way of living (« court ») looks through everything: the whole comes.
  useEffect(() => {
    if (found?.life) void loadAll();
  }, [found?.life]);
  // A category looked at alone: its list comes.
  const alone = !special && !found && (!tall || one) ? CATEGORIES.find((c) => c.id === (one ?? tab)) : undefined;
  useEffect(() => {
    if (alone) void loadCategory(alone.id);
  }, [alone]);

  const pickFamily = (f: Family) => {
    setFamily(f);
    setOne(null);
    setShown(FIRST_PAGE);
    setQuery("");
    const first = CATEGORIES.find((c) => c.group === f)!;
    setTab(first.id);
    requestAnimationFrame(() => body.current?.scrollTo({ top: 0 }));
  };
  // Tall, on the sections: a tab touched goes to its category; scrolling lights the one in view.
  const choose = (id: string) => {
    setTab(id);
    if (id === ATELIER) setTall(true); // the workshop needs the room
    setOne(null);
    setShown(FIRST_PAGE);
    if (tall && !SPECIAL.has(id)) {
      requestAnimationFrame(() => {
        const sec = body.current?.querySelector<HTMLElement>(`[data-mood="${id}"]`);
        if (!sec || !body.current) return;
        const top = sec.offsetTop - body.current.offsetTop;
        // Near: it glides there; far: it jumps (gliding past every category would draw them all).
        body.current.scrollTo({ top, behavior: Math.abs(top - body.current.scrollTop) > 1200 ? "auto" : "smooth" });
      });
    } else body.current?.scrollTo({ top: 0 });
  };
  const onScroll = () => {
    if (!sections || !body.current) return;
    const top = body.current.scrollTop + body.current.offsetTop + 12;
    let current = familyCats[0]?.id;
    body.current.querySelectorAll<HTMLElement>("[data-mood]").forEach((s) => {
      if (s.offsetTop <= top) current = s.dataset.mood ?? current;
    });
    if (current && current !== tab) setTab(current);
  };
  // The tab chosen, brought to the middle of its row — after the frame is drawn, so the touch is answered first.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const row = tabsRow.current, on = row?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!row || !on) return;
      const d = on.getBoundingClientRect().left - row.getBoundingClientRect().left;
      row.scrollBy({ left: d - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [tab]);
  useTurns(body, !special);

  const tabs: { id: string; label: string; hue: number }[] = [
    { id: ATELIER, label: "✎ Créer", hue: 155 },
    ...(ours.length ? [{ id: NOUS, label: "★ Les nôtres", hue: 48 }] : []),
    ...(recent.length ? [{ id: RECENT, label: "Récents", hue: 155 }] : []),
    ...(favs.length ? [{ id: FAVS, label: "☆ Favoris", hue: 48 }] : []),
    ...familyCats.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}`, hue: c.h })),
  ];
  const pick = (k: string) => {
    void loadAll(); // so the bubble knows it, colour and life
    onPick(k);
  };
  const tile = (k: string, look?: Look) => (
    <button key={k} type="button" onClick={() => pick(k)} className="kao-tile msg-field relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-[14px] px-1 py-2.5 press" style={{ "--h": (look ?? lookOf(k)).hue } as CSSProperties}>
      <StillKao k={k} look={look} />
    </button>
  );
  const tilesOf = (c: Category, entries: Entry[]) => entries.map(([k, life]) => tile(k, catalogueLook(c.h, life, c.id)));
  const grid = (children: ReactNode) => <div className={"grid gap-2 " + (tall ? "grid-cols-3 text-[14px]" : "grid-cols-2 text-[15px]")}>{children}</div>;
  const waiting = <p className="py-6 text-center text-sm text-text-muted">…</p>;
  const head = (c: Category, all: Entry[] | null, more?: () => void) => (
    <h3 className="kao-head mb-1.5 ml-0.5 flex items-center gap-1.5 text-[12.5px] font-bold">
      {c.icon} {c.name} <span className="font-semibold text-text-muted">{(all ? all.length : c.n).toLocaleString("fr-FR")}</span>
      {more && <button type="button" onClick={more} className="ml-auto rounded-full px-2 py-0.5 text-[11.5px] font-bold press">Tout voir ›</button>}
    </h3>
  );
  const section = (c: Category, eager: boolean) => {
    const draw = () => <SectionTiles c={c} render={(all) => grid(tilesOf(c, all.slice(0, IN_SECTION)))} placeholder={waiting} />;
    return (
      <section key={c.id} data-mood={c.id} className="mb-3" style={{ "--h": c.h } as CSSProperties}>
        {head(c, listOf(c.id) ? merged(c) : null, () => { setTab(c.id); setOne(c.id); setShown(FIRST_PAGE); body.current?.scrollTo({ top: 0 }); })}
        {eager ? draw() : <Later root={body} rows={Math.ceil(IN_SECTION / 3)}>{draw}</Later>}
      </section>
    );
  };

  let content: ReactNode;
  if (tab === ATELIER) content = <Workshop onPick={pick} partnerName={partnerName} onKept={() => setTab(NOUS)} />;
  else if (tab === NOUS) content = <OursList onPick={pick} />;
  else if (tab === RECENT) content = grid(recent.map((k) => tile(k)));
  else if (tab === FAVS) content = grid(favs.map((k) => tile(k)));
  else if (found) {
    const others = found.life && catalogueVersion() && livingAs(found.life, new Set(found.cats.map((c) => c.id)));
    content = !found.cats.length && !found.life ? (
      <p className="py-8 text-center text-sm text-text-muted">Rien pour « {query} ».</p>
    ) : (
      <>
        {found.cats.map((c, i) => section(c, i < 2))}
        {found.life && (
          <section className="mb-3" style={{ "--h": found.cats[0]?.h ?? 155 } as CSSProperties}>
            <h3 className="kao-head mb-1.5 ml-0.5 text-[12.5px] font-bold">
              Et partout ailleurs <span className="font-semibold text-text-muted">{others ? others.length.toLocaleString("fr-FR") : ""}</span>
            </h3>
            {others ? grid(others.slice(0, 60).map(({ k, cat }) => tile(k, catalogueLook(cat.h, found.life!, cat.id)))) : waiting}
          </section>
        )}
      </>
    );
  } else if (alone) {
    const all = listOf(alone.id) ? merged(alone) : null;
    content = !all ? waiting : (
      <section style={{ "--h": alone.h } as CSSProperties}>
        {tall && head(alone, all)}
        {grid(tilesOf(alone, all.slice(0, filled > 1 ? shown : Math.min(shown, FIRST_SEEN))))}
        {all.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + NEXT_PAGE)} className="msg-field mt-2.5 w-full rounded-[14px] py-2.5 text-[13px] font-bold press">
            Encore {Math.min(NEXT_PAGE, all.length - shown)} · {(all.length - shown).toLocaleString("fr-FR")} de plus
          </button>
        )}
      </section>
    );
  } else {
    // The first categories at once, the others as the finger brings them near.
    content = familyCats.map((c, i) => section(c, i < 2));
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => onClose()}>
      <div
        ref={sheet}
        role="dialog"
        aria-label="Kaomoji"
        onClick={(e) => e.stopPropagation()}
        style={{ height: dragH ?? (tall ? "92dvh" : "52dvh") }}
        className={"msg-sheet flex w-full max-w-lg flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)] shadow-lg animate-pop " + (dragH === null ? "kao-sheet-settle" : "")}
      >
        <div className="relative shrink-0">
          <button type="button" {...grab} aria-label={tall ? "Redescendre le tiroir" : "Agrandir le tiroir"} className="flex min-h-[44px] w-full touch-none flex-col items-center gap-1 pb-1.5 pt-2">
            <span className="h-1.5 w-11 rounded-full bg-border" aria-hidden="true" />
            {!tall && <span className="text-[10.5px] text-text-muted">Tire vers le haut</span>}
          </button>
          {/* Always there, small or tall: closes it, and the keyboard comes back. */}
          <button type="button" onClick={() => onClose(true)} aria-label="Fermer les kaomoji" className="msg-field absolute right-3 top-1.5 grid h-8 w-8 place-items-center rounded-full text-text-muted press">
            <Icon name="x" size={16} />
          </button>
        </div>
        {tall && !special && (
          <label className="msg-field mx-3 mb-2 flex shrink-0 items-center gap-2 rounded-[14px] px-3 py-2 text-[13.5px]">
            <span aria-hidden="true" className="text-text-muted">⌕</span>
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setOne(null); }}
              placeholder={`Chercher parmi ${TOTAL.toLocaleString("fr-FR")} : court, câlin, table…`}
              aria-label="Chercher un kaomoji"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-muted"
            />
          </label>
        )}
        {tab !== ATELIER && (
          <div className="msg-field mx-3 mb-2 grid shrink-0 grid-cols-4 gap-1 rounded-[14px] p-1" role="radiogroup" aria-label="Famille">
            {FAMILIES.map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={!special && family === f}
                onClick={() => pickFamily(f)}
                className={"rounded-[10px] py-1.5 text-[12px] font-bold press " + (!special && family === f ? "msg-count--on" : "text-text-muted")}
              >
                {f}
              </button>
            ))}
          </div>
        )}
        <div ref={tabsRow} className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-2" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => choose(t.id)}
              style={{ "--h": t.hue } as CSSProperties}
              className={"msg-field shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-bold press " + (tab === t.id ? "kao-tab--on" : "text-text-muted")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div ref={body} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-1">
          {filled > 0 && content}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A section's tiles: its category's list asked for when drawn (it comes, then they show). */
function SectionTiles({ c, render, placeholder }: { c: Category; render: (all: Entry[]) => ReactNode; placeholder: ReactNode }) {
  useEffect(() => void loadCategory(c.id), [c.id]);
  return <>{listOf(c.id) ? render(merged(c)) : placeholder}</>;
}

/** « ★ Les nôtres »: by either of the two; one's own can be taken out (a second touch confirms). */
function OursList({ onPick }: { onPick: (k: string) => void }) {
  const ours = useOurs();
  const [sure, setSure] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (sure === null) return;
    const t = window.setTimeout(() => setSure(null), 3000);
    return () => window.clearTimeout(t);
  }, [sure]);
  if (!ours.length) return <p className="py-8 text-center text-sm text-text-muted">Rien encore : crée le premier dans ✎ Créer.</p>;
  return (
    <div className="flex flex-col gap-2">
      {ours.map((o) => (
        <div key={o.id} className="kao-our flex items-center gap-2 rounded-[14px] py-1 pl-1 pr-2" style={{ "--h": o.hue } as CSSProperties}>
          <button type="button" onClick={() => onPick(o.kaomoji)} className="min-w-0 flex-1 overflow-hidden rounded-[12px] px-2.5 py-2 text-left text-[16px] press">
            <Kao k={o.kaomoji} look={lookOf(o.kaomoji)} />
          </button>
          <span className="shrink-0 text-right text-[11px] text-text-muted">par {o.mine ? "toi" : o.by}</span>
          {o.mine && (
            <button
              type="button"
              onClick={() => {
                if (sure !== o.id) return setSure(o.id);
                setError(null);
                removeOurs(o.id).catch((e) => setError(e instanceof ApiError ? e.message : "Pas retiré, réessaie."));
              }}
              aria-label="Le retirer des nôtres"
              className={"shrink-0 rounded-full px-2 py-1 text-[12px] font-semibold press " + (sure === o.id ? "text-danger" : "text-text-muted")}
            >
              {sure === o.id ? "Retirer ?" : "×"}
            </button>
          )}
        </div>
      ))}
      {error && <p role="alert" className="text-center text-xs text-danger">{error}</p>}
    </div>
  );
}

/** ✎ The workshop: piece by piece (or by hand), its way of living, its way out, its colour; kept for both. */
function Workshop({ onPick, partnerName, onKept }: { onPick: (k: string) => void; partnerName: string; onKept: () => void }) {
  const [sel, setSel] = useState([0, 0, 0, 0, 0, 0, 0]);
  const [hue, setHue] = useState(HUES2[0]);
  const [rainbow, setRainbow] = useState(false);
  const [life, setLife] = useState("auto");
  /** Its way out: null, the one that goes with how it lives; "none": none. */
  const [exit, setExit] = useState<string | null>(null);
  const [hand, setHand] = useState<string | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  const made = (hand ?? buildKao(sel)).trim();
  const look: Look = { hue, body: life, mood: null, exit, rainbow };
  const lifeNow = made ? lifeOf(made, life) : "blink";
  const exitNow = exit === "none" ? null : exit && isExit(exit) ? exit : exitOf(lifeNow);
  const lifeName = (l: string) => LIVES2.find(([, v]) => v === l)?.[0] ?? l;

  const keep = () => {
    if (!made) return;
    setBusy(true);
    setSaid(null);
    addOurs(made, hue, life, exit, rainbow)
      .then(() => {
        setSaid({ ok: true, text: `Ajouté à ★ Les nôtres : chez toi et chez ${partnerName}.` });
        window.setTimeout(onKept, 1100);
      })
      .catch((e) => setSaid({ ok: false, text: e instanceof ApiError ? e.message : "Pas gardé, réessaie." }))
      .finally(() => setBusy(false));
  };
  // ▶ Its way out, tried (KaomojiBurst plays it over everything).
  const tryOut = () => {
    const el = preview.current?.querySelector<HTMLElement>(".kao");
    if (el && made) window.dispatchEvent(new CustomEvent("kao-try", { detail: { el, k: made, look } }));
  };
  // 🎲 Something made up: pieces, a way of living, a way out, a colour.
  const surprise = () => {
    setHand(null);
    setSel(PIECES.map((p, i) => (i === 6 && Math.random() < 0.5) || (i === 1 && Math.random() < 0.5) ? 0 : Math.floor(Math.random() * p.opts.length)));
    setLife(LIVES2[1 + Math.floor(Math.random() * (LIVES2.length - 1))][1]);
    const ways = Object.keys(EXITS);
    setExit(ways[Math.floor(Math.random() * ways.length)]);
    setHue(HUES2[Math.floor(Math.random() * HUES2.length)]);
    setRainbow(false);
  };
  const chip = (on: boolean) => "msg-field shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-bold press " + (on ? "msg-count--on" : "text-text-muted");

  return (
    <div className="flex flex-col gap-3">
      <div ref={preview} className="kao-workshop-stage sticky top-0 z-10 flex min-h-[96px] items-center justify-center rounded-[18px] px-3 py-3 text-[34px]" style={{ "--h": hue } as CSSProperties} aria-live="polite">
        <button type="button" onClick={tryOut} disabled={!made || !exitNow} className="msg-field absolute left-2 top-2 rounded-full px-2.5 py-1 text-[11.5px] font-bold press disabled:opacity-40">
          ▶ Sa sortie
        </button>
        <button type="button" onClick={surprise} className="msg-field absolute right-2 top-2 rounded-full px-2.5 py-1 text-[11.5px] font-bold press">
          🎲 Surprise
        </button>
        {made ? <Kao key={`${made}-${hue}-${life}-${rainbow}`} k={made} look={look} className="mt-4 max-w-full" /> : <span className="text-[14px] text-text-muted">Écris-le ci-dessous</span>}
      </div>
      {hand === null &&
        PIECES.map((s, i) => (
          <div key={i} className="flex flex-col gap-1">
            <small className="pl-0.5 text-[11px] font-bold text-text-muted">{s.name}</small>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {s.opts.map((o, j) => (
                <button
                  key={j}
                  type="button"
                  aria-label={`${s.name} : ${o || "rien"}`}
                  aria-pressed={sel[i] === j}
                  onClick={() => setSel((v) => v.map((x, k) => (k === i ? j : x)))}
                  className={"msg-field h-9 min-w-[38px] shrink-0 whitespace-nowrap rounded-xl px-2 text-[16px] press " + (sel[i] === j ? "msg-count--on" : "")}
                >
                  {o || "·"}
                </button>
              ))}
            </div>
          </div>
        ))}
      {hand === null ? (
        <button type="button" onClick={() => setHand(buildKao(sel))} className="msg-field rounded-[12px] border-dashed px-3 py-2 text-left text-[13px] text-text-muted press">
          ✎ ou écris-le à la main…
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <input
            autoFocus
            value={hand}
            maxLength={40}
            onChange={(e) => setHand(e.target.value)}
            aria-label="Ton kaomoji, à la main"
            className="msg-field min-w-0 flex-1 rounded-[12px] px-3 py-2 text-[15px] outline-none"
          />
          <button type="button" onClick={() => setHand(null)} className="shrink-0 text-[12.5px] text-text-muted press">Pièces</button>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <small className="pl-0.5 text-[11px] font-bold text-text-muted">Il vit…</small>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Façon de vivre">
          {LIVES2.map(([name, value]) => (
            <button key={value} type="button" role="radio" aria-checked={life === value} onClick={() => setLife(value)} className={chip(life === value)}>
              {value === "auto" && life === "auto" && made ? `Auto · ${lifeName(lifeNow)}` : name}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <small className="pl-0.5 text-[11px] font-bold text-text-muted">Sa sortie de l'écran</small>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Sortie de l'écran">
          <button type="button" role="radio" aria-checked={exit === null} onClick={() => setExit(null)} className={chip(exit === null)}>
            {exit === null && exitNow ? `Auto · ${EXITS[exitNow]}` : "Auto"}
          </button>
          {(Object.keys(EXITS) as (keyof typeof EXITS)[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={exit === id} onClick={() => setExit(id)} className={chip(exit === id)}>
              {EXITS[id]}
            </button>
          ))}
          <button type="button" role="radio" aria-checked={exit === "none"} onClick={() => setExit("none")} className={chip(exit === "none")}>
            Aucune
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <small className="pl-0.5 text-[11px] font-bold text-text-muted">Couleur</small>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur">
          {HUES2.map((h) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={!rainbow && hue === h}
              aria-label={`Couleur ${HUES2.indexOf(h) + 1}`}
              onClick={() => { setHue(h); setRainbow(false); }}
              style={{ "--h": h } as CSSProperties}
              className={"kao-swatch h-8 w-8 rounded-full press " + (!rainbow && hue === h ? "kao-swatch--on" : "")}
            />
          ))}
          <button type="button" role="radio" aria-checked={rainbow} aria-label="Arc-en-ciel" onClick={() => setRainbow(true)} className={"kao-swatch kao-swatch--rainbow h-8 w-8 rounded-full press " + (rainbow ? "kao-swatch--on" : "")} />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={!made || busy} onClick={keep} className="msg-field flex-1 rounded-[14px] py-2.5 text-[13.5px] font-semibold press disabled:opacity-50">
          ☆ Garder pour nous deux
        </button>
        <button type="button" disabled={!made} onClick={() => onPick(made)} className="msg-cta flex-[1.2] rounded-[14px] py-2.5 text-[13.5px] font-bold press disabled:opacity-50">
          Mettre dans le message
        </button>
      </div>
      {said && <p role={said.ok ? "status" : "alert"} className={"text-center text-xs " + (said.ok ? "text-text-muted" : "text-danger")}>{said.text}</p>}
    </div>
  );
}

/**
 * The text of a bubble: each kaomoji in its little glass capsule, of its colour and alive (still
 * text: selected and copied as written); each link a little pill (linkPills), never the raw address. A touch on a capsule makes it
 * come out of the screen (KaomojiBurst).
 */
export function kaomojiText(text: string): ReactNode[] {
  const now = recognition();
  if (textsFor !== now) {
    texts.clear();
    textsFor = now;
  }
  const known = texts.get(text);
  if (known) return known;
  const out: ReactNode[] = [];
  let last = 0;
  for (const [start, end] of kaomojiSpans(text)) {
    if (start > last) out.push(...linkPills(text.slice(last, start)));
    out.push(<Kao key={`k${start}`} k={text.slice(start, end)} className="msg-kao" />);
    last = end;
  }
  if (last < text.length) out.push(...linkPills(text.slice(last)));
  if (texts.size >= 500) texts.clear();
  texts.set(text, out);
  return out;
}

/**
 * Each text read once: the thread draws itself again often (someone writing, a reaction…), and the
 * same pieces given back let React leave them as they are. Until the readings change (ours, the
 * big catalogue come).
 */
const texts = new Map<string, ReactNode[]>();
let textsFor = "";
onMemoryTrim(() => texts.clear()); // read again when shown again
