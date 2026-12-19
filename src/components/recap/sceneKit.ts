// Shared types and the play context scenes use to choreograph actors, props and overlays.
import { sfx, sfxForWord } from '@/lib/sound';
import type { FC, ReactNode } from 'react';
import { fireConfetti } from '@/components/trivia/podiumFx';
import type { AvatarRigHandle } from '@/components/avatar/AvatarRig';
import { POSE_ROTATIONS, type Expression, type PartName, type Pose } from '@/components/avatar/rigSpec';
import { Director, EASE, type Xf } from './director';
import type { RecapActor, RecapScript, SceneId } from './types';

/** World (stage) size in px. Scenes lay out in this space; it is scaled to fit the screen. */
export const WORLD = { w: 720, h: 640, /** Width that must stay visible on narrow screens. */ safeW: 560 } as const;

/** A world-space box (px) that must stay on screen; the stage centres it and scales it to fit. */
export interface FocusBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Default framing: the phone-safe middle of the world, from above the heads down to the feet. */
export const DEFAULT_FOCUS: FocusBox = { x0: (WORLD.w - WORLD.safeW) / 2, x1: (WORLD.w + WORLD.safeW) / 2, y0: 130, y1: 600 };

export interface PropSpec {
  /** Rig part to attach to (rendered inside it, in rig units). */
  part: PartName;
  node: ReactNode;
}

export interface ActorSpec {
  /** Unique key within the scene, e.g. "hero", "victim", "h1". */
  key: string;
  actor: RecapActor;
  /** World x of the feet centre. */
  x: number;
  /** World y of the feet (floor). */
  floor: number;
  /** Height in world px. */
  h: number;
  facing: 'left' | 'right';
  z?: number;
  expression?: Expression;
  pose?: Pose;
  props?: PropSpec[];
  /** Start invisible (opacity 0); a scene shows it with c.move(key, { o: 1 }). */
  hidden?: boolean;
  /** Draw a name tag under the feet. */
  tag?: boolean;
  /** Put the name tag above the head instead (when the feet are hidden behind others). */
  tagAbove?: boolean;
}

export interface ImpactSpec {
  id: string;
  text: string;
  /** Fill of the text. */
  color: string;
  /** Burst colour behind the text, or null for none. */
  burst?: string | null;
  /** x in % of the screen width. */
  x: number;
  /**
   * Height as a % of a 1280x800 host screen (legacy); mapped onto the set, so the word stays
   * by the same part of the scene on any screen. Prefer `wy`.
   */
  y: number;
  /**
   * Optional vertical anchor in world px (0-640) instead of `y`: the word then stays on the
   * same spot of the set at any screen shape, so it can sit in a gap between the set dressing
   * (signs, question boards) and the actors' heads.
   */
  wy?: number;
  /** Font size as a fraction of min(screen width, height), e.g. 0.16. */
  size: number;
  rot?: number;
}

export interface SceneBackdrop {
  /** Wall / sky colour behind everything (also the screen fill). */
  wall: string;
  /** Floor colour below the floor line. */
  floor: string;
  /** World y where the floor starts. */
  floorY: number;
}

export interface SceneDef {
  id: SceneId;
  /** Big title stamped in the intro, e.g. "BAR BRAWL". */
  title: (script: RecapScript) => string;
  /** Where the title stamp sits (default x 50, y 38%). */
  titleAt?: { x?: number; y?: number; wy?: number; size?: number };
  backdrop: SceneBackdrop;
  /**
   * The part of the world the action happens in (default DEFAULT_FOCUS). It is scaled to fit
   * the screen and centred in it, so phones and wide host screens both see the whole action.
   * May depend on the script (e.g. field size).
   */
  focus?: FocusBox | ((script: RecapScript) => FocusBox);
  layout: (script: RecapScript) => ActorSpec[];
  /** World-space SVG behind the actors (viewBox 0 0 720 640, overflow visible). */
  Back?: FC<{ script: RecapScript }>;
  /** World-space SVG in front of the actors. */
  Front?: FC<{ script: RecapScript }>;
  impacts: (script: RecapScript) => ImpactSpec[];
  play: (c: PlayCtx) => void;
}

