import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import type { api } from "@convex/api";
import { useAccessCode } from "../../hooks/useAccessCode";
import { useRememberTab } from "../../hooks/useRememberTab";
import { GateLink, GateMessage } from "./GateMessage";
import { PageLoading } from "./PageLoading";
import { PageShell } from "./PageShell";

type AccessCheck =
  | typeof api.dating.checkDatingAccess
  | typeof api.finance.checkFinanceAccess
  | typeof api.groups.checkGroupsAccess
  | typeof api.stats.checkStatsAccess
  | typeof api.management.checkManagementAccess
  | typeof api.rpa.checkRpaAccess;

/**
 * A page only some access codes may open: loading, then "Not authorized" or the
 * content. The server checks again on every call; this only decides what to draw.
 */
export function GatedPage({ check, tab, children }: { check: AccessCheck; tab: string; children: (code: string) => ReactNode }) {
  const { code } = useAccessCode();
  const isAuthorized = useQuery(check, code ? { code } : "skip");
  useRememberTab(isAuthorized ? tab : null);

  // Without a code the query is skipped and useQuery returns undefined
  // forever — that must fall through to "Not authorized" below, not the
  // loading state, or a visitor with no code saved gets stuck on
  // "Loading…" indefinitely.
  if (code && isAuthorized === undefined) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  return (
    <PageShell>
      {isAuthorized ? (
        children(code!)
      ) : (
        <GateMessage title="Not authorized" flush>
          This page is restricted. <GateLink to="/unlock">Enter a code</GateLink>.
        </GateMessage>
      )}
    </PageShell>
  );
}
