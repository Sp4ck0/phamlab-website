import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import { activityGlow, type AiActivity } from "../lib/followAi";

const AiWorkingContext = createContext<{ working: boolean; activity: AiActivity | undefined }>({
  working: false,
  activity: undefined,
});

// Whether an AI connected to this access is working, held once for the whole app so the
// header's AI button, its bubble and the tab icon (AiFavicon) light up and stop together.
export function AiWorkingProvider({ children }: { children: ReactNode }) {
  const { code } = useAccessCode();
  const activity = useQuery(api.mcpFocus.getActivity, code ? { code } : {});
  const seen = useRef<string | undefined>(undefined);
  const [glowUntil, setGlowUntil] = useState(0);

  useEffect(() => {
    if (activity === undefined) return; // still loading
    const next = activityGlow(seen.current, activity, Date.now());
    seen.current = next.seen;
    if (next.glowUntil !== null) setGlowUntil(next.glowUntil);
  }, [activity]);

  const working = glowUntil > Date.now();
  useEffect(() => {
    if (!working) return;
    const t = setTimeout(() => setGlowUntil(0), glowUntil - Date.now());
    return () => clearTimeout(t);
  }, [working, glowUntil]);

  const value = useMemo(() => ({ working, activity }), [working, activity]);
  return <AiWorkingContext.Provider value={value}>{children}</AiWorkingContext.Provider>;
}

export function useAiWorking() {
  return useContext(AiWorkingContext);
}
