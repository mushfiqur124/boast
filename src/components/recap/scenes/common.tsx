// Layout and intro helpers shared by the 1v1 scenes.
import { EASE } from '../director';
import { WORLD, idle, react, seeded, walkIn, type ActorSpec, type PlayCtx, type PropSpec } from '../sceneKit';
import type { RecapActor, RecapScript } from '../types';

export const FLOOR = 560;
export const LEAD_H = 300;
export const CROWD_H = 220;
export const HERO_X = 250;
export const VICTIM_X = WORLD.w - HERO_X;

export interface DuelOpts {
  heroX?: number;
  victimX?: number;
  floor?: number;
  h?: number;
  heroProps?: PropSpec[];
  victimProps?: PropSpec[];
  /** Crowd floor (they stand further back, so higher up). */
  crowdFloor?: number;
  crowdH?: number;
  /** Max teammates per side. */
  crowdMax?: number;
  tag?: boolean;
}

/** Hero on the left facing right, victim on the right facing left, teammates behind each. */
export function duelLayout(script: RecapScript, o: DuelOpts = {}): ActorSpec[] {
  const floor = o.floor ?? FLOOR;
  const h = o.h ?? LEAD_H;
  const out: ActorSpec[] = [
    { key: 'hero', actor: script.heroes[0], x: o.heroX ?? HERO_X, floor, h, facing: 'right', z: 5, props: o.heroProps, tag: o.tag },
    { key: 'victim', actor: script.victims[0], x: o.victimX ?? VICTIM_X, floor, h, facing: 'left', z: 5, props: o.victimProps, tag: o.tag },
  ];
  const max = o.crowdMax ?? 3;
  const cf = o.crowdFloor ?? floor - 40;
  const ch = o.crowdH ?? CROWD_H;
  const side = (list: RecapActor[], prefix: 'h' | 'v') => {
    const crowd = list.slice(1, 1 + max);
    crowd.forEach((actor, i) => {
      // Two in front, a third peeking between them from further back. Phones only show the
      // middle WORLD.safeW (x 80-640), so crowd heads stay inside that and tuck behind the lead.
      // Centres chosen so a 220-tall teammate's whole body (incl. elbows) clears x 80.
      const x = [140, 200, 170][i] ?? 170;
      out.push({
        key: `${prefix}${i + 1}`,
        actor,
        x: prefix === 'h' ? x : WORLD.w - x,
        floor: cf - [0, 8, 46][i],
        h: ch * (i === 2 ? 0.9 : 1),
        facing: prefix === 'h' ? 'right' : 'left',
        z: i === 2 ? 0 : 2 - i,
      });
    });
  };
  side(script.heroes, 'h');
  side(script.victims, 'v');
  return out;
}

export const crowdKeys = (c: PlayCtx, side: 'h' | 'v') => c.keys(side).filter(k => /^[hv]\d+$/.test(k));

/**
 * Leads arrive, crowds sway. Ends at `t` (default 1300) in scene time; the clock runs a little
 * fast through it so the set-up never drags. How they arrive varies per play: a walk-in, a
 * sprint that skids to a stop, or a drop from the sky with a squash landing.
 */
export function duelIntro(c: PlayCtx, t = 1300, from = 280) {
  c.slowmo(0, t, 1.45);
  const kind = c.variant(3, 'intro');
  for (const [k, delay] of [['hero', 0], ['victim', 80]] as const) {
    if (kind === 0) {
      walkIn(c, k, from, delay, t - delay);
    } else if (kind === 1) {
      // Sprint in, skid with a lean back, settle.
      const run = Math.round((t - delay) * 0.55);
      c.move(k, { x: -from - 120 }, 0, 1, EASE.linear);
      c.move(k, { x: 0 }, delay, run, EASE.out);
      c.rot(k, { 'leg-l-upper': -30, 'leg-r-upper': 34, 'arm-l-upper': 40, 'arm-r-upper': -46 }, delay, 120, EASE.out);
      c.rot(k, { torso: -14, 'leg-l-upper': 18, 'leg-r-upper': -10, 'arm-l-upper': 60, 'arm-r-upper': 40 }, delay + run - 140, 140, EASE.out);
      c.pose(k, 'stand', delay + run + 60, 260, EASE.back, { torso: 0, 'leg-l-upper': 0, 'leg-r-upper': 0 });
    } else {
      // Drop in from above the frame and land with a squash.
      const land = delay + Math.round((t - delay) * 0.5);
      c.move(k, { y: -720 }, 0, 1, EASE.linear);
      c.move(k, { y: 0 }, delay + 120, land - delay - 120, EASE.in);
      c.hop(k, [{ sy: 0.78, sx: 1.12 }, { sy: 1.06, sx: 0.96 }, { sy: 1, sx: 1 }], land, 320, { easing: EASE.out });
      c.pose(k, 'cheer', delay + 120, 200, EASE.out);
      c.pose(k, 'stand', land + 40, 260, EASE.back);
      if (k === 'victim') c.shake(land, 8, 220);
    }
  }
  [...crowdKeys(c, 'h'), ...crowdKeys(c, 'v')].forEach((k, i) => idle(c, k, 0, t + 4000, i));
}

/** Crowd reactions for a whole side. */
export function crowdReact(c: PlayCtx, side: 'h' | 'v', kind: Parameters<typeof react>[2], at: number, dur?: number) {
  crowdKeys(c, side).forEach((k, i) => react(c, k, kind, at + i * 90, dur));
}

/** Fighter's stance with a bounce, from `at` for `dur`. */
export function squareUp(c: PlayCtx, key: string, at: number, dur: number) {
  c.pose(key, 'fight', at, 260, EASE.back);
  c.expr(key, 'angry', at);
  const n = Math.max(1, Math.round(dur / 440));
  c.hop(key, [{ y: 7 }, { y: 0 }], at + 260, 440, { iterations: n, easing: EASE.inOut });
}

/** Seeded pick. */
export const pick = <T,>(seed: number, list: readonly T[]) => list[seed % list.length];

/** Seeded pick with its own salt, so several picks in one scene vary independently. */
export const pickV = <T,>(script: RecapScript, salt: string, list: readonly T[]) => list[seeded(script.seed, salt) % list.length];
