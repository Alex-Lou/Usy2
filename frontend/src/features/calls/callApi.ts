import { apiRequest } from "../../lib/api/client";
import type { Message } from "../chat/types";

/** The call's story on the server (see CallService): each answer is the call message as it now is. */
export const startCall = (video: boolean) => apiRequest<Message>("/api/calls", { method: "POST", body: { video } });
export const answerCall = (id: number) => apiRequest<Message>(`/api/calls/${id}/answer`, { method: "POST" });
export const declineCall = (id: number) => apiRequest<Message>(`/api/calls/${id}/decline`, { method: "POST" });
export const endCall = (id: number) => apiRequest<Message>(`/api/calls/${id}/end`, { method: "POST" });
/** « Still here », during a call (the server closes calls whose phones are both gone). */
export const callAlive = (id: number) => apiRequest<void>(`/api/calls/${id}/alive`, { method: "POST" });
/** Our relay (in 4G/5G the direct path is often blocked), with a short-lived password. */
export const iceServers = () => apiRequest<{ iceServers: RTCIceServer[] }>("/api/calls/ice").then((r) => r.iceServers);
