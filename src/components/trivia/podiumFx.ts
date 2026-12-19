import confetti from 'canvas-confetti';

/** When each place appears, in ms from the start. Phones use the same clock for their own reveal. */
export const PODIUM_TIMING = { third: 1400, second: 3000, first: 4900, done: 6200 } as const;

export const CONFETTI_COLOURS = ['#e21b3c', '#1368ce', '#ffa602', '#26890c', '#ffffff'];

export function fireConfetti(big = true) {
  const base = { colors: CONFETTI_COLOURS, disableForReducedMotion: true, zIndex: 100, ticks: 260 };
  confetti({ ...base, particleCount: big ? 160 : 70, spread: 90, startVelocity: 55, origin: { x: 0.5, y: 0.65 } });
  if (!big) return;
  window.setTimeout(() => {
    confetti({ ...base, particleCount: 80, angle: 60, spread: 70, origin: { x: 0, y: 0.75 } });
    confetti({ ...base, particleCount: 80, angle: 120, spread: 70, origin: { x: 1, y: 0.75 } });
  }, 250);
}
