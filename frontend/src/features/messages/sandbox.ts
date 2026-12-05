import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import type { Asset } from "../../lib/api/assets";
import type { User } from "../auth/api";
import type { Message } from "../chat/types";
import { emitScene } from "./scene/sceneBus";

/**
 * ✎ The sandbox, the guardian's alone (server: chat/SandboxService): a conversation with nobody, to
 * try things out (text, émojis, GIF; his colours, background and effects play as in the real one).
 * Kept apart from the conversation with the other account: never sent, never notified. With
 * « Écho », each message comes back a second later, as received.
 */
export interface SandboxMessage {
  id: number;
  echo: boolean;
  content: string;
  attachment: Asset | null;
  createdAt: string;
}

const PATH = "/api/sandbox/messages";
/** The echo comes back after this long, as if someone answered. */
export const ECHO_AFTER_MS = 1000;
const ECHO_KEY = "memocat.sandbox.echo";

/** Who the echo seems to come from (never a real account: a negative id). */
const ECHO_SENDER: User = { id: -1, username: "echo", displayName: "Écho" };

/**
 * As the thread shows it: a negative id (never a real message's, so nothing done on it can reach
 * the real conversation), his own on the right, the echo on the left.
 */
export function asMessage(m: SandboxMessage, me: User): Message {
  return {
    id: -m.id,
    sender: m.echo ? ECHO_SENDER : me,
    content: m.content,
    attachment: m.attachment,
    attachments: m.attachment ? [m.attachment] : [],
    createdAt: m.createdAt,
    reactions: [],
    replyTo: null,
  };
}

export function readEcho(): boolean {
  try {
    return localStorage.getItem(ECHO_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeEcho(on: boolean): void {
  try {
    localStorage.setItem(ECHO_KEY, on ? "1" : "0");
  } catch {
    /* private mode: on this screen only */
  }
}

/** The sandbox while it is open: its messages, then sending (and its echo) and emptying. */
export function useSandbox(open: boolean) {
  const [messages, setMessages] = useState<SandboxMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (!open) return;
    let gone = false;
    setLoaded(false);
    setError(null);
    apiRequest<SandboxMessage[]>(PATH)
      .then((list) => {
        if (gone) return;
        setMessages(list);
        setLoaded(true);
      })
      .catch(() => !gone && setError("Le bac à sable ne se charge pas."));
    return () => {
      gone = true;
      timers.current.forEach((t) => window.clearTimeout(t)); // an echo still on its way stays on the server
      timers.current = [];
    };
  }, [open]);

  const send = useCallback(async (text: string, gif: Asset | null, echo: boolean) => {
    setError(null);
    try {
      const added = await apiRequest<SandboxMessage[]>(PATH, { method: "POST", body: { content: text, assetId: gif?.id ?? null, echo } });
      for (const m of added) {
        const show = () => {
          setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
          emitScene({ type: "msg", side: m.echo ? "her" : "me", id: -m.id, replyToId: null }); // the effects play as in the real one
        };
        if (m.echo) timers.current.push(window.setTimeout(show, ECHO_AFTER_MS));
        else show();
      }
    } catch {
      setError("Pas envoyé dans le bac à sable. Réessaie.");
    }
  }, []);

  const clear = useCallback(async () => {
    setError(null);
    try {
      await apiRequest<void>(PATH, { method: "DELETE" });
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
      setMessages([]);
    } catch {
      setError("Le bac à sable n'a pas pu être vidé. Réessaie.");
    }
  }, []);

  return { messages, loaded, error, send, clear };
}
