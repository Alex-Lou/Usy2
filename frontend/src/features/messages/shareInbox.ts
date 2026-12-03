import { getAssetUrl } from "../../lib/api/blobCache";
import type { SharedContent } from "../feed/sharedContent";

/**
 * Android's « Partager » to MemoChat (android/messenger ShareInboxPlugin): what another app
 * shares is copied by the app, then put in the conversation's input box, nothing sent. Also the
 * other person in the share sheet's row of contacts. In the other apps and the website: nothing.
 */
interface SharedFile {
  path: string;
  name: string;
  type: string;
}
interface ShareInbox {
  take(): Promise<{ text?: string; files?: SharedFile[]; tooBig?: string[] }>;
  addListener(event: "shared", listener: () => void): Promise<{ remove: () => Promise<void> }>;
  setPartner(options: { name: string; icon?: string }): Promise<void>;
}

let inbox: Promise<{ plugin: ShareInbox; fileSrc: (path: string) => string } | null> | null = null;

/** Wrapped: a plugin cannot be a promise's value (it would be taken for a promise itself). */
function shareInbox() {
  inbox ??= import("@capacitor/core")
    .then(({ Capacitor, registerPlugin }) =>
      Capacitor.isPluginAvailable("ShareInbox")
        ? { plugin: registerPlugin<ShareInbox>("ShareInbox"), fileSrc: (path: string) => Capacitor.convertFileSrc(path) }
        : null,
    )
    .catch(() => null);
  return inbox;
}

/** What was shared, as files for the input box (null: nothing, or not this app). */
async function takeShare(): Promise<SharedContent | null> {
  const own = await shareInbox();
  if (!own) return null;
  const shared = await own.plugin.take();
  const files = await Promise.all(
    (shared.files ?? []).map(async (f) => {
      const blob = await (await fetch(own.fileSrc(f.path))).blob();
      return new File([blob], f.name, { type: f.type || blob.type });
    }),
  );
  const text = shared.text ?? "";
  const refused = shared.tooBig ?? [];
  return text || files.length || refused.length ? { text, file: null, files, refused } : null;
}

/**
 * At start and at each share while the app is open: the content, to put in the conversation.
 * @return a function that stops listening
 */
export function listenForShares(onShare: (content: SharedContent) => void): () => void {
  let stopped = false;
  let handle: { remove: () => Promise<void> } | undefined;
  const take = () => void takeShare().then((c) => c && !stopped && onShare(c)).catch(() => {});
  void shareInbox().then(async (own) => {
    if (!own || stopped) return;
    take(); // shared before the screens were ready
    handle = await own.plugin.addListener("shared", take);
    if (stopped) void handle.remove();
  });
  return () => {
    stopped = true;
    void handle?.remove();
  };
}

/** The other person in the share sheet's contacts, with their photo when they have one. */
export async function setSharePartner(name: string, avatarAssetId: number | null | undefined): Promise<void> {
  const own = await shareInbox();
  if (!own) return;
  let icon: string | undefined;
  if (avatarAssetId) {
    try {
      const image = new Image();
      image.src = await getAssetUrl(avatarAssetId);
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 192;
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      canvas.getContext("2d")?.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 192, 192);
      icon = canvas.toDataURL("image/png").split(",")[1];
    } catch {
      // no photo: the app's icon
    }
  }
  await own.plugin.setPartner({ name, icon }).catch(() => {});
}
