import { Suspense, useCallback, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { DailyMemory } from "../../features/couple/DailyMemory";
import { DeviceRequests } from "../../features/devices/DeviceRequests";
import { FestiveLook } from "./FestiveLook";
import { NotificationsListener } from "../../features/notifications/NotificationsListener";
import { AppFonts } from "../../features/profile/AppFonts";
import { BottomTabBar } from "./BottomTabBar";
import { GlassSync } from "./GlassSync";
import { LiveToast } from "./LiveToast";
import { LoveBurst } from "./LoveBurst";
import { MobileMenu } from "./MobileMenu";
import { NotificationBell } from "./NotificationBell";
import { DesktopTopBar } from "./DesktopTopBar";
import { RightRail } from "./RightRail";
import { MyColors } from "./MyColors";
import { SearchButton } from "./SearchButton";
import { SharedLook } from "./SharedLook";
import { Sidebar } from "./Sidebar";
import { Loader } from "../ui/states";
import { ErrorBoundary } from "../errors/ErrorBoundary";
import { primeSound } from "../../lib/feel";
import { emitRefresh, useRefreshOnReturn, useTabNonce } from "../../lib/refresh";
import { useNotifications } from "../../app/notifications";
import { refreshUnread } from "../../features/chat/unread";
import { PullToRefresh } from "./PullToRefresh";
import { UpdateBanner } from "./UpdateBanner";

export function AppLayout() {
  // Between lg and xl the right rail is a drawer; a new page closes it.
  const [railOpen, setRailOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setRailOpen(false), [pathname]);
  const closeRail = useCallback(() => setRailOpen(false), []);
  useEffect(() => primeSound(), []); // sounds can play once the page was touched
  useRefreshOnReturn(); // back after a while: the open page catches up
  // A tab tapped in the menu: the page starts over (fetches everything again), the
  // bell and the messages bubble catch up too, and the view goes back to the top.
  const tab = useTabNonce();
  const { reload: reloadNotifications } = useNotifications();
  useEffect(() => {
    if (tab === 0) return;
    window.scrollTo({ top: 0 });
    refreshUnread();
    void reloadNotifications();
    emitRefresh(); // what lives outside the page (right rail…) listens to this
  }, [tab, reloadNotifications]);

  return (
    <div className="relative min-h-dvh">
      <SharedLook />
      <MyColors />
      <FestiveLook />

      <DesktopTopBar railOpen={railOpen} onRail={() => setRailOpen((o) => !o)} />
      <Sidebar />
      <RightRail open={railOpen} onClose={closeRail} />
      {/* Mobile top bar backdrop: content scrolls under it, never under bare buttons. */}
      <div className="fixed inset-x-0 top-0 z-30 h-[var(--topbar-h)] border-b mc-bar lg:hidden" aria-hidden="true" />
      <MobileMenu />
      <SearchButton />
      <NotificationBell />
      <NotificationsListener />
      <DeviceRequests />
      <LoveBurst />
      <LiveToast />
      <PullToRefresh />
      <UpdateBanner />
      <AppFonts />
      <GlassSync />
      <DailyMemory />

      <main className="lg:pl-shell lg:pt-desk-bar xl:pr-shell-right">
        {/* Clears the top bar (burger + bell, below the status bar) and whatever covers the
            bottom: the tab bar, or the emoji sheet while it is open (--picker-h). */}
        <div className="mx-auto w-full max-w-content px-4 lg:px-6 pb-[calc(max(var(--tabbar-h),var(--picker-h,0px))+1rem)] pt-[calc(var(--topbar-h)+1rem)] lg:pb-[calc(max(2rem,var(--picker-h,0px))+1rem)] lg:pt-8">
          {/* A page that crashes: calm words in its place, the bars still there (another page: gone). */}
          <ErrorBoundary resetKey={pathname}>
            <Suspense key={tab} fallback={<Loader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      <BottomTabBar />
    </div>
  );
}
