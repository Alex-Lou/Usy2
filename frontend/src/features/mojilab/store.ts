import { useEffect, useSyncExternalStore } from "react";
import { ApiError } from "../../lib/api/client";
import { fetchChanges, removeCreation, saveCreation } from "./api";
import type { Recipe } from "./render/recipe";

/**
 * (⚗) My creations, on this phone first (IndexedDB), then on the server (api.ts): made offline, they
 * wait in the phone and go when the network is back. The server is the truth across phones; the
 * phone's copy is what is shown at once.
 * - Each change made here is marked « to send » ({@code pending}) and sent in order of arrival; one
 *   that fails is tried again later (2 s, then longer, up to a minute), never lost.
 * - One the server refuses (not readable, too big…) stays here, marked, and is not sent again.
 * - What changed elsewhere comes a page at a time after the server's cursor; a change of mine not
 *   sent yet wins. A cursor too old for the server: everything read again (« reset »).
 * One store per account (its own database), read once per app start.
 */

export interface Mine {
  id: string;
  recipe: Recipe;
  /** When it was last changed (ms, this phone's or the server's clock). */
  at: number;
  /** To send to the server. */
  pending: "put" | "del" | null;
  /** Refused by the server: kept here, not sent again. */
  refused?: boolean;
  removed?: boolean;
}

type Listener = () => void;

const DB_STORE = "creations";
const CURSOR = (userId: number) => `mojilab.cursor.${userId}`;

function openDb(userId: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(`mojilab-${userId}`, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const t = db.transaction(DB_STORE, mode);
    const req = run(t.objectStore(DB_STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
  });
}

function readCursor(userId: number): string | null {
  try {
    return localStorage.getItem(CURSOR(userId));
  } catch {
    return null;
  }
}
function writeCursor(userId: number, cursor: string | null) {
  try {
    if (cursor) localStorage.setItem(CURSOR(userId), cursor);
    else localStorage.removeItem(CURSOR(userId));
  } catch {
    /* private mode: everything is read again next time */
  }
}

class Store {
  private items = new Map<string, Mine>();
  private snapshot: Mine[] = [];
  private listeners = new Set<Listener>();
  private db: Promise<IDBDatabase | null>;
  private syncing = false;
  private again = false;
  private retry = 0;
  private timer = 0;
  online = true;

  constructor(private readonly userId: number) {
    this.db = openDb(userId).catch((e) => {
      console.warn("Mojilab : pas de stockage dans ce téléphone, seulement le serveur", e);
      return null;
    });
    void this.load();
    window.addEventListener("online", () => this.soon(0));
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  get = () => this.snapshot;

  /** Made or changed here (a new id for a new one). */
  async save(id: string, recipe: Recipe): Promise<void> {
    await this.keep({ id, recipe, at: Date.now(), pending: "put" });
    this.soon(300);
  }

  /** (⇄) Made by the server (taken at the market): here at once, nothing to send. */
  async adopt(id: string, recipe: Recipe): Promise<void> {
    await this.keep({ id, recipe, at: Date.now(), pending: null });
  }

  async remove(id: string): Promise<void> {
    const known = this.items.get(id);
    if (!known) return;
    await this.keep({ ...known, at: Date.now(), pending: "del", removed: true });
    this.soon(300);
  }

  private async load() {
    const db = await this.db;
    if (db) {
      const all = ((await tx(db, "readonly", (s) => s.getAll())) ?? []) as Mine[];
      for (const m of all) this.items.set(m.id, m);
      this.emit();
    }
    this.soon(0);
  }

  private async keep(m: Mine) {
    this.items.set(m.id, m);
    this.emit();
    const db = await this.db;
    if (db) await tx(db, "readwrite", (s) => s.put(m));
  }

  private async forget(id: string) {
    this.items.delete(id);
    this.emit();
    const db = await this.db;
    if (db) await tx(db, "readwrite", (s) => s.delete(id));
  }

  private emit() {
    this.snapshot = [...this.items.values()].filter((m) => !m.removed).sort((a, b) => b.at - a.at);
    this.listeners.forEach((l) => l());
  }

  private soon(ms: number) {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.sync(), ms);
  }

  /** Mine sent first, in order; then what changed elsewhere. */
  private async sync() {
    if (this.syncing) {
      this.again = true;
      return;
    }
    this.syncing = true;
    try {
      const waiting = [...this.items.values()].filter((m) => m.pending && !m.refused).sort((a, b) => a.at - b.at);
      for (const m of waiting) {
        try {
          if (m.pending === "put") await saveCreation(m.id, m.recipe);
          else await removeCreation(m.id).catch((e) => (e instanceof ApiError && e.status === 404 ? undefined : Promise.reject(e)));
          const now = this.items.get(m.id);
          if (now && now.at === m.at) {
            if (now.pending === "del") await this.forget(m.id);
            else await this.keep({ ...now, pending: null });
          }
        } catch (e) {
          if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) {
            console.warn("Mojilab : création refusée par le serveur, gardée dans le téléphone", m.id, e.status);
            await this.keep({ ...m, refused: true });
            continue;
          }
          throw e;
        }
      }
      // What changed elsewhere, a page at a time (at most 50 pages in one go).
      let cursor = readCursor(this.userId);
      for (let n = 0; n < 50; n++) {
        const changes = await fetchChanges(cursor);
        if (changes.reset) {
          // The cursor was too old: what is held here and was sent is forgotten, the server's taken.
          for (const m of [...this.items.values()]) if (!m.pending) await this.forget(m.id);
        }
        for (const c of changes.creations) {
          const local = this.items.get(c.id);
          if (local?.pending) continue; // mine, not sent yet: it wins
          if (c.removed || !c.recipe) await this.forget(c.id);
          else await this.keep({ id: c.id, recipe: c.recipe, at: Date.parse(c.updatedAt), pending: null });
        }
        cursor = changes.cursor;
        writeCursor(this.userId, cursor);
        if (!changes.more) break;
      }
      this.retry = 0;
      this.online = true;
    } catch (e) {
      this.online = false;
      this.retry = Math.min(60_000, this.retry ? this.retry * 2 : 2_000);
      console.warn("Mojilab : synchronisation remise à plus tard", e);
      this.soon(this.retry);
    } finally {
      this.syncing = false;
      this.emit();
      if (this.again) {
        this.again = false;
        this.soon(0);
      }
    }
  }
}

const stores = new Map<number, Store>();
function storeOf(userId: number): Store {
  let s = stores.get(userId);
  if (!s) {
    s = new Store(userId);
    stores.set(userId, s);
  }
  return s;
}

const empty: Mine[] = [];
const noop = () => () => {};

/** My creations, newest first, kept up to date; and how to change them. */
export function useCreations(userId: number | undefined) {
  const store = userId ? storeOf(userId) : null;
  useEffect(() => {
    if (store) store.online = navigator.onLine;
  }, [store]);
  const list = useSyncExternalStore(store ? store.subscribe : noop, store ? store.get : () => empty);
  return {
    list,
    save: (id: string, recipe: Recipe) => store?.save(id, recipe) ?? Promise.resolve(),
    remove: (id: string) => store?.remove(id) ?? Promise.resolve(),
    adopt: (id: string, recipe: Recipe) => store?.adopt(id, recipe) ?? Promise.resolve(),
  };
}

/** A new creation's name. */
export const newId = (): string => crypto.randomUUID();

/** (⚗) A sticker received in the conversation, kept among mine (a new creation of my own). */
export const keepCreation = (userId: number, recipe: Recipe): Promise<void> => storeOf(userId).save(newId(), recipe);
