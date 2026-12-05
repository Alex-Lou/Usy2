import { useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "../../lib/api/client";
import { setOurs } from "./kaomoji";

/**
 * (◕ᴗ◕) « ★ Les nôtres » (server: kaomoji/KaomojiService): the kaomoji made in the workshop, shared by
 * both. Read when MemoChat opens and when the drawer does; known to the bubbles so that one of
 * ours shows in its colour, alive its way, in either phone.
 */
export interface Ours {
  id: number;
  kaomoji: string;
  hue: number;
  life: string;
  /** Its own way out of the screen (null: the one that goes with how it lives; "none": none). */
  exit: string | null;
  /** In all colours. */
  rainbow: boolean;
  /** Who made it (display name). */
  by: string;
  mine: boolean;
  createdAt: string;
}

const PATH = "/api/kaomoji/ours";
let list: Ours[] = [];
const listeners = new Set<() => void>();

function set(next: Ours[]): void {
  list = next;
  setOurs(next);
  listeners.forEach((l) => l());
}

export function refreshOurs(): Promise<void> {
  return apiRequest<Ours[]>(PATH)
    .then(set)
    .catch(() => {
      /* offline: keep what was known */
    });
}

export async function addOurs(kaomoji: string, hue: number, life: string, exit: string | null = null, rainbow = false): Promise<Ours> {
  const made = await apiRequest<Ours>(PATH, { method: "POST", body: { kaomoji, hue, life, exit, rainbow } });
  set([made, ...list.filter((o) => o.id !== made.id)]);
  return made;
}

export async function removeOurs(id: number): Promise<void> {
  await apiRequest<void>(`${PATH}/${id}`, { method: "DELETE" });
  set(list.filter((o) => o.id !== id));
}

/** The list, kept up to date; read again when MemoChat opens (one account at a time). */
export function useOurs(userId?: number): Ours[] {
  useEffect(() => {
    if (userId) void refreshOurs();
  }, [userId]);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => list,
  );
}
