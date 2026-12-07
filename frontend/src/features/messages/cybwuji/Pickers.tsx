import { useEffect, useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import { usePageVisible } from "../../../hooks/usePageVisible";
import { CAST, codeOf, GESTURE_WORDS, ownOf, parseCybwuji, REACTION_ROW, sharedOf, type Gesture, type Who } from "./codes";
import { CybwujiFace } from "./Cybwuji";

/** One alive at a time among n (its turn every few seconds); none when the phone asks for less motion. */
function useTurn(n: number, ms: number): number {
  const [turn, setTurn] = useState(-1);
  const visible = usePageVisible();
  useEffect(() => {
    if (!n || !visible || matchMedia("(prefers-reduced-motion: reduce)").matches) return; // out of sight: no turns
    const t = window.setInterval(() => setTurn((x) => (x + 1 + Math.floor(Math.random() * (n - 1))) % n), ms);
    return () => window.clearInterval(t);
  }, [n, ms, visible]);
  return turn;
}

/**
 * The row the little arrow unrolls under the emojis: the same moods as them (Miko's kiss, Mochi
 * laughing, Pip surprised, Nuage sad, Bulle waving), and Luna's good night.
 */
export function CybwujiRow({ current, theme, onPick }: { current: string | null; theme: boolean; onPick: (code: string, from: DOMRect) => void }) {
  const turn = useTurn(REACTION_ROW.length, 2200);
  return (
    <div className="flex h-16 items-start justify-between border-t border-dashed border-border px-2.5 pt-1">
      {REACTION_ROW.map((r, i) => {
        const code = codeOf(r.who, r.gesture);
        const name = CAST.find((c) => c.id === r.who)!.name;
        return (
          <button
            key={code}
            type="button"
            onClick={(e) => onPick(code, e.currentTarget.getBoundingClientRect())}
            aria-label={`Réagir avec ${name}, ${GESTURE_WORDS[r.gesture]}`}
            aria-pressed={current === code}
            className={"flex w-[46px] flex-col items-center rounded-[14px] press " + (current === code ? "bg-primary/20" : "")}
          >
            <CybwujiFace who={r.who} gesture={r.gesture} size={40} live={turn === i} theme={theme} />
            <span className="-mt-0.5 text-[9.5px] font-semibold text-text-muted">{r.word}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The arrow's little face (Bulle, still) and its chevron. */
export function CybwujiArrow({ open, theme }: { open: boolean; theme: boolean }) {
  return (
    <span className="relative grid h-full w-full place-items-center">
      <CybwujiFace who="bulle" size={24} theme={theme} className="-mt-1.5" />
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" className={"absolute bottom-0.5 left-1/2 -ml-1.5 transition-transform duration-300 " + (open ? "rotate-180" : "")}>
        <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/**
 * The « + » side of them: one tab per Cybwuji, its own gestures first, then the shared ones (each
 * its own way). In turn, one tile plays its gesture (once; still when the phone asks for less motion).
 * {@code recents} (the stickers): a « Récents » tab first, open when there are some. {@code verb}: what
 * a touch does, for screen readers.
 */
export function CybwujiPane({ theme, onPick, recents, verb = "Réagir avec" }: { theme: boolean; onPick: (code: string, from: DOMRect) => void; recents?: string[]; verb?: string }) {
  const [who, setWho] = useState<Who | "recents">(recents?.length ? "recents" : "miko");
  type Tile = { who: Who; gesture: Gesture };
  const own: Tile[] = who === "recents" ? (recents ?? []).map(parseCybwuji).filter((c) => c !== null) : ownOf(who).map((g) => ({ who, gesture: g }));
  const shared: Tile[] = who === "recents" ? [] : sharedOf(who).map((g) => ({ who, gesture: g }));
  const tiles = [...own, ...shared];
  const turn = useTurn(tiles.length, 2600);
  /* How many turns each tile had: a new one plays it again. */
  const [rounds, setRounds] = useState<Record<string, number>>({});
  const turnKey = turn >= 0 && tiles[turn] ? codeOf(tiles[turn].who, tiles[turn].gesture) : null;
  useEffect(() => {
    if (turnKey) setRounds((r) => ({ ...r, [turnKey]: (r[turnKey] ?? 0) + 1 }));
  }, [turn]); // (each new turn, even back on the same tile later)

  const tile = (t: Tile, i: number) => {
    const code = codeOf(t.who, t.gesture);
    return (
      <button
        key={code}
        type="button"
        onClick={(e) => onPick(code, e.currentTarget.getBoundingClientRect())}
        aria-label={`${verb} ${CAST.find((c) => c.id === t.who)!.name}, ${GESTURE_WORDS[t.gesture]}`}
        className="msg-field flex flex-col items-center rounded-2xl pb-1.5 pt-1 text-[10.5px] font-semibold leading-tight text-text-muted press"
      >
        <CybwujiFace who={t.who} gesture={t.gesture} size={52} live={turn === i} replay={rounds[code] ?? 0} theme={theme} />
        <span className="px-0.5 text-center">{GESTURE_WORDS[t.gesture]}</span>
      </button>
    );
  };
  const heading = (text: string) => <p className="col-span-4 px-1 pt-0.5 text-[10.5px] font-bold uppercase tracking-wide text-text-muted">{text}</p>;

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
        {who === "recents" ? (
          own.map(tile)
        ) : (
          <>
            {heading("Ses gestes")}
            {own.map(tile)}
            {heading("À sa façon")}
            {shared.map((t, i) => tile(t, own.length + i))}
          </>
        )}
        {who === "recents" && tiles.length === 0 && (
          <p className="col-span-4 px-2 py-6 text-center text-[13px] text-text-muted">Tes derniers stickers viendront ici.</p>
        )}
      </div>
    </>
  );
}
