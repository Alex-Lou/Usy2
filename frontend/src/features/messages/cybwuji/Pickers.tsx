import { useEffect, useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import { CAST, codeOf, FACES, GESTURE_WORDS, gesturesOf, parseCybwuji, type Accent, type Who } from "./codes";
import { CybwujiFace } from "./Cybwuji";

/** One alive at a time among n (its turn every few seconds); none when the phone asks for less motion. */
function useTurn(n: number, ms: number): number {
  const [turn, setTurn] = useState(-1);
  useEffect(() => {
    if (!n || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setTurn((x) => (x + 1 + Math.floor(Math.random() * (n - 1))) % n), ms);
    return () => window.clearInterval(t);
  }, [n, ms]);
  return turn;
}

/** A face's little shape (never words), in its colour or the theme's. */
export function AccentMark({ accent, who, theme, size = 15, className = "" }: { accent: Accent; who: Who; theme: boolean; size?: number; className?: string }) {
  const colour = theme ? "var(--msg-accent)" : `hsl(${CAST.find((c) => c.id === who)!.hue} 95% 70%)`;
  const common = { width: size, height: size, "aria-hidden": true, className: "cyb-accent " + className, style: { color: colour } } as const;
  if (accent === "heart") return <svg viewBox="0 0 24 24" {...common}><path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10z" fill="currentColor" /></svg>;
  if (accent === "spark") return <svg viewBox="0 0 24 24" {...common}><path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z" fill="currentColor" /></svg>;
  if (accent === "drop") return <svg viewBox="0 0 12 16" {...common}><path d="M6 1C6 1 1 7.5 1 10.5a5 5 0 0 0 10 0C11 7.5 6 1 6 1z" fill="currentColor" /></svg>;
  if (accent === "moon") return <svg viewBox="0 0 24 24" {...common}><path d="M15 3a9 9 0 1 0 6 13A7.5 7.5 0 0 1 15 3z" fill="currentColor" /></svg>;
  return <svg viewBox="0 0 24 24" {...common}><path d="M5 14c2-5 4-9 7-9M9 17c2-4 5-8 9-9M14 20c2-3 4-5 7-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>;
}

/**
 * The row the little arrow unrolls under the emojis: our own emojis, my companion's faces (love,
 * laughter, surprise, sadness, good night, hello), each with its little shape.
 */
export function CybwujiRow({ who, current, theme, onPick }: { who: Who; current: string | null; theme: boolean; onPick: (code: string) => void }) {
  const turn = useTurn(FACES.length, 2200);
  const name = CAST.find((c) => c.id === who)!.name;
  return (
    <div className="flex h-16 items-start justify-between border-t border-dashed border-border px-2.5 pt-1">
      {FACES.map((f, i) => {
        const code = codeOf(who, f.gesture);
        return (
          <button
            key={code}
            type="button"
            onClick={() => onPick(code)}
            aria-label={`Réagir avec ${name}, ${GESTURE_WORDS[f.gesture]}`}
            aria-pressed={current === code}
            className={"relative flex w-[46px] flex-col items-center rounded-[14px] press " + (current === code ? "bg-primary/20" : "")}
          >
            <CybwujiFace who={who} gesture={f.gesture} size={40} frame="head" live={turn === i} theme={theme} />
            {f.accent && <AccentMark accent={f.accent} who={who} theme={theme} className="absolute right-0 top-0" />}
            <span className="mt-0.5 text-[9.5px] font-semibold leading-none text-text-muted">{f.word}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The arrow's little face (my companion, still) and its chevron. */
export function CybwujiArrow({ who, open, theme }: { who: Who; open: boolean; theme: boolean }) {
  return (
    <span className="relative grid h-full w-full place-items-center">
      <CybwujiFace who={who} size={24} frame="head" theme={theme} className="-mt-1.5" />
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" className={"absolute bottom-0.5 left-1/2 -ml-1.5 transition-transform duration-300 " + (open ? "rotate-180" : "")}>
        <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/**
 * The « + » side of them: one tab per Cybwuji, its seven gestures. {@code recents} (the stickers):
 * a « Récents » tab first, open when there are some. {@code verb}: what a touch does, for screen readers.
 */
export function CybwujiPane({ theme, onPick, recents, verb = "Réagir avec" }: { theme: boolean; onPick: (code: string) => void; recents?: string[]; verb?: string }) {
  const [who, setWho] = useState<Who | "recents">(recents?.length ? "recents" : "miko");
  const tiles = (who === "recents" ? (recents ?? []).map(parseCybwuji).filter((c) => c !== null) : gesturesOf(who).map((g) => ({ who, gesture: g })));
  const turn = useTurn(tiles.length, 1700);
  return (
    <>
      <div className="flex shrink-0 gap-1 border-b border-border px-2.5 pb-1.5" role="tablist" aria-label="Cybwuji">
        {recents && (
          <button
            type="button"
            role="tab"
            aria-selected={who === "recents"}
            onClick={() => setWho("recents")}
            className={"flex flex-1 flex-col items-center rounded-xl pb-1 text-[10px] font-bold press " + (who === "recents" ? "bg-primary/15 text-text" : "text-text-muted")}
          >
            <span className="grid h-8 w-8 place-items-center"><Icon name="clock" size={18} /></span>
            Récents
          </button>
        )}
        {CAST.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={who === c.id}
            onClick={() => setWho(c.id)}
            className={"flex flex-1 flex-col items-center rounded-xl pb-1 text-[10px] font-bold press " + (who === c.id ? "bg-primary/15 text-text" : "text-text-muted")}
          >
            <CybwujiFace who={c.id} size={32} theme={theme} />
            {c.name}
          </button>
        ))}
      </div>
      <div className="grid min-h-0 grid-cols-4 content-start gap-1.5 overflow-y-auto p-2.5">
        {tiles.map((t, i) => (
          <button
            key={`${t.who}.${t.gesture}`}
            type="button"
            onClick={() => onPick(codeOf(t.who, t.gesture))}
            aria-label={`${verb} ${CAST.find((c) => c.id === t.who)!.name}, ${GESTURE_WORDS[t.gesture]}`}
            className="msg-field flex flex-col items-center rounded-2xl pb-1.5 pt-1 text-[10.5px] font-semibold text-text-muted press"
          >
            <CybwujiFace who={t.who} gesture={t.gesture} size={52} live={turn === i} theme={theme} />
            {GESTURE_WORDS[t.gesture]}
          </button>
        ))}
        {who === "recents" && tiles.length === 0 && (
          <p className="col-span-4 px-2 py-6 text-center text-[13px] text-text-muted">Tes derniers stickers viendront ici.</p>
        )}
      </div>
    </>
  );
}

/**
 * Under a message, the Cybwuji that reacted: just their head, small, no pill (each code once; a
 * little 2 when both chose the same). A touch opens the reactions, as the pill does.
 */
export function ReactionHeads({ codes, theme, onOpen }: { codes: string[]; theme: boolean; onOpen: () => void }) {
  const counts = new Map<string, number>();
  for (const c of codes) counts.set(c, (counts.get(c) ?? 0) + 1);
  return (
    <>
      {[...counts].map(([code, n]) => {
        const c = parseCybwuji(code);
        if (!c) return null;
        return (
          <button
            key={code}
            type="button"
            onClick={onOpen}
            aria-label={`Réaction : ${CAST.find((x) => x.id === c.who)!.name}, ${GESTURE_WORDS[c.gesture]}${n > 1 ? ", deux fois" : ""}`}
            className="cyb-head relative -mt-1.5 grid h-6 w-6 place-items-center press"
          >
            <CybwujiFace who={c.who} gesture={c.gesture} size={24} frame="mark" plays={3} theme={theme} />
            {n > 1 && <span className="absolute -bottom-1 -right-1 text-[9.5px] font-bold text-text-muted">{n}</span>}
          </button>
        );
      })}
    </>
  );
}
