import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, matchPath, useLocation, useNavigate } from "react-router-dom";
import { openTab } from "../../lib/refresh";
import { useAuth } from "../../features/auth/useAuth";
import { useUnreadMessages } from "../../features/chat/unread";
import { tapMessages } from "../../features/messages/memoChatApp";
import { CountBubble } from "../ui/CountBubble";
import { Icon } from "../ui/Icon";
import { navItems } from "./nav";
import { withKao } from "../../features/messages/kaoText";

/**
 * The phone's bar. The glowing stone of the tab I am on slides to the one I touch (the icon gives a
 * little hop), and a little cat walks along the bar to it and sits there; touched, it meows
 * (docs/maquettes/memocat-vivant). All still when the phone asks for less motion.
 */
export function BottomTabBar() {
  const { user } = useAuth();
  const items = navItems(user?.id);
  const unread = useUnreadMessages();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = items.findIndex((it) => matchPath({ path: it.to, end: !!it.end }, pathname));

  // Where each tab's middle is (px in the row), measured: the stone and the cat go there.
  const row = useRef<HTMLDivElement>(null);
  const [mids, setMids] = useState<number[]>([]);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => setMids([...el.querySelectorAll<HTMLElement>("[data-tab]")].map((t) => t.offsetLeft + t.offsetWidth / 2));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length]);
  const mid = active >= 0 ? mids[active] : undefined;

  return (
    <nav data-tabbar className="fixed inset-x-0 bottom-0 z-30 border-t mc-bar pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div ref={row} className="relative mx-auto flex max-w-lg items-stretch justify-around px-2">
        {mid !== undefined && (
          <>
            <span aria-hidden="true" className="mc-gem mc-bar-stone pointer-events-none absolute left-0 top-2 h-10 w-12 rounded-2xl" style={{ transform: `translateX(${mid - 24}px)` }} />
            <BarCat x={mid} width={row.current?.clientWidth ?? 0} />
          </>
        )}
        {items.map((it, i) => (
          <NavLink
            onClick={it.to === "/messages" ? (e) => tapMessages(e, navigate) : openTab}
            key={it.to}
            to={it.to}
            end={it.end}
            data-tab
            aria-label={it.label}
            title={it.label}
            className={({ isActive }) =>
              "relative flex flex-1 items-center justify-center py-2 transition press " +
              (isActive ? "text-primary" : "text-text-muted")
            }
          >
            {/* Icons only: seven labels do not fit a phone's width. */}
            <span className="relative grid h-10 w-12 place-items-center rounded-2xl">
              <span key={i === active ? `on-${pathname}` : "off"} className={i === active ? "mc-tick" : ""}>
                <Icon name={it.icon} size={21} />
              </span>
              {it.to === "/messages" && <CountBubble key={unread} count={unread} label={`${unread} message${unread > 1 ? "s" : ""} non lu${unread > 1 ? "s" : ""}`} />}
            </span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

const MEOWS = ["miaou", "mrrp ?", "♡", "(=^･ω･^=)", "ฅ^•ﻌ•^ฅ"]; // (its kaomoji alive, as in the messages)

/** The little cat on the bar: it walks to the tab chosen, hopping, and sits beside it. */
function BarCat({ x, width }: { x: number; width: number }) {
  const [walk, setWalk] = useState(false);
  const [left, setLeft] = useState(false);
  const [say, setSay] = useState<{ n: number; text: string } | null>(null);
  const before = useRef(x);
  useEffect(() => {
    if (x === before.current) return;
    setLeft(x < before.current);
    before.current = x;
    setWalk(true);
    const t = window.setTimeout(() => setWalk(false), 900);
    return () => window.clearTimeout(t);
  }, [x]);
  useEffect(() => {
    if (!say) return;
    const t = window.setTimeout(() => setSay(null), 1300);
    return () => window.clearTimeout(t);
  }, [say]);
  return (
    <button
      type="button"
      aria-label="Le petit chat"
      onClick={() => setSay((s) => ({ n: (s?.n ?? 0) + 1, text: MEOWS[Math.floor(Math.random() * MEOWS.length)] }))}
      className={"mc-bar-cat absolute bottom-full left-0 z-10 h-[30px] w-[34px] " + (walk ? "mc-bar-cat--walk" : "")}
      style={{ transform: `translateX(${x + 50 > width ? x - 48 : x + 14}px)` }} // (beside its tab; on its left at the end of the bar)
    >
      {say && (
        <span key={say.n} className="mc-bar-cat-say pointer-events-none absolute bottom-full left-1/2 mb-0.5 whitespace-nowrap rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-text shadow-card">
          {withKao(say.text)}
        </span>
      )}
      <svg viewBox="0 0 34 30" width="34" height="30" aria-hidden="true" style={{ transform: left ? "scaleX(-1)" : undefined, overflow: "visible" }}>
        <g className="mc-bar-cat-body" fill="var(--color-surface)" stroke="var(--color-primary)" strokeLinecap="round" strokeLinejoin="round">
          <path className="mc-bar-cat-tail" d="M6 22 C0 20 1 12 4 10" strokeWidth="2.2" fill="none" />
          <ellipse cx="15" cy="22" rx="10" ry="6.5" strokeWidth="1.8" />
          <circle cx="24" cy="14" r="6.5" strokeWidth="1.8" />
          <path d="M19.5 10 L20 4.5 L23 8.5 M25 8.5 L28 4.5 L28.6 10" strokeWidth="1.6" />
          <ellipse cx="22" cy="14" rx="1" ry="1.3" fill="var(--color-primary)" stroke="none" />
          <ellipse cx="26.2" cy="14" rx="1" ry="1.3" fill="var(--color-primary)" stroke="none" />
        </g>
      </svg>
    </button>
  );
}
