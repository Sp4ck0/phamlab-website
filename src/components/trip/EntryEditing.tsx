import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { Day, Group, Status } from "../../lib/types";
import type { NewActivity, SeenStay, StaySave, TransportSave } from "../../hooks/useEntryEdits";
import { nextDay, storedFlight, storedStay, type StoredStay } from "../../lib/entryEdit";
import { flightId } from "../../lib/tripLogic";
import { ActivityEditor } from "./ActivityEditor";
import { HotelEditor } from "./HotelEditor";
import { TransportEditor } from "./TransportEditor";
import type { SheetDelete } from "./EditSheet";
import { EntryEditingContext, type EntryEditing, type EntryKind } from "./entryEditingContext";

interface Props {
  /** The days as stored (not resolved): what a write is checked against. */
  days: Day[];
  groups: Group[];
  ticks: Record<string, Status>;
  onAddActivity: (date: string, activity: NewActivity) => Promise<unknown>;
  onSaveStay: (save: StaySave) => Promise<unknown>;
  onRemoveStay: (original: SeenStay, expected: StoredStay["rows"][number]["hotel"][]) => Promise<unknown>;
  onSaveTransport: (save: TransportSave) => Promise<unknown>;
  onRemoveTransport: (date: string, expected: NonNullable<ReturnType<typeof storedFlight>>["row"]) => Promise<unknown>;
  /** "Take out of itinerary" for an entry approved from a proposed item. */
  onUnpromote: (itemId: string) => Promise<unknown>;
  children: ReactNode;
}

type Open =
  | { kind: "add"; what: EntryKind; date: string; route?: string }
  | { kind: "hotel"; stay: StoredStay }
  | { kind: "transport"; flight: NonNullable<ReturnType<typeof storedFlight>> };

// The editors for adding to a day, and for hotel stays and transport, opened from any day card.
export function EntryEditingProvider({ days, groups, ticks, onAddActivity, onSaveStay, onRemoveStay, onSaveTransport, onRemoveTransport, onUnpromote, children }: Props) {
  const [open, setOpen] = useState<Open | null>(null);
  const listeners = useRef(new Set<(dates: string[]) => void>());
  // Stable handlers for the day cards, reading the latest days through a ref.
  const live = useRef(days);
  live.current = days;
  const add = useCallback((what: EntryKind, date: string, route?: string) => setOpen({ kind: "add", what, date, route }), []);
  const editHotel = useCallback((src: string) => {
    const stay = storedStay(live.current, src);
    if (stay) setOpen({ kind: "hotel", stay });
  }, []);
  const editTransport = useCallback((id: string, tile: string) => {
    const flight = storedFlight(live.current, id, tile);
    if (flight) setOpen({ kind: "transport", flight });
  }, []);
  const onWrite = useCallback((listener: (dates: string[]) => void) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);
  const api = useMemo<EntryEditing>(() => ({ add, editHotel, editTransport, onWrite }), [add, editHotel, editTransport, onWrite]);

  const close = () => setOpen(null);
  // The reader's own change shows at once, then the sheet closes.
  const write = async (dates: string[], run: () => Promise<unknown>) => {
    listeners.current.forEach((l) => l(dates));
    await run();
    close();
  };
  const between = (from: string, to: string) => {
    const out = [];
    for (let d = from; d <= to && out.length < 400; d = nextDay(d)) out.push(d);
    return out;
  };
  const range = { minDate: days[0]?.date ?? "", maxDate: days.at(-1)?.date ?? "" };

  // An entry approved from a proposed item is taken back out (the item reopens), never deleted outright.
  const removal = (fromItem: string | undefined, what: string, question: string, dates: string[], run: () => Promise<unknown>): SheetDelete =>
    fromItem
      ? { label: "Take out of itinerary", question: "Take this out of the itinerary? Its item goes back to Action Items.", yes: "Yes, take it out", busy: "Taking out…", run: () => write(dates, () => onUnpromote(fromItem)) }
      : { label: `Delete ${what}`, question, yes: "Yes, delete", busy: "Deleting…", run: () => write(dates, run) };

  function editor() {
    if (!open) return null;
    if (open.kind === "hotel") {
      const { stay } = open;
      const { date, name, who, start, end } = stay;
      // Nights that disagree show neither choice, so either one can be picked for the whole stay.
      const said = new Set(stay.rows.map((r) => ticks[r.id] ?? r.hotel.status));
      const status: Status | "" = said.size === 1 ? [...said][0] : "";
      const fromItem = stay.rows.find((r) => r.hotel.fromItem)?.hotel.fromItem;
      return (
        <HotelEditor
          key={`${date}|${name}`}
          groups={groups}
          {...range}
          stay={stay}
          date={start}
          status={status}
          onCancel={close}
          onSave={(save) => write(between(save.start < start ? save.start : start, save.end > end ? save.end : end), () => onSaveStay(save))}
          remove={removal(fromItem, "stay", `Delete this stay (${start === end ? "one day" : "every night of it"})?`, between(start, end), () => onRemoveStay({ date, name, who, start, end }, stay.rows.map((r) => r.hotel)))}
        />
      );
    }
    if (open.kind === "transport") {
      const { date, row } = open.flight;
      return (
        <TransportEditor
          key={flightId(date, row)}
          groups={groups}
          {...range}
          row={row}
          date={date}
          status={ticks[flightId(date, row)] ?? row.status}
          onCancel={close}
          onSave={(save) => write([date, save.date], () => onSaveTransport(save))}
          remove={removal(row.fromItem, "transport", "Delete this transport?", [date], () => onRemoveTransport(date, row))}
        />
      );
    }
    const { what, date, route } = open;
    if (what === "hotel") {
      return <HotelEditor groups={groups} {...range} date={date} status="needed" onCancel={close} onSave={(save) => write(between(save.start, save.end), () => onSaveStay(save))} />;
    }
    if (what === "transport") {
      return <TransportEditor groups={groups} {...range} date={date} route={route} status="needed" onCancel={close} onSave={(save) => write([save.date], () => onSaveTransport(save))} />;
    }
    return (
      <ActivityEditor
        title="New activity"
        initial=""
        groups={groups}
        onCancel={close}
        onSave={(text, places, timing) =>
          write([date], () =>
            onAddActivity(date, {
              text: text.trim(),
              ...(places.length ? { places } : {}),
              ...(timing.allDay ? { allDay: true } : {}),
              ...(timing.time ? { time: timing.time } : {}),
              ...(timing.endTime ? { endTime: timing.endTime } : {}),
              ...(timing.description ? { description: timing.description } : {}),
              ...(timing.who ? { who: timing.who } : {}),
              ...(timing.tag ? { tag: timing.tag } : {}),
            })
          )
        }
      />
    );
  }

  return (
    <EntryEditingContext.Provider value={api}>
      {children}
      {editor()}
    </EntryEditingContext.Provider>
  );
}
