import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { linkify } from "../../components/rich/links";
import { ApiError } from "../../lib/api/client";
import {
  build, HUES, kaomojiParts, kaomojiPattern, LIVES, lookOf, MOODS, moodsFor, readFavourites, readRecent, SLOTS,
  type Body, type Look,
} from "./kaomoji";
import { addOurs, refreshOurs, removeOurs, useOurs } from "./kaomojiOurs";

/**
 * Alive only while seen: a kaomoji out of sight (up in the history, down in the drawer) stays still
 * (messages.css: .kao[data-live]), so hundreds of them cost the phone nothing. One watcher for all.
 */
let sight: IntersectionObserver | null = null;
function watchAlive(el: Element): () => void {
  if (typeof IntersectionObserver === "undefined") {
    el.setAttribute("data-live", "");
    return () => {};
  }
  if (!sight) sight = new IntersectionObserver((seen) => seen.forEach((e) => e.target.toggleAttribute("data-live", e.isIntersecting)), { rootMargin: "40px" });
  const watcher = sight;
  watcher.observe(el);
  return () => watcher.unobserve(el);
}

/** A kaomoji in its colour, alive its way while on the screen; still plain text (selected and copied as written). */
export function Kao({ k, look, className = "" }: { k: string; look?: Look; className?: string }) {
  const l = look ?? lookOf(k);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => (ref.current ? watchAlive(ref.current) : undefined), []);
  const parts = useMemo(() => kaomojiParts(k, l.body), [k, l.body]);
  return (
    <span ref={ref} className={`kao ${l.body ? `kao-${l.body}` : ""} ${className}`} style={{ "--h": l.hue } as CSSProperties} data-kao={k}>
      {parts.map((p, i) => (p.life ? <i key={i} className={`kao-${p.life}`}>{p.sign}</i> : p.sign))}
    </span>
  );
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

/**
 * (◕ᴗ◕) The drawer. Half the screen at first; pulled up by its handle (or touched), nearly all of it,
 * with a search and every mood one after the other. Each kaomoji in its colour. « ★ Les nôtres »:
 * the ones made in the workshop, by either of the two; « ✎ Atelier »: make one, piece by piece or by
 * hand, its colour and its way of living, and keep it for both. It is the first tab, so it is seen;
 * {@code startTab} "atelier": opened on it, tall (« ✎ Créer » in Options).
 */
