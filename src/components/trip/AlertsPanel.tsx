import type { ActionItem, Group, Task } from "../../lib/types";
import { gapLabel } from "../../lib/tripLogic";
import { scopeLabel, scopeStart } from "../../lib/tasks";
import { useItemEditing } from "./itemEditingContext";
import { PencilIcon, PlaceLinks } from "./taskParts";
import { TileMenu } from "./TileMenu";

interface Props {
  // Every task for the trip; only the high-priority stored items are listed here.
  tasks: Task[];
  items: ActionItem[];
  groups: Group[];
  onSetDone: (keys: string[], done: boolean) => void;
}

// A long item is stored as a shortened title plus the whole text as detail
// (see admin:migrateTaskState): then the detail alone says it all.
function textOf(task: Task) {
  const { title, detail } = task;
  if (!detail) return title;
  return detail.startsWith(title.replace(/…$/, "")) ? detail : `${title} — ${detail}`;
}

// "High priority": the trip's high-priority to-dos and open proposed items, open
// ones counted. Ticking a to-do finishes it (it stays listed, struck through, so
// it can be reopened). A proposed item has no tick; it is settled in its own
// section, so here it only links there.
export function AlertsPanel({ tasks, items, groups, onSetDone }: Props) {
  const editor = useItemEditing();
  const urgent = tasks.filter((t) => t.editable && t.priority === "high" && !(t.kind === "proposed" && t.outcome));
  if (urgent.length === 0) return null;

  const open = urgent.filter((t) => !t.done).length;

  return (
    <div className="alerts">
      <div className="alert">
        <h3>
          High priority <span className="n">{open}</span>
        </h3>
        <ul style={{ listStyle: "none", paddingLeft: 0 }}>
          {urgent.map((t) => {
            const id = t.key.slice("item:".length);
            const item = items.find((i) => i.id === id);
            const badge = t.who !== undefined ? gapLabel(t.who, groups, scopeStart(t.scope) ?? "") : null;
            return (
              <li key={t.key} style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                <span className="ai-lead">
                  {t.kind === "proposed" ? (
                    <button
                      type="button"
                      className="ai-chip"
                      aria-label={`Go to ${t.title} as a proposed item`}
                      onClick={() => document.getElementById(`ai-row-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" })}
                    >
                      Proposed ↓
                    </button>
                  ) : (
                    <input
                      type="checkbox"
                      id={`priority-${id}`}
                      aria-labelledby={`priority-${id}-text`}
                      checked={t.done}
                      onChange={() => onSetDone(t.refs, !t.done)}
                    />
                  )}
                </span>
                <span id={`priority-${id}-text`} style={t.done ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>
                  {badge && <strong>{badge.label}: </strong>}
                  {textOf(t)}
                  {t.scope.kind !== "trip" && ` · ${scopeLabel(t.scope)}`}
                  {!!t.places?.length && (
                    <>
                      {" · "}
                      <PlaceLinks places={t.places} />
                    </>
                  )}
                </span>
                {item && editor && (
                  <span style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                    <button type="button" className="icon-btn" aria-label={`Edit ${t.title}`} onClick={() => editor.edit(id)}>
                      <PencilIcon />
                    </button>
                    <TileMenu
                      label={t.title}
                      items={[
                        { label: "Edit", icon: "edit", onSelect: () => editor.edit(id) },
                        { label: "Delete", onSelect: () => editor.remove(id) },
                      ]}
                    />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
