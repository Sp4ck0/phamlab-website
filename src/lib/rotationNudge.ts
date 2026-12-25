/** Opened from the Home Screen, not in a browser's tab. */
export function isInstalled(): boolean {
  return !!(navigator as Navigator & { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches;
}

// Works round a WebKit bug seen on iOS 27.3 (iPhone Duo, opened, installed app): after rotating, the web
// view keeps the other orientation's status bar inset at the top, so everything pinned sits that far down
// and the window is that much shorter than 100lvh. Adding viewport-fit=cover to the viewport tag and taking
// it off two frames later makes WebKit work its insets out again; leaving it on for longer did not. Delete
// this file, and its call in main.tsx, once rotating the installed app there leaves the side menu at the
// top without it.
export function nudgeInsetsOnRotate() {
  if (!isInstalled()) return;
  const tag = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!tag) return;
  const content = tag.content;
  let timer: number | undefined;

  // Only the fault is nudged: on a phone that rotates properly the toggle would flash another layout.
  const nudge = () => {
    const ruler = document.createElement("div");
    ruler.style.cssText = "position:fixed;visibility:hidden;height:100lvh";
    document.body.append(ruler);
    const short = ruler.offsetHeight - innerHeight > 1;
    ruler.remove();
    if (!short) return;
    tag.content = `${content}, viewport-fit=cover`;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        tag.content = content;
        // The same content stays on screen; only a page left resting above its own top is moved.
        timer = window.setTimeout(() => {
          if (scrollY < 0) scrollTo(scrollX, 0);
        }, 300);
      }),
    );
  };

  // Not innerWidth against innerHeight: the open keyboard can shrink innerHeight. It was measured not to change this query.
  matchMedia("(orientation: landscape)").addEventListener("change", () => {
    clearTimeout(timer);
    timer = window.setTimeout(nudge, 1000);
  });
}
