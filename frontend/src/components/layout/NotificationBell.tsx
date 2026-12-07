import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotifications } from "../../app/notifications";
import { NotifFace, sectionOf, type NotifSection } from "../../features/notifications/NotifFace";
import { needsHomeScreenInstall } from "../../features/notifications/push";
import type { NotificationEntry } from "../../features/notifications/api";
import { currentPermission, enableSystemNotifications, systemPermission } from "../../features/notifications/systemNotify";
import { openNotification } from "../../features/messages/memoChatApp";
import { isCapacitorApp } from "../../lib/native";
import { Icon } from "../ui/Icon";
import { Neon } from "../ui/Neon";

function timeLabel(iso: string): string {
  const at = Date.parse(iso);
  const diff = Date.now() - at;
  if (diff < 60_000) return "à l'instant";
  if (diff < 3_600_000) return `il y a ${Math.floor(diff / 60_000)} min`;
  const d = new Date(at);
  const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (new Date().toDateString() === d.toDateString()) return time;
  return `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · ${time}`;
}

const FILTERS: { id: NotifSection | null; label: string }[] = [
  { id: null, label: "Tout" },
  { id: "posts", label: "Posts" },
  { id: "jeux", label: "Jeux" },
  { id: "dates", label: "Dates" },
];

/**
 * The bell and its list, in MemoChat's glass (see style.css): fixed at the top right on phones, or
 * {@code inline} in the desktop top bar. Opening it reads everything; what was new stays lit, under
 * « Nouveau ». Its badge pulses once when something arrives.
 */
export function NotificationBell({ inline = false }: { inline?: boolean }) {
  const { items, unread, markAllRead, clear } = useNotifications();
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(new Set()); // unread when the list was opened: stays highlighted
  const [filter, setFilter] = useState<NotifSection | null>(null);
  const navigate = useNavigate();
  const [permission, setPermission] = useState(systemPermission);
  const rootRef = useRef<HTMLDivElement>(null);

  // Something new: the badge pulses once (not when the app opens with some already waiting).
  const [pulse, setPulse] = useState(0);
  const lastUnread = useRef<number | null>(null);
  useEffect(() => {
    if (lastUnread.current !== null && unread > lastUnread.current) setPulse((p) => p + 1);
    lastUnread.current = unread;
  }, [unread]);

  useEffect(() => {
    void currentPermission().then(setPermission).catch(() => {}); // in the apps: Android's answer
  }, []);

  async function enableAlerts() {
    setPermission(await enableSystemNotifications());
  }

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    if (!open) {
      setFresh(new Set(items.filter((n) => !n.read).map((n) => n.id)));
      setFilter(null);
      if (unread > 0) markAllRead();
    }
    setOpen(!open);
  }

  const shown = items.filter((n) => filter === null || sectionOf(n) === filter);
  const news = shown.filter((n) => fresh.has(n.id));
  const earlier = shown.filter((n) => !fresh.has(n.id));

  const row = (n: NotificationEntry, isNew: boolean) => (
    <li key={n.id}>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          if (/^\/(?!\/)/.test(n.url)) openNotification(n.url, () => navigate(n.url)); // in-app pages only (the messages: MemoChat first)
        }}
        className={"mc-notif press flex w-full items-start gap-3 px-3 py-2.5 text-left " + (isNew ? "mc-notif--new" : "mc-notif--old")}
      >
        <NotifFace entry={n} size={38} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-sm leading-snug">{n.text}</span>
          {n.excerpt && <span className="mc-notif-quote line-clamp-2 break-words text-xs text-text-muted">{n.excerpt}</span>}
          <span className="text-[11px] text-text-muted">{timeLabel(n.createdAt)}</span>
        </span>
        {isNew && <span className="mc-notif-dot" aria-label="nouveau" />}
      </button>
    </li>
  );

  return (
    <div ref={rootRef} className={inline ? "relative" : "fixed right-4 top-[calc(var(--safe-top)+0.375rem)] z-40 lg:hidden"}>
      <button
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications (${unread} non lues)` : "Notifications"}
        className={"relative grid h-11 w-11 place-items-center rounded-full glass text-text press hover:text-primary " + (unread > 0 ? "mc-bell--lit" : "")}
      >
        <Icon name="bell" size={20} />
        {unread > 0 && (
          <span key={pulse} className={"mc-badge absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold " + (pulse > 0 ? "mc-badge--pulse" : "")}>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="mc-glass-panel absolute right-0 mt-2 w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden rounded-[1.4rem] animate-pop">
          <div className="flex items-center gap-2 px-4 pb-2 pt-3.5">
            <span className="flex-1 font-display text-lg font-bold">Notifications</span>
            {items.length > 0 && (
              <button onClick={clear} className="chip press text-xs text-text-muted hover:text-danger">
                Effacer
              </button>
            )}
          </div>
          <div className="flex gap-1.5 px-3 pb-2" role="group" aria-label="Filtrer">
            {FILTERS.map((f) => (
              <button
                key={f.label}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={"chip press text-xs font-semibold " + (filter === f.id ? "mc-chip--on" : "text-text-muted")}
              >
                {f.label}
              </button>
            ))}
          </div>
          {permission === "default" && (
            <button onClick={enableAlerts} className="mx-3 mb-2 flex w-[calc(100%-1.5rem)] items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-left text-xs font-semibold text-primary press">
              <Icon name="bell" size={14} /> Activer les alertes sur cet appareil
            </button>
          )}
          {permission === "unsupported" && needsHomeScreenInstall() && (
            <p className="px-4 pb-2 text-[11px] text-text-muted">
              Sur iPhone : Partager → « Sur l'écran d'accueil », puis ouvre MemoCat depuis l'icône pour activer les alertes.
            </p>
          )}
          {permission === "denied" && (
            <p className="px-4 pb-2 text-[11px] text-text-muted">
              {isCapacitorApp()
                ? "Alertes bloquées : réautorise-les dans Réglages › Applis › MemoCat › Notifications."
                : "Alertes bloquées pour ce site : réautorise-les dans les réglages du navigateur."}
            </p>
          )}
          {shown.length === 0 ? (
            <p className="px-3 pb-8 pt-5 text-center text-sm text-text-muted">{items.length === 0 ? "Rien pour l'instant" : "Rien ici"} <Neon name="dodo" size={18} /></p>
          ) : (
            <div className="max-h-[min(70vh,32rem)] overflow-y-auto px-2 pb-2">
              {news.length > 0 && (
                <>
                  <p className="mc-notif-group">
                    Nouveau <span className="mc-badge grid h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full px-1 text-[10px] font-bold">{news.length}</span>
                  </p>
                  <ul className="flex flex-col gap-1.5">{news.map((n) => row(n, true))}</ul>
                </>
              )}
              {earlier.length > 0 && (
                <>
                  {news.length > 0 && <p className="mc-notif-group">Plus tôt</p>}
                  <ul className="flex flex-col gap-1">{earlier.map((n) => row(n, false))}</ul>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
