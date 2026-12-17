import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useConvex } from "convex/react";
import { BARS_MOVED_EVENT } from "../lib/hideBars";
import { OFFLINE_MESSAGE, getSaved, onEditBlocked, pickView, putSaved, removeSaved, type Saved, type View } from "../lib/offline";

// How long the server may be unreachable before the site says it is offline.
// Short drops (a reconnect, a tunnel) pass without a banner.
const GRACE_MS = 4000;
// How long the green "Back online" bar stays, and how long a toast does.
const BACK_MS = 2200;
// How long offline must last before the bar shows, so a blip does not flash it.
const BAR_DELAY_MS = 2000;
const TOAST_MS = 3500;
// A little over the bar's slide-away (globals.css, .offline-bar), after which its text leaves the page.
const BAR_EXIT_MS = 300;
const BAR_HEIGHT = "28px";
// A little over the page's top padding transition (globals.css, html), after which it can be measured.
const PADDING_MS = 300;

const Ctx = createContext(false);

// Offline = the browser says there is no network, or Convex's connection has
// been down for GRACE_MS (no signal, or the backend itself is down). Back
// online as soon as it reconnects.
export function OfflineProvider({ children }: { children: ReactNode }) {
  const convex = useConvex();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      if (!navigator.onLine) {
        clearTimeout(timer);
        timer = undefined;
        setOffline(true);
      } else if (convex.connectionState().isWebSocketConnected) {
        clearTimeout(timer);
        timer = undefined;
        setOffline(false);
      } else {
        // Each failed retry reports again; keep the first countdown going.
        timer ??= setTimeout(() => setOffline(true), GRACE_MS);
      }
    };
    update();
    const stop = convex.subscribeToConnectionState(update);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      clearTimeout(timer);
      stop();
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [convex]);

  // The bar: red once offline has lasted BAR_DELAY_MS (a blip shows nothing; the
  // × hides it until the next time), green for a moment once back, and only
  // after a stretch the bar actually showed.
  const [dismissed, setDismissed] = useState(false);
  const [barOffline, setBarOffline] = useState(false);
  const [back, setBack] = useState(false);
  const [mode, setMode] = useState<"offline" | "back">("offline");
  const barShown = useRef(false);
  useEffect(() => {
    if (offline) {
      const t = setTimeout(() => {
        barShown.current = true;
        setDismissed(false);
        setBack(false);
        setMode("offline");
        setBarOffline(true);
      }, BAR_DELAY_MS);
      return () => clearTimeout(t);
    }
    if (!barShown.current) return;
    barShown.current = false;
    setBarOffline(false);
    setMode("back");
    setBack(true);
  }, [offline]);
  // The green bar leaves on its own timer, so going offline again meanwhile cannot strand it.
  useEffect(() => {
    if (!back) return;
    const t = setTimeout(() => setBack(false), BACK_MS);
    return () => clearTimeout(t);
  }, [back]);
  const open = (barOffline && !dismissed) || back;
  // The bar's text is in the page only while the bar is open or sliding away: hidden text still reads
  // as "offline" to an AI browser (CLAUDE.md, "Text that AI browsers read"). The empty bar stays, so
  // it can slide in and screen readers announce what appears in it.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (open) {
      setFilled(true);
      return;
    }
    const t = setTimeout(() => setFilled(false), BAR_EXIT_MS);
    return () => clearTimeout(t);
  }, [open]);
  // Pinned headers sit below the bar while it is open (--offline-bar-h in the CSS).
  const wasOpen = useRef(false);
  useEffect(() => {
    document.documentElement.style.setProperty("--offline-bar-h", open ? BAR_HEIGHT : "0px");
    // The phone tabs, date strip, day headers and the board measure where they sit; tell them the top
    // moved once the page's own top padding has finished easing: the scroll-linked bars pin again
    // first, then everything re-measures (a resize does that).
    let settle: ReturnType<typeof setTimeout> | undefined;
    if (wasOpen.current !== open) {
      settle = setTimeout(() => {
        window.dispatchEvent(new Event(BARS_MOVED_EVENT));
        window.dispatchEvent(new Event("resize"));
      }, PADDING_MS);
    }
    wasOpen.current = open;
    return () => {
      clearTimeout(settle);
      document.documentElement.style.removeProperty("--offline-bar-h");
    };
  }, [open]);

  // The toast for an edit that was refused; a repeat restarts its timer.
  const [toast, setToast] = useState<number | null>(null);
  useEffect(() => onEditBlocked(() => setToast(Date.now())), []);
  useEffect(() => {
    if (toast === null) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <Ctx.Provider value={offline}>
      {children}
      <div className={`offline-bar${open ? " is-open" : ""}`} data-mode={mode} role="status" aria-hidden={!open}>
        {(open || filled) && (
          <>
            <span>{mode === "back" ? "Back online" : "Offline. Changes can't be saved."}</span>
            {mode === "offline" && (
              <button type="button" aria-label="Hide offline bar" tabIndex={open ? 0 : -1} onClick={() => setDismissed(true)}>
                ×
              </button>
            )}
          </>
        )}
      </div>
      {toast !== null && (
        <div key={toast} className="offline-toast" role="status">
          {OFFLINE_MESSAGE}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useOffline() {
  return useContext(Ctx);
}

/**
 * A live query's answer, kept on this device under `key` (null = nothing to
 * keep), and given back from there while offline when there is no live answer.
 * A null answer (gone, or access removed) drops the copy.
 */
export function useOfflineCopy<T>(key: string | null, live: T | null | undefined): View<T> & { offline: boolean } {
  const offline = useOffline();
  useEffect(() => {
    if (!key || live === undefined) return;
    if (live === null) void removeSaved(key);
    else void putSaved(key, live);
  }, [key, live]);
  const [copy, setCopy] = useState<{ key: string; saved: Saved<T> | null } | null>(null);
  const needCopy = !!key && offline && live === undefined;
  useEffect(() => {
    if (!needCopy || !key) return;
    let gone = false;
    void getSaved<T>(key).then((saved) => {
      if (!gone) setCopy({ key, saved });
    });
    return () => {
      gone = true;
    };
  }, [needCopy, key]);
  const saved = copy && copy.key === key ? copy.saved : undefined;
  return { offline, ...pickView(live, saved, offline) };
}
