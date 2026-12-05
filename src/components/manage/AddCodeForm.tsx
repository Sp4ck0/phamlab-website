import { useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { serverMessage } from "../../lib/serverError";
import { inputStyle } from "./shared";

// Name + code only: what each code unlocks is set afterwards in the "Who has
// access" grid below, so there is one place to manage trips/boards/dating.
export function AddCodeForm({ code, existingCodes }: { code: string; existingCodes: string[] }) {
  const upsert = useMutation(api.management.upsertAccessCode);
  const [name, setName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    setNewCode(Array.from(bytes, (b) => alphabet[b % alphabet.length]).join(""));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = newCode.trim().toLowerCase();
    if (!name.trim()) {
      setError("Enter a name.");
      return;
    }
    if (!normalized) {
      setError("Enter a code, or generate one.");
      return;
    }
    if (existingCodes.includes(normalized)) {
      setError(`Code "${normalized}" already exists.`);
      return;
    }
    setSubmitting(true);
    try {
      await upsert({
        code,
        targetCode: newCode,
        tripIds: [] as any,
        boardIds: [] as any,
        datingAccess: false,
        name: name.trim(),
        active: true,
      });
      setName("");
      setNewCode("");
    } catch (err) {
      setError(serverMessage(err, "Couldn't create that code."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="card"
      style={{ display: "grid", gap: 12, maxWidth: 560, marginTop: 14, marginBottom: 24 }}
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name — e.g. Tony's cousins"
        aria-label="Name"
        style={inputStyle}
      />
      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={newCode}
          onChange={(e) => setNewCode(e.target.value)}
          placeholder="Code — e.g. sunshine"
          aria-label="Code"
          style={{ ...inputStyle, flex: 1, minWidth: 0 }}
        />
        <button className="btn" type="button" onClick={generate}>
          Generate
        </button>
      </div>
      <p className="sdek" style={{ margin: 0, fontSize: 13 }}>
        The new code starts with no access — turn on trips and boards in the grid below.
      </p>
      {error && <p style={{ color: "var(--danger)", fontSize: 13, margin: 0 }}>{error}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" type="submit" disabled={submitting}>
          {submitting ? "Adding…" : "Add code"}
        </button>
      </div>
    </form>
  );
}
