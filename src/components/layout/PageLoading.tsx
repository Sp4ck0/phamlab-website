/** A page waiting on its data: the site's spinner. */
export function PageLoading() {
  return (
    <div role="status" aria-label="Loading" style={{ display: "grid", justifyItems: "center", padding: "80px 0" }}>
      <div className="boot-spinner" />
    </div>
  );
}