// ---------------------------------------------------------------------------
// Play context
// ---------------------------------------------------------------------------

export interface ActorHandle {
  spec: ActorSpec;
  el: HTMLDivElement;
  /** Inner layer for bounces and squash, independent of the actor's moves. */
  inner: HTMLDivElement;
  rig: AvatarRigHandle;
}

const POSE_PARTS = [...new Set(Object.values(POSE_ROTATIONS).flatMap(p => Object.keys(p)))] as PartName[];

export interface PlayCtx {
  d: Director;
  script: RecapScript;
  specs: ActorSpec[];
  has: (key: string) => boolean;
  /** Keys of actors whose key starts with a prefix, e.g. keys('h') -> hero side. */
  keys: (prefix: string) => string[];
  root: (key: string) => HTMLDivElement | null;
  part: (key: string, name: PartName) => SVGGElement | null;
  /** First element with data-prop=name inside the stage. */
  prop: (name: string) => Element | null;
  /** All elements whose data-prop starts with `prefix`. */
  props: (prefix: string) => Element[];
  /** 1 for actors facing right, -1 for facing left. */
  dir: (key: string) => 1 | -1;
  /** Move an actor (world px). x and r are in the actor's facing direction: +x is forward. */
  move: (key: string, to: Partial<Xf>, at: number, dur: number, ease?: string) => void;
  moveKeys: (key: string, frames: Partial<Xf>[], at: number, dur: number, opts?: { easing?: string; offsets?: number[]; iterations?: number }) => void;
  /** Bounce / squash layer under the actor's moves (y and scale; x and r follow facing). */
  hop: (key: string, frames: Partial<Xf>[], at: number, dur: number, opts?: { easing?: string; offsets?: number[]; iterations?: number }) => void;
  /** Tween one rig part. */
  tw: (key: string, part: PartName, to: Partial<Xf>, at: number, dur: number, ease?: string) => void;
  twKeys: (key: string, part: PartName, frames: Partial<Xf>[], at: number, dur: number, opts?: { easing?: string; offsets?: number[]; iterations?: number }) => void;
  /** Rotate several parts at once (degrees). */
  rot: (key: string, parts: Partial<Record<PartName, number>>, at: number, dur: number, ease?: string) => void;
  /** Tween into a named pose, plus optional extra rotations. */
  pose: (key: string, pose: Pose, at: number, dur: number, ease?: string, extra?: Partial<Record<PartName, number>>) => void;
  expr: (key: string, e: Expression, at: number) => void;
  /** Pop an impact word in and out. Queued; SceneStage schedules them via flushImpacts(). */
  impact: (id: string, at: number, hold?: number) => void;
  /** Schedule every queued impact, shortening a word that would overlap a later one. */
  flushImpacts: () => void;
  shake: (at: number, mag?: number, dur?: number) => void;
  flash: (at: number, color?: string) => void;
  /** Camera move: scale and offset (world px, positive x pans right). */
  cam: (at: number, dur: number, to: { s?: number; x?: number; y?: number }, ease?: string) => void;
  confetti: (at: number, big?: boolean) => void;
  slowmo: (from: number, to: number, rate: number) => void;
  /** Show / hide an element (opacity). */
  show: (el: Element | null, at: number, dur?: number) => void;
  hide: (el: Element | null, at: number, dur?: number) => void;
  /**
   * The scene's last beat: the stage ends here (plus a short hold) even if idle loops, sweat
   * drips or crowd bounces were scheduled past it, so there is no dead air before the card.
   */
  wrap: (at: number) => void;
  /** Scene time set by wrap(), if any. */
  wrapAt: () => number | null;
  /**
   * A seeded choice for this play (0..n-1). `salt` keeps different choices in one scene
   * independent, e.g. variant(3, 'cam') and variant(4, 'end').
   */
  variant: (n: number, salt: string) => number;
}

