import { useEffect, useState } from "react";
import { Avatar } from "../../components/ui/Avatar";
import { Icon, type IconName } from "../../components/ui/Icon";
import { getAllProfiles } from "../profile/api";
import type { Profile } from "../profile/types";
import type { NotificationEntry } from "./api";

/**
 * 🔔 What a notification looks like in the bell and in its bubble: who it is from (the person whose
 * name starts the text; else the app, e.g. a date's reminder), with a little badge of what it is (the
 * text's own emoji: 😍, 💬, 🐾…), and where it belongs (by its link) for the bell's filters.
 */
export type NotifSection = "posts" | "jeux" | "dates" | "autre";

export function sectionOf(n: NotificationEntry): NotifSection {
  if (/^\/posts\//.test(n.url)) return "posts";
  if (/^\/jeux/.test(n.url)) return "jeux";
  if (/^\/dates/.test(n.url)) return "dates";
  return "autre";
}

const EMOJI = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/u;
export const emojiOf = (n: NotificationEntry): string | null => EMOJI.exec(n.text)?.[0] ?? null;

const ICONS: Record<NotifSection, IconName> = { posts: "heart", jeux: "sparkles", dates: "calendar", autre: "bell" };

// Everyone's name and photo, fetched once for the bell and the bubbles.
let everyone: Promise<Profile[]> | null = null;
function useProfiles(): Profile[] {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  useEffect(() => {
    everyone ??= getAllProfiles().catch(() => {
      everyone = null;
      return [];
    });
    let alive = true;
    void everyone.then((p) => alive && setProfiles(p));
    return () => {
      alive = false;
    };
  }, []);
  return profiles;
}

/** Its face: the person's avatar (or the app's icon) and the emoji badge. */
export function NotifFace({ entry, size = 40 }: { entry: NotificationEntry; size?: number }) {
  const profiles = useProfiles();
  const who = profiles.find((p) => p.displayName && entry.text.startsWith(p.displayName));
  const emoji = emojiOf(entry);
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      {who ? (
        <Avatar name={who.displayName} size={size} assetId={who.avatarAssetId} framing={who.avatarFraming} />
      ) : (
        <span className="mc-notif-app grid h-full w-full place-items-center rounded-full" aria-hidden="true">
          <Icon name={ICONS[sectionOf(entry)]} size={size * 0.45} />
        </span>
      )}
      {emoji && (
        <span className="mc-notif-kind mc-emoji" aria-hidden="true">
          {emoji}
        </span>
      )}
    </span>
  );
}
