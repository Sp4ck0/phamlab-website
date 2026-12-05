// Loads Teller Connect (the bank-linking window) once and opens it. Teller hosts the
// whole sign-in; this site only receives the access token at the end and hands it to
// the backend (financeActions.connect), which checks it with Teller and keeps it.

interface TellerSuccess {
  accessToken?: string;
  enrollment?: { accessToken?: string };
}

interface TellerOptions {
  applicationId: string;
  environment: string;
  products: string[];
  onSuccess: (payload: TellerSuccess) => void;
  onExit?: () => void;
}

type TellerGlobal = { setup: (options: TellerOptions) => { open: () => void } };

declare global {
  interface Window {
    TellerConnect?: TellerGlobal;
  }
}

let loadPromise: Promise<TellerGlobal> | null = null;

function loadTellerConnect(): Promise<TellerGlobal> {
  if (window.TellerConnect) return Promise.resolve(window.TellerConnect);
  if (loadPromise) return loadPromise;
  loadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.teller.io/connect/connect.js";
    // Teller's guide says not to load it with async or defer; a script added from code is
    // async unless told otherwise.
    script.async = false;
    script.onload = () =>
      window.TellerConnect ? resolve(window.TellerConnect) : reject(new Error("Teller Connect didn't start"));
    script.onerror = () => {
      loadPromise = null; // let a later click try again
      reject(new Error("Failed to load Teller Connect"));
    };
    document.head.appendChild(script);
  });
  return loadPromise;
}

/** The access token from Teller's success payload. Teller's docs show it both at the top
 *  level and under `enrollment`, so either is accepted. */
export function accessTokenFrom(payload: TellerSuccess | null | undefined): string | null {
  return payload?.accessToken ?? payload?.enrollment?.accessToken ?? null;
}

/** Opens Teller Connect. `onToken` gets the new access token; `onExit` runs if the person
 *  closes the window without linking. Rejects only if Teller Connect can't load. */
export async function openTellerConnect(opts: {
  applicationId: string;
  environment: string;
  onToken: (accessToken: string) => void;
  onExit?: () => void;
}): Promise<void> {
  const teller = await loadTellerConnect();
  teller
    .setup({
      applicationId: opts.applicationId,
      environment: opts.environment,
      products: ["transactions"],
      onSuccess: (payload) => {
        const token = accessTokenFrom(payload);
        if (token) opts.onToken(token);
        else opts.onExit?.();
      },
      onExit: opts.onExit,
    })
    .open();
}
