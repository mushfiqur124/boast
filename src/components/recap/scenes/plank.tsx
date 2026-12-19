// Plank-off (endurance events: plank, wall sit, dead hang, holds): the whole field drops into a
// plank, shakes and sweats as the gym clock ticks, and collapses one by one from last place up.
// Last place faceplants first; the winner holds on alone, then pops up and flexes over the pile.
import { Drop, INK, P } from '../art';
import { EASE } from '../director';
import { WORLD, celebrate, type ActorSpec, type SceneDef } from '../sceneKit';
import type { RecapScript } from '../types';
import { pick } from './common';

/** Plank lean (deg, clockwise = head toward the facing side). */
const LEAN = 64;

/** Body height: big enough to read on a phone; a full field of five gets a little smaller. */
const heightFor = (n: number) => (n <= 3 ? 270 : 236);

/**
 * Spots by finishing place: rows on the mat, the winner in the front row (they stand up and
 * flex at the end), later places further back. Rows alternate a little left and right so every
 * head stays clear of the row in front. The pack is centred under the clock.
 */
function slots(n: number) {
  const h = heightFor(n);
  const front = 616;
  const step = n > 1 ? Math.min(64, 190 / (n - 1)) : 0;
  const feet = 360 - 0.42 * h - 20;
  return Array.from({ length: n }, (_, place) => ({ x: feet + (place % 2 ? 44 : 0), floor: front - place * step, z: 10 - place, h }));
}

/** Mat and framing hug the pack. */
function packBox(n: number) {
  const pos = slots(n);
  const h = pos[0].h;
  const x0 = Math.min(...pos.map(p => p.x)) - 0.12 * h;
  const x1 = Math.max(...pos.map(p => p.x)) + 0.92 * h;
  const yBack = Math.min(...pos.map(p => p.floor));
  return { x0, x1, yBack, h };
}

const fieldSize = (script: RecapScript) => Math.min(5, script.field.length >= 2 ? script.field.length : 2);

/** Clock frames shown over the hold. */
const FRAMES = 6;
const DEFAULT_CLOCK = ['0:30', '1:00', '1:30', '2:00', '2:30', '3:00'];

const mss = (sec: number) => {
  const r = Math.round(sec);
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
};

/**
 * The clock stops at the winner's real hold when the activity records a time (score format,
 * value in seconds or minutes). Placement events have no time, so they get a generic count.
 */
function plankClock(script: RecapScript): string[] {
  if (script.format === 'placement') return DEFAULT_CLOCK;
  const m = /^\s*(\d+(?:\.\d+)?)\s*([a-z]*)/i.exec(script.lines[0]?.value ?? '');
  if (!m) return DEFAULT_CLOCK;
  const unit = m[2].toLowerCase();
  if (unit && !/^(s|sec|secs|seconds?|m|min|mins|minutes?)$/.test(unit)) return DEFAULT_CLOCK;
  const total = Number(m[1]) * (/^m/.test(unit) ? 60 : 1);
  if (!Number.isFinite(total) || total < 6 || total > 6 * 3600) return DEFAULT_CLOCK;
  return Array.from({ length: FRAMES }, (_, i) => mss((total * (i + 1)) / FRAMES));
}

function PlankMat({ n }: { n: number }) {
  const b = packBox(n);
  const y0 = Math.max(452, b.yBack - 34);
  return <rect x={b.x0 - 24} y={y0} width={b.x1 - b.x0 + 48} height={632 - y0} rx={10} fill="#2b8a6e" stroke={INK} strokeWidth={3} />;
}

