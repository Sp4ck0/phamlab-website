import { Link } from "react-router-dom";
import { PageShell } from "../components/layout/PageShell";
import { GateLink, GateMessage } from "../components/layout/GateMessage";
import { PageLoading } from "../components/layout/PageLoading";
import { useAccessCode } from "../hooks/useAccessCode";
import { useKanbanBoardUnread } from "../kanban/useKanbanBoards";

export function KanbanBoardsPage() {
  const { code } = useAccessCode();
  const { boards, isLoading, authorized } = useKanbanBoardUnread();

  if (!code) {
    return (
      <PageShell>
        <GateMessage title="Boards">
          Enter your access code to see your boards. <GateLink to="/unlock">Enter a code or log in</GateLink>.
        </GateMessage>
      </PageShell>
    );
  }

  if (isLoading) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  if (!authorized) {
    return (
      <PageShell>
        <GateMessage title="Not found">
          That access code doesn't unlock any boards. <GateLink to="/unlock">Try a different code</GateLink>.
        </GateMessage>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div style={{ padding: "48px 0" }}>
        <h2 className="shead">Boards</h2>
        {boards.length === 0 ? (
          <p className="sdek">No boards yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 24 }}>
            {boards.map((b) => (
              <Link
                key={b._id}
                to={`/kanban/${b._id}`}
                className="btn"
                style={{ justifyContent: "flex-start", textAlign: "left" }}
              >
                {b.name}
                {b.unread > 0 && (
                  <span className="navbadge" style={{ marginLeft: 8 }} title="Cards with new replies">
                    {b.unread}
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}
