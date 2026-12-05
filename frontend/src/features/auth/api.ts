import { apiRequest } from "../../lib/api/client";
import type { Framing } from "../../lib/framing";

export interface User {
  id: number;
  username: string;
  displayName: string;
  avatarAssetId?: number | null;
  avatarFraming?: Framing | null;
  companion?: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: User;
  /** This device's secret, when it has just become trusted on the spot (Anya's right password): kept for next time. */
  device?: string | null;
}

/**
 * The right password on a device the account does not trust yet (server: auth/Devices):
 * show `code`, wait for a yes from a trusted device. `secret` becomes this device's own once approved.
 * `approver`: who must touch the number (« Cybwu », never his own name: whoever asks may not be Anya); null on his own account.
 */
export interface PendingLogin {
  pending: true;
  /** A number to give Ilya, only when she got it wrong many times (his yes never depends on it); else null. */
  code: number | null;
  /** Why she is stopped (« adresse bannie », « mot de passe refusé 2 fois »…): Ilya is asked to let her in. */
  reason?: string | null;
  expiresAt: string;
  secret: string;
  approver: string | null;
}

export function isPending(r: LoginResponse | PendingLogin): r is PendingLogin {
  return (r as PendingLogin).pending === true;
}

/**
 * `device`: this device's secret once trusted; `app`: MemoChat or MemoCat (none in a browser), for its name.
 * The secret also goes in a header: from an address a robot got banned, the server lets a trusted device through.
 */
export function login(
  username: string,
  password: string,
  device: string | null,
  app: string | null,
): Promise<LoginResponse | PendingLogin> {
  return apiRequest<LoginResponse | PendingLogin>("/api/auth/login", {
    method: "POST",
    body: { username, password, device: device ?? undefined, app: app ?? undefined },
    auth: false,
    headers: device ? { "X-Memocat-Device": device } : undefined,
  });
}

export interface WaitResponse {
  status: "waiting" | "approved" | "refused" | "expired";
  login: LoginResponse | null;
}

/** Asked every few seconds by the new device: once approved, its connection (given once). */
export function waitForApproval(secret: string): Promise<WaitResponse> {
  return apiRequest<WaitResponse>("/api/auth/device-requests/wait", { method: "POST", body: { secret }, auth: false });
}

/**
 * A trusted device renews its connection by itself: the current one (even run out) and its secret.
 * 401: refused (logged out everywhere, device removed, new password, or too long unopened).
 */
export function renewLogin(secret: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>("/api/auth/renew", { method: "POST", headers: { "X-Memocat-Device": secret }, renew: false });
}

/** A device logged in from before trusted devices: trusted now (a new token naming it, and its secret). */
export function adoptDevice(app: string | null): Promise<{ token: string; expiresAt: string; device: string }> {
  return apiRequest("/api/auth/device/adopt", { method: "POST", body: { app: app ?? undefined } });
}

/** The trap's questions: written down on the server, never right (it always answers an error). */
export function answerChallenge(username: string, question: string, answer: string): Promise<void> {
  return apiRequest<void>("/api/auth/challenge", { method: "POST", body: { username, question, answer }, auth: false });
}

export function fetchMe(): Promise<User> {
  return apiRequest<User>("/api/auth/me");
}
