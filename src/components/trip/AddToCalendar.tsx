import { CALENDAR_NAMES, calendarLink, useCalendarApp } from "../../lib/calendarApp";

// Renders nothing without a URL, so "no specific time → no button" is decided
// by the url builders in lib/calendar.ts and enforced in one place here.
export function AddToCalendar({ url }: { url: string | null }) {
  const app = useCalendarApp();
  if (!url) return null;
  const { href, sameTab } = calendarLink(url, app);
  const label = `Add to ${CALENDAR_NAMES[app]}`;
  return (
    <a className="gcal-btn" href={href} {...(sameTab ? {} : { target: "_blank", rel: "noopener noreferrer" })} aria-label={label} title={label}>
      📅
    </a>
  );
}
