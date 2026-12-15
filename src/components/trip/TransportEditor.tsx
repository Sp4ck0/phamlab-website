import { ConvexError } from "convex/values";
import { useState } from "react";
import type { Flight, Group, Segment, Status, TransportMode, Who } from "../../lib/types";
import type { TransportSave } from "../../hooks/useEntryEdits";
import { EditSheet, type SheetDelete } from "./EditSheet";
import { DateField, DetailsField, StatusField, TextField, TitleField, WhoField } from "./editFields";
import { isTouch, sameIds, whoIds } from "./editText";

interface Props {
  groups: Group[];
  minDate: string;
  maxDate: string;
  /** The row being edited; omitted = a new one. */
  row?: Flight;
  date: string;
  route?: string;
  /** Booked as the day shows it (a tick can say so before the entry does). */
  status: Status;
  onSave: (save: TransportSave) => Promise<unknown>;
  onCancel: () => void;
  remove?: SheetDelete;
}

const MODES: { id: TransportMode; label: string }[] = [
  { id: "flight", label: "Flight" },
  { id: "train", label: "Train" },
  { id: "bus", label: "Bus" },
  { id: "ferry", label: "Ferry" },
];
const toWho = (ids: string[]): Who => (ids.length === 0 ? "all" : ids.length === 1 ? ids[0] : ids);

// A hop as the form holds it: depart and arrive split into their day and time.
type Hop = { stored: Segment; from: string; to: string; departDay: string; departTime: string; arriveDay: string; arriveTime: string; airline: string; carrier: string; number: string };

function toHop(stored: Segment): Hop {
  const [departDay = "", departTime = ""] = (stored.depart ?? "").split("T");
  const [arriveDay = "", arriveTime = ""] = (stored.arrive ?? "").split("T");
  return { stored, from: stored.from ?? "", to: stored.to ?? "", departDay, departTime, arriveDay, arriveTime, airline: stored.airline ?? "", carrier: stored.carrier ?? "", number: stored.number ?? "" };
}

// The stored hop with what the form shows written over it; what the form doesn't show stays.
function toSegment(hop: Hop): Segment {
  const out: Record<string, unknown> = { ...hop.stored };
  const put = (key: keyof Segment, value: string) => (value ? (out[key] = value) : delete out[key]);
  const moment = (day: string, time: string, what: string) => {
    if (time && !day) throw new ConvexError(`Pick the day it ${what} too, or clear the time.`);
    return day && time ? `${day}T${time}` : day;
  };
  put("from", hop.from.trim());
  put("to", hop.to.trim());
  put("depart", moment(hop.departDay, hop.departTime, "departs"));
  put("arrive", moment(hop.arriveDay, hop.arriveTime, "arrives"));
  put("airline", hop.airline.trim().toUpperCase());
  put("carrier", hop.carrier.trim());
  put("number", hop.number.trim());
  return out as Segment;
}

