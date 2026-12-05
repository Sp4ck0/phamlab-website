import { useState } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "@convex/api";
import { serverMessage } from "../../lib/serverError";
import type { PersonaRow } from "../../lib/datingDate";
import { AboutButton } from "./controls";

export function PersonaSelect({
  code,
  onSelect,
  onAbout,
}: {
  code: string;
  onSelect: (persona: PersonaRow, opener: string) => void;
  onAbout: () => void;
}) {
  const personas = useQuery(api.dating.listPersonas, { code }) as PersonaRow[] | undefined;
  const chat = useAction(api.datingActions.chat);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(p: PersonaRow) {
    setStarting(p.id);
    setError(null);
    try {
      const { reply } = await chat({ code, personaId: p.id, history: [] });
      onSelect(p, reply);
    } catch (err) {
      setError(serverMessage(err, "Couldn't start the conversation."));
      setStarting(null);
    }
  }

  return (
    <div style={{ padding: "40px 0 0" }}>
      <div className="date-title">
        <h2 className="shead" style={{ marginTop: 0 }}>
          Dating Simulator
        </h2>
        <AboutButton onClick={onAbout} />
      </div>
      <p className="sdek">
        You're on a first date, in person: you've just sat down together at a café. This isn't a dating app chat, so type
        what you'd say out loud. Pick a partner, they talk first. Practice being warm, clear, curious. Hit Finish date
        anytime for instant feedback on Warmth / Listening / Play / Clarity / Curiosity / Closing.
      </p>
      {error && <p style={{ color: "var(--danger)", fontSize: 13 }}>{error}</p>}
      {personas === undefined && (
        <div className="sdek" role="status" aria-label="Loading">
          <div className="boot-spinner boot-spinner--sm" />
        </div>
      )}
      <div style={{ display: "grid", gap: 12, marginTop: 14, maxWidth: 560 }}>
        {personas?.map((p) => (
          <button
            key={p.id}
            type="button"
            className="card"
            disabled={starting !== null}
            onClick={() => pick(p)}
            style={{ textAlign: "left", cursor: "pointer", opacity: starting && starting !== p.id ? 0.5 : 1 }}
          >
            <div className="cmain" style={{ fontSize: 16 }}>
              {p.name}, {p.age}
            </div>
            <div className="sdek" style={{ margin: "4px 0 0" }}>
              {p.blurb}
            </div>
            {starting === p.id && <div className="sdek" style={{ marginTop: 6 }}>Starting…</div>}
          </button>
        ))}
      </div>
    </div>
  );
}
