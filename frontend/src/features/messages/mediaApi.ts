import { apiRequest } from "../../lib/api/client";
import type { Asset } from "../../lib/api/assets";
import type { Message } from "../chat/types";

/** The gallery's tabs: photos and videos (a grid), audio, everything else (lists). */
export type MediaKind = "visual" | "audio" | "file";
/** Most recent first, or heaviest first (to free room). */
export type MediaSort = "recent" | "size";

/** A file sent in the conversation (Infos › Médias partagés). */
export interface MediaItem {
  assetId: number;
  messageId: number;
  contentType: string;
  filename: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  createdAt: string;
  mine: boolean; // sent by me: only those can be deleted
}

export interface MediaPage {
  items: MediaItem[];
  hasMore: boolean;
}

export type MediaSummary = Record<MediaKind, { count: number; bytes: number }>;

export function getMedia(kind: MediaKind, sort: MediaSort, page: number, size = 60): Promise<MediaPage> {
  return apiRequest<MediaPage>(`/api/messages/media?kind=${kind}&sort=${sort}&page=${page}&size=${size}`);
}

export function getMediaSummary(): Promise<MediaSummary> {
  return apiRequest<MediaSummary>("/api/messages/media/summary");
}

/** Deletes my files: they leave their messages (a « supprimé » mark stays), both screens see it live. */
export function deleteMedia(assetIds: number[]): Promise<Message[]> {
  return apiRequest<Message[]>("/api/messages/media/delete", { method: "POST", body: { assetIds } });
}

/** A single-use link (a few minutes) to download these files as a ZIP. */
export function mediaDownloadLink(assetIds: number[]): Promise<{ url: string }> {
  return apiRequest<{ url: string }>("/api/messages/media/download-link", { method: "POST", body: { assetIds } });
}

/** A single-use link (a few minutes) to download one file of the conversation, for the phone's browser. */
export function fileLink(assetId: number): Promise<{ url: string }> {
  return apiRequest<{ url: string }>(`/api/messages/media/${assetId}/file-link`, { method: "POST" });
}

/** What the photo viewer needs to show it. */
export function toAsset(item: MediaItem): Asset {
  return { id: item.assetId, contentType: item.contentType, sizeBytes: item.sizeBytes, originalFilename: item.filename, width: item.width, height: item.height };
}
