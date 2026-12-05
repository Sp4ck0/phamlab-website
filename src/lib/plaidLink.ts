// Loads Plaid Link (the bank-linking window) once and opens it. Plaid hosts the whole
// sign-in; this site only gets a one-time public token at the end and hands it to the
// backend (financeActions.connect), which exchanges and keeps the real access token.

interface PlaidMetadata {
  institution?: { name?: string | null } | null;
}

interface PlaidHandler {
  open: () => void;
  destroy: () => void;
}

/** What Plaid reports when Link can't start or stops on an error (null if the person just closed it). */
export interface PlaidExitError {
  error_code?: string | null;
  error_message?: string | null;
  display_message?: string | null;
}

interface PlaidCreateOptions {
  token: string;
  receivedRedirectUri?: string;
  onSuccess: (publicToken: string, metadata: PlaidMetadata) => void;
  onExit: (error: PlaidExitError | null) => void;
}

declare global {
  interface Window {
    Plaid?: { create: (options: PlaidCreateOptions) => PlaidHandler };
  }
}

let loadPromise: Promise<NonNullable<Window["Plaid"]>> | null = null;

function loadPlaid(): Promise<NonNullable<Window["Plaid"]>> {
  if (window.Plaid) return Promise.resolve(window.Plaid);
  if (loadPromise) return loadPromise;
  loadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    // Plaid requires it to come straight from their host (not bundled or copied).
    script.src = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
    script.onload = () => (window.Plaid ? resolve(window.Plaid) : reject(new Error("Plaid Link didn't start")));
    script.onerror = () => {
      loadPromise = null; // let a later click try again
      reject(new Error("Failed to load Plaid Link"));
    };
    document.head.appendChild(script);
  });
  return loadPromise;
}

/** The bank's name from what Link reports, if it gave one. Display only. */
export function institutionNameFrom(metadata: PlaidMetadata | null | undefined): string | undefined {
  return metadata?.institution?.name?.trim() || undefined;
}

/** One line for the page when Link stopped on an error; null when the person just closed it. */
export function linkErrorMessage(error: PlaidExitError | null | undefined): string | null {
  if (!error) return null;
  const text = error.display_message?.trim() || error.error_message?.trim();
  const code = error.error_code?.trim();
  if (!text && !code) return null;
  return `Plaid couldn't open: ${text ?? "unknown problem"}${code ? ` (${code})` : ""}`;
}

/** Whether this page load is a bank sending the person back after they signed in on the
 *  bank's own site (Plaid adds `oauth_state_id` to the address it returns to). */
export function isOAuthReturn(search: string): boolean {
  return new URLSearchParams(search).has("oauth_state_id");
}

// A bank that signs you in elsewhere unloads this page, so the link token it was opened
// with has to survive the round trip: Link must be reopened with the same one.
const SESSION_KEY = "finance.linkSession";

export interface LinkSession {
  linkToken: string;
  /** Reconnecting an existing bank (nothing to exchange afterwards) rather than a new link. */
  reconnect: boolean;
}

export function parseLinkSession(raw: string | null): LinkSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<LinkSession> | null;
    return typeof value?.linkToken === "string" && value.linkToken && typeof value.reconnect === "boolean"
      ? { linkToken: value.linkToken, reconnect: value.reconnect }
      : null;
  } catch {
    return null;
  }
}

export function saveLinkSession(session: LinkSession) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Storage can be off (private mode); only a bank that signs in elsewhere needs it.
  }
}

export function loadLinkSession(): LinkSession | null {
  try {
    return parseLinkSession(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function clearLinkSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Opens Plaid Link. `onSuccess` gets the one-time public token and the bank's name;
 *  `onExit` runs if the window closes without finishing, with Plaid's error when it
 *  stopped on one. Rejects only if Plaid Link can't load. `receivedRedirectUri` is only
 *  for resuming after a bank's own sign-in (Plaid wants it absent on a first open). */
export async function openPlaidLink(opts: {
  linkToken: string;
  receivedRedirectUri?: string;
  onSuccess: (publicToken: string, institutionName: string | undefined) => void;
  onExit: (error: PlaidExitError | null) => void;
}): Promise<void> {
  const plaid = await loadPlaid();
  const handler = plaid.create({
    token: opts.linkToken,
    ...(opts.receivedRedirectUri ? { receivedRedirectUri: opts.receivedRedirectUri } : {}),
    onSuccess: (publicToken, metadata) => {
      handler.destroy();
      opts.onSuccess(publicToken, institutionNameFrom(metadata));
    },
    onExit: (error) => {
      handler.destroy();
      if (error) console.warn("Plaid Link exited with an error", error);
      opts.onExit(error ?? null);
    },
  });
  handler.open();
}
