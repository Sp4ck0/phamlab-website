import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import { loadFollowAiReads, newSignal, readGlowUntil, subscribeFollowAi } from "../lib/followAi";

// Whether the AI has just read this trip through the MCP (mcpFocus.getRead), while this device
// has Settings → Follow AI reads on. Like following edits, the first value is only a baseline,
// so a read from before the page opened doesn't glow.
export function useAiReading(slug: string | undefined): boolean {
  const enabled = useSyncExternalStore(subscribeFollowAi, loadFollowAiReads);
  const { code } = useAccessCode();
  const read = useQuery(api.mcpFocus.getRead, enabled ? (code ? { code } : {}) : "skip");
  const seen = useRef<string | null | undefined>(undefined);
  const [glow, setGlow] = useState<{ slug: string; from: number; until: number } | null>(null);

  useEffect(() => {
    if (!enabled) {
      seen.current = undefined;
      setGlow(null);
      return;
    }
    if (read === undefined) return; // still loading
    const next = newSignal(seen.current, read?.nonce ?? null);
    seen.current = next.seen;
    if (!next.act || !read) return;
    const now = Date.now();
    setGlow((current) => {
      const from = current && current.slug === read.slug ? current.from : now;
      return { slug: read.slug, from, until: readGlowUntil(from, now) };
    });
  }, [enabled, read]);

  useEffect(() => {
    if (!glow) return;
    const timer = window.setTimeout(() => setGlow(null), glow.until - Date.now());
    return () => window.clearTimeout(timer);
  }, [glow]);

  return enabled && glow !== null && glow.slug === slug;
}
