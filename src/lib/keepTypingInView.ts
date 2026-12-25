import { isInstalled } from "./rotationNudge";

const TEXT_BOX = "textarea, input:not([type]), input:is([type=text], [type=search], [type=email], [type=url], [type=tel], [type=number], [type=password])";
/** A box and the Send button beside it are kept in view together. */
const ROW = ".thread__composer, .item-comment-composer";
/** Pinned over the top of the pane it is in. */
const PINNED = ".drawer__head";
/** iOS scrolls by itself while the keyboard opens: it is done once nothing has moved for three looks. */
const LOOK_MS = 100;

interface Span {
  top: number;
  bottom: number;
}

/** The nearest box around `el` that scrolls up and down, else the page. */
export function scrollPane(el: Element): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement ?? document.documentElement;
}

/** How far the page has to move up (or down, if negative) for `want` to be inside `room`. */
export function shiftNeeded(want: Span, room: Span): number {
  if (want.bottom > room.bottom) return want.bottom - room.bottom;
  return Math.min(0, want.top - room.top);
}

/**
 * How much of the screen's height the keyboard leaves free, from the top: visualViewport.height, except for an iOS
 * bug (seen on 27.3) that leaves the box being typed in behind the keyboard. Not our page, a bare one has it too: iOS
 * works out the right keyboard frame, then tells the page only that of the 68px toolbar on top of it. It happens in the
 * installed app opened sideways, at random per launch, and lasts after turning upright. Safari is right.
 * Recognised by a keyboard no taller than a toolbar: the lowest real one measured, with its toolbar, was 292px.
 * The height is then a guess from launches that got it right: 0 to 60px too tall on iPhone 17 and iPhone Duo, closed
 * and opened, both ways. With a physical keyboard, likely only the toolbar shows: the box then moves up for nothing.
 * Delete this, and what `height < view.height` guards, once repeated sideways launches report the right height.
 */
export function visibleHeight(view: VisualViewport): number {
  const screen = document.documentElement.clientHeight;
  const covered = screen - view.height * view.scale;
  if (covered < 1 || covered > 80 || !isInstalled()) return view.height;
  return screen - Math.max(300, screen * 0.55);
}

/** The line of a textarea its cursor is on. */
function cursorLine(el: HTMLTextAreaElement): Span {
  const style = getComputedStyle(el);
  const copy = document.createElement("div");
  for (const name of ["font", "letter-spacing", "line-height", "padding", "border", "box-sizing"]) {
    copy.style.setProperty(name, style.getPropertyValue(name));
  }
  copy.style.cssText += `;position:absolute;top:0;left:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;width:${el.offsetWidth}px`;
  copy.textContent = el.value.slice(0, el.selectionEnd);
  // With the rest of the text, so that a word breaks where it does in the box.
  const rest = document.createElement("span");
  rest.textContent = el.value.slice(el.selectionEnd) || "|";
  copy.append(rest);
  document.body.append(copy);
  const top = el.getBoundingClientRect().top + rest.offsetTop - el.scrollTop;
  const line = { top, bottom: top + rest.getClientRects()[0].height };
  copy.remove();
  return line;
}

/** The next look or move, dropped when the page is scrolled by hand. */
let timer: number | undefined;

let roomy: HTMLElement | undefined;
/** Lets `el` scroll `px` further, or nothing any more. iOS itself only makes room for the height it reports. */
function makeRoom(el?: HTMLElement, px = 0) {
  if (roomy !== el) roomy?.style.removeProperty("padding-bottom");
  roomy = el;
  el?.style.setProperty("padding-bottom", `${px}px`);
}

