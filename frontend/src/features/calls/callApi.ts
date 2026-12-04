import { apiRequest } from "../../lib/api/client";
import type { CallSignal, Message } from "../chat/types";

/** The call's story on the server (see CallService): each answer is the call message as it now is. */
export const startCall = (video: boolean) => apiRequest<Message>("/api/calls", { method: "POST", body: { video } });
export const answerCall = (id: number) => apiRequest<Message>(`/api/calls/${id}/answer`, { method: "POST" });
export const declineCall = (id: number) => apiRequest<Message>(`/api/calls/${id}/decline`, { method: "POST" });
export const endCall = (id: number) => apiRequest<Message>(`/api/calls/${id}/end`, { method: "POST" });
/** « Still here », during a call (the server closes calls whose phones are both gone). */
export const callAlive = (id: number) => apiRequest<void>(`/api/calls/${id}/alive`, { method: "POST" });
/** What the caller said while it rang (its offer, its network paths): picking up connects at once. */
export const earlySignals = (id: number) => apiRequest<CallSignal[]>(`/api/calls/${id}/early`);

/** Our relay (in 4G/5G the direct path is often blocked), with a password valid 12 h: kept an hour here. */
let relay: { at: number; servers: RTCIceServer[] } | null = null;
const RELAY_KEPT_MS = 60 * 60 * 1000;
export async function iceServers(): Promise<RTCIceServer[]> {
  if (relay && Date.now() - relay.at < RELAY_KEPT_MS) return relay.servers;
  const servers = (await apiRequest<{ iceServers: RTCIceServer[] }>("/api/calls/ice")).iceServers;
  relay = { at: Date.now(), servers };
  return servers;
}