export function KaomojiDrawer({ onPick, onClose, partnerName, startTab }: { onPick: (k: string) => void; onClose: () => void; partnerName: string; startTab?: "atelier" }) {
  const ours = useOurs();
  useEffect(() => void refreshOurs(), []);
  const recent = useMemo(readRecent, []);
  const favs = useMemo(readFavourites, []);
  const [tall, setTall] = useState(startTab === "atelier");
  const [tab, setTab] = useState<string>(() => (startTab === "atelier" ? ATELIER : ours.length ? NOUS : recent.length ? RECENT : MOODS[0].id));
  const [query, setQuery] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const tabsRow = useRef<HTMLDivElement>(null);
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

  const special = tab === ATELIER || tab === NOUS || tab === RECENT || tab === FAVS;
  const shownMoods = tall && !special ? moodsFor(query) : [];
  // Tall, on the moods: a tab touched scrolls to its mood; scrolling lights the mood in view.
  const choose = (id: string) => {
    setTab(id);
    if (tall && !(id === ATELIER || id === NOUS || id === RECENT || id === FAVS)) {
      requestAnimationFrame(() => {
        const sec = body.current?.querySelector<HTMLElement>(`[data-mood="${id}"]`);
        if (!sec || !body.current) return;
        const top = sec.offsetTop - body.current.offsetTop;
        // Near: it glides there; far: it jumps (gliding past every mood would draw them all).
        body.current.scrollTo({ top, behavior: Math.abs(top - body.current.scrollTop) > 1200 ? "auto" : "smooth" });
      });
    }
  };
  const onScroll = () => {
    if (!tall || special || !body.current) return;
    const top = body.current.scrollTop + body.current.offsetTop + 12;
    let current = shownMoods[0]?.id;
    body.current.querySelectorAll<HTMLElement>("[data-mood]").forEach((s) => {
      if (s.offsetTop <= top) current = s.dataset.mood ?? current;
    });
    if (current && current !== tab) setTab(current);
  };
  useEffect(() => {
    tabsRow.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [tab]);

  const tabs: { id: string; label: string; hue: number }[] = [
    { id: ATELIER, label: "✎ Créer", hue: 155 },
    ...(ours.length ? [{ id: NOUS, label: "★ Les nôtres", hue: 48 }] : []),
    ...(recent.length ? [{ id: RECENT, label: "Récents", hue: 155 }] : []),
    ...(favs.length ? [{ id: FAVS, label: "☆ Favoris", hue: 48 }] : []),
    ...MOODS.map((m) => ({ id: m.id, label: `${m.icon} ${m.name}`, hue: m.hue })),
  ];
  const tile = (k: string, look?: Look, under?: ReactNode) => (
    <button key={k} type="button" onClick={() => onPick(k)} className="kao-tile msg-field flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-[14px] px-1 py-2.5 press" style={{ "--h": (look ?? lookOf(k)).hue } as CSSProperties}>
      <Kao k={k} look={look} className="max-w-full overflow-hidden" />
      {under}
    </button>
  );
  const grid = (children: ReactNode) => <div className={"grid gap-2 " + (tall ? "grid-cols-3 text-[14px]" : "grid-cols-2 text-[15px]")}>{children}</div>;

  let content: ReactNode;
  if (tab === ATELIER) content = <Workshop onPick={onPick} partnerName={partnerName} onKept={() => setTab(NOUS)} />;
  else if (tab === NOUS) content = <OursList onPick={onPick} />;
  else if (tab === RECENT) content = grid(recent.map((k) => tile(k)));
  else if (tab === FAVS) content = grid(favs.map((k) => tile(k)));
  else if (!tall) content = grid(MOODS.find((m) => m.id === tab)?.list.map((k) => tile(k)));
  else if (!shownMoods.length) content = <p className="py-8 text-center text-sm text-text-muted">Aucune humeur pour « {query} ».</p>;
  else {
    // The first moods at once, the others as the finger brings them near.
    content = shownMoods.map((m, i) => (
      <section key={m.id} data-mood={m.id} className="mb-3" style={{ "--h": m.hue } as CSSProperties}>
        <h3 className="kao-head mb-1.5 ml-0.5 flex items-center gap-1.5 text-[12.5px] font-bold">
          {m.icon} {m.name} <span className="font-semibold text-text-muted">{m.list.length}</span>
        </h3>
        {i < 2 ? grid(m.list.map((k) => tile(k))) : <Later root={body} rows={Math.ceil(m.list.length / 3)}>{() => grid(m.list.map((k) => tile(k)))}</Later>}
      </section>
    ));
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        ref={sheet}
        role="dialog"
        aria-label="Kaomoji"
        onClick={(e) => e.stopPropagation()}
        style={{ height: dragH ?? (tall ? "92dvh" : "52dvh") }}
        className={"msg-sheet flex w-full max-w-lg flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)] shadow-lg animate-pop " + (dragH === null ? "kao-sheet-settle" : "")}
      >
        <button type="button" {...grab} aria-label={tall ? "Redescendre le tiroir" : "Agrandir le tiroir"} className="flex shrink-0 touch-none flex-col items-center gap-1 pb-1.5 pt-2">
          <span className="h-1.5 w-11 rounded-full bg-border" aria-hidden="true" />
          {!tall && <span className="text-[10.5px] text-text-muted">Tire vers le haut</span>}
        </button>
        {tall && !special && (
          <label className="msg-field mx-3 mb-2 flex shrink-0 items-center gap-2 rounded-[14px] px-3 py-2 text-[13.5px]">
            <span aria-hidden="true" className="text-text-muted">⌕</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher : câlin, dodo, chat…"
              aria-label="Chercher une humeur"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-muted"
            />
          </label>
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
          {content}
        </div>
      </div>
    </div>,
    document.body,
  );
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
            <Kao k={o.kaomoji} look={{ hue: o.hue, body: o.life as Body, mood: "nous" }} />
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

/** ✎ The workshop: piece by piece (or by hand), its colour, its way of living; kept for both. */
function Workshop({ onPick, partnerName, onKept }: { onPick: (k: string) => void; partnerName: string; onKept: () => void }) {
  const [sel, setSel] = useState([0, 0, 0, 0, 0, 0]);
  const [hue, setHue] = useState(HUES[0]);
  const [body, setBody] = useState<Body>("");
  const [hand, setHand] = useState<string | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const made = (hand ?? build(sel)).trim();
  const look: Look = { hue, body, mood: null };

  const keep = () => {
    if (!made) return;
    setBusy(true);
    setSaid(null);
    addOurs(made, hue, body)
      .then(() => {
        setSaid({ ok: true, text: `Ajouté à ★ Les nôtres : chez toi et chez ${partnerName}.` });
        window.setTimeout(onKept, 1100);
      })
      .catch((e) => setSaid({ ok: false, text: e instanceof ApiError ? e.message : "Pas gardé, réessaie." }))
      .finally(() => setBusy(false));
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="kao-preview flex min-h-[64px] items-center justify-center py-2 text-[30px]" aria-live="polite">
        {made ? <Kao key={`${made}-${hue}-${body}`} k={made} look={look} /> : <span className="text-[14px] text-text-muted">Écris-le ci-dessous</span>}
      </p>
      {hand === null &&
        SLOTS.map((s, i) => (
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
                  className={"msg-field h-9 min-w-[38px] shrink-0 rounded-xl px-2 text-[16px] press " + (sel[i] === j ? "msg-count--on" : "")}
                >
                  {o || "·"}
                </button>
              ))}
            </div>
          </div>
        ))}
      <div className="flex flex-col gap-1">
        <small className="pl-0.5 text-[11px] font-bold text-text-muted">Couleur</small>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur">
          {HUES.map((h) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={hue === h}
              aria-label={`Couleur ${HUES.indexOf(h) + 1}`}
              onClick={() => setHue(h)}
              style={{ "--h": h } as CSSProperties}
              className={"kao-swatch h-8 w-8 rounded-full press " + (hue === h ? "kao-swatch--on" : "")}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <small className="pl-0.5 text-[11px] font-bold text-text-muted">Il vit…</small>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Façon de vivre">
          {LIVES.map((l) => (
            <button
              key={l.name}
              type="button"
              role="radio"
              aria-checked={body === l.body}
              onClick={() => setBody(l.body)}
              className={"msg-field rounded-full px-3 py-1.5 text-[12.5px] font-bold press " + (body === l.body ? "msg-count--on" : "text-text-muted")}
            >
              {l.name}
            </button>
          ))}
        </div>
      </div>
      {hand === null ? (
        <button type="button" onClick={() => setHand(build(sel))} className="msg-field rounded-[12px] border-dashed px-3 py-2 text-left text-[13px] text-text-muted press">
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
 * text: selected and copied as written); links as usual around them. A touch on a capsule makes it
 * come out of the screen (KaomojiBurst).
 */
export function kaomojiText(text: string): ReactNode[] {
  const re = kaomojiPattern();
  if (textsFor !== re) {
    texts.clear();
    textsFor = re;
  }
  const known = texts.get(text);
  if (known) return known;
  const out: ReactNode[] = [];
  let last = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (!m[0]) {
      re.lastIndex++;
      continue;
    }
    if (m.index > last) out.push(...linkify(text.slice(last, m.index)));
    out.push(<Kao key={`k${m.index}`} k={m[0]} className="msg-kao" />);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(...linkify(text.slice(last)));
  if (texts.size >= 500) texts.clear();
  texts.set(text, out);
  return out;
}

/**
 * Each text read once: the thread draws itself again often (someone writing, a reaction…), and the
 * same pieces given back let React leave them as they are. Until the pattern changes (ours).
 */
const texts = new Map<string, ReactNode[]>();
let textsFor: RegExp | null = null;
