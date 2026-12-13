import { apiRequest } from "../../lib/api/client";

/** Another account, as Réglages › Comptes shows it (server: auth/AccountsAdmin, account n°1 alone). */
export interface Account {
  id: number;
  username: string;
  displayName: string;
  /** Blocked since then; null: open. */
  blockedAt: string | null;
  /** Blocked for good: it can no longer be unblocked. */
  blockedForGood: boolean;
}

/** Every account but mine. Anyone but account n°1: « not found » (404). */
export function fetchAccounts(): Promise<Account[]> {
  return apiRequest<Account[]>("/api/accounts");
}

/** Each change answers the list as it now is. */
export function blockAccount(id: number, forGood: boolean): Promise<Account[]> {
  return apiRequest<Account[]>(`/api/accounts/${id}/${forGood ? "block-for-good" : "block"}`, { method: "POST" });
}

export function unblockAccount(id: number): Promise<Account[]> {
  return apiRequest<Account[]>(`/api/accounts/${id}/unblock`, { method: "POST" });
}
