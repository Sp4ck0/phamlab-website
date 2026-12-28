import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { EditSheet } from "../trip/EditSheet";
import { TextField } from "../trip/editFields";
import type { GroupData, useGroup } from "../../hooks/useGroups";

// A group's name and, for whoever made it, who else can open it and deleting it.
export function GroupSettingsSheet({ code, group, edits, onDeleted, onClose }: {
  code: string;
  group: GroupData;
  edits: ReturnType<typeof useGroup>["edits"];
  onDeleted: () => void;
  onClose: () => void;
}) {
  const options = useQuery(api.groups.listShareOptions, group.isOwner ? { code } : "skip");
  const [start] = useState(() => ({ name: group.name, shared: group.sharedWith }));
  const [name, setName] = useState(start.name);
  const [shared, setShared] = useState(start.shared);
  const sharedChanged = shared.length !== start.shared.length || shared.some((id) => !start.shared.includes(id));

  return (
    <EditSheet
      title="Group"
      dirty={name !== start.name || sharedChanged}
      canSave={!!name.trim()}
      onSave={async () => {
        if (name !== start.name) await edits.rename(name);
        if (sharedChanged) await edits.share(shared);
        onClose();
      }}
      onClose={onClose}
      remove={
        group.isOwner
          ? {
              label: "Delete group",
              question: "Delete this group and everything in it?",
              yes: "Delete",
              busy: "Deleting…",
              run: async () => {
                // Leave first: the page would otherwise flash "not found".
                onDeleted();
                await edits.removeGroup();
              },
            }
          : undefined
      }
    >
      <TextField label="Name" value={name} onChange={setName} maxLength={80} />
      {group.isOwner && (
        <div className="ai-row">
          <span className="ai-label">Also open to</span>
          <div className="ai-who" role="group" aria-label="Also open to">
            {options?.map((o) => (
              <button
                key={o.id}
                type="button"
                className="ai-chip"
                aria-pressed={shared.includes(o.id)}
                onClick={() => setShared((s) => (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id]))}
              >
                {o.name}
              </button>
            ))}
            {options?.length === 0 && <span className="cmeta">Nobody else has Groups turned on yet.</span>}
          </div>
        </div>
      )}
    </EditSheet>
  );
}
