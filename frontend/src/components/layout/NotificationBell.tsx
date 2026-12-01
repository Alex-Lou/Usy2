import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotifications } from "../../app/notifications";
import { needsHomeScreenInstall } from "../../features/notifications/push";
import { currentPermission, enableSystemNotifications, systemPermission } from "../../features/notifications/systemNotify";
import { isCapacitorApp } from "../../lib/native";
import { Icon } from "../ui/Icon";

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

/** The bell and its list: fixed at the top right on phones, or {@code inline} in the desktop top bar. */
export function NotificationBell({ inline = false }: { inline?: boolean }) {
  const { items, unread, markAllRead, clear } = useNotifications();
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(new Set()); // unread when the list was opened: stays highlighted
  const navigate = useNavigate();
  const [permission, setPermission] = useState(systemPermission);
  const rootRef = useRef<HTMLDivElement>(null);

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
      if (unread > 0) markAllRead();
    }
    setOpen(!open);
  }

  return (
    <div ref={rootRef} className={inline ? "relative" : "fixed right-4 top-[calc(var(--safe-top)+0.75rem)] z-40 lg:hidden"}>
      <button
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications (${unread} non lues)` : "Notifications"}
        className="relative grid h-11 w-11 place-items-center rounded-full glass text-text press hover:text-primary"
      >
        <Icon name="bell" size={20} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground shadow-glow animate-pop">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-token border border-border bg-surface shadow-card animate-pop">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="font-display text-sm font-bold">Notifications</span>
            {items.length > 0 && (
              <button onClick={clear} className="text-xs text-text-muted hover:text-danger">
                Effacer
              </button>
            )}
          </div>
          {permission === "default" && (
            <button onClick={enableAlerts} className="flex w-full items-center gap-2 border-b border-border bg-primary/10 px-3 py-2 text-left text-xs font-semibold text-primary press">
              <Icon name="bell" size={14} /> Activer les alertes sur cet appareil
            </button>
          )}
          {permission === "unsupported" && needsHomeScreenInstall() && (
            <p className="border-b border-border px-3 py-2 text-[11px] text-text-muted">
              Sur iPhone : Partager → « Sur l'écran d'accueil », puis ouvre MemoCat depuis l'icône pour activer les alertes.
            </p>
          )}
          {permission === "denied" && (
            <p className="border-b border-border px-3 py-2 text-[11px] text-text-muted">
              {isCapacitorApp()
                ? "Alertes bloquées : réautorise-les dans Réglages › Applis › MemoCat › Notifications."
                : "Alertes bloquées pour ce site : réautorise-les dans les réglages du navigateur."}
            </p>
          )}
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-text-muted">Rien pour l'instant 💤</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id} className="border-b border-border/60 last:border-0">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (/^\/(?!\/)/.test(n.url)) navigate(n.url); // in-app pages only
                    }}
                    className={"flex w-full flex-col gap-0.5 px-3 py-2.5 text-left press hover:bg-surface-2 " + (fresh.has(n.id) ? "bg-primary/10" : "")}
                  >
                    <span className="text-sm">{n.text}</span>
                    {n.excerpt && <span className="line-clamp-2 break-words text-xs text-text-muted">{n.excerpt}</span>}
                    <span className="text-[11px] text-text-muted">{timeLabel(n.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
