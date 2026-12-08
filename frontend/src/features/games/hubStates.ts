import { useCallback, useEffect, useState } from "react";
import { useOnRefresh } from "../../lib/refresh";
import { getDaily } from "../crossword/api";
import { getCurrentLive, isActive } from "../live/api";
import { getNaval } from "../naval/api";
import { cellName } from "../naval/Board";
import { getNous } from "../nous/api";
import { listGames as listPetitBac } from "../petitbac/api";
import { getChallenges } from "../quiz/api";
import { getGame as getMorpion, getPartnerPresence, getSnakeBests, recordSnake } from "./api";
import type { NeonName } from "../../components/ui/Neon";

/*
 * ✨ Where each game is, for its tile (docs/maquettes: « MemoCat vivant, la suite »): whose turn,
 * her last move, the score between us, today's grid. Only what the server already says; a call that
 * fails just leaves its tile as it was.
 */

export type Pill = { text: string; kind: "mine" | "her" | "day" };
export type Vis =
  | { kind: "radar"; hit: boolean }
  | { kind: "ttt"; board: (string | null)[] }
  | { kind: "grid"; progress: number };

export interface TileState {
  pill?: Pill;
  /** What happened last, in a few words. */
  line?: string;
  /** The score between us (« 5 – 3 pour toi »). */
  score?: string;
  /** The neon sign before the score (a streak, a lead). */
  scoreSign?: NeonName;
  vis?: Vis;
  /** It waits for me: the tile goes up, outlined. */
  mine?: boolean;
}

export interface HubStates {
  tiles: Record<string, TileState>;
  /** Today's « Nous deux » question: she answered it and I have not guessed it yet. */
  nousDaily: boolean;
  partnerName: string | null;
}

/** My best at Snake as kept on this phone (SnakePage, before the server kept it). */
function localBest(): number {
  try {
    return Number(localStorage.getItem("memocat.snake.best")) || 0;
  } catch {
    return 0;
  }
}

const scoreOf = (me: number, them: number) =>
  me + them === 0 ? undefined : `${me} – ${them}${me > them ? " pour toi" : me < them ? " pour {her}" : ""}`;

/** The last states read, for a minute: the home and the Jeux page share them instead of asking again. */
let lastRead: { meId: number | undefined; at: number; states: HubStates } | null = null;
const FRESH_MS = 60_000;