// One transport booking: a flight, train, bus or ferry, with its hops.
export function TransportEditor({ groups, minDate, maxDate, row, date, route, status, onSave, onCancel, remove }: Props) {
  // The row as opened, kept even if the day changes underneath: the server refuses a save over a newer change.
  const [opened] = useState(() => (row ? { date, row } : undefined));
  const [start] = useState(() => ({
    mode: row?.mode ?? ("flight" as TransportMode),
    date,
    route: row?.route ?? route ?? "",
    status,
    who: whoIds(row?.who),
    confirmation: row?.confirmation ?? "",
    ticketUrl: row?.ticketUrl ?? "",
    price: row?.price ?? "",
    detail: row?.detail ?? "",
    hops: (row?.segments ?? []).map(toHop),
  }));
  const [form, setForm] = useState(start);
  const set = <K extends keyof typeof start>(key: K) => (value: (typeof start)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setHop = (i: number, key: Exclude<keyof Hop, "stored">) => (value: string) =>
    setForm((f) => ({ ...f, hops: f.hops.map((h, j) => (j === i ? { ...h, [key]: value } : h)) }));

  const hopsChanged = JSON.stringify(form.hops) !== JSON.stringify(start.hops);
  const dirty =
    hopsChanged || !sameIds(form.who, start.who) ||
    (["mode", "date", "route", "status", "confirmation", "ticketUrl", "price", "detail"] as const).some((k) => form[k] !== start[k]);

  async function save() {
    const next: Record<string, unknown> = { ...(opened?.row ?? {}) };
    const put = (key: keyof Flight, value: string) => (value ? (next[key] = value) : delete next[key]);
    next.route = form.route.trim();
    if (!opened || !sameIds(form.who, start.who)) next.who = toWho(form.who);
    // An untouched status stays as stored: the day may show a tick over it.
    if (!opened || form.status !== start.status) next.status = form.status;
    // No mode means flight, so a row without one doesn't gain it.
    if (form.mode !== start.mode || (!opened && form.mode !== "flight")) next.mode = form.mode;
    for (const key of ["confirmation", "ticketUrl", "price", "detail"] as const) {
      if (form[key] !== start[key]) put(key, form[key].trim());
    }
    if (hopsChanged) {
      if (form.hops.length) next.segments = form.hops.map(toSegment);
      else delete next.segments;
    }
    await onSave({
      date: form.date,
      row: next as unknown as Flight,
      ...(opened ? { original: { date: opened.date, expected: opened.row }, setStatus: form.status !== start.status } : {}),
    });
  }

  const flight = (hop: Hop) => (hop.stored.mode ?? form.mode) === "flight";

  return (
    <EditSheet
      title={opened ? "Edit transport" : "New transport"}
      dirty={dirty}
      canSave={!!form.route.trim() && !!form.date}
      autoFocus={!opened || !isTouch()}
      onSave={save}
      onClose={onCancel}
      remove={remove}
    >
      <TitleField label="Route" value={form.route} onChange={set("route")} maxLength={200} placeholder="From → to" />
      <div className="ai-row">
        <span className="ai-label">Type</span>
        <div className="ai-who" role="group" aria-label="Type">
          {MODES.map((m) => (
            <button key={m.id} type="button" className="ai-chip" aria-pressed={form.mode === m.id} onClick={() => set("mode")(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="ai-time">
          <DateField label="Day" value={form.date} onChange={set("date")} min={minDate} max={maxDate} />
        </div>
      </div>
      <StatusField status={form.status} onChange={set("status")} />
      <WhoField groups={groups} who={form.who} setWho={(w) => setForm((f) => ({ ...f, who: typeof w === "function" ? w(f.who) : w }))} />
      {form.hops.map((hop, i) => (
        <div className="edit-section" role="group" aria-label={`Hop ${i + 1}`} key={i}>
          <div className="edit-hop-head">
            <span className="ai-label">Hop {i + 1}</span>
            <button type="button" className="ai-btn" onClick={() => set("hops")(form.hops.filter((_, j) => j !== i))}>
              Remove hop
            </button>
          </div>
          <div className="ai-time">
            <TextField label="From" name={`Hop ${i + 1} from`} value={hop.from} maxLength={200} onChange={setHop(i, "from")} />
            <TextField label="To" name={`Hop ${i + 1} to`} value={hop.to} maxLength={200} onChange={setHop(i, "to")} />
          </div>
          <div className="ai-time">
            <DateField label="Departs" name={`Hop ${i + 1} departure day`} value={hop.departDay} onChange={setHop(i, "departDay")} />
            <TextField label="at" name={`Hop ${i + 1} departure time`} type="time" value={hop.departTime} onChange={setHop(i, "departTime")} />
          </div>
          <div className="ai-time">
            <DateField label="Arrives" name={`Hop ${i + 1} arrival day`} value={hop.arriveDay} onChange={setHop(i, "arriveDay")} />
            <TextField label="at" name={`Hop ${i + 1} arrival time`} type="time" value={hop.arriveTime} onChange={setHop(i, "arriveTime")} />
          </div>
          <div className="ai-time">
            {flight(hop) ? (
              <TextField label="Airline code" name={`Hop ${i + 1} airline code`} value={hop.airline} maxLength={2} placeholder="2 letters" onChange={setHop(i, "airline")} />
            ) : (
              <TextField label="Operator" name={`Hop ${i + 1} operator`} value={hop.carrier} maxLength={200} onChange={setHop(i, "carrier")} />
            )}
            <TextField label="Number" name={`Hop ${i + 1} number`} value={hop.number} maxLength={40} onChange={setHop(i, "number")} />
          </div>
        </div>
      ))}
      {/* Hops would hide legs stored the older way, which this form can't show. */}
      {!start.hops.length && row?.legs?.length ? (
        <p className="ai-time">This booking's legs are kept in an older form. Ask the AI connector to change them.</p>
      ) : form.hops.length < 20 && (
        <button type="button" className="ai-chip" onClick={() => set("hops")([...form.hops, toHop({ from: form.hops.at(-1)?.to || undefined })])}>
          + Add hop
        </button>
      )}
      <div className="edit-section">
        <TextField label="Confirmation number" value={form.confirmation} maxLength={200} onChange={set("confirmation")} />
        <TextField label="Booking or ticket link" type="url" value={form.ticketUrl} maxLength={2000} placeholder="https://…" onChange={set("ticketUrl")} />
        <TextField label="Price" value={form.price} maxLength={200} onChange={set("price")} />
        <DetailsField value={form.detail} onChange={set("detail")} maxLength={2000} />
      </div>
    </EditSheet>
  );
}
