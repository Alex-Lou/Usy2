import { apiRequest } from "../../lib/api/client";

/** One of my trusted devices (server: auth/Devices). */
export interface TrustedDevice {
  id: number;
  label: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

/** A new device waiting for a yes: mine, or (for the guardian) the other account's. */
export interface DeviceRequest {
  id: number;
  account: string;
  mine: boolean;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
  choices: number[];
}

export interface DevicesView {
  devices: TrustedDevice[];
  requests: DeviceRequest[];
}

export function fetchDevices(): Promise<DevicesView> {
  return apiRequest<DevicesView>("/api/devices");
}

/** The number touched: approved, or wrong-number (then refused). */
export function approveRequest(id: number, code: number): Promise<{ result: "approved" | "wrong-number" }> {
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
