import { apiUrl, fetchBlobUrl } from "../../lib/api/client";
import { assetDownloadLink, uploadAudioFile, uploadDocument, uploadImage, uploadVideo, type Asset } from "../../lib/api/assets";
import { isCapacitorApp } from "../../lib/native";
import { fileLink } from "../messages/mediaApi";

/** What the document picker offers (the server checks the real content). */
export const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv,.json,.md";

/** What each choice of the ＋ menu opens the phone's picker on. */
const AUDIO_EXTENSIONS = [".mp3", ".m4a", ".aac", ".wav", ".ogg", ".oga", ".opus", ".flac"];
export const AUDIO_ACCEPT = `audio/*,${AUDIO_EXTENSIONS.join(",")}`;
export const PDF_ACCEPT = ".pdf,application/pdf";
const VIDEO_EXTENSIONS = [".mp4", ".mov", ".webm", ".3gp", ".m4v"];
export const VIDEO_ACCEPT = `video/*,${VIDEO_EXTENSIONS.join(",")}`;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export function isVideo(asset: Pick<Asset, "contentType">): boolean {
  return asset.contentType.startsWith("video/");
}

function isVideoFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type.startsWith("video/") || VIDEO_EXTENSIONS.some((ext) => name.endsWith(ext));
}

function isAudioFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type.startsWith("audio/") || AUDIO_EXTENSIONS.some((ext) => name.endsWith(ext));
}

/** Sent from the phone (a song…) rather than recorded in the app (stored as « vocal.… »). */
export function audioTitle(asset: Pick<Asset, "originalFilename">): string | null {
  const name = asset.originalFilename ?? "";
  return !name || /^vocal\.[a-z0-9]+$/i.test(name) ? null : name.replace(/\.[a-z0-9]{2,4}$/i, "");
}

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export function isImage(asset: Pick<Asset, "contentType">): boolean {
  return asset.contentType.startsWith("image/");
}

export function isAudio(asset: Pick<Asset, "contentType">): boolean {
  return asset.contentType.startsWith("audio/");
}

function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") && file.type !== "image/svg+xml";
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

/** Early, friendly check before a long upload (the server re-checks everything). */
export function checkFile(file: File): string | null {
  if (isVideoFile(file)) return file.size > MAX_VIDEO_BYTES ? "Vidéo trop lourde (max 100 Mo)" : null;
  if (!isImageFile(file) && file.size > MAX_DOCUMENT_BYTES) return "Fichier trop lourd (max 10 Mo)";
  return null;
}

/** Photos are compressed on the device (GIFs kept animated); audio and documents go as-is. */
export function uploadAttachment(file: File, effect: string | null = null): Promise<Asset> {
  if (isImageFile(file)) return uploadImage(file, effect);
  if (isVideoFile(file)) return uploadVideo(file);
  return isAudioFile(file) ? uploadAudioFile(file) : uploadDocument(file);
}

function saveBlobUrl(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Saves the file on the device under its original name. In the Android apps the web view
 * can't: the phone's browser downloads it (into Téléchargements).
 */
export async function downloadAsset(asset: Pick<Asset, "id" | "originalFilename">): Promise<void> {
  if (isCapacitorApp()) {
    const { url } = await assetDownloadLink(asset.id);
    window.location.href = apiUrl(url);
    return;
  }
  const url = await fetchBlobUrl(`/api/assets/${asset.id}`);
  saveBlobUrl(url, asset.originalFilename);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Opens a document: PDFs in the browser's own viewer (new tab), anything else
 * is downloaded. Nothing is rendered inside the app. In the Android apps the web view
 * can do neither: the phone's browser downloads it (then « Ouvrir »).
 */
export async function openDocument(asset: Asset): Promise<void> {
  if (isCapacitorApp()) {
    const { url } = await fileLink(asset.id);
    window.location.href = apiUrl(url);
    return;
  }
  const url = await fetchBlobUrl(`/api/assets/${asset.id}`);
  const tab = asset.contentType === "application/pdf" ? window.open(url, "_blank") : null;
  if (tab) tab.opener = null;
  else saveBlobUrl(url, asset.originalFilename);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
