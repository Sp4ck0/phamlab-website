// Share links: a URL that opens this trip at one day, tile or task (useShareLinkFocus reads it).
// It never carries the access code: whoever opens it needs their own access.

const tripPath = (slug: string | undefined, param: Record<string, string>) => `/trip/${slug}?${new URLSearchParams(param)}`;
const hashUrl = (path: string) => `${window.location.origin}${window.location.pathname}#${path}`;

/** The address that opens this trip at one day, tile or task. */
export const shareUrl = (slug: string | undefined, param: Record<string, string>) => hashUrl(tripPath(slug, param));

/** Copies that address (see ShareLinkButton); says whether it worked. */
export const copyShareLink = (slug: string | undefined, param: Record<string, string>) => copyHashLink(tripPath(slug, param));

/** Copies a link that opens this board with one card open (KanbanPage reads ?card=); says whether it worked. */
export const copyCardLink = (boardId: string, cardId: string) =>
  copyHashLink(`/kanban/${boardId}?${new URLSearchParams({ card: cardId })}`);

async function copyHashLink(path: string): Promise<string> {
  const url = hashUrl(path);
  try {
    await navigator.clipboard.writeText(url);
    return "Link copied";
  } catch {
    return "Couldn't copy";
  }
}
