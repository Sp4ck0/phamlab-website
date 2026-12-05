import { useState } from "react";
import type { Choice, ChoicePick } from "../../lib/types";
import { serverMessage } from "../../lib/serverError";

const PICK_LABELS: Record<ChoicePick, string> = { one: "Pick one", many: "Pick any" };

// Asking a question, or changing one: its wording and whether people pick one option or any number.
export function ChoiceForm({ initial, onSave, onCancel }: {
  initial?: Choice;
  onSave: (question: string, pick: ChoicePick) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [question, setQuestion] = useState(initial?.question ?? "");
  const [pick, setPick] = useState<ChoicePick>(initial?.pick ?? "one");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!question.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(question.trim(), pick);
    } catch (e) {
      setError(serverMessage(e, "Couldn't save — try again."));
      setSaving(false);
    }
  }

  return (
    <form
      className="ai-editor choice-form"
      data-editing
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <label className="ai-field">
        <span className="ai-label">Question</span>
        <input className="ai-input" autoFocus maxLength={120} placeholder="Which hotel?" value={question} onChange={(e) => setQuestion(e.target.value)} />
      </label>
      <div className="ai-who" role="group" aria-label="How many can be picked">
        {(["one", "many"] as const).map((p) => (
          <button key={p} type="button" className="ai-chip" aria-pressed={pick === p} onClick={() => setPick(p)}>
            {PICK_LABELS[p]}
          </button>
        ))}
      </div>
      <div className="ai-editor-actions">
        {error && <span className="ai-error">{error}</span>}
        <button type="button" className="ai-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="ai-btn ai-btn-primary" disabled={!question.trim() || saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

// A question's heading, with Edit and Remove (asked to confirm: its options stay).
export function ChoiceHead({ choice, onEdit, onRemove }: { choice: Choice; onEdit?: () => void; onRemove?: () => Promise<unknown> }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const remove = async () => {
    setError("");
    try {
      await onRemove!();
    } catch (e) {
      setError(serverMessage(e, "Couldn't remove it — try again."));
    }
  };
  return (
    <div className="choice-head">
      <h3 className="choice-question">{choice.question}</h3>
      <span className="cmeta">{PICK_LABELS[choice.pick]}</span>
      <span className="choice-tools">
        {error && <span className="ai-error">{error}</span>}
        {confirming ? (
          <>
            <span role="alert" className="cmeta">Remove the question? Its options stay.</span>
            <button type="button" className="ai-btn" onClick={() => setConfirming(false)} autoFocus>
              Keep it
            </button>
            <button type="button" className="ai-btn ai-btn-danger" onClick={() => void remove()}>
              Remove
            </button>
          </>
        ) : (
          <>
            {onEdit && (
              <button type="button" className="ai-btn" onClick={onEdit}>
                Edit
              </button>
            )}
            {onRemove && (
              <button type="button" className="ai-btn" onClick={() => setConfirming(true)}>
                Remove
              </button>
            )}
          </>
        )}
      </span>
    </div>
  );
}
