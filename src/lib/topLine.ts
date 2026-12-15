/**
 * Where the page's pinned things start: the top of the screen, or the bottom of the offline bar while
 * it shows. Read from what useOffline sets, which is what --offline-top is in the CSS.
 */
export function topLine(): number {
  return parseFloat(document.documentElement.style.getPropertyValue("--offline-bar-h")) || 0;
}
