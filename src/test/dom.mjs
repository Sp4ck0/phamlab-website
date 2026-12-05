// The browser for component tests: importing this installs a jsdom window and its globals.
// Import it before the code under test, which is then loaded with `await import(...)`.
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

export const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });

// A test that needs matchMedia to match, or to be listened to, replaces this.
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

globalThis.window = dom.window;
for (const name of [
  'document', 'localStorage', 'DOMParser', 'DocumentFragment', 'Node', 'NodeFilter', 'Element', 'HTMLElement', 'Text', 'Comment',
  'Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'FocusEvent',
]) globalThis[name] = dom.window[name];
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.React = React; // tsx's config-free classic JSX transform
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// After the document exists, so react-dom finds it.
const { createRoot } = await import('react-dom/client');

/** Renders into a new container on the page; `close` unmounts and removes it. */
export function mount(element) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const rerender = (next) => act(() => root.render(next));
  rerender(element);
  return { container, root, rerender, close() { act(() => root.unmount()); container.remove(); } };
}