/** Moves the page just enough for the box being typed in to be between the top of the screen and the keyboard. */
function bringIntoView(panned = false) {
  const el = document.activeElement;
  const view = window.visualViewport;
  if (!view || !el?.matches(TEXT_BOX)) return;
  // No keyboard, nothing covered. Zooming in makes the view smaller too.
  if (document.documentElement.clientHeight - view.height * view.scale < 1) return;

  const pane = scrollPane(el);
  const row = el.closest(ROW) ?? el;
  const inPane = pane !== document.scrollingElement;
  const pinned = pane.querySelector(PINNED);
  const isPinned = !!pinned?.contains(el);
  // Should equal view.offsetTop, but iOS can report hundreds of px there when nothing is offset.
  const screenTop = view.pageTop - window.scrollY;
  const height = visibleHeight(view);
  const room = { top: screenTop, bottom: screenTop + height };
  if (inPane) {
    const box = pane.getBoundingClientRect();
    room.top = Math.max(room.top, box.top);
    room.bottom = Math.min(room.bottom, box.bottom);
  }
  if (pinned && !isPinned) room.top = Math.max(room.top, pinned.getBoundingClientRect().bottom);

  const { top, bottom } = row.getBoundingClientRect();
  const short = bottom - top - (room.bottom - room.top);
  const canPan = document.documentElement.clientHeight - view.height + pane.getBoundingClientRect().top - screenTop;
  if (inPane && pinned && !isPinned && short >= 1 && canPan >= 1 && height < view.height && !panned) {
    // No room below the header: iOS can still move the page up, header and all. Only a moment later is that measurable.
    window.scrollBy({ top: Math.min(short, canPan), behavior: "instant" });
    timer = window.setTimeout(() => {
      timer = undefined;
      bringIntoView(true);
    }, LOOK_MS);
    return;
  }
  const fits = short < 1;
  const by = shiftNeeded(!fits && el instanceof HTMLTextAreaElement ? cursorLine(el) : { top, bottom }, room);
  if (Math.abs(by) < 1) return;
  const left = () => by - (top - row.getBoundingClientRect().top);
  if (inPane && !isPinned) {
    pane.scrollTop += by;
    if (left() >= 1 && height < view.height) {
      makeRoom(pane as HTMLElement, view.height - height);
      pane.scrollTop += left();
    }
  } else if (!inPane && height < view.height) makeRoom(document.body, view.height - height);
  // What the pane couldn't do: iOS can move the whole page, pinned parts too, up behind the keyboard.
  if (Math.abs(left()) >= 1) window.scrollBy({ top: left(), behavior: "instant" });
}

/**
 * On a touch screen, keeps the box being typed in above the keyboard: after it opens, after the screen
 * turns, and at each keystroke. Scrolling by hand is left alone until the next keystroke.
 * Where iOS reports the wrong height for the keyboard, see `visibleHeight`.
 */
export function keepTypingInView() {
  const view = window.visualViewport;
  if (!view || !matchMedia("(pointer: coarse)").matches) return;
  let byHand = false;

  const whenStill = () => {
    byHand = false;
    clearTimeout(timer);
    let last = "";
    let same = 0;
    const look = () => {
      const now = [view.height, view.pageTop, document.activeElement?.getBoundingClientRect().top].join();
      same = now === last ? same + 1 : 0;
      last = now;
      timer = same < 2 ? window.setTimeout(look, LOOK_MS) : undefined;
      if (same === 2) bringIntoView();
    };
    look();
  };

  document.addEventListener("focusin", whenStill);
  // A tap on the box brings a closed keyboard back without a new focus. Captured: sheets stop their clicks.
  document.addEventListener("click", (e) => {
    if (e.target === document.activeElement) whenStill();
  }, { capture: true });
  document.addEventListener("touchmove", () => {
    byHand = true;
    clearTimeout(timer);
    timer = undefined;
  }, { passive: true, capture: true });
  // Safari's own bars resize the view as you scroll, but only its height. Folding a phone changes the width.
  let width = document.documentElement.clientWidth;
  view.addEventListener("resize", () => {
    if (visibleHeight(view) === view.height) makeRoom();
    const before = width;
    width = document.documentElement.clientWidth;
    if (!byHand || width !== before) whenStill();
  });
  matchMedia("(orientation: landscape)").addEventListener("change", whenStill);
  document.addEventListener("input", () => {
    if (timer !== undefined) return;
    const el = document.activeElement;
    // iOS scrolls the page back to the cursor by itself: moving it at the same time would add up.
    if (el && scrollPane(el) === document.scrollingElement) whenStill();
    // After the box has grown for the new text.
    else requestAnimationFrame(() => bringIntoView());
  });
}
