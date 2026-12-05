const KEY = "phamlab.lastTab";
const START_KEY = "phamlab.startPage";

// Where base entry opens: the last visited tab, or a chosen section.
export type StartPage = "last" | "trips" | "boards";

type Section = Exclude<StartPage, "last">;
const SECTIONS: Record<Section, string> = { trips: "/trip/", boards: "/kanban/" };

// The last tab is also kept per section, so choosing Trips still finds your
// last trip after you leave the app on a board.
const sectionKey = (section: Section) => `${KEY}.${section}`;

// Storage can throw (private mode, blocked site data) — a missing preference
// just means base entry falls back to the top tab.
export function loadLastTab(section?: Section): string | undefined {
  try {
    return localStorage.getItem(section ? sectionKey(section) : KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function saveLastTab(path: string) {
  try {
    localStorage.setItem(KEY, path);
    for (const section of Object.keys(SECTIONS) as Section[]) {
      if (path.startsWith(SECTIONS[section])) localStorage.setItem(sectionKey(section), path);
    }
  } catch {
    // ignore
  }
}

export function clearLastTab() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(sectionKey("trips"));
    localStorage.removeItem(sectionKey("boards"));
  } catch {
    // ignore
  }
}

// Per browser, like Follow AI edits: everyone on a shared access code would
// otherwise get the same start page.
export function loadStartPage(): StartPage {
  try {
    const value = localStorage.getItem(START_KEY);
    return value === "trips" || value === "boards" ? value : "last";
  } catch {
    return "last";
  }
}

export function saveStartPage(startPage: StartPage) {
  try {
    if (startPage === "last") localStorage.removeItem(START_KEY);
    else localStorage.setItem(START_KEY, startPage);
  } catch {
    // ignore
  }
}

// `tabs` is what is accessible right now. Only a stored path that exactly matches
// one is used, so a stale, revoked or tampered value falls through. A chosen
// section with nothing in it behaves like "last".
export function pickStartTab(tabs: string[]): string | undefined {
  const startPage = loadStartPage();
  if (startPage !== "last") {
    const inSection = tabs.filter((t) => t.startsWith(SECTIONS[startPage]));
    if (inSection.length > 0) {
      const last = loadLastTab(startPage);
      return last && inSection.includes(last) ? last : inSection[0];
    }
  }
  const last = loadLastTab();
  return last && tabs.includes(last) ? last : tabs[0];
}
