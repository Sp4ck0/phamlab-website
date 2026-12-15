import { ConvexError } from "convex/values";
import { useState } from "react";
import type { Group, HotelPrice, Status, Who } from "../../lib/types";
import type { HotelChanges, StaySave } from "../../hooks/useEntryEdits";
import { nextDay, prevDay, type StoredStay } from "../../lib/entryEdit";
import { EditSheet, type SheetDelete } from "./EditSheet";
import { DateField, DetailsField, StatusField, TextField, TitleField, WhoField } from "./editFields";
import { isTouch, sameIds, whoIds } from "./editText";

interface Props {
  groups: Group[];
  minDate: string;
  maxDate: string;
  /** The stay being edited; omitted = a new one starting on `date`. */
  stay?: StoredStay;
  date: string;
  /** Booked as the day shows it (a tick can say so before the entry does). */
  /** "" when the stay's nights disagree. */
  status: Status | "";
  onSave: (save: StaySave) => Promise<unknown>;
  onCancel: () => void;
  remove?: SheetDelete;
}

const toWho = (ids: string[]): Who => (ids.length === 0 ? "all" : ids.length === 1 ? ids[0] : ids);

// One hotel stay, check-in to check-out. Saving sends only what was changed.
export function HotelEditor({ groups, minDate, maxDate, stay, date, status, onSave, onCancel, remove }: Props) {
  // The stay as opened, kept even if the days change underneath: the server refuses a save over a newer change.
  const [opened] = useState(stay);
  const [start] = useState(() => {
    const h = opened?.hotel;
    const [cancelDay = "", cancelTime = ""] = (h?.freeCancelUntil ?? "").split("T");
    // Added from the last day, a stay is the night before it.
    const checkIn = date >= maxDate && date > minDate ? prevDay(date) : date;
    return {
      name: h?.name ?? "",
      from: opened?.start ?? checkIn,
      to: opened?.end ?? nextDay(checkIn),
      status,
      who: whoIds(h?.who),
      address: h?.address ?? "",
      placeId: h?.placeId ?? "",
      checkInTime: h?.checkInTime ?? "",
      checkOutTime: h?.checkOutTime ?? "",
      room: h?.room ?? "",
      amount: h?.price ? String(h.price.amount) : "",
      currency: h?.price?.currency ?? "",
      per: h?.price?.per ?? "",
      cancelDay,
      cancelTime,
      phone: h?.phone ?? "",
      confirmation: h?.confirmation ?? "",
      bookingUrl: h?.bookingUrl ?? "",
      detail: h?.detail ?? "",
    };
  });
  const [form, setForm] = useState(start);
  const set = <K extends keyof typeof start>(key: K) => (value: (typeof start)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const dirty = (Object.keys(start) as (keyof typeof start)[]).some((k) => (k === "who" ? !sameIds(form.who, start.who) : form[k] !== start[k]));

  function changes(): HotelChanges {
    const out: Record<string, unknown> = {};
    for (const key of ["name", "address", "placeId", "checkInTime", "checkOutTime", "room", "phone", "confirmation", "bookingUrl", "detail"] as const) {
      if (!opened ? form[key].trim() : form[key] !== start[key]) out[key] = form[key].trim() || null;
    }
    // A new address needs its own Place ID: don't send back the old one.
    if (form.placeId === start.placeId) delete out.placeId;
    if (!opened || !sameIds(form.who, start.who)) out.who = toWho(form.who);
    if (!opened || form.status !== start.status) out.status = form.status;
    if (form.amount !== start.amount || form.currency !== start.currency || form.per !== start.per) {
      if (!form.amount.trim()) {
        if (!start.amount) throw new ConvexError("Add the price amount too, or clear the currency.");
        out.price = null;
      }
      else {
        const amount = Number(form.amount);
        if (!Number.isFinite(amount)) throw new ConvexError("The price needs to be a number.");
        out.price = { amount, currency: form.currency.trim().toUpperCase(), ...(form.per ? { per: form.per as HotelPrice["per"] } : {}) };
      }
    }
    if (form.cancelDay !== start.cancelDay || form.cancelTime !== start.cancelTime) {
      if (form.cancelTime && !form.cancelDay) throw new ConvexError("Pick the free cancellation day too, or clear the time.");
      out.freeCancelUntil = form.cancelDay ? (form.cancelTime ? `${form.cancelDay}T${form.cancelTime}` : form.cancelDay) : null;
    }
    return out as HotelChanges;
  }

  async function save() {
    const changed = changes();
    if (!opened) {
      for (const [k, v] of Object.entries(changed)) if (v === null) delete changed[k as keyof HotelChanges];
      return await onSave({ start: form.from, end: form.to, changes: changed });
    }
    // What those fields said when opened, so someone else's newer value isn't overwritten.
    const expected = Object.fromEntries(Object.keys(changed).map((k) => [k, opened.hotel[k as keyof HotelChanges] ?? null])) as HotelChanges;
    const { date: night, name, who, start: from, end: to } = opened;
    await onSave({ start: form.from, end: form.to, changes: changed, expected, original: { date: night, name, who, start: from, end: to } });
  }

  return (
    <EditSheet
      title={opened ? "Edit hotel stay" : "New hotel stay"}
      dirty={dirty}
      canSave={!!form.name.trim() && !!form.from && !!form.to}
      autoFocus={!opened || !isTouch()}
      onSave={save}
      onClose={onCancel}
      remove={remove}
    >
      <TitleField label="Hotel name" value={form.name} onChange={set("name")} maxLength={200} placeholder="Where are we staying?" />
      <div className="ai-row">
        <span className="ai-label">Nights</span>
        <div className="ai-time">
          <DateField label="Check-in" value={form.from} onChange={set("from")} min={minDate} max={maxDate} />
          <DateField label="Check-out" value={form.to} onChange={set("to")} min={form.from || minDate} max={maxDate} />
        </div>
        <div className="ai-time">
          <TextField label="Check-in time" type="time" value={form.checkInTime} onChange={set("checkInTime")} />
          <TextField label="Check-out time" type="time" value={form.checkOutTime} onChange={set("checkOutTime")} />
        </div>
      </div>
      <StatusField status={form.status} onChange={set("status")} />
      <WhoField groups={groups} who={form.who} setWho={(w) => setForm((f) => ({ ...f, who: typeof w === "function" ? w(f.who) : w }))} />
      <TextField label="Address" value={form.address} maxLength={300} placeholder="Address, city, country" onChange={(v) => setForm((f) => ({ ...f, address: v, placeId: v === start.address ? start.placeId : "" }))} />
      <div className="edit-section">
        <TextField label="Confirmation number" value={form.confirmation} maxLength={200} onChange={set("confirmation")} />
        <TextField label="Booking link" type="url" value={form.bookingUrl} maxLength={2000} placeholder="https://…" onChange={set("bookingUrl")} />
        <TextField label="Room" value={form.room} maxLength={200} placeholder="Twin, 2BR villa…" onChange={set("room")} />
        <div className="ai-row">
          <span className="ai-label">Price</span>
          <div className="ai-time">
            <TextField label="Amount" inputMode="decimal" value={form.amount} maxLength={12} onChange={set("amount")} />
            <TextField label="Currency" value={form.currency} maxLength={3} placeholder="USD" onChange={set("currency")} />
            <label className="ai-field">
              <span className="ai-label">Per</span>
              <select className="ai-input" aria-label="Price per" value={form.per} onChange={(e) => set("per")(e.target.value)}>
                <option value="">—</option>
                <option value="night">night</option>
                <option value="stay">stay</option>
              </select>
            </label>
          </div>
        </div>
        <div className="ai-row">
          <span className="ai-label">Free cancellation until</span>
          <div className="ai-time">
            <DateField label="Day" name="Free cancellation day" value={form.cancelDay} onChange={set("cancelDay")} />
            <TextField label="Time" name="Free cancellation time" type="time" value={form.cancelTime} onChange={set("cancelTime")} />
          </div>
        </div>
        <TextField label="Phone" type="tel" value={form.phone} maxLength={40} onChange={set("phone")} />
        <DetailsField value={form.detail} onChange={set("detail")} maxLength={2000} />
      </div>
    </EditSheet>
  );
}
