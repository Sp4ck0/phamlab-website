import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { listText, parseListItems, type StatsList } from "../../lib/travelStats";
import { LIST_TEMPLATES } from "../../lib/travelData";
import { useGuardedAction } from "../manage/shared";
import { Bar } from "./Overview";

type Draft = { id?: string; name: string; text: string };

export function Lists({ code, lists }: { code: string; lists: StatsList[] }) {
  const save = useMutation(api.stats.saveList);
  const setVisited = useMutation(api.stats.setItemVisited);
  const remove = useMutation(api.stats.removeList);
  const { busy, error, run } = useGuardedAction();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const items = parseListItems(draft?.text ?? "");

  const mark = (list: StatsList, name: string, visited: string | undefined) =>
    run(() => setVisited({ code, id: list._id as never, name, visited }));

  return (
    <>
      <div className="stats-row">
        <span>Add a list:</span>
        {LIST_TEMPLATES.map((t) => (
          <button key={t.name} type="button" className="btn" onClick={() => setDraft({ name: t.text ? t.name : "", text: t.text })}>
            {t.name}
          </button>
        ))}
      </div>
      {error && <p className="note" role="alert">{error}</p>}

      {draft && (
        <form
          className="card stats-form stats-form--wide"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await save({ code, id: draft.id as never, name: draft.name, items });
              setDraft(null);
            });
          }}
        >
          <label>
            Name
            <input className="ai-input" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label>
            One item per line. Columns pasted from a spreadsheet work: name, years visited, place.
            <textarea className="ai-input stats-paste" rows={12} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
          </label>
          <div className="stats-row">
            <button type="submit" className="btn" disabled={busy}>Save {items.length} item{items.length === 1 ? "" : "s"}</button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}

      {lists.map((list) => (
        <details key={list._id} className="card stats-list">
          <summary>
            <Bar name={list.name} done={list.items.filter((i) => i.visited).length} total={list.items.length} />
          </summary>
          <ul>
            {list.items.map((item) => (
              <li key={item.name}>
                <label>
                  <input
                    type="checkbox"
                    checked={!!item.visited}
                    disabled={busy}
                    onChange={(e) => mark(list, item.name, e.target.checked ? String(new Date().getFullYear()) : undefined)}
                  />
                  <span>{item.name}</span>
                  {item.place && <small>{item.place}</small>}
                </label>
                {item.visited && (
                  <input
                    // Remounts when the stored value changes elsewhere.
                    key={item.visited}
                    className="ai-input"
                    aria-label={`When you visited ${item.name}`}
                    defaultValue={item.visited}
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next && next !== item.visited) void mark(list, item.name, next);
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
          <div className="stats-row">
            <button type="button" className="chip" onClick={() => { setDraft({ id: list._id, name: list.name, text: listText(list.items) }); window.scrollTo({ top: 0 }); }}>
              Edit list
            </button>
            <button
              type="button"
              className="chip"
              disabled={busy}
              onClick={() => (confirming === list._id ? run(() => remove({ code, id: list._id as never })) : setConfirming(list._id))}
              onBlur={() => setConfirming(null)}
            >
              {confirming === list._id ? "Confirm delete" : "Delete list"}
            </button>
          </div>
        </details>
      ))}
    </>
  );
}
