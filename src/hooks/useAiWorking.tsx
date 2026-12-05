import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import { activityGlowUntil, activityKey, type AiActivity } from "../lib/followAi";
import { useGlowEnd, useNewSignal } from "./useAiSignal";

const AiWorkingContext = createContext<{ working: boolean; activity: AiActivity | undefined }>({
  working: false,
  activity: undefined,
});

// Whether an AI connected to this access is working, held once for the whole app so the
// header's AI button, its bubble and the tab icon (AiFavicon) light up and stop together.
export function AiWorkingProvider({ children }: { children: ReactNode }) {
  const { code } = useAccessCode();
  const activity = useQuery(api.mcpFocus.getActivity, code ? { code } : {});
  const [glowUntil, setGlowUntil] = useState(0);
  // Like the other signals, a call from before the page loaded doesn't glow.
  useNewSignal(activity, activityKey, (a) => setGlowUntil(activityGlowUntil(a, Date.now())));
  useGlowEnd(glowUntil, () => setGlowUntil(0));
  const working = glowUntil > Date.now();

  const value = useMemo(() => ({ working, activity }), [working, activity]);
  return <AiWorkingContext.Provider value={value}>{children}</AiWorkingContext.Provider>;
}

export function useAiWorking() {
  return useContext(AiWorkingContext);
}
