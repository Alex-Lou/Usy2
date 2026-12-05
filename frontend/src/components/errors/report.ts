import { ApiError } from "../../lib/api/client";

/**
 * 🩹 What a crash leaves behind: its technical report (shown folded under the calm words), and
 * whether it came back right after « Rafraîchir » (then it is told as a real bug).
 */

/** Anything thrown, as an Error (a string, an object…). */
export function asError(thrown: unknown): Error {
  return thrown instanceof Error ? thrown : new Error(typeof thrown === "string" ? thrown : JSON.stringify(thrown));
}

/** The same crash at the same place: same page, same error. */
export function crashSignature(error: Error): string {
  return `${window.location.pathname}|${error.name}|${error.message}`.slice(0, 300);
}

const REFRESHED = "memocat.crash.refreshed";
/** A crash this soon after « Rafraîchir » for the same one: it came back. */
const CAME_BACK_MS = 10 * 60_000;

/** « Rafraîchir » touched for this crash (this tab only: sessionStorage). */
export function rememberRefresh(signature: string): void {
  try {
    sessionStorage.setItem(REFRESHED, JSON.stringify({ signature, at: Date.now() }));
  } catch {
    /* private mode: the next time is told as the first */
  }
}

export function cameBackAfterRefresh(signature: string): boolean {
  try {
    const seen = JSON.parse(sessionStorage.getItem(REFRESHED) ?? "null") as { signature?: unknown; at?: unknown } | null;
    return !!seen && seen.signature === signature && typeof seen.at === "number" && Date.now() - seen.at < CAME_BACK_MS;
  } catch {
    return false;
  }
}

/**
 * The report, as plain text to read or copy: when, where (the page's path only: its query may
 * carry a token), which build, the error, the server's code and trace id when it came from the API,
 * the first lines of the stacks, the browser.
 */
export function technicalReport(error: Error, componentStack: string): string {
  const app = window.location.pathname.startsWith("/messages") ? "MemoChat" : "MemoCat";
  const lines = [
    `Quand : ${new Date().toLocaleString("fr-FR")}`,
    `Où : ${app} · ${window.location.pathname}`,
    `Version : ${__BUILD_DATE__}`,
    `Erreur : ${error.name} : ${error.message}`,
  ];
  if (error instanceof ApiError) {
    const code = typeof error.data?.code === "string" ? ` · ${error.data.code}` : "";
    const trace = typeof error.data?.traceId === "string" ? ` · trace ${error.data.traceId}` : "";
    lines.push(`Serveur : ${error.status}${code}${trace}`);
  }
  if (error.stack) {
    lines.push("", "Pile :", ...error.stack.split("\n").slice(0, 12));
  }
  const components = componentStack.trim();
  if (components) {
    lines.push("", "Composants :", ...components.split("\n").slice(0, 10).map((l) => l.trim()));
  }
  lines.push("", `Navigateur : ${navigator.userAgent}`);
  return lines.join("\n");
}
