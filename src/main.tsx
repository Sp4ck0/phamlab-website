import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexQueryCacheProvider } from "convex-helpers/react/cache";
import "./styles/globals.css";
import App from "./App.tsx";
import { AccessCodeProvider } from "./hooks/useAccessCode";
import { SettingsProvider } from "./hooks/useSettings";
import { OfflineProvider } from "./hooks/useOffline";
import { hashToOpen } from "./lib/openUrl";
import { nudgeInsetsOnRotate } from "./lib/rotationNudge";
import { keepTypingInView } from "./lib/keepTypingInView";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);
// How long a query stays open after the page using it is left, so coming back downloads nothing again.
const KEEP_LOADED_MS = 5 * 60_000;

// Push notifications, and keeping the site's own files so it opens with no connection (public/sw.js).
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
  // Opening the app means the notifications have been seen: clear them and the icon badge.
  const clearSeen = () => {
    if (document.visibilityState !== "visible") return;
    void navigator.serviceWorker.ready
      .then((reg) => reg.getNotifications())
      .then((list) => list.forEach((n) => n.close()))
      .catch(() => {});
    void (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {});
  };
  document.addEventListener("visibilitychange", clearSeen);
  clearSeen();
  // Tapping a notification while the app is open: the worker (public/sw.js) sends
  // the link. The site routes by "#", so setting the hash goes there in-app (and
  // useShareLinkFocus scrolls to the day, activity or task); the same link tapped
  // again still goes there (lib/openUrl.ts). Only our own origin.
  navigator.serviceWorker.addEventListener("message", (e: MessageEvent<{ type?: string; url?: unknown }>) => {
    if (e.data?.type !== "open-url" || typeof e.data.url !== "string") return;
    const hash = hashToOpen(e.data.url, location.origin, location.hash);
    if (hash) location.hash = hash;
  });
}

// No page zoom on phones. iOS Safari ignores user-scalable=no, so its pinch gesture is blocked
// here; maps handle their own pinch from touch events, which this leaves alone.
document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });

nudgeInsetsOnRotate();
keepTypingInView();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexAuthProvider client={convex}>
      <ConvexQueryCacheProvider expiration={KEEP_LOADED_MS}>
        <OfflineProvider>
          <AccessCodeProvider>
            <SettingsProvider>
              <HashRouter>
                <App />
              </HashRouter>
            </SettingsProvider>
          </AccessCodeProvider>
        </OfflineProvider>
      </ConvexQueryCacheProvider>
    </ConvexAuthProvider>
  </StrictMode>
);