export interface StageRefs {
  stage: HTMLElement;
  cam: HTMLElement;
  shake: HTMLElement;
  flash: HTMLElement;
  actors: Map<string, ActorHandle>;
  setExpression: (key: string, e: Expression) => void;
  /** On-screen box of an impact word (px), when known. */
  impactBox?: (id: string) => { x0: number; x1: number; y0: number; y1: number } | null;
}

export function createPlayCtx(d: Director, script: RecapScript, specs: ActorSpec[], refs: StageRefs): PlayCtx {
  const resolved = new Set<Element>();
  const prep = (el: Element | null) => {
    if (el && !resolved.has(el)) {
      resolved.add(el);
      if (el.hasAttribute('data-hidden')) d.init(el, { o: 0 });
    }
    return el;
  };
  const dirOf = (key: string): 1 | -1 => (refs.actors.get(key)?.spec.facing === 'left' ? -1 : 1);
  const root = (key: string) => {
    const a = refs.actors.get(key);
    if (!a) return null;
    if (!resolved.has(a.el)) {
      resolved.add(a.el);
      if (a.spec.hidden) d.init(a.el, { o: 0 });
    }
    return a.el;
  };
  const part = (key: string, name: PartName) => {
    const a = refs.actors.get(key);
    const el = a?.rig.getPart(name) ?? null;
    if (el && a && !resolved.has(el)) {
      resolved.add(el);
      d.init(el, { r: POSE_ROTATIONS[a.spec.pose ?? 'stand'][name] ?? 0 });
    }
    return el;
  };
  const local = (key: string, xf: Partial<Xf>): Partial<Xf> => {
    const k = dirOf(key);
    const out = { ...xf };
    if (out.x !== undefined) out.x *= k;
    if (out.r !== undefined) out.r *= k;
    return out;
  };
  const rot: PlayCtx['rot'] = (key, parts, at, dur, ease) => {
    for (const [name, r] of Object.entries(parts) as [PartName, number][]) d.to(part(key, name), { r }, at, dur, ease);
  };
  let wrapAt: number | null = null;
  const impactSeen = new Set<string>();
  const queued: { id: string; at: number; hold: number }[] = [];
  const popImpact = (id: string, at: number, hold: number) => {
    const el = refs.stage.querySelector(`[data-impact="${id}"]`);
    if (!el) return;
    if (!impactSeen.has(id)) {
      impactSeen.add(id);
      d.init(el, { o: 0, sx: 0.2, sy: 0.2 });
    }
    // Each word lands with its own sound (an effect cue: skipped when jumping to the end).
    d.cue(at, () => sfxForWord(el.textContent), true);
    d.keys(el, [{ o: 1, sx: 1.25, sy: 1.25 }, { sx: 0.95, sy: 0.95 }, { sx: 1, sy: 1 }], at, 260, { easing: EASE.out, offsets: [0.45, 0.75] });
    d.keys(el, [{ sx: 1.06, sy: 1.06 }, { sx: 1, sy: 1 }], at + 260, Math.max(1, hold - 260), { easing: EASE.inOut });
    d.to(el, { o: 0, sx: 1.4, sy: 1.4 }, at + hold, 180, EASE.in);
  };
  const overlaps = (a: string, b: string) => {
    const ra = refs.impactBox?.(a);
    const rb = refs.impactBox?.(b);
    // Unknown boxes: assume they collide (safer to cut a word short than to stack two).
    if (!ra || !rb) return true;
    return ra.x0 < rb.x1 && rb.x0 < ra.x1 && ra.y0 < rb.y1 && rb.y0 < ra.y1;
  };

  return {
    d,
    script,
    specs,
    has: key => refs.actors.has(key),
    keys: prefix => specs.filter(s => s.key.startsWith(prefix)).map(s => s.key),
    root,
    part,
    prop: name => prep(refs.stage.querySelector(`[data-prop="${name}"]`)),
    props: prefix => [...refs.stage.querySelectorAll(`[data-prop^="${prefix}"]`)].map(el => prep(el) as Element),
    dir: dirOf,
    move: (key, to, at, dur, ease) => d.to(root(key), local(key, to), at, dur, ease),
    moveKeys: (key, frames, at, dur, opts) => d.keys(root(key), frames.map(f => local(key, f)), at, dur, opts),
    hop: (key, frames, at, dur, opts) => d.keys(refs.actors.get(key)?.inner, frames.map(f => local(key, f)), at, dur, opts),
    tw: (key, name, to, at, dur, ease) => d.to(part(key, name), to, at, dur, ease),
    twKeys: (key, name, frames, at, dur, opts) => d.keys(part(key, name), frames, at, dur, opts),
    rot,
    pose: (key, pose, at, dur, ease, extra) => {
      const target: Partial<Record<PartName, number>> = {};
      for (const p of POSE_PARTS) target[p] = POSE_ROTATIONS[pose][p] ?? 0;
      rot(key, { ...target, ...extra }, at, dur, ease);
    },
    expr: (key, e, at) => d.cue(at, () => refs.setExpression(key, e)),
    impact: (id, at, hold = 650) => {
      queued.push({ id, at, hold });
    },
    flushImpacts: () => {
      const list = [...queued].sort((a, b) => a.at - b.at);
      queued.length = 0;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (b.at >= a.at + a.hold + 180) break;
          if (b.id === a.id || !overlaps(a.id, b.id)) continue;
          // Fully gone (the exit takes 180 ms) just before the next word lands.
          a.hold = Math.max(200, b.at - a.at - 200);
          // Started together: hold the later word back until this one is gone.
          if (b.at - a.at < 400) b.at = a.at + a.hold + 200;
          break;
        }
      }
      for (const q of list.sort((a, b) => a.at - b.at)) popImpact(q.id, q.at, q.hold);
    },
    shake: (at, mag = 14, dur = 380) => {
      const n = Math.max(4, Math.round(dur / 45));
      const frames: Partial<Xf>[] = [];
      for (let i = 0; i < n; i++) {
        const k = (1 - i / n) * mag;
        frames.push({ x: (i % 2 ? -1 : 1) * k, y: ((i * 7) % 3 - 1) * k * 0.6, r: (i % 2 ? 1 : -1) * k * 0.05 });
      }
      frames.push({ x: 0, y: 0, r: 0 });
      d.keys(refs.shake, frames, at, dur, { easing: EASE.linear });
      if (mag >= 10) d.cue(at, () => sfx('thud'), true);
    },
    flash: (at, color = '#ffffff') => {
      d.prop(refs.flash, [{ opacity: 0, backgroundColor: color }, { opacity: 0.85, backgroundColor: color, offset: 0.2 }, { opacity: 0, backgroundColor: color }], at, 100, EASE.linear);
    },
    cam: (at, dur, to, ease = EASE.inOut) => {
      d.to(refs.cam, { sx: to.s ?? 1, sy: to.s ?? 1, x: -(to.x ?? 0) * (to.s ?? 1), y: -(to.y ?? 0) * (to.s ?? 1) }, at, dur, ease);
    },
    confetti: (at, big = true) => d.cue(at, () => { fireConfetti(big); sfx('cheer'); }, true),
    slowmo: (from, to, rate) => d.slowmo(from, to, rate),
    show: (el, at, dur = 120) => d.to(prep(el), { o: 1 }, at, dur, EASE.out),
    hide: (el, at, dur = 120) => d.to(prep(el), { o: 0 }, at, dur, EASE.out),
    wrap: at => {
      wrapAt = Math.max(wrapAt ?? 0, at);
    },
    wrapAt: () => wrapAt,
    variant: (n, salt) => seeded(script.seed, salt) % Math.max(1, n),
  };
}

