import { useState } from "react";

export function AboutButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn date-about" onClick={onClick}>
      ✦ About
    </button>
  );
}

/** "Back" to the partner list, which asks first when there is a conversation to lose. */
export function LeaveDate({ ask, disabled, onLeave }: { ask: boolean; disabled?: boolean; onLeave: () => void }) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button type="button" className="date-leave" disabled={disabled} onClick={() => (ask ? setAsking(true) : onLeave())}>
        Back
      </button>
    );
  }

  return (
    <div className="date-confirm" role="alertdialog" aria-label="Go back to the partner list?">
      <span>Go back to the partner list? This date will be cleared.</span>
      <button type="button" className="btn" onClick={() => setAsking(false)} autoFocus>
        Cancel
      </button>
      <button type="button" className="btn date-confirm-leave" disabled={disabled} onClick={onLeave}>
        Go back
      </button>
    </div>
  );
}
