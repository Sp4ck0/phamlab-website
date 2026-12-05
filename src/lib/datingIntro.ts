// What someone picked in the Dating Simulator's intro. Preferences only, kept in this browser;
// they don't change how partners act.
const KEY = "phamlab.datingIntro.v1";

export const MAX_GOALS = 3;

export const GOALS = [
  { id: "confidence", icon: "✨", name: "Feel more confident", desc: "Less second-guessing" },
  { id: "listening", icon: "👂", name: "Listen and connect", desc: "Notice details and follow up" },
  { id: "flirting", icon: "💞", name: "Flirt naturally", desc: "Find your own playful style" },
  { id: "flow", icon: "💬", name: "Keep things flowing", desc: "Fewer awkward stalls" },
  { id: "authenticity", icon: "🌱", name: "Be more myself", desc: "Share without a script" },
  { id: "boundaries", icon: "🛡️", name: "Handle tricky moments", desc: "Meet tension with care" },
] as const;

export const PACES = [
  { id: "gentle", name: "Gentle", desc: "I'd like to ease in." },
  { id: "balanced", name: "Balanced", desc: "A bit of everything." },
  { id: "challenge", name: "Challenge", desc: "I'm up for nuanced moments." },
] as const;

export type GoalId = (typeof GOALS)[number]["id"];
export type PaceId = (typeof PACES)[number]["id"];

export interface IntroPrefs {
  goals: GoalId[];
  unsure: boolean;
  pace: PaceId;
}

export const defaultPrefs = (): IntroPrefs => ({ goals: [], unsure: false, pace: "balanced" });

/**
 * Where a tap that missed every control goes, Stories style: the right half moves on, the left
 * half goes back. Step 0 is the splash. Neither end is passed, so a tap never closes the intro.
 */
export function stepAfterTap(step: number, last: number, x: number, width: number): number {
  if (x >= width / 2) return Math.min(step + 1, last);
  return step > 1 ? step - 1 : step;
}

/** Adds or removes a goal. Past the limit nothing changes; picking one clears "Not sure yet". */
export function toggleGoal(prefs: IntroPrefs, goal: GoalId): IntroPrefs {
  if (prefs.goals.includes(goal)) return { ...prefs, goals: prefs.goals.filter((g) => g !== goal) };
  if (prefs.goals.length >= MAX_GOALS) return prefs;
  return { ...prefs, unsure: false, goals: [...prefs.goals, goal] };
}

/** "Not sure yet" stands in for goals, so turning it on clears them. */
export function toggleUnsure(prefs: IntroPrefs): IntroPrefs {
  return prefs.unsure ? { ...prefs, unsure: false } : { ...prefs, unsure: true, goals: [] };
}

/** The stored text as preferences; anything missing or unknown falls back to the default. */
export function parsePrefs(raw: string | null): IntroPrefs {
  try {
    const stored = JSON.parse(raw ?? "null");
    const goals = GOALS.map((g) => g.id)
      .filter((id) => Array.isArray(stored?.goals) && stored.goals.includes(id))
      .slice(0, MAX_GOALS);
    const pace = PACES.find((p) => p.id === stored?.pace)?.id ?? "balanced";
    return { goals, unsure: goals.length === 0 && stored?.unsure === true, pace };
  } catch {
    return defaultPrefs();
  }
}

// Storage can throw (private mode, blocked site data) — the picks then just aren't kept.
export function loadPrefs(): IntroPrefs {
  try {
    return parsePrefs(localStorage.getItem(KEY));
  } catch {
    return defaultPrefs();
  }
}

export function savePrefs(prefs: IntroPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
