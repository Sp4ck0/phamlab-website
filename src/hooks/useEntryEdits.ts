import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import type { Flight, Hotel, Place, Who } from "../lib/types";

export type NewActivity = { text: string; tag?: string; time?: string; endTime?: string; allDay?: boolean; description?: string; places?: Place[]; who?: Who };
/** Only the hotel fields the form changed; null clears one. A stay always has a name, travelers and status. */
export type HotelChanges = Partial<Pick<Hotel, "name" | "who" | "status">> & {
  [K in "address" | "placeId" | "checkInTime" | "checkOutTime" | "room" | "price" | "freeCancelUntil" | "phone" | "confirmation" | "bookingUrl" | "detail"]?: Hotel[K] | null;
};
export type SeenStay = { date: string; name: string; who: Who; start: string; end: string };
export type StaySave = { start: string; end: string; changes: HotelChanges; original?: SeenStay; expected?: HotelChanges };
export type TransportSave = { date: string; row: Flight; original?: { date: string; expected: Flight }; setStatus?: boolean };

// Adding an activity, and adding, editing and removing hotel stays and transport
// (convex/entries.ts). Anyone with access to the trip can do this.
export function useEntryEdits(slug: string) {
  const { code } = useAccessCode();
  const addActivityMut = useMutation(api.entries.addActivity);
  const saveStayMut = useMutation(api.entries.saveHotelStay);
  const removeStayMut = useMutation(api.entries.removeHotelStay);
  const saveTransportMut = useMutation(api.entries.saveTransport);
  const removeTransportMut = useMutation(api.entries.removeTransport);

  return {
    addActivity: (date: string, activity: NewActivity) => addActivityMut({ slug, code, date, activity }),
    saveHotelStay: (save: StaySave) => saveStayMut({ slug, code, ...save }),
    removeHotelStay: (original: SeenStay, expected: Hotel[]) => removeStayMut({ slug, code, original, expected }),
    saveTransport: (save: TransportSave) => saveTransportMut({ slug, code, ...save }),
    removeTransport: (date: string, expected: Flight) => removeTransportMut({ slug, code, date, expected }),
  };
}
