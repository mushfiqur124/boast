// The final celebration's clock: when each avatar lands, in ms from the moment the champions
// are revealed. CSS animation delays and the sound cues read from the same plan so they line up.

export interface CelebrationPlan {
  /** Landing time for each non-captain winner, in stage order (left to right). */
  winners: number[];
  captain: number;
  crown: number;
  /** Landing time for each runner-up avatar, flattened team by team. */
  losers: number[];
  /** Drumroll start before the MVP spotlight, or null when there is no MVP. */
  drumroll: number | null;
  mvp: number | null;
}

export function planCelebration(winnerCount: number, loserCount: number, hasMvp: boolean): CelebrationPlan {
  const others = Math.max(0, winnerCount - 1);
  const winners = Array.from({ length: others }, (_, i) => 450 + i * 200);
  const captain = (winners.length ? winners[winners.length - 1] : 250) + 450;
  const crown = captain + 380;
  const losersStart = crown + 900;
  const losers = Array.from({ length: loserCount }, (_, i) => losersStart + i * 90);
  const settled = losers.length ? losers[losers.length - 1] + 500 : crown + 400;
  const drumroll = hasMvp ? settled + 400 : null;
  const mvp = drumroll === null ? null : drumroll + 2000;
  return { winners, captain, crown, losers, drumroll, mvp };
}

/** Put the captain in the middle: half the team either side. Returns display order + lead index. */
export function centreCaptain<T extends { name: string }>(members: T[], captain?: string | null): { order: T[]; lead: number } {
  if (members.length === 0) return { order: [], lead: -1 };
  const idx = Math.max(0, captain ? members.findIndex(m => m.name === captain) : 0);
  const lead = members[idx];
  const rest = members.filter((_, i) => i !== idx);
  const left = rest.slice(0, Math.ceil(rest.length / 2));
  const right = rest.slice(left.length);
  return { order: [...left, lead, ...right], lead: left.length };
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
