import { useSyncExternalStore } from "react";

// Is the reader in the middle of typing or making something? Follow AI edits waits while
// they are (useAiFocus), so it never moves the page out from under their work. True while a
// text box has focus, or while anything marked `data-editing` is on the page: an open editor
// or an unsent draft, which counts even when focus has moved elsewhere.
const TEXT_BOX =
  'textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]), [contenteditable]:not([contenteditable="false"])';

export const isEditing = () => !!document.activeElement?.matches(TEXT_BOX) || !!document.querySelector("[data-editing]");

export function subscribeEditing(onChange: () => void): () => void {
  // Told a moment later: moving from one box to the next leaves the first before it enters the second.
  let timer: number | undefined;
  const check = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(onChange);
  };
  document.addEventListener("focusin", check);
  document.addEventListener("focusout", check);
  // An editor that closes takes its box with it, which not every browser reports as leaving it.
  const seen = new window.MutationObserver(check);
  seen.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-editing"] });
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("focusin", check);
    document.removeEventListener("focusout", check);
    seen.disconnect();
  };
}

export const useEditing = () => useSyncExternalStore(subscribeEditing, isEditing, () => false);
