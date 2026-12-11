import { compressImage } from "../image/compress";
import { apiRequest, uploadFile } from "./client";

export interface Asset {
  id: number;
  contentType: string;
  sizeBytes: number;
  originalFilename: string;
  effect?: string | null; // animated effect of a studio photo
  width?: number | null; // an image's size (null: unknown, e.g. not an image)
  height?: number | null;
}

/**
 * Single entry point for every image upload (feed, albums, avatar, widgets):
 * the photo is compressed on the device first, then sent to the API.
 */
export async function uploadImage(file: File, effect: string | null = null): Promise<Asset> {
  const query = effect ? `?effect=${encodeURIComponent(effect)}` : "";
  return uploadFile<Asset>(`/api/assets${query}`, await compressImage(file));
}

/** PDF, office or text file (max 10 MB), stored as-is. */
export function uploadDocument(file: File): Promise<Asset> {
  return uploadFile<Asset>("/api/assets/documents", file);
}

/** A voice message recorded in the chat (the server checks the real format). */
export function uploadAudio(recording: Blob): Promise<Asset> {
  return uploadFile<Asset>("/api/assets/audio", new File([recording], "vocal", { type: recording.type }));
}

/** An audio file picked on the device (a song…): keeps its name (the server checks the real format). */
export function uploadAudioFile(file: File): Promise<Asset> {
  return uploadFile<Asset>("/api/assets/audio-files", file);
}

/** A video picked on the device (up to 100 MB; the server checks the real format). */
export function uploadVideo(file: File): Promise<Asset> {
  return uploadFile<Asset>("/api/assets/videos", file);
}

export interface StorageUsage {
  usedBytes: number;
  quotaBytes: number;
}

/** Files live in the database: how full it is. */
export function getStorageUsage(): Promise<StorageUsage> {
  return apiRequest<StorageUsage>("/api/assets/usage");
}

/** A single-use link (a few minutes) to download one file, for the phone's browser. */
export function assetDownloadLink(assetId: number): Promise<{ url: string }> {
  return apiRequest<{ url: string }>(`/api/assets/${assetId}/download-link`, { method: "POST" });
}
