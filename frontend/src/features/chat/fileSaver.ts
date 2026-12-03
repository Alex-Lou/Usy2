import type { Asset } from "../../lib/api/assets";
import { apiUrl } from "../../lib/api/client";
import { isCapacitorApp } from "../../lib/native";
import { fileLink } from "../messages/mediaApi";

/**
 * MemoChat keeps a received file itself (android/messenger FileSaverPlugin): in
 * Téléchargements/MemoChat, then opened in Kit-nNote, Fold-Up or another app (FileSheet).
 * Null elsewhere (the website, MemoCat, an older MemoChat): the browser download stays.
 */
export interface SavedFile {
  uri: string;
  name: string;
  type: string;
  path: string;
}
export interface Targets {
  kitnnote: boolean;
  foldup: boolean;
}
export type Target = "kitnnote" | "foldup" | "other";

interface FileSaver {
  save(options: { url: string; name: string; type: string }): Promise<SavedFile>;
  targets(options: { type: string }): Promise<Targets>;
  open(options: { target: Target; uri: string; type: string; path: string }): Promise<void>;
}

let saver: Promise<{ plugin: FileSaver } | null> | null = null;

/** Wrapped: a plugin cannot be a promise's value (it would be taken for a promise itself). */
export function fileSaver(): Promise<{ plugin: FileSaver } | null> {
  saver ??= isCapacitorApp()
    ? import("@capacitor/core")
        .then(({ Capacitor, registerPlugin }) => (Capacitor.isPluginAvailable("FileSaver") ? { plugin: registerPlugin<FileSaver>("FileSaver") } : null))
        .catch(() => null)
    : Promise.resolve(null);
  return saver;
}

/** Once per file while the app runs: a second tap opens the copy already kept. */
const kept = new Map<number, Promise<SavedFile>>();

export function keepFile(plugin: FileSaver, asset: Asset): Promise<SavedFile> {
  let copy = kept.get(asset.id);
  if (!copy) {
    copy = fileLink(asset.id).then(({ url }) => plugin.save({ url: apiUrl(url), name: asset.originalFilename, type: asset.contentType }));
    kept.set(asset.id, copy);
    copy.catch(() => kept.delete(asset.id)); // failed: the next tap tries again
  }
  return copy;
}

/** The copy was deleted meanwhile (in Fold-Up…): the next keepFile downloads it again. */
export function forgetFile(asset: Asset): void {
  kept.delete(asset.id);
}

/** Capacitor's error code (« UNAVAILABLE »: Android 9 or older, « GONE »: the copy was deleted). */
export function errorCode(error: unknown): string | undefined {
  return (error as { code?: string } | null)?.code;
}
