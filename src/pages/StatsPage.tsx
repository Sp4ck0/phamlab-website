import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { GatedPage } from "../components/layout/GatedPage";
import { PageLoading } from "../components/layout/PageLoading";
import { Lists } from "../components/stats/Lists";
import { Overview } from "../components/stats/Overview";
import { Visits } from "../components/stats/Visits";
import type { StatsList, StoredVisit } from "../lib/travelStats";
import "../styles/stats.css";

const TABS = ["Stats", "Visits", "Lists"] as const;

export default function StatsPage() {
  return (
    <GatedPage check={api.stats.checkStatsAccess} tab="/stats">
      {(code) => <TravelStats code={code} />}
    </GatedPage>
  );
}

function TravelStats({ code }: { code: string }) {
  const data = useQuery(api.stats.get, { code }) as { visits: StoredVisit[]; lists: StatsList[] } | undefined;
  const [tab, setTab] = useState<(typeof TABS)[number]>("Stats");
  if (!data) return <PageLoading />;
  return (
    <div className="stats-page">
      <div className="stats-head">
        <h1>Travel Stats</h1>
        <div className="stats-row">
          {TABS.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>
      </div>
      {tab === "Stats" && <Overview visits={data.visits} lists={data.lists} />}
      {tab === "Visits" && <Visits code={code} visits={data.visits} />}
      {tab === "Lists" && <Lists code={code} lists={data.lists} />}
    </div>
  );
}
