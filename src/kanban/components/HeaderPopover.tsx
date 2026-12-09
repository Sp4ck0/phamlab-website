import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A button in the board header with a panel under it. The panel is portaled to <body> and
 * positioned in viewport coordinates so the board's `overflow: hidden` can't clip it; clamped
 * to stay on screen.
 */
export function HeaderPopover({
  label,
  title,
  quiet,
  ariaLabel,
  children,
}: {
  label: string;
  title: string;
  /** What a screen reader says, when `label` is shortened (e.g. just an emoji on phones). */
  ariaLabel?: string;
  /** Draw the button without its colour, for a menu with nothing to point out. */
  quiet?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = buttonRef.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(280, window.innerWidth - 24);
      setPos({ top: r.bottom + 6, left: Math.max(12, Math.min(r.left, window.innerWidth - width - 12)), width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !buttonRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="notify">
      <button
        ref={buttonRef}
        className={quiet ? "nudge nudge--quiet" : "nudge"}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        title={title}
      >
        {label}
      </button>
      {open &&
        pos &&
        createPortal(
          <div ref={panelRef} className="notify-pop" style={pos}>
            {children}
          </div>,
          document.body
        )}
    </div>
  );
}
