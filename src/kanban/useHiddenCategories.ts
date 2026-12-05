import { useMemo, useState } from "react";
import { CATEGORIES } from "./types";
import type { CategoryKey } from "./types";

const KNOWN = new Set<string>([...CATEGORIES.map((c) => c.id), "none"]);

function read(key: string): CategoryKey[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x): x is CategoryKey => KNOWN.has(x)) : [];
  } catch {
    return [];
  }
}

/**
 * The categories this device hides on a board. Saved as what is hidden, so a category added
 * later shows up without anyone turning it on.
 */
export function useHiddenCategories(boardId: string | undefined) {
  const key = `phamlab.boardHidden.${boardId}`;
  const [changed, setChanged] = useState<{ key: string; hidden: CategoryKey[] } | null>(null);
  const saved = useMemo(() => read(key), [key]);
  const list = changed?.key === key ? changed.hidden : saved;
  const hidden = useMemo(() => new Set(list), [list]);
  const setHidden = (next: CategoryKey[]) => {
    setChanged({ key, hidden: next });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private window or blocked storage: the filter still works until the page is left.
    }
  };
  return [hidden, setHidden] as const;
}
