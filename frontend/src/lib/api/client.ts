// Thin fetch wrapper: base URL + JWT header + typed error. Keeps API calls
// out of components and centralizes auth-token handling.

import { noteDiag, pathOf, SLOW_MS } from "../diag";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080";

/** Full address of an API path, for a plain browser link (e.g. a download). */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

const TOKEN_KEY = "memocat.token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/** A renewal: done, refused by the server (the password then), or not possible now (offline, nothing to renew with). */
export type Renewal = "renewed" | "refused" | "later";

let renewer: (() => Promise<Renewal>) | null = null;
let renewing: Promise<Renewal> | null = null;

/** Set by the auth (AuthContext): how this device renews its connection by itself. */
export function setRenewer(renew: (() => Promise<Renewal>) | null): void {
  renewer = renew;
}

/** Renews the connection: once at a time, however many ask together. */
export function renewConnection(): Promise<Renewal> {
  if (!renewer) return Promise.resolve("later");
  renewing ??= renewer().finally(() => {
    renewing = null;
  });
  return renewing;
}

/** Seconds the connection still has (below 0: run out), null without one. */
export function tokenSecondsLeft(): number | null {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: unknown };
    return typeof payload.exp === "number" ? payload.exp - Date.now() / 1000 : null;
  } catch {
    return null;
  }
}

/** Renews ahead when the connection has less than `marginSeconds` left: at the start, back on screen, before the live connection. */
export async function keepConnectionFresh(marginSeconds = 12 * 3600): Promise<void> {
  const left = tokenSecondsLeft();
  if (left !== null && left < marginSeconds) await renewConnection();
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** The error's JSON body, when it had one (e.g. the login's « challenge »). */
    public readonly data?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Words for an error the server did not explain itself (no JSON: the door in front of it answered,
 * while it restarts for instance): never a raw « Bad Gateway » on screen.
 */
function calmWords(status: number): string {
  if (status === 401) return "Reconnecte-toi pour continuer.";
  if (status === 403) return "Ce n'est pas permis.";
  if (status === 404) return "Ce que tu cherches n'existe pas (ou plus).";
  if (status === 413) return "Fichier trop lourd.";
  if (status === 429) return "Doucement : réessaie dans un instant.";
  if (status === 502 || status === 503 || status === 504) return "Le serveur redémarre ou fait une pause : réessaie dans un instant.";
  if (status >= 500) return "Quelque chose a coincé de notre côté. Réessaie dans un instant.";
  return "Ça n'est pas passé. Réessaie.";
}

/** Waits between tries while the server restarts (a deployment: about a minute), 2 minutes in all. */
const STEADY_WAITS_MS = [1000, 2000, 4000, 8000, 15000, 15000, 15000, 20000, 20000, 20000];

/** The server restarting, or not reached: worth asking again in a moment. */
const restarting = (status: number) => status === 502 || status === 503 || status === 504;

/** A reading's answer must start within this; a write's within WRITE_LIMIT_MS. */
const READ_LIMIT_MS = 10_000;
const WRITE_LIMIT_MS = 30_000;
/** An answer whose content has not all come this long after it started is noted (Lenteurs). */
const CONTENT_NOTED_MS = 10_000;

/** fetch(), given up after `limitMs` without an answer (a dead connection never answers). */
async function fetchWithin(url: string, init: RequestInit, limitMs: number): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), limitMs);
  try {
    return await fetch(url, { ...init, signal: stop.signal });
  } finally {
    clearTimeout(timer); // (the answer has started: its body may take the time it needs, a photo on 4G)
  }
}

/**
 * fetch(), steadier: a reading (GET) that meets the server restarting (a deployment), or no answer
 * at all, is asked again by itself, a little later each time, for 2 minutes: the screen waits for
 * the server instead of staying empty until the app is restarted. A request whose answer does not
 * start within {@link READ_LIMIT_MS} is given up and asked again on a fresh connection: after the
 * phone slept or the network changed, the old one can be dead and would wait for ever (the feed,
 * the photos, the profile empty until the app is restarted). Never a write again (it might be done
 * twice: it fails after {@link WRITE_LIMIT_MS} instead), never while the phone says it is offline.
 */
async function steadyFetch(url: string, init: RequestInit, limitMs = READ_LIMIT_MS): Promise<Response> {
  const started = Date.now();
  try {
    const response = await steadierFetch(url, init, limitMs);
    const ms = Date.now() - started;
    if (ms >= SLOW_MS || response.status >= 500) noteDiag({ at: started, kind: "request", what: pathOf(url), ms, result: String(response.status) });
    return response;
  } catch (e) {
    noteDiag({ at: started, kind: "request", what: pathOf(url), ms: Date.now() - started, result: "coupée" });
    throw e;
  }
}

async function steadierFetch(url: string, init: RequestInit, limitMs: number): Promise<Response> {
  const reading = (init.method ?? "GET").toUpperCase() === "GET";
  for (let attempt = 0; ; attempt++) {
    const last = !reading || attempt >= STEADY_WAITS_MS.length || (typeof navigator !== "undefined" && navigator.onLine === false);
    const tried = Date.now();
    try {
      const response = await fetchWithin(url, init, reading ? limitMs : WRITE_LIMIT_MS);
      if (last || !restarting(response.status)) return response;
      noteDiag({ at: tried, kind: "request", what: pathOf(url), ms: Date.now() - tried, result: `${response.status} · réessai` });
    } catch (e) {
      if (last) throw e;
      // (each try asked again is noted at once: the app is often restarted before the last one)
      noteDiag({ at: tried, kind: "request", what: pathOf(url), ms: Date.now() - tried, result: "sans réponse · réessai" });
    }
    await new Promise((resolve) => setTimeout(resolve, STEADY_WAITS_MS[attempt]));
  }
}

