import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { useAccessibleTrips } from "../../hooks/useAccessibleTrips";
import { useExpenseTrips } from "../../hooks/useExpenseTrips";
import { useAccessCode } from "../../hooks/useAccessCode";
import { useTheme } from "../../hooks/useTheme";
import { useAiWorking } from "../../hooks/useAiWorking";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useNavSwipe } from "../../hooks/useNavSwipe";
import { useKanbanBoardUnread } from "../../kanban/useKanbanBoards";
import { flagEmoji, navCountdown, navMonthLabel } from "../../lib/tripLogic";
import { saveNavCollapsed, useNavCollapsed } from "../../lib/navCollapsed";
import { useVersionLogUnseen } from "../../hooks/useVersionLog";
import { VersionLog } from "./VersionLog";
import { ThemeIcon } from "./ThemeIcon";
import { AiButton } from "./AiButton";
import { BottomBar } from "./BottomBar";

export function SideNav({ page }: { page: HTMLElement | null }) {
  const { trips } = useAccessibleTrips();
  const expenseTrips = useExpenseTrips();
  const { slug: activeSlug, boardId: activeBoardId } = useParams();
  const location = useLocation();
  // /expenses/:slug has a slug too; it highlights Expenses, not the trip.
  const onExpenses = location.pathname.startsWith("/expenses");
  const { code } = useAccessCode();
  const isManagementCode = useQuery(api.management.checkManagementAccess, code ? { code } : "skip");
  const isDatingCode = useQuery(api.dating.checkDatingAccess, code ? { code } : "skip");
  const isFinanceCode = useQuery(api.finance.checkFinanceAccess, code ? { code } : "skip");
  const isGroupsCode = useQuery(api.groups.checkGroupsAccess, code ? { code } : "skip");
  const isStatsCode = useQuery(api.stats.checkStatsAccess, code ? { code } : "skip");
  const { boards } = useKanbanBoardUnread(activeBoardId);
  const { isDark, toggle: toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const unseen = useVersionLogUnseen();

  // Desktop only: the stylesheet ignores this on phones, which have their own drawer.
  const collapsed = useNavCollapsed();
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-nav-collapsed", collapsed);
    return () => document.documentElement.removeAttribute("data-nav-collapsed");
  }, [collapsed]);

  // Phones: the menu is off screen until the floating button or a swipe brings it in.
  const phone = useMediaQuery("(max-width: 780px)");
  const nav = useRef<HTMLElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLElement>(null);
  useNavSwipe({ page, nav, backdrop, button: menuButton, bar }, phone, isOpen, setIsOpen);
  const { working } = useAiWorking();
  const hasNew = !!unseen?.count || boards.some((b) => b.unread > 0);

  // Close the phone menu whenever the route changes (back/forward; a tapped link closes it itself).
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  // Escape closes the drawer, matching standard dialog/drawer behavior.
  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setIsOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  return (
    <>
      <button
        ref={menuButton}
        type="button"
        className="navtoggle"
        aria-label={hasNew ? "Open menu (something new)" : "Open menu"}
        aria-expanded={isOpen}
        data-working={working ? "true" : undefined}
        onClick={() => setIsOpen(true)}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M3 6.5h14M3 13.5h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        {hasNew && <span className="navtoggle-dot" aria-hidden="true" />}
      </button>
      {phone && <BottomBar bar={bar} trips={trips ?? []} boards={boards} covered={isOpen} />}
      <div ref={backdrop} className="navbackdrop" data-open={isOpen ? "true" : undefined} onClick={() => setIsOpen(false)} />

      <nav
        ref={nav}
        className="sidenav"
        aria-label="Site"
        tabIndex={-1}
        // Phones: picking the page already open only shuts the menu, back to the same place on it (following
        // the link would start the page over, at its top). Captured, to get in before the link does.
        onClickCapture={(e) => {
          const link = phone && (e.target as Element).closest("a");
          if (!link) return;
          if (link.hash === `#${location.pathname}`) e.preventDefault();
          setIsOpen(false);
        }}
      >
        <div className="navhead">
          {/* Desktop: the P shrinks the menu to an icon strip and expands it again. */}
          <button
            type="button"
            className="navmark navmark-toggle"
            onClick={() => saveNavCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand menu" : "Collapse menu"}
          >
            <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
          </button>
          <span className="navtitle">Pham Lab</span>
          <span className="nav-actions">
            <AiButton phoneAnchor={menuButton} />
            <button
              className="btn btn-icon"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Light mode" : "Dark mode"}
            >
              <ThemeIcon isDark={isDark} />
            </button>
          </span>
        </div>
        {trips && trips.length > 0 && (
          <div className="navgroup">
            <div className="navsection">Trips</div>
            <div className="navlist">
              {trips.map((t) => (
                <Link
                  key={t.slug}
                  className="navitem"
                  data-active={!onExpenses && t.slug === activeSlug ? "true" : undefined}
                  to={`/trip/${t.slug}`}
                  title={t.title}
                >
                  <span className="navicon">{t.navIcon}</span>
                  <span className="navtext">
                    <span className="navname">{t.title}</span>
                    <span className="navmeta">
                      <span>{navMonthLabel(t.start, t.end)}</span>
                      <span>
                        {t.countries
                          .filter((c) => c !== "US")
                          .map((c) => flagEmoji(c)?.emoji)
                          .join("")}
                      </span>
                      <span className="navcount">{navCountdown(t.start, t.end)}</span>
                    </span>
                  </span>
                </Link>
              ))}
              {!!expenseTrips?.length && (
                <Link className="navitem" data-active={onExpenses ? "true" : undefined} to="/expenses" title="Expenses">
                  <span className="navicon">💵</span>
                  <span className="navtext">
                    <span className="navname">Expenses</span>
                  </span>
                </Link>
              )}
            </div>
          </div>
        )}

        {code && boards.length > 0 && (
          <div className="navgroup">
            <div className="navsection">Boards</div>
            <div className="navlist">
              {boards.map((b) => (
                <Link
                  key={b._id}
                  className="navitem"
                  data-active={b._id === activeBoardId ? "true" : undefined}
                  to={`/kanban/${b._id}`}
                  title={b.unread > 0 ? `${b.name} (${b.unread} with new replies)` : b.name}
                >
                  <span className="navicon">📝</span>
                  <span className="navtext">
                    <span className="navname">{b.name}</span>
                  </span>
                  {b.unread > 0 && (
                    <span className="navbadge" title="Cards with new replies">
                      {b.unread}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}

        {(isDatingCode || isFinanceCode || isGroupsCode || isStatsCode || isManagementCode) && (
          <div className="navgroup">
            <div className="navsection">Experimental</div>
            <div className="navlist">
              {isDatingCode && (
                <Link
                  className="navitem"
                  data-active={location.pathname === "/dating-simulator" ? "true" : undefined}
                  to="/dating-simulator"
                  title="Dating Simulator"
                >
                  <span className="navicon">💬</span>
                  <span className="navtext">
                    <span className="navname">Dating Simulator</span>
                  </span>
                </Link>
              )}
              {isGroupsCode && (
                <Link
                  className="navitem"
                  data-active={location.pathname.startsWith("/groups") ? "true" : undefined}
                  to="/groups"
                  title="Groups"
                >
                  <span className="navicon">🧾</span>
                  <span className="navtext">
                    <span className="navname">Groups</span>
                  </span>
                </Link>
              )}
              {isFinanceCode && (
                <Link
                  className="navitem"
                  data-active={location.pathname === "/transactions" ? "true" : undefined}
                  to="/transactions"
                  title="Transactions"
                >
                  <span className="navicon">💳</span>
                  <span className="navtext">
                    <span className="navname">Transactions</span>
                  </span>
                </Link>
              )}
              {isManagementCode && (
                <Link
                  className="navitem"
                  data-active={location.pathname === "/rpa" ? "true" : undefined}
                  to="/rpa"
                  title="RPA"
                >
                  <span className="navicon">🤖</span>
                  <span className="navtext">
                    <span className="navname">RPA</span>
                  </span>
                </Link>
              )}
              {isStatsCode && (
                <Link
                  className="navitem"
                  data-active={location.pathname === "/stats" ? "true" : undefined}
                  to="/stats"
                  title="Travel Stats"
                >
                  <span className="navicon">🌍</span>
                  <span className="navtext">
                    <span className="navname">Travel Stats</span>
                  </span>
                </Link>
              )}
            </div>
          </div>
        )}

        {isManagementCode && (
          <div className="navgroup">
            <div className="navsection">Admin</div>
            <div className="navlist">
              <Link
                className="navitem"
                data-active={location.pathname === "/manage" ? "true" : undefined}
                to="/manage"
                title="Manage access"
              >
                <span className="navicon">🛠️</span>
                <span className="navtext">
                  <span className="navname">Manage access</span>
                </span>
              </Link>
            </div>
          </div>
        )}

        <div className="navfooter">
          <button
            className="btn"
            onClick={() => {
              setIsOpen(false);
              setShowLog(true);
            }}
            title="What's new"
          >
            <span className="navfoot-icon" aria-hidden="true">✨</span>
            <span className="navfoot-label">What's new</span>
            {!!unseen?.count && (
              <span className="navbadge" title="Entries you haven't seen">
                {unseen.count}
              </span>
            )}
          </button>
          <Link className="btn" to="/settings" title="Settings">
            <span className="navfoot-icon" aria-hidden="true">⚙️</span>
            <span className="navfoot-label">Settings</span>
          </Link>
        </div>
      </nav>
      {showLog && <VersionLog onClose={() => setShowLog(false)} />}
    </>
  );
}
