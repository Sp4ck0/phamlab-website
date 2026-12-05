// A choice remembered per browser. Storage can throw (private mode, blocked site data): reads
// then find nothing, so each choice stays at its default, and writes are dropped.
const EVENT = "phamlab:storedChoice";

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** `null` forgets the key. `notify` tells this page's `subscribeStored` listeners. */
export function writeStored(key: string, value: string | null, notify = true) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore
  }
  if (notify) window.dispatchEvent(new Event(EVENT));
}

// For useSyncExternalStore: `storage` covers other tabs, EVENT this one.
export function subscribeStored(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

/** An on/off choice. Only the one that isn't the default is stored, as "1" (on) or "0" (off). */
export function storedSwitch(key: string, byDefault: boolean) {
  return {
    load(): boolean {
      const stored = readStored(key);
      return byDefault ? stored !== "0" : stored === "1";
    },
    save(on: boolean) {
      writeStored(key, on === byDefault ? null : on ? "1" : "0");
    },
  };
}
