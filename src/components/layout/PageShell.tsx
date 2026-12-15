import { useState, type ReactNode } from "react";
import { SideNav } from "./SideNav";

export function PageShell({ children, fullWidth }: { children: ReactNode; fullWidth?: boolean }) {
  // On phones the menu slides this over to make room for itself. State, not a ref: the menu comes first,
  // so its effects run before a ref to this would be filled in.
  const [page, setPage] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <SideNav page={page} />
      <div ref={setPage} className={fullWidth ? "wrap wrap--full" : "wrap"}>{children}</div>
    </>
  );
}
