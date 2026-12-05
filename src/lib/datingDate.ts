// The Dating Simulator's date in progress, kept in this browser so a refresh or a visit to another
// page doesn't lose the conversation. Dropped when the date is left, and with the access code.
const KEY = "phamlab.datingDate.v1";

export interface PersonaRow {
  id: string;
  name: string;
  age: number;
  blurb: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CoachingReport {
  scores: {
    warmth: number | null;
    listening: number | null;
    play: number | null;
    clarity: number | null;
    curiosity: number | null;
    closing: number | null;
  };
  summary: string;
  strengths: string[];
  tryNext: string[];
}

export interface DateInProgress {
  persona: PersonaRow;
  messages: ChatMessage[];
  report: CoachingReport | null;
}

/** The stored text as a date, or null if it is missing or not one. */
export function parseDate(raw: string | null): DateInProgress | null {
  try {
    const { persona, messages, report } = JSON.parse(raw ?? "null");
    const ok =
      typeof persona?.id === "string" &&
      typeof persona.name === "string" &&
      Array.isArray(messages) &&
      messages.length > 0 &&
      messages.every((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string");
    if (!ok) return null;
    const reportOk = report?.scores && Array.isArray(report.strengths) && Array.isArray(report.tryNext);
    return { persona, messages, report: reportOk ? report : null };
  } catch {
    return null;
  }
}

// Storage can throw (private mode, blocked site data) — the date then just isn't kept.
export function loadDate(): DateInProgress | null {
  try {
    return parseDate(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function saveDate(date: DateInProgress | null) {
  try {
    if (date) localStorage.setItem(KEY, JSON.stringify(date));
    else localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
