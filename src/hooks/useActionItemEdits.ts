import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import type { ActionItem, ChoicePick } from "../lib/types";

export type ActionItemFields = Pick<ActionItem, "title" | "detail" | "date" | "endDate" | "who" | "kind" | "priority" | "places" | "time" | "proposes" | "choiceId">;

// Add / edit / remove a trip's custom Action Items (actionItems.ts). Anyone
// with access to the trip can do this, same as check-offs and due dates. The
// trip query is reactive, so the list updates without any local bookkeeping.
export function useActionItemEdits(slug: string) {
  const { code } = useAccessCode();
  const addMut = useMutation(api.actionItems.addActionItem);
  const updateMut = useMutation(api.actionItems.updateActionItem);
  const removeMut = useMutation(api.actionItems.removeActionItem);
  const promoteMut = useMutation(api.actionItems.promoteActionItem);
  const unpromoteMut = useMutation(api.actionItems.unpromoteActionItem);
  // Questions that group proposed items (choices.ts).
  const addChoiceMut = useMutation(api.choices.addChoice);
  const updateChoiceMut = useMutation(api.choices.updateChoice);
  const removeChoiceMut = useMutation(api.choices.removeChoice);

  return {
    // Pass `id` only to restore a deleted item under its original id.
    addItem: (fields: ActionItemFields & { id?: string }) => addMut({ slug, code, ...fields }),
    // `expected` is the item as the editor showed it; the server refuses a save over a newer change.
    updateItem: (id: string, fields: ActionItemFields, expected?: ActionItem) =>
      updateMut({ slug, code, id, ...fields, ...(expected ? { expected } : {}) }),
    removeItem: (id: string) => removeMut({ slug, code, id }),
    // "Add to itinerary": writes what the item proposes (or an activity from its title) into the days.
    promoteItem: (id: string, date: string) => promoteMut({ slug, code, id, date }),
    // "Back to proposed": takes what was approved from the item back out and reopens it.
    unpromoteItem: (id: string) => unpromoteMut({ slug, code, id }),
    addChoice: (question: string, pick: ChoicePick) => addChoiceMut({ slug, code, question, pick }),
    updateChoice: (id: string, question: string, pick: ChoicePick) => updateChoiceMut({ slug, code, id, question, pick }),
    // Its options stay, as stand-alone proposed items.
    removeChoice: (id: string) => removeChoiceMut({ slug, code, id }),
  };
}
