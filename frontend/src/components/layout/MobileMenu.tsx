import { useEffect, useState } from "react";
import { openTab } from "../../lib/refresh";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/useAuth";
import { tapMessages } from "../../features/messages/memoChatApp";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { HomeWidgets } from "../../features/feed/HomeWidgets";
import { navItems } from "./nav";
import { FeelToggle } from "./FeelToggle";

/**
 * Mobile-only slide-in menu (burger). Gives phones access to everything the
 * desktop Sidebar holds but the bottom bar can't: theme switch, companion
 * choice, profile customization and logout. Hidden on lg+ where the Sidebar
 * already covers this.
 */
export function MobileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const items = navItems(user?.id);

  // Close on navigation and on Escape.
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Ouvrir le menu"
        className="fixed left-4 top-[calc(var(--safe-top)+0.75rem)] z-40 grid h-11 w-11 place-items-center rounded-full glass text-text press hover:text-primary lg:hidden"
      >
        <Icon name="menu" size={20} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 animate-fade-up"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col gap-4 overflow-y-auto overflow-x-hidden rounded-r-[1.75rem] border-r mc-bar mc-bar--solid px-4 pb-5 pt-[calc(var(--safe-top)+1.25rem)] shadow-card animate-fade-up">
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl font-bold text-grad">MemoCat</span>
              <button
                onClick={() => setOpen(false)}
                aria-label="Fermer le menu"
                className="grid h-9 w-9 place-items-center rounded-full text-text-muted press hover:text-text"
              >
                <Icon name="x" size={20} />
              </button>
            </div>

            <div className="flex items-center gap-3 rounded-token border border-border bg-surface-2 p-2">
              <Avatar name={user?.displayName ?? "?"} size={40} assetId={user?.avatarAssetId} framing={user?.avatarFraming} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user?.displayName}</p>
                <p className="truncate text-xs text-text-muted">@{user?.username}</p>
              </div>
            </div>

            <nav className="flex flex-col gap-1">
              {items.map((it) => (
                <NavLink
                  // MemoChat may open instead (no navigation then): the menu closes all the same.
                  onClick={it.to === "/messages" ? (e) => { setOpen(false); tapMessages(e, navigate); } : openTab}
                  key={it.to}
                  to={it.to}
                  end={it.end}
                  className={({ isActive }) =>
                    "flex items-center gap-3 rounded-token px-3 py-2.5 font-semibold transition press " +
                    (isActive ? "mc-gem" : "text-text-muted hover:bg-surface-2/60 hover:text-text")
                  }
                >
                  <Icon name={it.icon} size={20} />
                  {it.label}
                </NavLink>
              ))}
            </nav>

            <HomeWidgets />

            <div className="mt-auto flex flex-col gap-3">
              <Link
                to="/profile/style"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-token border border-border bg-surface-2 px-3 py-2.5 font-semibold press hover:border-primary/50"
              >
                <span aria-hidden="true">💞</span>
                <span className="flex-1">Style de MemoCat<span className="block text-[11px] font-normal text-text-muted">pour vous deux</span></span>
              </Link>
              <Link
                to="/profile/couleurs"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-token border border-border bg-surface-2 px-3 py-2.5 font-semibold press hover:border-primary/50"
              >
                <span aria-hidden="true">🎨</span>
                Mes couleurs
              </Link>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-text-muted">Sons et vibrations</p>
                <FeelToggle />
                <p className="mt-1 text-[11px] text-text-muted">Dans l'appli seulement : les notifications du téléphone gardent leur son.</p>
              </div>
              <button
                onClick={logout}
                className="flex items-center justify-center gap-2 rounded-token border border-border bg-surface-2 px-3 py-2.5 font-semibold text-danger press hover:border-danger/50"
              >
                <Icon name="logout" size={18} />
                Se déconnecter
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
