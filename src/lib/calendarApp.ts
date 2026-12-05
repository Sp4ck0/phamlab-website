import { useSyncExternalStore } from "react";
import { appleCalendarUrl } from "./calendar";
import { readStored, subscribeStored, writeStored } from "./storedChoice";

const KEY = "phamlab.calendarApp";

export type CalendarApp = "google" | "apple";

// Per browser, Google by default: the same person may want Apple on their phone and
// Google on a laptop.
export function loadCalendarApp(): CalendarApp {
  return readStored(KEY) === "apple" ? "apple" : "google";
}

export function saveCalendarApp(app: CalendarApp) {
  writeStored(KEY, app === "apple" ? app : null);
}

export const useCalendarApp = () => useSyncExternalStore(subscribeStored, loadCalendarApp, loadCalendarApp);

export const CALENDAR_NAMES: Record<CalendarApp, string> = { google: "Google Calendar", apple: "Apple Calendar" };

/**
 * The link for a calendar button, from the Google link the builders in calendar.ts make.
 * Apple's opens in the same tab, so iOS shows its sheet over the page, not a blank new tab.
 */
export function calendarLink(googleUrl: string, app: CalendarApp): { href: string; sameTab: boolean } {
  return app === "apple" ? { href: appleCalendarUrl(googleUrl), sameTab: true } : { href: googleUrl, sameTab: false };
}
