import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** What a page shows instead of its content: a heading and one line saying why. */
export function GateMessage({ title, flush, children }: { title: string; flush?: boolean; children: ReactNode }) {
  return (
    <div style={{ padding: "80px 0" }}>
      <h2 className="shead" style={flush ? { marginTop: 0 } : undefined}>
        {title}
      </h2>
      <p className="sdek">{children}</p>
    </div>
  );
}

export function GateLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} style={{ color: "var(--accent-1)" }}>
      {children}
    </Link>
  );
}