export const plank: SceneDef = {
  id: 'plank',
  title: () => 'The Plank-Off',
  titleAt: { wy: 292 },
  backdrop: { wall: '#3d4f7a', floor: '#9c6a3c', floorY: 440 },
  // The clock above, the pack below: bodies lie flat, so the frame is wide and short.
  focus: script => {
    const b = packBox(fieldSize(script));
    const cx = (b.x0 + b.x1) / 2;
    const half = Math.max((b.x1 - b.x0) / 2, 200) + 16;
    return { x0: cx - half, x1: cx + half, y0: 114, y1: 640 };
  },
  layout: script => {
    const field = (script.field.length >= 2 ? script.field : [script.heroes[0], script.victims[0]]).slice(0, 5);
    const pos = slots(field.length);
    return field.map((actor, i): ActorSpec => ({
      key: i === 0 ? 'hero' : i === field.length - 1 ? 'victim' : `f${i}`,
      actor,
      x: pos[i].x,
      floor: pos[i].floor,
      h: pos[i].h,
      facing: 'right',
      z: pos[i].z,
      // No name tags: they would tilt with the bodies. The plates up top name winner and loser.
      props: [
        {
          part: 'fx',
          node: (
            <P name={`sweat${i}`} hidden>
              <Drop x={60} y={70} />
              <Drop x={146} y={62} s={0.8} />
            </P>
          ),
        },
      ],
    }));
  },
  Back: ({ script }) => (
    <g>
      {/* gym wall: rubber mats, a mirror strip and the big clock (kept clear of SFX text) */}
      <rect x={-2000} y={-2000} width={4720} height={2440} fill="#3d4f7a" />
      {Array.from({ length: 40 }, (_, i) => (
        <rect key={i} x={-1000 + i * 70} y={300} width={70} height={140} fill={i % 2 ? '#34446b' : '#2f3e63'} stroke="#26324f" strokeWidth={3} />
      ))}
      <rect x={-2000} y={292} width={4720} height={10} fill="#e21b3c" stroke={INK} strokeWidth={3} />
      <g transform={`translate(${WORLD.w / 2} 176)`}>
        <rect x={-120} y={-56} width={240} height={112} rx={16} fill="#111522" stroke={INK} strokeWidth={4} />
        <text x={0} y={-30} textAnchor="middle" fontSize={16} fontWeight={900} letterSpacing={4} fontFamily="Montserrat, system-ui, sans-serif" fill="#ffd23f">
          HOLD IT
        </text>
        {plankClock(script).map((t, i) => (
          <P key={i} name={`clock${i}`} hidden={i > 0}>
            <text x={0} y={34} textAnchor="middle" fontSize={54} fontWeight={900} fontFamily="'Courier New', monospace" fill="#ff4f4f">
              {t}
            </text>
          </P>
        ))}
      </g>
      {/* floor: gym boards with a mat */}
      <rect x={-2000} y={440} width={4720} height={1200} fill="#9c6a3c" />
      <path d="M-2000 440L2720 440" stroke={INK} strokeWidth={4} />
      {[470, 510, 560, 620].map(y => (
        <path key={y} d={`M-2000 ${y}L2720 ${y}`} stroke="#86592f" strokeWidth={3} />
      ))}
      <PlankMat n={fieldSize(script)} />
    </g>
  ),
  impacts: script => [
    { id: 'go', text: 'PLANK!', color: '#ffd23f', burst: '#e21b3c', x: 50, y: 44, wy: 292, size: 0.12, rot: -6 },
    { id: 'thud', text: 'FACEPLANT', color: '#ffffff', burst: '#8a4f22', x: 50, y: 44, wy: 300, size: 0.09, rot: 7 },
    { id: 'shake', text: 'SHAKING', color: '#ffffff', burst: null, x: 72, y: 40, wy: 296, size: 0.07, rot: -4 },
    { id: 'win', text: 'STILL UP', color: '#ffd23f', burst: '#26890c', x: 50, y: 44, wy: 292, size: 0.1, rot: -5 },
    { id: 'taunt', text: pick(script.seed, ['WEAK CORE', 'TOO EASY', 'GET UP']), color: '#ffffff', burst: '#e21b3c', x: 70, y: 30, wy: 296, size: 0.08, rot: -8 },
  ],
  play: c => {
    const keys = c.specs.map(s => s.key);
    const n = keys.length;
    // Clock ticks over the hold.
    for (let i = 1; i < FRAMES; i++) {
      const at = 900 + i * 650;
      c.hide(c.prop(`clock${i - 1}`), at, 1);
      c.show(c.prop(`clock${i}`), at, 1);
    }

    // Everyone drops into the plank: lean forward from the feet, upper arms straight down to
    // the floor, forearms flat in front, head up looking ahead.
    const DOWN = 300;
    keys.forEach((k, i) => {
      const at = DOWN + i * 70;
      c.expr(k, 'angry', at);
      c.move(k, { r: LEAN }, at, 420, EASE.back);
      c.rot(k, { 'arm-l-upper': -LEAN + 6, 'arm-r-upper': -LEAN - 4, 'arm-l-lower': -84, 'arm-r-lower': -88, head: -44, torso: 0, 'leg-l-upper': 2, 'leg-r-upper': -2, 'leg-l-lower': 0, 'leg-r-lower': 0 }, at, 420, EASE.out);
    });
    c.impact('go', DOWN + 300, 700);

    // The hold: trembling, sweat, faces going red.
    const HOLD = 1100;
    keys.forEach((k, i) => {
      c.show(c.prop(`sweat${i}`), HOLD + 300 + i * 120);
      c.d.loop(c.prop(`sweat${i}`), [{ y: 8, x: -4 }, { y: 0, x: 0 }], HOLD + 300, 320, 14);
      c.moveKeys(k, [{ r: LEAN + 1.5, y: -1 }, { r: LEAN - 1, y: 0 }], HOLD + i * 40, 90 + i * 8, { iterations: 30 });
    });
    c.impact('shake', HOLD + 700, 900);

    // Collapse from last place up. Each one sags, quivers, then drops flat on their face.
    const order = [...keys].reverse().slice(0, Math.max(0, n - 1));
    const FIRST = 2300;
    const GAP = n > 3 ? 520 : 700;
    order.forEach((k, i) => {
      const at = FIRST + i * GAP;
      c.expr(k, 'shocked', at);
      c.moveKeys(k, [{ r: LEAN + 6, y: 6 }, { r: LEAN + 3, y: 2 }, { r: LEAN + 8, y: 8 }], at, 260, { easing: EASE.inOut });
      // Arms give out: elbows splay, body slams down flat.
      c.rot(k, { 'arm-l-upper': -150, 'arm-r-upper': -160, 'arm-l-lower': -10, 'arm-r-lower': -14, head: -10 }, at + 260, 160, EASE.in);
      c.move(k, { r: 90, y: 6 }, at + 260, 200, EASE.in);
      c.expr(k, 'ko', at + 460);
      c.twKeys(k, 'leg-r-lower', [{ r: 70 }, { r: 10 }], at + 520, 220, { iterations: 3 });
      if (i === 0) {
        c.shake(at + 460, 14, 320);
        c.impact('thud', at + 470, 700);
      } else {
        c.shake(at + 460, 6, 200);
      }
    });

    // The winner holds alone for a beat, then pops up and flexes over the pile.
    const ALONE = FIRST + order.length * GAP + 200;
    c.expr('hero', 'smug', ALONE);
    c.impact('win', ALONE + 100, 900);
    const UP = ALONE + 1000;
    c.move('hero', { r: 0, y: -24, x: 36 }, UP, 260, EASE.out);
    c.move('hero', { y: 0 }, UP + 260, 200, EASE.in);
    // Seeded celebration over the pile (flex, point and laugh, cheer, shrug...).
    celebrate(c, 'hero', UP + 160);
    c.confetti(UP + 300);
    const T = UP + 700;
    c.impact('taunt', T + 100, 1100);
    c.wrap(T + 1300);
  },
};

