import { Client, type IMessage, type StompSubscription } from "@stomp/stompjs";
import { getToken, keepConnectionFresh } from "./client";
import { closeWhenLongHidden, wsUrl } from "./ws";

/**
 * The app's one live connection (STOMP over WebSocket, authenticated with the JWT): the
 * notifications, the conversation (calls included) and the games each listen to their own topics
 * on it. Opened when the first one joins, closed with the last one. Out of sight for 30 s it closes
 * (not during a call, see holdConnections) and reopens on the return; back after a long absence, or
 * with the network back, it starts afresh (an old socket may look open but be dead).
 */

/** Out of sight longer than this, the socket may look open but be dead: a fresh one on the return. */
const STALE_AFTER_MS = 20_000;

interface Listening {
  topic: string;
  handle: (frame: IMessage) => void;
  sub: StompSubscription | null;
}

const listening = new Set<Listening>();
const statusListeners = new Set<(connected: boolean) => void>();
let joined = 0;
let stopWatching: (() => void) | null = null;

const tell = (connected: boolean) => statusListeners.forEach((l) => l(connected));

const client = new Client({
  brokerURL: wsUrl(),
  reconnectDelay: 1000, // back quickly: the conversation is useless while it waits
  // The token of the moment (a new login, a renewed token), at every (re)connection: renewed first
  // when it is about to run out, so the server never refuses it.
  beforeConnect: async () => {
    await keepConnectionFresh(5 * 60);
    const token = getToken();
    client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  },
  onConnect: () => {
    for (const l of listening) l.sub = client.subscribe(l.topic, l.handle);
    tell(true);
  },
  onWebSocketClose: () => {
    for (const l of listening) l.sub = null; // gone with the socket
    tell(false);
  },
  onStompError: () => tell(false),
});

/** A fresh socket (the old one closed first), unless everyone left meanwhile. */
function fresh(): void {
  void client.deactivate().then(() => {
    if (joined > 0) client.activate();
  });
}

/** While someone is joined: out of sight, back on screen, the network back. */
function watch(): () => void {
  const stopClosing = closeWhenLongHidden(() => void client.deactivate());
  let hiddenAt: number | null = null;
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    if (!client.active) client.activate(); // closed while out of sight
    else if (!client.connected || away > STALE_AFTER_MS) fresh(); // now, not at the next try
  };
  const onOnline = () => {
    if (document.visibilityState === "visible" && !client.connected) fresh(); // out of sight: at the return
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("online", onOnline);
  return () => {
    stopClosing();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("online", onOnline);
  };
}

/** Joins the live connection (opened by the first). @return leave (the last one closes it) */
export function joinLive(): () => void {
  joined++;
  if (joined === 1) {
    stopWatching = watch();
    client.activate();
  }
  let left = false;
  return () => {
    if (left) return;
    left = true;
    joined--;
    if (joined === 0) {
      stopWatching?.();
      stopWatching = null;
      void client.deactivate();
    }
  };
}

/** Listens to one topic, now if connected and again after every reconnection. @return stop listening */
export function listen<T>(topic: string, handle: (body: T) => void): () => void {
  const l: Listening = { topic, handle: (frame) => handle(JSON.parse(frame.body) as T), sub: null };
  listening.add(l);
  if (client.connected) l.sub = client.subscribe(topic, l.handle);
  return () => {
    listening.delete(l);
    if (l.sub && client.connected) {
      try {
        l.sub.unsubscribe();
      } catch {
        /* the socket went in between: nothing left to stop */
      }
    }
    l.sub = null;
  };
}

/** Connected or not: now, then at every change. @return stop */
export function onLiveStatus(listener: (connected: boolean) => void): () => void {
  statusListeners.add(listener);
  listener(client.connected);
  return () => void statusListeners.delete(listener);
}

export const liveConnected = (): boolean => client.connected;

/** Sends to the server. @return false when not connected (nothing sent) */
export function publishLive(destination: string, body: unknown): boolean {
  if (!client.connected) return false;
  try {
    client.publish({ destination, body: JSON.stringify(body) });
    return true;
  } catch {
    return false; // closed in between
  }
}
