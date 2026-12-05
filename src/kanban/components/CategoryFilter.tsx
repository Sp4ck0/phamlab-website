import { CATEGORIES } from "../types";
import type { CategoryKey } from "../types";
import { HeaderPopover } from "./HeaderPopover";

const OPTIONS: { id: CategoryKey; label: string }[] = [...CATEGORIES, { id: "none", label: "Uncategorised" }];

/** The header's "Categories" menu: turn areas off, or show just one. */
export function CategoryFilter({
  hidden,
  onChange,
}: {
  hidden: ReadonlySet<CategoryKey>;
  onChange: (hidden: CategoryKey[]) => void;
}) {
  const toggle = (id: CategoryKey) => onChange(hidden.has(id) ? [...hidden].filter((x) => x !== id) : [...hidden, id]);
  return (
    <HeaderPopover
      label={hidden.size ? `Categories · ${hidden.size} hidden` : "Categories"}
      title="Choose which categories to show"
      quiet={!hidden.size}
    >
      <div className="catfilter" role="group" aria-label="Categories shown">
        {OPTIONS.map((o) => (
          <div key={o.id} className="catfilter__row">
            <button
              type="button"
              className="catfilter__chip"
              aria-pressed={!hidden.has(o.id)}
              onClick={() => toggle(o.id)}
            >
              {o.label}
            </button>
            <button
              type="button"
              className="catfilter__only"
              aria-label={`Show only ${o.label}`}
              onClick={() => onChange(OPTIONS.filter((x) => x.id !== o.id).map((x) => x.id))}
            >
              Only
            </button>
          </div>
        ))}
        <button type="button" className="catfilter__all" disabled={!hidden.size} onClick={() => onChange([])}>
          Show all
        </button>
      </div>
    </HeaderPopover>
  );
}
