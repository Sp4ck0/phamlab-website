/** A page waiting on its data: the site's spinner and a word on what for. */
export function PageLoading({ label }: { label: string }) {
  return (
    <div role="status" style={{ display: "grid", justifyItems: "center", gap: 12, padding: "80px 0", color: "var(--text-muted)" }}>
      <div className="boot-spinner" />
      <span>{label}</span>
    </div>
  );
}
