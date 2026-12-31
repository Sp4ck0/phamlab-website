import { Link } from "react-router-dom";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { GateLink, GateMessage } from "../components/layout/GateMessage";
import { PageLoading } from "../components/layout/PageLoading";
import { PageShell } from "../components/layout/PageShell";
import { useAccessCode } from "../hooks/useAccessCode";
import { useAccessibleTrips } from "../hooks/useAccessibleTrips";
import { useExpenseTrips } from "../hooks/useExpenseTrips";
import { useKanbanBoardUnread } from "../kanban/useKanbanBoards";
import { navCountdown, navMonthLabel } from "../lib/tripLogic";

type Place = { to: string; name: string; icon: string; meta?: string; unread?: number };

// Everything you can open, as a grid: the last button of the phone's bottom bar. The same places, under
// the same access checks, as the side menu (SideNav.tsx); each page still checks access itself.
export function AllPage() {
  const { code } = useAccessCode();
  const { trips, isLoading } = useAccessibleTrips();
  const expenseTrips = useExpenseTrips();
  const { boards, isLoading: boardsLoading } = useKanbanBoardUnread();
  const dating = useQuery(api.dating.checkDatingAccess, code ? { code } : "skip");
  const finance = useQuery(api.finance.checkFinanceAccess, code ? { code } : "skip");
  const groups = useQuery(api.groups.checkGroupsAccess, code ? { code } : "skip");
  const stats = useQuery(api.stats.checkStatsAccess, code ? { code } : "skip");
  const manage = useQuery(api.management.checkManagementAccess, code ? { code } : "skip");

  if (isLoading || boardsLoading) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  const places: Place[] = [
    ...(trips ?? []).map((t) => ({ to: `/trip/${t.slug}`, name: t.title, icon: t.navIcon, meta: `${navMonthLabel(t.start, t.end)} · ${navCountdown(t.start, t.end)}` })),
    ...(expenseTrips?.length ? [{ to: "/expenses", name: "Expenses", icon: "💵" }] : []),
    ...boards.map((b) => ({ to: `/kanban/${b._id}`, name: b.name, icon: "📝", unread: b.unread })),
    ...(dating ? [{ to: "/dating-simulator", name: "Dating Simulator", icon: "💬" }] : []),
    ...(groups ? [{ to: "/groups", name: "Groups", icon: "🧾" }] : []),
    ...(finance ? [{ to: "/transactions", name: "Transactions", icon: "💳" }] : []),
    ...(stats ? [{ to: "/stats", name: "Travel Stats", icon: "🌍" }] : []),
    ...(manage ? [{ to: "/rpa", name: "RPA", icon: "🤖" }] : []),
    ...(manage ? [{ to: "/manage", name: "Manage access", icon: "🛠️" }] : []),
  ];

  if (!places.length) {
    return (
      <PageShell>
        <GateMessage title="Nothing to open yet">
          <GateLink to="/unlock">Enter a code or log in</GateLink> to see your trips and boards.
        </GateMessage>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="all-page">
        <h2 className="shead">All</h2>
        <div className="all-grid">
          {[...places, { to: "/settings", name: "Settings", icon: "⚙️" } as Place].map((p) => (
            <Link key={p.to} to={p.to} className="all-tile">
              <span className="all-name">{p.name}</span>
              {p.meta && <span className="all-meta">{p.meta}</span>}
              <span className="all-icon" aria-hidden="true">{p.icon}</span>
              {!!p.unread && (
                <span className="navbadge" title="Cards with new replies">
                  {p.unread}
                </span>
              )}
            </Link>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
