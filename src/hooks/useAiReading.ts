import { useEffect, useState, useSyncExternalStore } from "react";
import { useGlowEnd, useNewSignal } from "./useAiSignal";
import { useAiWorking } from "./useAiWorking";
import { loadFollowAiReads, readGlowUntil, subscribeFollowAi } from "../lib/followAi";

// Whether the AI has just read this trip through the MCP (the activity signal's `lastRead`),
// while this device has Settings → Follow AI reads on. Like following edits, the first value is
// only a baseline, so a read from before the page opened doesn't glow.
export function useAiReading(slug: string | undefined): boolean {
  const enabled = useSyncExternalStore(subscribeFollowAi, loadFollowAiReads);
  const { activity } = useAiWorking();
  const [glow, setGlow] = useState<{ slug: string; from: number; until: number } | null>(null);

  useNewSignal(
    activity === undefined ? undefined : activity?.lastRead ?? null,
    (read) => read.nonce,
    (read) => {
      const now = Date.now();
      setGlow((current) => {
        const from = current && current.slug === read.slug ? current.from : now;
        return { slug: read.slug, from, until: readGlowUntil(from, now) };
      });
    },
    enabled
  );
  useEffect(() => {
    if (!enabled) setGlow(null);
  }, [enabled]);
  useGlowEnd(glow?.until ?? 0, () => setGlow(null));

  return enabled && glow !== null && glow.slug === slug;
}
