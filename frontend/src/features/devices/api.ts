import { apiRequest } from "../../lib/api/client";

/** A trusted device, of either account (server: auth/Devices; the guardian alone sees them). */
export interface TrustedDevice {
  id: number;
  account: string;
  mine: boolean;
  label: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

/** A new device waiting for a yes (from the guardian): his own account's, or the other's. */
export interface DeviceRequest {
  id: number;
  account: string;
  mine: boolean;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
  choices: number[];
  /** Why Anya is stopped (« adresse bannie », « mot de passe refusé 2 fois »…); null: a new device. */
  reason?: string | null;
  /** The right number must be touched (a device not hers yet); else only yes or no. */
  needsCode?: boolean;
  /** The password she typed was the right one. */
  passwordOk?: boolean;
  /** « Marbella, Espagne », or null. */
  location?: string | null;
}

/** `manager`: this account manages devices (the guardian, account n°1); empty lists for anyone else. */
export interface DevicesView {
  manager: boolean;
  devices: TrustedDevice[];
  requests: DeviceRequest[];
}

/** « d'Anya », « de Lou ». */
export function of(name: string): string {
  return /^[aeiouyhàâäéèêëîïôöûùü]/i.test(name) ? `d'${name}` : `de ${name}`;
}

export function fetchDevices(): Promise<DevicesView> {
  return apiRequest<DevicesView>("/api/devices");
}

/** The number touched: approved, or wrong-number (then refused). */
export function approveRequest(id: number, code: number | null): Promise<{ result: "approved" | "wrong-number" }> {
  return apiRequest(`/api/devices/requests/${id}/approve`, { method: "POST", body: { code } });
}

/** « Ce n'est pas moi » : refused, and its address banned for 7 days. */
export function refuseRequest(id: number): Promise<void> {
  return apiRequest<void>(`/api/devices/requests/${id}/refuse`, { method: "POST" });
}

export function removeDevice(id: number): Promise<void> {
  return apiRequest<void>(`/api/devices/${id}`, { method: "DELETE" });
}

/** Said by the live connection when a request comes or is decided (see NotificationsListener). */
export const DEVICES_CHANGED = "memocat:devices";
