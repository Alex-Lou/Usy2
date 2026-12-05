import { joinLive, listen, onLiveStatus, publishLive } from "../../lib/api/live";
import type { GamesState } from "./types";

/**
 * The games on the app's live connection (lib/api/live): /topic/games (the server broadcasts the
 * full game + scoreboard on every move), and whether it is connected.
 * @return leave (stop listening)
 */
export function joinGames(onState: (s: GamesState) => void, onStatus: (connected: boolean) => void): () => void {
  const leave = joinLive();
  const stops = [listen("/topic/games", onState), onLiveStatus(onStatus)];
  return () => {
    stops.forEach((stop) => stop());
    leave();
  };
}

export function sendMove(type: string, cell: number, species: string): boolean {
  return publishLive("/app/game.move", { type, cell, species });
}
