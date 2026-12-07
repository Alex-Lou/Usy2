import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { NotificationsProvider } from "./app/notifications";
import { ErrorBoundary } from "./components/errors/ErrorBoundary";
import { BootSplash } from "./components/layout/BootSplash";
import { UpdatingScreen } from "./components/layout/UpdatingScreen";
import { AuthProvider } from "./features/auth/AuthContext";
import { startLiveUpdates } from "./lib/appUpdate";
import { watchLags } from "./lib/lags";
import { applyLite } from "./lib/lite";
import { handleBackButtonNatively, openExternalLinksNatively } from "./lib/native";
import { registerServiceWorker } from "./registerSW";
import "./styles/global.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <NotificationsProvider>
          <ErrorBoundary full>
            <App />
          </ErrorBoundary>
          <UpdatingScreen />
          <BootSplash />
        </NotificationsProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

registerServiceWorker();
openExternalLinksNatively();
handleBackButtonNatively();
applyLite(); // 🔋 a modest phone (or asked): the app saves its battery
startLiveUpdates();
watchLags(); // ⏱ what lags on this phone, for WuOS's console

// After a new release, an open tab may ask for a page file that no longer exists: reload once to get the new ones.
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("memocat.reloadedAt") ?? 0);
  if (Date.now() - last < 10_000) return; // already tried: let the error show, no reload loop
  event.preventDefault();
  sessionStorage.setItem("memocat.reloadedAt", String(Date.now()));
  window.location.reload();
});