/** Stable small hash of a seed and a salt (so each choice in a scene varies on its own). */
export function seeded(seed: number, salt: string) {
  let h = (seed * 2654435761) >>> 0;
  for (let i = 0; i < salt.length; i++) h = Math.imul(h ^ salt.charCodeAt(i), 16777619) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

// ---------------------------------------------------------------------------
// Choreography helpers shared by scenes
// ---------------------------------------------------------------------------

/** Walk in from `fromX` world px behind the mark (in facing direction) over [at, at+dur]. */
export function walkIn(c: PlayCtx, key: string, fromX: number, at: number, dur: number) {
  c.move(key, { x: -fromX }, 0, 1, EASE.linear);
  c.move(key, { x: 0 }, at, dur, EASE.out);
  const steps = Math.max(2, Math.round(dur / 260));
  const period = dur / steps;
  c.twKeys(key, 'leg-l-upper', [{ r: 24 }, { r: -24 }, { r: 0 }], at, period, { iterations: steps });
  c.twKeys(key, 'leg-r-upper', [{ r: -24 }, { r: 24 }, { r: 0 }], at, period, { iterations: steps });
  c.twKeys(key, 'arm-l-upper', [{ r: -16 }, { r: 26 }, { r: 7 }], at, period, { iterations: steps });
  c.twKeys(key, 'arm-r-upper', [{ r: 18 }, { r: -26 }, { r: -7 }], at, period, { iterations: steps });
}

/** Bouncy fighter's bob on the root, from `at` for `dur`. */
export function bob(c: PlayCtx, key: string, at: number, dur: number, amp = 6, period = 420) {
  const n = Math.max(1, Math.round(dur / period));
  c.hop(key, [{ y: amp }, { y: 0 }], at, period, { iterations: n, easing: EASE.inOut });
}

/** Run cycle (legs + arms) for `dur`. Leaves the figure mid-stride. */
export function runCycle(c: PlayCtx, key: string, at: number, dur: number, period = 300, amp = 1) {
  const n = Math.max(1, Math.round(dur / period));
  const A = { 'leg-l-upper': -42 * amp, 'leg-l-lower': 18, 'leg-r-upper': 40 * amp, 'leg-r-lower': 85 * amp, 'arm-l-upper': 44 * amp, 'arm-r-upper': -48 * amp };
  const B = { 'leg-l-upper': 40 * amp, 'leg-l-lower': 85 * amp, 'leg-r-upper': -42 * amp, 'leg-r-lower': 18, 'arm-l-upper': -48 * amp, 'arm-r-upper': 44 * amp };
  c.rot(key, { ...A, 'arm-l-lower': -85, 'arm-r-lower': -85, torso: 9 }, at, 120, EASE.out);
  const t0 = at + 120;
  for (const p of Object.keys(A) as (keyof typeof A)[]) {
    c.twKeys(key, p, [{ r: B[p] }, { r: A[p] }], t0, period, { iterations: n, easing: EASE.inOut });
  }
  c.hop(key, [{ y: -12 }, { y: 0 }], t0, period / 2, { iterations: n * 2, easing: EASE.inOut });
}

/** Crowd reaction for a side: 'cheer' jumps with arms up, 'shock' recoils, 'slump' deflates. */
export function react(c: PlayCtx, key: string, kind: 'cheer' | 'shock' | 'slump' | 'laugh', at: number, dur = 1400) {
  if (!c.has(key)) return;
  if (kind === 'cheer') {
    c.pose(key, 'cheer', at, 220, EASE.back);
    c.expr(key, 'happy', at);
    const n = Math.max(1, Math.round(dur / 380));
    c.hop(key, [{ y: -22 }, { y: 0 }], at, 380, { iterations: n, easing: EASE.inOut });
  } else if (kind === 'shock') {
    c.expr(key, 'shocked', at);
    c.pose(key, 'shrug', at, 180, EASE.back, { head: -10 });
    c.move(key, { x: -10 }, at, 160, EASE.out);
  } else if (kind === 'laugh') {
    c.expr(key, 'happy', at);
    c.pose(key, 'point', at, 200, EASE.back);
    const n = Math.max(1, Math.round(dur / 260));
    c.twKeys(key, 'torso', [{ r: -6 }, { r: 4 }], at, 260, { iterations: n });
  } else {
    c.expr(key, 'sad', at);
    c.pose(key, 'slump', at, 500, EASE.inOut);
  }
}

/**
 * The winner's closing celebration, picked per play so the same scene ends differently:
 * flex and bounce, point and laugh, both fists up with a jump, a smug shrug, or brushing the
 * shoulders off. Starts at `at`, lasts about 1.2 s. Expects the actor standing upright.
 */
export function celebrate(c: PlayCtx, key: string, at: number, pickIndex?: number) {
  if (!c.has(key)) return;
  const kind = pickIndex ?? c.variant(5, `celebrate:${key}`);
  if (kind === 0) {
    c.pose(key, 'flex', at, 300, EASE.back);
    c.expr(key, 'happy', at);
    c.hop(key, [{ y: -16, sy: 1.04 }, { y: 0, sy: 1 }], at, 300, { iterations: 3, easing: EASE.inOut });
    c.expr(key, 'smug', at + 900);
  } else if (kind === 1) {
    c.pose(key, 'point', at, 240, EASE.back);
    c.expr(key, 'happy', at);
    c.twKeys(key, 'torso', [{ r: -7 }, { r: 3 }], at, 240, { iterations: 4 });
    c.twKeys(key, 'head', [{ r: -10 }, { r: 0 }], at, 240, { iterations: 4 });
  } else if (kind === 2) {
    c.pose(key, 'cheer', at, 220, EASE.back);
    c.expr(key, 'happy', at);
    c.hop(key, [{ y: -34 }, { y: 0 }], at + 80, 380, { iterations: 3, easing: EASE.inOut });
  } else if (kind === 3) {
    c.pose(key, 'shrug', at, 260, EASE.back);
    c.expr(key, 'smug', at);
    c.twKeys(key, 'head', [{ r: 12 }, { r: 6 }], at + 260, 400, { iterations: 2 });
  } else {
    // Brush off each shoulder, chin up.
    c.expr(key, 'smug', at);
    c.rot(key, { 'arm-r-upper': -150, 'arm-r-lower': -120, head: -10 }, at, 200, EASE.out);
    c.twKeys(key, 'arm-r-lower', [{ r: -150 }, { r: -105 }], at + 200, 160, { iterations: 3 });
    c.rot(key, { 'arm-r-upper': -5, 'arm-r-lower': 8, 'arm-l-upper': 150, 'arm-l-lower': 120 }, at + 700, 200, EASE.out);
    c.twKeys(key, 'arm-l-lower', [{ r: 150 }, { r: 105 }], at + 900, 160, { iterations: 2 });
    c.pose(key, 'hips', at + 1250, 220, EASE.back);
  }
}

/** Idle sway so nobody stands like a mannequin. */
export function idle(c: PlayCtx, key: string, at: number, dur: number, seed = 0) {
  if (!c.has(key)) return;
  const period = 900 + (seed % 3) * 170;
  const n = Math.max(1, Math.round(dur / period));
  c.twKeys(key, 'head', [{ r: 3 + (seed % 2) * 2 }, { r: -2 }], at, period, { iterations: n });
  c.twKeys(key, 'torso', [{ r: 1.5 }, { r: -1 }], at, period, { iterations: n });
}

/** Crowd positions: up to `max` teammates spread behind a lead, in world px. */
export function crowdSlots(side: 'left' | 'right', count: number, opts: { inner: number; outer: number; floor: number }) {
  const out: { x: number; floor: number }[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = opts.inner + (opts.outer - opts.inner) * t;
    out.push({ x: side === 'left' ? x : WORLD.w - x, floor: opts.floor - (i % 2) * 14 });
  }
  return out;
}
