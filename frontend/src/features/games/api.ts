import { apiRequest } from "../../lib/api/client";
import type { GamesState, GameType } from "./types";

export function getGame(type: GameType): Promise<GamesState> {
  return apiRequest<GamesState>(`/api/games/${type}`);
}

export function startGame(type: GameType): Promise<GamesState> {
  return apiRequest<GamesState>(`/api/games/${type}/start`, { method: "POST" });
}

/** 🐍 Our bests at Snake (theirs null: never played since it is kept). */
export interface SnakeBests {
  mine: number;
  theirs: number | null;
  theirName: string | null;
}

export function getSnakeBests(): Promise<SnakeBests> {
  return apiRequest<SnakeBests>("/api/games/snake/best");
}

/** A game ended with that score: kept if it is my best. */
export function recordSnake(score: number): Promise<SnakeBests> {
  return apiRequest<SnakeBests>("/api/games/snake/best", { method: "PUT", body: { score } });
}

/** Whether the other one is looking at the app right now. */
export function getPartnerPresence(): Promise<{ online: boolean }> {
  return apiRequest<{ online: boolean }>("/api/presence/partner");
}
