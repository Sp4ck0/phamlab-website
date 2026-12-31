import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@convex/api";
import { TripPage } from "./pages/TripPage";
import { TripPrintPage } from "./pages/TripPrintPage";
import { UnlockPage } from "./pages/UnlockPage";
import { LoginPage } from "./pages/LoginPage";
import { ManagePage } from "./pages/ManagePage";
import { SettingsPage } from "./pages/SettingsPage";
import { GuidePage } from "./pages/GuidePage";
import { OAuthAuthorizePage } from "./pages/OAuthAuthorizePage";
import { KanbanBoardsPage } from "./pages/KanbanBoardsPage";
import { KanbanPage } from "./pages/KanbanPage";
import { DatingSimulatorPage } from "./pages/DatingSimulatorPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { ExpensesPage } from "./pages/ExpensesPage";
import { GroupsPage } from "./pages/GroupsPage";
import { RpaPage } from "./pages/RpaPage";
import { VisaPage } from "./pages/VisaPage";
import { AllPage } from "./pages/AllPage";
import { useAccessibleTrips } from "./hooks/useAccessibleTrips";
import { useAccessCode } from "./hooks/useAccessCode";
import { useKanbanBoards } from "./kanban/useKanbanBoards";
import { pickStartTab } from "./lib/lastTab";
import { isOAuthReturn } from "./lib/plaidLink";
import { RouteScrollPolicy } from "./components/trip/TripEntryBoundary";
import { FollowAiEdits } from "./components/FollowAiEdits";
import { AiFavicon } from "./components/AiFavicon";
import { AiWorkingProvider } from "./hooks/useAiWorking";
import { PageLoading } from "./components/layout/PageLoading";
import { AiFocusProvider } from "./hooks/useAiFocus";
import { useOffline } from "./hooks/useOffline";
import { setMapsEnabled } from "./lib/googleMaps";
import { PageShell } from "./components/layout/PageShell";

// Loaded on demand: it brings the map shapes of the whole world with it.
const StatsPage = lazy(() => import("./pages/StatsPage"));

// Base-URL entry: resume the last visited tab (or the section chosen in
// Settings) if it is still accessible, otherwise the first accessible tab (same
// order as the side nav: trips, boards, dating, manage), otherwise /unlock. A
// code doesn't need any trips to be valid (e.g. dating-only or boards-only
// access), so every tab type counts.
function Home() {
  const { trips, isLoading: tripsLoading } = useAccessibleTrips();
  const { code } = useAccessCode();
  const { isLoading: authLoading } = useConvexAuth();
  const { boards, isLoading: boardsLoading } = useKanbanBoards();
  const isDatingCode = useQuery(api.dating.checkDatingAccess, code ? { code } : "skip");
  const isFinanceCode = useQuery(api.finance.checkFinanceAccess, code ? { code } : "skip");
  const isStatsCode = useQuery(api.stats.checkStatsAccess, code ? { code } : "skip");
  const isManagementCode = useQuery(api.management.checkManagementAccess, code ? { code } : "skip");
  const isGroupsCode = useQuery(api.groups.checkGroupsAccess, code ? { code } : "skip");
  const offline = useOffline();

  // A bank that signed someone in on its own site sends them back to the site's address;
  // the Transactions page picks up where Plaid Link left off.
  if (isOAuthReturn(window.location.search)) return <Navigate to="/transactions" replace />;

  // Offline only trips can open (from the copies on this device), so go to the last one visited,
  // else the first saved one (or by the start-page choice); the trip page says when one isn't saved.
  if (offline && trips) {
    const tripTabs = trips.map((t) => `/trip/${t.slug}`);
    const target = pickStartTab(tripTabs);
    if (target) return <Navigate to={target} replace />;
    return (
      <div className="boot">
        <div className="note offline-note" role="status">
          You're offline, and no trips are saved on this device yet. Open a trip once while online and it will be
          kept here for next time.
        </div>
      </div>
    );
  }

  // Queries skipped for lack of a code stay undefined forever, so only wait on
  // them when a code exists. Unknown is never treated as "no access".
  if (authLoading || tripsLoading || boardsLoading) return <PageLoading />;
  if (code && (isDatingCode === undefined || isFinanceCode === undefined || isGroupsCode === undefined || isStatsCode === undefined || isManagementCode === undefined)) {
    return <PageLoading />;
  }

  const tabs = [
    ...(trips ?? []).map((t) => `/trip/${t.slug}`),
    ...boards.map((b) => `/kanban/${b._id}`),
    ...(isDatingCode ? ["/dating-simulator"] : []),
    ...(isFinanceCode ? ["/transactions"] : []),
    ...(isGroupsCode ? ["/groups"] : []),
    ...(isStatsCode ? ["/stats"] : []),
    ...(isManagementCode ? ["/manage"] : []),
  ];
  const target = pickStartTab(tabs);
  return <Navigate to={target ?? "/unlock"} replace />;
}

// Hands the live map switch to the Maps loader (ride links geocode outside the trip map).
function MapsSwitch() {
  const on = useQuery(api.appConfig.features)?.map;
  useEffect(() => {
    if (on !== undefined) setMapsEnabled(on);
  }, [on]);
  return null;
}

export default function App() {
  return (
    <AiFocusProvider>
    <AiWorkingProvider>
    <AiFavicon />
    <RouteScrollPolicy />
    <FollowAiEdits />
    <MapsSwitch />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/unlock" element={<UnlockPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/trip/:slug" element={<TripPage />} />
      <Route path="/trip/:slug/export" element={<TripPrintPage />} />
      {/* Original URL of the export page — kept so existing links still work. */}
      <Route path="/trip/:slug/print" element={<TripPrintPage />} />
      <Route path="/expenses" element={<ExpensesPage />} />
      <Route path="/expenses/:slug" element={<ExpensesPage />} />
      <Route path="/groups" element={<GroupsPage />} />
      <Route path="/groups/:groupId" element={<GroupsPage />} />
      <Route path="/kanban" element={<KanbanBoardsPage />} />
      <Route path="/kanban/:boardId" element={<KanbanPage />} />
      <Route path="/rpa" element={<RpaPage />} />
      <Route path="/rpa/visa" element={<VisaPage />} />
      <Route path="/all" element={<AllPage />} />
      <Route path="/manage" element={<ManagePage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/guide" element={<GuidePage />} />
      <Route path="/oauth/authorize" element={<OAuthAuthorizePage />} />
      <Route path="/dating-simulator" element={<DatingSimulatorPage />} />
      <Route path="/transactions" element={<TransactionsPage />} />
      <Route path="/stats" element={<Suspense fallback={<PageShell><PageLoading /></PageShell>}><StatsPage /></Suspense>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </AiWorkingProvider>
    </AiFocusProvider>
  );
}
