import type { Dispatch, SetStateAction } from "react";
import type { Group, Place } from "../../lib/types";
import { TAG_EMOJI } from "../../lib/calendar";
import { AutoTextarea } from "./AutoTextarea";
import { PlacesEditor } from "./PlacesEditor";

// The fields every editor shares, so they look and behave the same in each.

// One logical line: it wraps on screen but holds no line break, so Enter saves and a
// pasted newline becomes a space.
export function TitleField({ value, onChange, maxLength, placeholder, label = "Title", name }: {
  value: string;
  onChange: (v: string) => void;
  maxLength: number;
  placeholder: string;
  label?: string;
  name?: string;
}) {
  return (
    <label className="ai-field">
      <span className="ai-label">{label}</span>
      <AutoTextarea
        data-autofocus
        className="ai-input"
        aria-label={name}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }}
      />
    </label>
  );
}

// Free text: Enter is a new line.
export function DetailsField({ value, onChange, maxLength, label = "Details", name }: {
  value: string;
  onChange: (v: string) => void;
  maxLength: number;
  label?: string;
  name?: string;
}) {
  return (
    <label className="ai-field">
      <span className="ai-label">{label}</span>
      <AutoTextarea
        className="ai-input edit-details"
        aria-label={name}
        placeholder="Optional"
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function TimeFields({ time, endTime, setTime, setEndTime, startLabel = "Start", withEnd = true }: {
  time: string;
  endTime: string;
  setTime: (v: string) => void;
  setEndTime: (v: string) => void;
  startLabel?: string;
  withEnd?: boolean;
}) {
  return (
    <div className="ai-time">
      <label>
        <span>{startLabel}</span>
        <input type="time" className="ai-input" aria-label={startLabel === "Time" ? "Time" : `${startLabel} time`} value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      {withEnd && (
        <label>
          <span>End</span>
          <input type="time" className="ai-input" aria-label="End time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </label>
      )}
      {withEnd && time && endTime && endTime < time && <span className="ai-nextday">next day</span>}
      {(time || (withEnd && endTime)) && (
        <button type="button" className="ai-btn ai-time-clear" onClick={() => { setTime(""); setEndTime(""); }} aria-label="Clear the times">
          No time
        </button>
      )}
    </div>
  );
}

export function AllDayField({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="ai-allday edit-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      All day
    </label>
  );
}

export function WhoField({ groups, who, setWho, label = "Who" }: {
  groups: Group[];
  who: string[];
  setWho: Dispatch<SetStateAction<string[]>>;
  label?: string;
}) {
  if (!groups.length) return null;
  return (
    <div className="ai-row">
      <span className="ai-label">{label}</span>
      <div className="ai-who" role="group" aria-label={label}>
        <button type="button" className="ai-chip" aria-pressed={who.length === 0} onClick={() => setWho([])}>
          Everyone
        </button>
        {groups.map((g) => {
          const on = who.includes(g.id);
          return (
            <button
              key={g.id}
              type="button"
              className="ai-chip"
              aria-pressed={on}
              onClick={() => setWho((w) => (on ? w.filter((id) => id !== g.id) : [...w, g.id]))}
              style={on ? { background: `${g.color}1a`, color: g.color, borderColor: g.color } : undefined}
            >
              {g.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PlacesField({ places, setPlaces }: { places: Place[]; setPlaces: Dispatch<SetStateAction<Place[]>> }) {
  return (
    <div className="ai-row">
      <span className="ai-label">Places</span>
      <PlacesEditor places={places} setPlaces={setPlaces} />
    </div>
  );
}

// The Food, Sightsee… type of an activity: its icon on the day.
export function TypeField({ tag, setTag }: { tag: string; setTag: (v: string) => void }) {
  return (
    <label className="ai-field">
      <span className="ai-label">Type</span>
      <select className="ai-input" value={tag} onChange={(e) => setTag(e.target.value)}>
        <option value="">None</option>
        {/* A type outside the usual list is kept as it is. */}
        {tag && !(tag in TAG_EMOJI) && <option value={tag}>{tag}</option>}
        {Object.entries(TAG_EMOJI).map(([t, emoji]) => (
          <option key={t} value={t}>{`${emoji} ${t}`}</option>
        ))}
      </select>
    </label>
  );
}

export function TextField({ label, value, onChange, type = "text", name, maxLength, placeholder, inputMode }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: "text" | "time" | "tel" | "url";
  // The accessible name, when the visible label alone doesn't say which one.
  name?: string;
  maxLength?: number;
  placeholder?: string;
  inputMode?: "decimal";
}) {
  return (
    <label className="ai-field">
      <span className="ai-label">{label}</span>
      <input className="ai-input" type={type} aria-label={name ?? label} maxLength={maxLength} placeholder={placeholder} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function DateField({ label, value, onChange, min, max, name }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  min?: string;
  max?: string;
  name?: string;
}) {
  return (
    <label className="ai-field">
      <span className="ai-label">{label}</span>
      <input className="ai-input" type="date" aria-label={name ?? label} min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function StatusField({ status, onChange }: { status: "booked" | "needed" | ""; onChange: (v: "booked" | "needed") => void }) {
  return (
    <div className="ai-row">
      <span className="ai-label">Booking</span>
      <div className="ai-who" role="group" aria-label="Booking">
        {(["needed", "booked"] as const).map((s) => (
          <button key={s} type="button" className="ai-chip" aria-pressed={status === s} onClick={() => onChange(s)}>
            {s === "booked" ? "Booked" : "Not booked"}
          </button>
        ))}
      </div>
    </div>
  );
}
