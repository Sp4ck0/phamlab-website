import { useSyncExternalStore } from "react";
import { appleCalendarUrl } from "./calendar";

const KEY = "phamlab.calendarApp";
const EVENT = "phamlab:calendarApp";

export type CalendarApp = "google" | "apple";

// Per browser, Google by default: the same person may want Apple on their phone and
// Google on a laptop. Storage can throw (private mode, blocked site data) — that
// just leaves it on Google.
export function loadCalendarApp(): CalendarApp {
  try {
    return localStorage.getItem(KEY) === "apple" ? "apple" : "google";
  } catch {
    return "google";
  }
}

export function saveCalendarApp(app: CalendarApp) {
  try {
    if (app === "apple") localStorage.setItem(KEY, app);
    else localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

// `storage` covers other tabs, EVENT this one.
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

export const useCalendarApp = () => useSyncExternalStore(subscribe, loadCalendarApp, loadCalendarApp);

export const CALENDAR_NAMES: Record<CalendarApp, string> = { google: "Google Calendar", apple: "Apple Calendar" };

/**
 * The link for a calendar button, from the Google link the builders in calendar.ts make.
 * Apple's opens in the same tab, so iOS shows its sheet over the page, not a blank new tab.
 */
export function calendarLink(googleUrl: string, app: CalendarApp): { href: string; sameTab: boolean } {
  return app === "apple" ? { href: appleCalendarUrl(googleUrl), sameTab: true } : { href: googleUrl, sameTab: false };
}
