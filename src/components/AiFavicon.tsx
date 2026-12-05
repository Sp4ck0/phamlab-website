import { useEffect } from "react";
import { useAiWorking } from "../hooks/useAiWorking";
import { showDot } from "../lib/aiFavicon";

const SIZE = 32;
const BLINK_MS = 600;

// While an AI is working, the browser tab's icon gets a green dot that blinks, in step with the
// header's AI button, so it can be noticed from another tab.
export function AiFavicon() {
  const { working } = useAiWorking();

  useEffect(() => {
    if (!working) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    const plain = link.href;
    let ticker: Worker | undefined;
    let stopped = false;

    const icon = new Image();
    icon.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIZE;
      const g = canvas.getContext("2d");
      if (stopped || !g) return;
      g.drawImage(icon, 0, 0, SIZE, SIZE);
      // The dot has a white ring so it stands out on the blue icon.
      g.beginPath();
      g.arc(SIZE - 9, SIZE - 9, 8, 0, 2 * Math.PI);
      g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent-3").trim();
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = "#fff";
      g.stroke();
      const dotted = canvas.toDataURL("image/png");

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      link.href = dotted;
      if (reduced) return;
      // Ticks come from a worker: a tab hidden for a few minutes runs its own repeating timers
      // only about once a minute, which would freeze the blink.
      const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${BLINK_MS})`], { type: "text/javascript" }));
      ticker = new Worker(url);
      URL.revokeObjectURL(url);
      let tick = 0;
      ticker.onmessage = () => {
        link.href = showDot(++tick, reduced) ? dotted : plain;
      };
    };
    icon.src = plain;

    return () => {
      stopped = true;
      ticker?.terminate();
      link.href = plain;
    };
  }, [working]);

  return null;
}
