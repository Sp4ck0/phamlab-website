// What this browser keeps after unlocking: a session token from the backend,
// sent wherever a `code` argument is expected. Browsers unlocked before that
// still hold the typed code until useAccessCode swaps it.
const KEY = "phamlab.accessCode";

export const isSession = (value: string) => value.startsWith("sess:");

export function loadAccessCode(): string | undefined {
  return localStorage.getItem(KEY) || undefined;
}

export function saveAccessCode(code: string) {
  localStorage.setItem(KEY, code.trim());
}

export function clearAccessCode() {
  localStorage.removeItem(KEY);
}
