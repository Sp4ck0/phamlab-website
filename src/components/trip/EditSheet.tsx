import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { visibleHeight } from "../../lib/keepTypingInView";
import { errorText } from "./editText";

// The dialog every editor opens in: a bottom sheet on a phone, a centred dialog on a wider
// screen (CSS). It is modal and lives on <body>, so nothing on the page can move, hide or
// replace it, and only one editor can be open at a time.
export function Sheet({ label, onClose, autoFocus, children }: {
  label: string;
  // Escape, Android's back gesture or a tap on the backdrop.
  onClose: () => void;
  // Focus the field marked data-autofocus, with the cursor at its end.
  autoFocus?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const focusOnOpen = useRef(autoFocus);

  // A layout effect, so the dialog is showing before the textareas inside measure their text.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!el.open) {
      if (el.showModal) el.showModal();
      else el.setAttribute("open", "");
    }
    const field = focusOnOpen.current ? el.querySelector<HTMLTextAreaElement>("[data-autofocus]") : null;
    if (field) {
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    }
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // A phone keyboard covers the bottom of the page without resizing it: lift the sheet
  // above it, so Save stays in reach.
  useEffect(() => {
    const el = ref.current;
    const view = window.visualViewport;
    if (!el || !view) return;
    const fit = () => {
      const height = visibleHeight(view);
      el.style.setProperty("--sheet-h", `${height}px`);
      el.style.setProperty("--sheet-kb", `${Math.max(0, window.innerHeight - height - (view.pageTop - window.scrollY))}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      className="edit-sheet"
      aria-label={label}
      // React events would otherwise reach the card or list the editor was opened from.
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === ref.current && pressedBackdrop.current) onClose();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The browser won't let a second Back in a row be cancelled and closes the dialog
      // itself. It is still open as far as the page knows, so show it again.
      onClose={() => {
        const el = ref.current;
        if (el?.isConnected && !el.open) el.showModal?.();
      }}
    >
      {children}
    </dialog>,
    document.body,
  );
}

export interface SheetDelete {
  /** The footer button, e.g. "Delete". */
  label: string;
  /** Asked before doing it. Left out, it runs at once (the caller offers Undo). */
  question?: string;
  yes: string;
  busy: string;
  run: () => Promise<unknown>;
}

// One editor: header, fields that scroll, and Delete / Cancel / Save pinned below them.
// Cmd/Ctrl+Enter saves; Escape, ✕, Cancel and the backdrop close, asking first if
// something was changed.
export function EditSheet({ title, dirty, canSave, autoFocus, onSave, onClose, remove, note, children }: {
  title: string;
  dirty: boolean;
  canSave: boolean;
  autoFocus?: boolean;
  // Rejects with the reason it couldn't save; the sheet then stays open and says so.
  onSave: () => Promise<unknown>;
  onClose: () => void;
  remove?: SheetDelete;
  // Said beside the buttons, e.g. why there is no Delete.
  note?: ReactNode;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [asking, setAsking] = useState<"delete" | "discard" | null>(null);
  const [error, setError] = useState("");
  const headingId = useId();

  // Closing what hasn't been changed just closes; Escape or ✕ while being asked means "go back".
  function requestClose() {
    if (busy) return;
    if (asking) setAsking(null);
    else if (dirty) setAsking("discard");
    else onClose();
  }

  async function run(what: "save" | "delete", fn: () => Promise<unknown>) {
    setBusy(what);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(errorText(e, what));
      setAsking(null);
    } finally {
      setBusy(null);
    }
  }

  const save = () => {
    if (canSave && !busy && !asking) void run("save", onSave);
  };

  return (
    <Sheet label={title} onClose={requestClose} autoFocus={autoFocus}>
      <form
        className="ai-editor"
        data-editing
        aria-labelledby={headingId}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save();
          }
        }}
      >
        <header className="edit-head">
          <h2 id={headingId}>{title}</h2>
          <button type="button" className="edit-close" aria-label="Close" onClick={requestClose}>
            ✕
          </button>
        </header>
        <div className="edit-body">{children}</div>
        <footer className="edit-foot">
          {error && <p className="ai-error" role="alert">{error}</p>}
          <div className="ai-editor-actions">
            {asking === "discard" ? (
              <>
                <span role="alert">Discard changes?</span>
                <button type="button" className="ai-btn" onClick={() => setAsking(null)} autoFocus>
                  Keep editing
                </button>
                <button type="button" className="ai-btn ai-btn-danger" onClick={onClose}>
                  Discard
                </button>
              </>
            ) : asking === "delete" && remove ? (
              <>
                <span role="alert">{remove.question}</span>
                <button type="button" className="ai-btn" onClick={() => setAsking(null)} disabled={!!busy} autoFocus>
                  Keep it
                </button>
                <button type="button" className="ai-btn ai-btn-danger" onClick={() => void run("delete", remove.run)} disabled={!!busy}>
                  {busy === "delete" ? remove.busy : remove.yes}
                </button>
              </>
            ) : (
              <>
                {note && <span className="cmeta ai-delete">{note}</span>}
                {remove && (
                  <button
                    type="button"
                    className="ai-btn ai-btn-danger ai-delete"
                    onClick={() => (remove.question ? setAsking("delete") : void run("delete", remove.run))}
                    disabled={!!busy}
                  >
                    {busy === "delete" ? remove.busy : remove.label}
                  </button>
                )}
                <span className="edit-hint" aria-hidden="true">⌘/Ctrl + Enter saves · Esc closes</span>
                <button type="button" className="ai-btn" onClick={requestClose} disabled={!!busy}>
                  Cancel
                </button>
                <button type="submit" className="ai-btn ai-btn-primary" disabled={!canSave || !!busy}>
                  {busy === "save" ? "Saving…" : "Save"}
                </button>
              </>
            )}
          </div>
        </footer>
      </form>
    </Sheet>
  );
}