export function useHubStates(meId: number | undefined): HubStates {
  const [states, setStates] = useState<HubStates>(() =>
    lastRead && lastRead.meId === meId ? lastRead.states : { tiles: {}, nousDaily: false, partnerName: null },
  );
  const load = useCallback((force = false) => {
    if (!force && lastRead && lastRead.meId === meId && Date.now() - lastRead.at < FRESH_MS) return setStates(lastRead.states);
    const tiles: Record<string, TileState> = {};
    let nousDaily = false;
    let partnerName: string | null = null;
    let online = false;
    const calls = [
      listPetitBac().then((games) => {
        const n = games.filter((g) => g.status === "a-toi" || g.status === "a-valider").length;
        const last = [...games].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))[0];
        tiles["/jeux/petit-bac"] = {
          pill: n > 0 ? { text: n > 1 ? `${n} à toi` : "À toi", kind: "mine" } : last?.status === "attente" || last?.status === "attente-validation" ? { text: "Son tour", kind: "her" } : undefined,
          score: last ? scoreOf(last.myTotal, last.theirTotal) : undefined,
          mine: n > 0,
        };
      }),
      getNaval().then((v) => {
        if (!v) return;
        const mine = (v.status === "playing" && v.turnId === v.meId) || (v.status === "placing" && !v.mePlaced);
        const hers = v.status === "playing" && v.turnId !== v.meId;
        const theirs = v.last && v.last.by !== v.meId ? v.last : null;
        tiles["/jeux/bataille"] = {
          pill: mine ? { text: "À toi", kind: "mine" } : hers ? { text: "Son tour", kind: "her" } : undefined,
          line: theirs && v.status === "playing" ? `{her} a tiré en ${cellName(theirs.cell)}… ${theirs.sunk ? "coulé !" : theirs.hit ? "touché." : "à l'eau."}` : undefined,
          score: scoreOf(v.myWins, v.theirWins),
          vis: v.status === "playing" ? { kind: "radar", hit: !!theirs?.hit } : undefined,
          mine,
        };
      }),
      getDaily().then((d) => {
        tiles["/jeux/mots-fleches"] = {
          pill: d.finished ? undefined : { text: "du jour", kind: "day" },
          line: d.finished ? "Grille du jour finie." : d.progress > 0 ? `Grille du jour à ${d.progress} %` : undefined,
          score: d.streak > 1 ? `${d.streak} jours` : undefined,
          scoreSign: d.streak > 1 ? "serie" : undefined,
          vis: d.finished ? undefined : { kind: "grid", progress: d.progress },
        };
      }),
      getMorpion("morpion").then((s) => {
        const g = s.game, me = s.scores.find((x) => x.userId === meId);
        const active = g?.status === "active";
        const mine = active && g!.turnUserId === meId;
        tiles["/jeux/morpion"] = {
          pill: active ? (mine ? { text: "À toi", kind: "mine" } : { text: "Son tour", kind: "her" }) : undefined,
          score: me ? scoreOf(me.wins, me.losses) : undefined,
          vis: active ? { kind: "ttt", board: g!.board } : undefined,
          mine,
        };
      }),
      getChallenges().then((c) => {
        const toPlay = c.items.filter((x) => x.status === "play").length;
        tiles["/jeux/quiz"] = {
          pill: toPlay ? { text: toPlay > 1 ? `${toPlay} défis` : "Un défi", kind: "mine" } : undefined,
          line: toPlay ? `{her} t'a lancé ${toPlay > 1 ? `${toPlay} défis` : "un défi"}.` : undefined,
          score: scoreOf(c.wins, c.losses),
          mine: toPlay > 0,
        };
      }),
      getCurrentLive().then((g) => {
        if (!g || !isActive(g)) return;
        const host = g.hostId === meId;
        const waitsMe = g.status === "invited" && !host;
        tiles["/jeux/direct"] = {
          pill: waitsMe ? { text: "Invitation", kind: "mine" } : { text: "En cours", kind: "day" },
          line: g.status === "playing" ? `${g.label} · question ${g.index + 1}/${g.total}` : g.label,
          score: g.status === "invited" ? undefined : `${host ? g.hostScore : g.guestScore} – ${host ? g.guestScore : g.hostScore}`,
          mine: waitsMe,
        };
      }),
      getSnakeBests().then((b) => {
        const mine = Math.max(b.mine, localBest());
        if (localBest() > b.mine) recordSnake(localBest()).catch(() => {}); // (a record from before it was kept)
        if (!mine && b.theirs == null) return;
        tiles["/jeux/snake"] = {
          line: `Ton record : ${mine}.${b.theirs != null ? ` {her} : ${b.theirs}.` : ""}`,
          score: b.theirs != null && mine !== b.theirs ? (mine > b.theirs ? "Tu mènes" : "{her} mène") : undefined,
          scoreSign: b.theirs != null && mine !== b.theirs ? "victoire" : undefined,
        };
      }),
      getPartnerPresence().then((p) => void (online = p.online)),
      getNous().then((n) => {
        nousDaily = n.dailyTheirs && !n.dailyGuessed;
        partnerName = n.partnerName;
      }),
      getChallenges().then((c) => void (partnerName ??= c.partnerName)),
    ];
    void Promise.allSettled(calls).then(() => {
      // Her name in the lines (never « elle »: either of us reads them).
      if (online && !tiles["/jeux/direct"]) tiles["/jeux/direct"] = { pill: { text: "{her} est là", kind: "day" }, line: "Un duel ? {her} est sur MemoCat." }; // (a game going on says more)
      const her = partnerName ?? "L'autre";
      const named = (t?: string) => t?.split("{her}").join(her);
      for (const t of Object.values(tiles)) Object.assign(t, { line: named(t.line), score: named(t.score), pill: t.pill && { ...t.pill, text: named(t.pill.text)! } });
      const next = { tiles, nousDaily, partnerName };
      lastRead = { meId, at: Date.now(), states: next };
      setStates(next);
    });
  }, [meId]);
  useEffect(() => load(), [load]);
  const again = useCallback(() => load(true), [load]);
  useOnRefresh(again); // (back after a while: read again)
  return states;
}
