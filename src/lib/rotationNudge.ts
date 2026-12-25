/** Opened from the Home Screen, not in a browser's tab. */
export function isInstalled(): boolean {
  return !!(navigator as Navigator & { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches;
}

// Works round a WebKit bug seen on iOS 27.3 (iPhone Duo, opened, installed app): after rotating, the web
// view keeps the other orientation's status bar inset at the top, so everything pinned sits that far down
// and the window is that much shorter than 100lvh. Adding viewport-fit=cover to the viewport tag and taking
// it off two frames later makes WebKit work its insets out again; leaving it on for longer did not. WebKit
// ignores the tag while the turn is animated. The gap first shows in the resize event that ends the
// animation, so correcting it there lands about 0.1s after the turn, along with iOS's own last step. Delete
// this file's nudge, and its call in main.tsx, once rotating the installed app there leaves the side menu
// at the top without it.
export function nudgeInsetsOnRotate() {
  if (!isInstalled()) return;
  const tag = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!tag) return;
  const content = tag.content;
  let turning: number | undefined;
  let nudging = false;
  let scrollTarget: number | undefined;

  // Only the fault is nudged: on a phone that rotates properly the toggle would flash another layout.
  const nudge = () => {
    if (nudging) return;
    const ruler = document.createElement("div");
    ruler.style.cssText = "position:fixed;visibility:hidden;height:100lvh";
    document.body.append(ruler);
    const gap = ruler.offsetHeight - innerHeight;
    ruler.remove();
    if (gap <= 1) return;
    nudging = true;
    scrollTarget = Math.max(0, scrollY - gap);
    tag.content = `${content}, viewport-fit=cover`;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        tag.content = content;
        nudging = false;
        keepPlace();
      }),
    );
  };

  // The page's top moves up by the gap, so scroll back by as much and the same content stays on screen.
  // Without this the page can rest above its own top, or creep down with every turn. "instant", or the
  // site's smooth scrolling would show it sliding.
  const keepPlace = () => {
    if (scrollTarget !== undefined) scrollTo({ left: scrollX, top: scrollTarget, behavior: "instant" });
  };

  // Not innerWidth against innerHeight: the open keyboard can shrink innerHeight. It was measured not to change this query.
  matchMedia("(orientation: landscape)").addEventListener("change", () => {
    clearTimeout(turning);
    scrollTarget = undefined;
    // Once more after a second, in case the page was too busy for the first try to take.
    turning = window.setTimeout(() => {
      turning = undefined;
      nudge();
    }, 1000);
  });
  // Someone scrolling right after the turn keeps their place.
  addEventListener("touchstart", () => (scrollTarget = undefined), { passive: true });
  addEventListener("resize", () => {
    if (turning === undefined) return;
    keepPlace();
    nudge();
  });
}
