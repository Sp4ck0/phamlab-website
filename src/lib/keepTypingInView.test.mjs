import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { dom } from '../test/dom.mjs';
const { keepTypingInView, shiftNeeded, visibleHeight } = await import('./keepTypingInView.ts');

// jsdom has no layout. The card's pane fills the 700px screen; the row is `row.height` tall and sits at `row.at`
// in the pane, whose scrolling is limited to `paneEnd`. `shift` is how far iOS has moved the page, pinned parts too.
const VISIBLE = 300;
let row, paneEnd, scrolled, shift;
const { document } = dom.window;
document.body.innerHTML = `<div class="pane" style="overflow-y:auto"><div class="drawer__head"><input id="title"></div>
  <div class="thread__composer"><textarea></textarea></div></div>`;
const pane = document.querySelector('.pane');
const box = document.querySelector('textarea');
const title = document.querySelector('#title');
const rects = {
  pane: () => [0, 700],
  drawer__head: () => [0, 60],
  thread__composer: () => [row.at - scrolled, row.at - scrolled + row.height],
};
const proto = dom.window.HTMLElement.prototype;
proto.getBoundingClientRect = function () {
  const [top, bottom] = (rects[this.className] ?? (this === box ? rects.thread__composer : () => [20, 40]))();
  return { top: top - shift, bottom: bottom - shift };
};
const fixed = (el, name, value) => Object.defineProperty(el, name, { configurable: true, get: () => value });
fixed(pane, 'scrollHeight', 1400);
fixed(pane, 'clientHeight', 700);
fixed(document.documentElement, 'clientHeight', 700);
fixed(document.documentElement, 'clientWidth', 600);
Object.defineProperty(pane, 'scrollTop', {
  get: () => scrolled,
  set: (y) => { scrolled = Math.min(paneEnd + (parseFloat(pane.style.paddingBottom) || 0), Math.max(0, y)); },
});
// The cursor is on the box's first line, 20px high.
fixed(proto, 'offsetTop', 0);
proto.getClientRects = () => [{ height: 20 }];

const view = Object.assign(new dom.window.EventTarget(), { height: VISIBLE, pageTop: 0, scale: 1 });
window.visualViewport = view;
window.matchMedia = (query) => ({ matches: !query.includes('standalone'), addEventListener() {} });
globalThis.matchMedia = window.matchMedia;
globalThis.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
window.scrollBy = ({ top }) => { shift += top; };
const frames = [];
globalThis.requestAnimationFrame = (run) => frames.push(run);
mock.timers.enable({ apis: ['setTimeout'] });
window.setTimeout = globalThis.setTimeout;
keepTypingInView();

const still = () => mock.timers.tick(1000);
const focus = (el) => { document.activeElement.blur(); el.focus(); for (let i = 0; i < 10; i++) still(); };
const type = () => {
  box.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  frames.splice(0).forEach((run) => run());
};
const rowBottom = () => row.at - scrolled + row.height - shift;

beforeEach(() => {
  row = { at: 500, height: 50 };
  paneEnd = 700;
  scrolled = 0;
  shift = 0;
  view.height = VISIBLE;
  view.scale = 1;
  navigator.standalone = false;
});

test('a covered row ends right above the keyboard', () => {
  focus(box);
  assert.equal(rowBottom(), VISIBLE);
});

test('a row in view does not move', () => {
  row.at = 150;
  focus(box);
  assert.deepEqual([scrolled, shift], [0, 0]);
});

test('the page moves by what the pane cannot', () => {
  paneEnd = 100;
  focus(box);
  assert.deepEqual([scrolled, shift], [100, 150]);
});

test('a box iOS pushed off the top comes back, pinned ones without scrolling the pane', () => {
  shift = 400;
  focus(title);
  assert.deepEqual([scrolled, shift], [0, 20]);
});

test('of a row too tall for the space, the line with the cursor is kept in view', () => {
  row = { at: 500, height: 400 };
  focus(box);
  assert.equal(row.at - scrolled + 20, VISIBLE);
});

test('scrolled by hand, it waits for the next keystroke', () => {
  focus(box);
  scrolled = 0;
  still();
  assert.equal(scrolled, 0);
  type();
  assert.equal(rowBottom(), VISIBLE);
});

