import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { SettingsSection } from "../SettingsSection";
import { useGuardedAction, inputStyle } from "./shared";

const SWITCHES = [
  ["cityPhotos", "Day header photos", "The city photo at the top of each day."],
  ["placePhotos", "Place photos", "Photos on itinerary items."],
  ["placeLookups", "Place lookups", "Finding new places on Google, for their map pins."],
  ["map", "Map", "Google Maps on this site."],
] as const;

// Live switches and the shared photo budget for the Google-backed features (convex/appConfig.ts).
export function GoogleFeatures({ code }: { code: string }) {
  const data = useQuery(api.management.getAppConfig, { code });
  const save = useMutation(api.management.setAppConfig);
  const { busy, error, run } = useGuardedAction();
  if (!data) return null;
  const { config, maxPhotosPerMonth, usedToday, usedThisMonth, lastChange } = data;

  return (
    <>
      <h2 className="section-title" style={{ marginTop: 40 }}>
        Google features
      </h2>
      <p className="sdek">Changes apply right away, for everyone.</p>
      {error && (
        <p role="alert" style={{ color: "var(--danger)", fontSize: 13, margin: "10px 0 0" }}>
          {error}
        </p>
      )}
      <div className="gfeatures">
        <SettingsSection title="Features">
          {SWITCHES.map(([key, label, description]) => (
            <div className="setting-row" key={key}>
              <div>
                <div className="setting-label">{label}</div>
                <div className="sdek">{description}</div>
              </div>
              <button
                type="button"
                role="switch"
                className="unit-toggle"
                aria-checked={config[key]}
                aria-label={label}
                disabled={busy}
                onClick={() => void run(() => save({ code, patch: { [key]: !config[key] } }))}
              >
                <span data-on={!config[key] ? "true" : undefined}>Off</span>
                <span data-on={config[key] ? "true" : undefined}>On</span>
              </button>
            </div>
          ))}
        </SettingsSection>
        <SettingsSection title="Photo budget">
          <BudgetRow label="Today" used={usedToday} limit={config.photosPerDay} />
          <BudgetRow label="This month" used={usedThisMonth} limit={config.photosPerMonth} />
          {/* Keyed on the saved values, so the fields follow a change made elsewhere. */}
          <LimitsForm
            key={`${config.photosPerDay}/${config.photosPerMonth}`}
            day={config.photosPerDay}
            month={config.photosPerMonth}
            max={maxPhotosPerMonth}
            busy={busy}
            onSave={(photosPerDay, photosPerMonth) =>
              void run(() => save({ code, patch: { photosPerDay, photosPerMonth } }))
            }
          />
        </SettingsSection>
        {lastChange && (
          <p className="sdek gfeatures__changed">
            Last changed by {lastChange.updatedBy}, {new Date(lastChange.updatedAt).toLocaleString()}
          </p>
        )}
      </div>
    </>
  );
}

function BudgetRow({ label, used, limit }: { label: string; used: number; limit: number }) {
  const percent = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="setting-row budget">
      <span className="setting-label">{label}</span>
      <span className="budget__count">
        {used} of {limit} photos
      </span>
      {/* The count above says it in words; the bar is only for the eye. */}
      <div className="budget__bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function LimitsForm({
  day,
  month,
  max,
  busy,
  onSave,
}: {
  day: number;
  month: number;
  max: number;
  busy: boolean;
  onSave: (day: number, month: number) => void;
}) {
  const [perDay, setPerDay] = useState(String(day));
  const [perMonth, setPerMonth] = useState(String(month));
  const changed = perDay !== String(day) || perMonth !== String(month);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSave(Number(perDay), Number(perMonth));
  }

  const fields = [
    ["Limit per day", perDay, setPerDay],
    ["Limit per month", perMonth, setPerMonth],
  ] as const;

  return (
    <form className="setting-row limits" onSubmit={submit}>
      {fields.map(([label, value, set]) => (
        <label className="limits__field" key={label}>
          <span>{label}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={max}
            step={1}
            required
            value={value}
            onChange={(e) => set(e.target.value)}
            style={inputStyle}
          />
        </label>
      ))}
      <div className="limits__foot">
        <span className="sdek">At most {max} a month.</span>
        <button type="submit" className="btn btn--lg" disabled={busy || !changed}>
          Save limits
        </button>
      </div>
    </form>
  );
}
