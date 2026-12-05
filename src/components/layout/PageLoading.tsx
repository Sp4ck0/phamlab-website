/**
 * A page waiting on its data. The same screen as the app-open splash (#splash in index.html), so the
 * spinner doesn't move between them: change the two together.
 */
export function PageLoading() {
  // The site lives under a sub-path. `?.` because the Node tests have no import.meta.env.
  const base = import.meta.env?.BASE_URL ?? "/";
  return (
    <div className="loading-screen" role="status" aria-label="Loading">
      <img src={`${base}icons/icon-192.png`} width="96" height="96" alt="" />
      <div className="boot-spinner" />
    </div>
  );
}