/** The same reading asked by several parts of a screen at once: one request, an answer each. */
const reading = new Map<string, Promise<Response>>();

/**
 * A GET shared while it is on its way: the screens that ask for the same thing at the same moment
 * (the profile, the couple, the widgets at the start) get it from one request, each its own copy
 * of the answer. Nothing is kept once it has come: the next ask goes to the server.
 */
async function sharedRead(path: string, headers: Record<string, string>): Promise<Response> {
  const key = `${headers["Authorization"] ?? ""}|${path}`;
  let pending = reading.get(key);
  if (!pending) {
    pending = steadyFetch(`${API_URL}${path}`, { method: "GET", headers });
    reading.set(key, pending);
    const forget = () => reading.delete(key);
    pending.then(forget, forget);
  }
  return (await pending).clone();
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
  /** Extra headers (e.g. the trusted device's key when logging in). */
  headers?: Record<string, string>;
  /** Refused for a run-out connection: renew it and try once more (default). Off for the renewal itself. */
  renew?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;

  const headers: Record<string, string> = { ...options.headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const response =
    method === "GET" && body === undefined && !options.headers
      ? await sharedRead(path, headers)
      : await steadyFetch(`${API_URL}${path}`, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

  // The connection ran out (or was refused): renewed by itself on a trusted device, then once more.
  if (response.status === 401 && auth && options.renew !== false && getToken()) {
    if ((await renewConnection()) === "renewed") return apiRequest<T>(path, { ...options, renew: false });
  }

  if (!response.ok) {
    let message = calmWords(response.status);
    let body: Record<string, unknown> | undefined;
    try {
      const data = await response.json();
      if (data && typeof data.message === "string") {
        message = data.message;
      }
      if (data && typeof data === "object") body = data as Record<string, unknown>;
    } catch {
      // non-JSON error body: the calm words above
    }
    throw new ApiError(response.status, message, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  // The answer started but its content does not come (a connection stalled midway): noted for
  // Lenteurs, nothing else changes (only a measure).
  const watching = Date.now();
  const watch = setTimeout(() => noteDiag({ at: watching, kind: "request", what: pathOf(path), ms: CONTENT_NOTED_MS, result: "contenu en attente" }), CONTENT_NOTED_MS);
  try {
    return (await response.json()) as T;
  } finally {
    clearTimeout(watch);
  }
}

/**
 * An upload is given UPLOAD_BASE_MS plus the time its file takes at UPLOAD_SLOWEST_BYTES_PER_S (a
 * 100 MB video: about half an hour; a photo: a minute): a connection that died on the way (4G lost)
 * used to leave the button turning for ever.
 */
const UPLOAD_BASE_MS = 60_000;
const UPLOAD_SLOWEST_BYTES_PER_S = 50 * 1024;

/**
 * Uploads a single file as multipart/form-data (field name "file"). Never sent again by itself (it
 * might be stored twice), except after a run-out connection (401: nothing was stored), renewed first.
 */
export async function uploadFile<T>(path: string, file: File, renew = true): Promise<T> {
  const form = new FormData();
  form.append("file", file);

  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const url = `${API_URL}${path}`;
  const started = Date.now();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), UPLOAD_BASE_MS + (file.size / UPLOAD_SLOWEST_BYTES_PER_S) * 1000);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: form,
      signal: stop.signal,
    });
  } catch {
    noteDiag({ at: started, kind: "request", what: pathOf(url), ms: Date.now() - started, result: "coupée" });
    throw new ApiError(0, "L'envoi n'a pas abouti : connexion coupée ou trop lente. Réessaie.");
  } finally {
    clearTimeout(timer);
  }
  const ms = Date.now() - started;
  if (ms >= SLOW_MS || response.status >= 500) noteDiag({ at: started, kind: "request", what: pathOf(url), ms, result: String(response.status) });

  // The connection ran out: renewed by itself on a trusted device, then sent once more.
  if (response.status === 401 && renew && getToken()) {
    if ((await renewConnection()) === "renewed") return uploadFile<T>(path, file, false);
  }

  if (!response.ok) {
    let message = calmWords(response.status);
    let body: Record<string, unknown> | undefined;
    try {
      const data = await response.json();
      if (data && typeof data.message === "string") message = data.message;
      if (data && typeof data === "object") body = data as Record<string, unknown>;
    } catch {
      // non-JSON error body: the calm words above
    }
    throw new ApiError(response.status, message, body);
  }
  return (await response.json()) as T;
}

/**
 * Fetches a protected binary resource with the JWT and returns an object URL.
 * Used for images, since <img src> cannot carry an Authorization header.
 * Caller must revoke the URL when done.
 */
export async function fetchBlobUrl(path: string): Promise<string> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const response = await steadyFetch(`${API_URL}${path}`, { headers });
  if (!response.ok) {
    throw new ApiError(response.status, calmWords(response.status));
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
