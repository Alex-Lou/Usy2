import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { linkify } from "../../components/rich/links";
import { build, EYES, KAOMOJI, keepFavourite, MOODS, readFavourites, readRecent, SLOTS } from "./kaomoji";

const ATELIER = "✎ Atelier";

/**
 * (◕ᴗ◕) The drawer: kaomoji by mood (and my favourites, the last ones used), and the workshop to
 * compose one (each box touched changes; « ☆ Garder » keeps it among my favourites).
 */
export function KaomojiDrawer({ onPick, onClose }: { onPick: (k: string) => void; onClose: () => void }) {
  const [favs, setFavs] = useState(readFavourites);
  const recent = readRecent();
  const tabs = [...(favs.length ? ["★ Favoris"] : []), ...(recent.length ? ["Récents"] : []), ...Object.keys(MOODS), ATELIER];
  const [tab, setTab] = useState(tabs[0]);
  const [sel, setSel] = useState([1, 0, 0, 1, 1]);
  const [kept, setKept] = useState(false);
  const made = build(sel);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const list = tab === "★ Favoris" ? favs : tab === "Récents" ? recent : MOODS[tab] ?? [];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Kaomoji"
        onClick={(e) => e.stopPropagation()}
        className="msg-sheet flex max-h-[60dvh] w-full max-w-lg flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)] shadow-lg animate-pop"
      >
        <div className="mx-auto mb-1 mt-2 h-1 w-10 shrink-0 rounded-full bg-border" aria-hidden="true" />
        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-3 py-2" role="tablist">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={"msg-field shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-bold press " + (tab === t ? "msg-count--on" : "text-text-muted")}
            >
              {t}
            </button>
          ))}
        </div>
        {tab !== ATELIER ? (
          <div className="grid min-h-0 grid-cols-2 gap-2 overflow-y-auto px-3 pb-4 pt-1">
            {list.map((k) => (
              <button key={k} type="button" onClick={() => onPick(k)} className="msg-field truncate rounded-[14px] px-2 py-2.5 text-[14px] press">
                {k}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-3 overflow-y-auto px-3 pb-4 pt-1">
            <p className="py-2 text-center text-[28px] tracking-wide" aria-live="polite">{made}</p>
            <div className="grid grid-cols-5 gap-1.5">
              {SLOTS.map((s, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setKept(false);
                      setSel((v) => v.map((x, k) => (k === i ? (x + 1) % s.opts.length : x)));
                    }}
                    aria-label={`Changer : ${s.name}`}
                    className="msg-field h-10 w-full rounded-xl text-[16px] press"
                  >
                    {s.opts[sel[i]] || "·"}
                  </button>
                  <small className="text-[10.5px] text-text-muted">{s.name}</small>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  keepFavourite(made);
                  setFavs(readFavourites());
                  setKept(true);
                }}
                className="msg-field flex-1 rounded-[14px] py-2.5 text-[13.5px] font-semibold press"
              >
                {kept ? "★ Gardé" : "☆ Garder"}
              </button>
              <button type="button" onClick={() => onPick(made)} className="msg-cta flex-[1.4] rounded-[14px] py-2.5 text-[13.5px] font-bold press">
                Mettre dans le message
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/**
 * The text of a bubble: each kaomoji in its little glass capsule, its eyes blinking (still text:
 * selected and copied as written); links as usual around them.
 */
export function kaomojiText(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  KAOMOJI.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = KAOMOJI.exec(text)) !== null) {
    if (!m[0]) {
      KAOMOJI.lastIndex++;
      continue;
    }
    if (m.index > last) out.push(...linkify(text.slice(last, m.index)));
    out.push(
      <span key={`k${m.index}`} className="msg-kao">
        {[...m[0]].map((c, i) => (EYES.has(c) ? <span key={i} className="msg-kao-eye">{c}</span> : c))}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(...linkify(text.slice(last)));
  return out;
}