test("scrolled by hand on the page itself, it lets iOS's own scrolling finish first", () => {
  const { documentElement } = document;
  fixed(document, 'scrollingElement', documentElement);
  const input = document.createElement('input');
  document.body.append(input);
  focus(input);
  shift = -500;
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  frames.splice(0).forEach((run) => run());
  assert.equal(shift, -500);
  settle();
  assert.equal(shift, 40 - VISIBLE);
  input.remove();
  delete document.scrollingElement;
});

const settle = () => { for (let i = 0; i < 10; i++) still(); };
const resize = () => { view.dispatchEvent(new dom.window.Event('resize')); settle(); };
const scrollAway = () => {
  focus(box);
  box.dispatchEvent(new dom.window.Event('touchmove', { bubbles: true }));
  scrolled = 0;
};

test("scrolled by hand, it ignores Safari's bars resizing the view, until the box is tapped", () => {
  scrollAway();
  resize();
  assert.equal(scrolled, 0);
  // Sheets keep their clicks to themselves.
  pane.addEventListener('click', (e) => e.stopPropagation(), { once: true });
  box.click();
  settle();
  assert.equal(rowBottom(), VISIBLE);
});

test('scrolled by hand, folding the phone brings the box back', () => {
  scrollAway();
  fixed(document.documentElement, 'clientWidth', 400);
  resize();
  assert.equal(rowBottom(), VISIBLE);
});

// 700px less the guess for a keyboard on a 700px screen, 55% of it.
const GUESSED = 315;
const onlyToolbar = () => {
  navigator.standalone = true;
  view.height = 700 - 68;
};

test('installed, told of only the toolbar, it leaves room for a usual keyboard', () => {
  onlyToolbar();
  focus(box);
  assert.equal(Math.round(rowBottom()), GUESSED);
});

test('the guess is not for Safari, a real keyboard or none', () => {
  onlyToolbar();
  assert.equal(Math.round(visibleHeight(view)), GUESSED);
  for (const height of [700, 700 - 292]) {
    view.height = height;
    assert.equal(visibleHeight(view), height);
  }
  onlyToolbar();
  navigator.standalone = false;
  assert.equal(visibleHeight(view), 632);
});

test('the pane gets the room iOS leaves out, until the keyboard closes', () => {
  onlyToolbar();
  paneEnd = 100;
  focus(box);
  assert.deepEqual([Math.round(rowBottom()), shift], [GUESSED, 0]);
  // Even scrolled by hand.
  box.dispatchEvent(new dom.window.Event('touchmove', { bubbles: true }));
  view.height = 700;
  view.dispatchEvent(new dom.window.Event('resize'));
  assert.equal(pane.style.paddingBottom, '');
});

test('with no room below the header, the page moves up for the rest', () => {
  onlyToolbar();
  row = { at: 500, height: 270 }; // 15px more than fits under the 60px header
  focus(box);
  assert.deepEqual([Math.round(rowBottom()), Math.round(shift)], [GUESSED, 15]);
});

test('a touch right after the page moved up stops the rest', () => {
  onlyToolbar();
  row = { at: 500, height: 270 };
  document.activeElement.blur();
  box.focus();
  for (let i = 0; i < 20 && !shift; i++) mock.timers.tick(50);
  assert.equal(Math.round(shift), 15);
  box.dispatchEvent(new dom.window.Event('touchmove', { bubbles: true }));
  settle();
  assert.equal(scrolled, 0);
});

test('nothing moves for zooming in', () => {
  view.height = 350;
  view.scale = 2;
  focus(box);
  assert.deepEqual([scrolled, shift], [0, 0]);
});

test('nothing moves without a keyboard', () => {
  view.height = 700;
  focus(box);
  type();
  assert.deepEqual([scrolled, shift], [0, 0]);
});

test('shiftNeeded: up, down, not at all', () => {
  const room = { top: 60, bottom: 300 };
  assert.equal(shiftNeeded({ top: 280, bottom: 330 }, room), 30);
  assert.equal(shiftNeeded({ top: 40, bottom: 90 }, room), -20);
  assert.equal(shiftNeeded({ top: 60, bottom: 300 }, room), 0);
});
