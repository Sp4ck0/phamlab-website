// Which tab icon to show on a given blink tick while an AI is working: the one with the green
// dot, or the plain one. With reduced motion the dot stays on.
export function showDot(tick: number, reducedMotion: boolean): boolean {
  return reducedMotion || tick % 2 === 0;
}
