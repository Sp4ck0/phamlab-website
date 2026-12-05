import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { clearAccessCode, isSession, loadAccessCode, saveAccessCode } from "../lib/accessCode";
import { clearSaved } from "../lib/offline";
import { saveDate } from "../lib/datingDate";
import { PageLoading } from "../components/layout/PageLoading";

const SWAP_WAIT_MS = 4000;

interface AccessCodeCtx {
  code: string | undefined;
  set: (code: string) => void;
  clear: () => void;
}

const Ctx = createContext<AccessCodeCtx | null>(null);

export function AccessCodeProvider({ children }: { children: ReactNode }) {
  const [code, setCode] = useState<string | undefined>(() => loadAccessCode());

  const attemptAccessCode = useMutation(api.trips.attemptAccessCode);
  const endSession = useMutation(api.trips.endSession);
  const end = (old: string | undefined) => {
    if (old && isSession(old)) void endSession({ code: old }).catch(() => {});
  };

  // Swap a typed code kept from before for a session, without asking for it again. It stays
  // the same person, so nothing kept on the device is dropped. A refusal because unlocking is
  // paused, or no connection, leaves it for the next visit.
  const swapped = useRef(false);
  // The backend doesn't take a typed code, so pages would load as signed out: hold them back
  // for the swap. Not offline, where the copies on this device are all there is, and not for long.
  const [swapping, setSwapping] = useState(() => {
    const stored = loadAccessCode();
    return !!stored && !isSession(stored) && navigator.onLine;
  });
  useEffect(() => {
    const old = loadAccessCode();
    if (swapped.current || !old || isSession(old)) return;
    swapped.current = true;
    setTimeout(() => setSwapping(false), SWAP_WAIT_MS);
    void attemptAccessCode({ code: old })
      .then((result) => {
        // Unlocked or forgotten meanwhile: leave that alone.
        if (loadAccessCode() !== old || result.locked) return;
        if (result.session) saveAccessCode(result.session);
        else clearAccessCode();
        setCode(result.session ?? undefined);
      })
      .catch(() => {})
      .finally(() => setSwapping(false));
  }, [attemptAccessCode]);

  // The trips kept on this device for offline (lib/offline.ts) belong to the code that opened them,
  // so another code, or logging out (which clears it), drops them. So does a Dating Simulator date.
  const set = (next: string) => {
    if (next.trim() !== code) {
      void clearSaved();
      saveDate(null);
      end(code);
    }
    saveAccessCode(next);
    setCode(next.trim());
  };
  const clear = () => {
    void clearSaved();
    saveDate(null);
    clearAccessCode();
    setCode(undefined);
    end(code);
  };

  return <Ctx.Provider value={{ code, set, clear }}>{swapping ? <PageLoading /> : children}</Ctx.Provider>;
}

export function useAccessCode() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAccessCode must be used within AccessCodeProvider");
  return ctx;
}
