import { useLayoutEffect, type ReactNode, type RefObject } from "react";
import { Link, useLocation } from "react-router-dom";
import { useBarAway } from "../../hooks/useBarAway";
import { lastOrFirst } from "../../lib/barScroll";
import { scrollBehavior } from "../../lib/flash";
import { loadLastTab } from "../../lib/lastTab";

const icon = (body: ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {body}
  </svg>
);
const TRIP = icon(<><rect x="4" y="8" width="16" height="12" rx="2.5" /><path d="M9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8M9 12v4M15 12v4" /></>);
const BOARD = icon(<><rect x="4" y="4" width="4.5" height="16" rx="1.5" /><rect x="10" y="4" width="4.5" height="10" rx="1.5" /><rect x="16" y="4" width="4.5" height="13" rx="1.5" /></>);
const ALL = icon(<><rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" /></>);

type Props = {
  bar: RefObject<HTMLElement | null>;
  trips: { slug: string }[];
  boards: { _id: string; unread: number }[];
  /** The side menu is open over it. */
  covered: boolean;
};

// Phones: your last trip, your last board, and everything else (/all), within reach of a thumb. It slides
// away as you scroll down (useBarAway). Only for someone with a trip or a board to open.
export function BottomBar({ bar, trips, boards, covered }: Props) {
  const { pathname } = useLocation();
  const away = useBarAway(pathname);
  const some = trips.length + boards.length > 0;
  // A board's + button, the toasts and the page's end make room for it (globals.css).
  useLayoutEffect(() => {
    if (!some) return;
    document.documentElement.dataset.bottomBar = away ? "away" : "shown";
    return () => { delete document.documentElement.dataset.bottomBar; };
  }, [some, away]);
  if (!some) return null;

  const tabs = [
    { label: "Trip", icon: TRIP, home: "/trip/", to: lastOrFirst(trips.map((t) => `/trip/${t.slug}`), loadLastTab("trips")), dot: false },
    { label: "Board", icon: BOARD, home: "/kanban/", to: lastOrFirst(boards.map((b) => `/kanban/${b._id}`), loadLastTab("boards")), dot: boards.some((b) => b.unread > 0) },
    { label: "All", icon: ALL, home: "/all", to: "/all", dot: false },
  ];
  return (
    <nav ref={bar} className="bottombar" aria-label="Shortcuts" data-away={away ? "true" : undefined} inert={covered}>
      {tabs.map((t) => {
        if (!t.to) return null;
        const here = pathname.startsWith(t.home);
        return (
          <Link
            key={t.label}
            to={here ? pathname : t.to}
            className="bottombar-tab"
            aria-label={t.dot ? `${t.label} (new replies)` : t.label}
            aria-current={here ? "page" : undefined}
            // Already there: back to the top, as phone apps do, without starting the page over.
            onClick={(e) => {
              if (!here) return;
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: scrollBehavior() });
            }}
          >
            {t.icon}
            {t.dot && <span className="navtoggle-dot" aria-hidden="true" />}
          </Link>
        );
      })}
    </nav>
  );
}
