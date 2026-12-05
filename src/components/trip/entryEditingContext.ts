import { createContext, useContext } from "react";

export type EntryKind = "activity" | "hotel" | "transport";

// What a day can ask of EntryEditingProvider (EntryEditing.tsx).
export interface EntryEditing {
  /** A new entry on `date`; `route` prefills transport. */
  add: (kind: EntryKind, date: string, route?: string) => void;
  /** The hotel stay or transport row with this row id (a tile's `srcs` / `ids`). */
  editHotel: (src: string) => void;
  /** `tile` is `flightTileKey` of what was shown. */
  editTransport: (id: string, tile: string) => void;
  /** Told the days about to be written by the reader's own edit. */
  onWrite: (listener: (dates: string[]) => void) => () => void;
}

export const EntryEditingContext = createContext<EntryEditing | null>(null);

// Null outside the provider: then nothing can be added or edited from a day.
export const useEntryEditing = () => useContext(EntryEditingContext);
