import { createContext, useContext } from "react";

// What a list or card can ask of ItemEditingProvider (ItemEditing.tsx).
export interface ItemEditing {
  edit: (id: string) => void;
  // `date` starts the new item on that day.
  compose: (kind?: "custom" | "proposed", choiceId?: string, date?: string) => void;
  // Deletes with Undo, or asks first when votes or comments would be lost.
  remove: (id: string) => void;
  // Told just before the reader's own edit of an item is saved.
  onSave: (listener: (id: string) => void) => () => void;
}

export const ItemEditingContext = createContext<ItemEditing | null>(null);

// Null outside the provider: then nothing can be added, edited or deleted.
export const useItemEditing = () => useContext(ItemEditingContext);
