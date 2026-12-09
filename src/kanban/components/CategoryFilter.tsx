import { CATEGORIES } from "../types";
import type { CategoryKey } from "../types";
import { HeaderPopover } from "./HeaderPopover";

const OPTIONS: { id: CategoryKey; label: string }[] = [...CATEGORIES, { id: "none", label: "Uncategorised" }];

/** The header's "Categories" menu: turn areas off or back on. */
export function CategoryFilter({
  hidden,
  onChange,
  compact,
}: {
  hidden: ReadonlySet<CategoryKey>;
  onChange: (hidden: CategoryKey[]) => void;
  /** Phones: a shorter label, so the header's buttons fit on one line. */
  compact?: boolean;
}) {
  const toggle = (id: CategoryKey) => onChange(hidden.has(id) ? [...hidden].filter((x) => x !== id) : [...hidden, id]);
  const full = hidden.size ? `Categories · ${hidden.size} hidden` : "Categories";
  return (
    <HeaderPopover
      label={compact && hidden.size ? `Categories · ${hidden.size}` : full}
      ariaLabel={compact ? full : undefined}
      title="Choose which categories to show"
      quiet={!hidden.size}
    >
      <div className="catfilter" role="group" aria-label="Categories shown">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            className="catfilter__chip"
            aria-pressed={!hidden.has(o.id)}
            onClick={() => toggle(o.id)}
          >
            {o.label}
          </button>
        ))}
        <button type="button" className="catfilter__all" disabled={!hidden.size} onClick={() => onChange([])}>
          Show all
        </button>
      </div>
    </HeaderPopover>
  );
}
