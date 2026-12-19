// Slap fight: polite slap, angrier slap, flurry, then a windmill slap that spins the loser into a heap.
import { BarBackdrop, Floorboards, Handprint, P, Star } from '../art';
import { EASE } from '../director';
import { celebrate, type PlayCtx, type SceneDef } from '../sceneKit';
import { FLOOR, crowdReact, duelIntro, duelLayout, pickV } from './common';

const HERO_X = 300;
const VICTIM_X = 420;

/** One slap by `a` on `b`. `power` 0-1 scales wind-up, snap and knockback. Returns contact time. */
function slap(c: PlayCtx, a: string, b: string, at: number, power: number, print?: string) {
  const wind = 120 + 160 * power;
  c.rot(a, { 'arm-r-upper': 30 + 40 * power, 'arm-r-lower': -40, torso: -6 * power }, at, wind, EASE.out);
  const hit = at + wind + 70;
  c.rot(a, { 'arm-r-upper': -92, 'arm-r-lower': -14, torso: 8 * power }, at + wind, 70, EASE.in);
  c.rot(a, { 'arm-r-upper': -40, 'arm-r-lower': -30, torso: 0 }, hit + 60, 200, EASE.out);
  // Target: head whips away, body rocks back.
  c.twKeys(b, 'head', [{ r: -20 - 40 * power }, { r: -6 }], hit, 220 + 300 * power, { easing: EASE.out, offsets: [0.25] });
  c.moveKeys(b, [{ x: -8 - 26 * power }, { x: 0 }], hit, 300 + 300 * power, { easing: EASE.out, offsets: [0.3] });
  if (print) c.show(c.prop(print), hit, 1);
  if (power > 0.5) c.shake(hit, 6 + 12 * power, 260);
  return hit;
}

export const slapFight: SceneDef = {
  id: 'slap',
  title: () => 'Slap Fight',
  backdrop: { wall: '#3d1f4f', floor: '#6b3b7d', floorY: FLOOR - 20 },
  layout: script =>
    duelLayout(script, {
      heroX: HERO_X,
      victimX: VICTIM_X,
      heroProps: [{ part: 'face', node: <P name="printHero" hidden><Handprint x={117} y={100} /></P> }],
      victimProps: [
        { part: 'face', node: <P name="printV1" hidden><Handprint x={117} y={100} /></P> },
        { part: 'face', node: <P name="printV2" hidden><Handprint x={84} y={100} s={1.15} /></P> },
        {
          part: 'fx',
          node: (
            <P name="dizzy" hidden origin="100px 34px" box="view-box">
              <Star x={74} y={34} r={8} />
              <Star x={126} y={34} r={8} fill="#ff7bd0" />
              <Star x={100} y={18} r={9} fill="#7bdcff" />
            </P>
          ),
        },
      ],
    }),
  Back: () => (
    <g>
      <BarBackdrop sign="NO REFUNDS" />
      <Floorboards y={FLOOR - 20} color="#6b3b7d" line="#55306a" />
    </g>
  ),
  impacts: script => [
    { id: 's1', text: 'slap', color: '#ffffff', burst: null, x: 58, y: 44, size: 0.06, rot: -8 },
    { id: 's2', text: 'SLAP!', color: '#ffd23f', burst: null, x: 40, y: 42, size: 0.09, rot: 8 },
    { id: 's3', text: 'SLAP!!', color: '#ff7bd0', burst: null, x: 61, y: 40, size: 0.12, rot: -10 },
    { id: 'f1', text: 'slap', color: '#ffffff', burst: null, x: 44, y: 34, size: 0.06, rot: 12 },
    { id: 'f2', text: 'slap', color: '#ffffff', burst: null, x: 57, y: 52, size: 0.06, rot: -14 },
    { id: 'f3', text: 'slap', color: '#ffffff', burst: null, x: 41, y: 55, size: 0.06, rot: 6 },
    { id: 'f4', text: 'slap', color: '#ffffff', burst: null, x: 60, y: 33, size: 0.06, rot: -4 },
    { id: 'whap', text: pickV(script, 'whap', ['WHAP!!!', 'SMACK!!', 'KAPOW!']), color: '#ffffff', burst: '#e21b3c', x: 60, y: 40, size: 0.17, rot: -8 },
    { id: 'down', text: pickV(script, 'down', ['Down bad', 'Seeing stars', 'Night night']), color: '#ffd23f', burst: null, x: 50, y: 26, wy: 160, size: 0.1, rot: -3 },
  ],
  play: c => {
    duelIntro(c, 1200);
    // Stare-down: hands on hips, chins up.
    c.pose('hero', 'hips', 1250, 260, EASE.back);
    c.pose('victim', 'hips', 1300, 260, EASE.back);
    c.expr('hero', 'smug', 1250);
    c.expr('victim', 'angry', 1300);
    c.twKeys('hero', 'head', [{ r: -8 }, { r: -4 }], 1300, 400);

    // Round 1: a polite little slap.
    let t = slap(c, 'hero', 'victim', 1700, 0.15, 'printV1');
    c.impact('s1', t, 380);
    c.expr('victim', 'shocked', t);
    // Round 2: the victim slaps back, harder.
    c.expr('victim', 'angry', t + 300);
    t = slap(c, 'victim', 'hero', t + 380, 0.45, 'printHero');
    c.impact('s2', t, 420);
    c.expr('hero', 'shocked', t);
    // Round 3: hero answers, harder still.
    c.expr('hero', 'angry', t + 250);
    t = slap(c, 'hero', 'victim', t + 330, 0.7);
    c.impact('s3', t, 450);
    crowdReact(c, 'h', 'cheer', t, 600);
    crowdReact(c, 'v', 'shock', t);

    // Flurry: both at once, faster and faster.
    let f = t + 380;
    const flurry = ['f1', 'f2', 'f3', 'f4'];
    for (let i = 0; i < 4; i++) {
      const a = i % 2 ? 'victim' : 'hero';
      const b = i % 2 ? 'hero' : 'victim';
      const hit = slap(c, a, b, f, 0.35);
      c.impact(flurry[i], hit, 200);
      f = hit + 90 - i * 10;
    }

    // The victim winds up a monster slap... and gets beaten to it.
    const W = f + 200;
    c.expr('victim', 'angry', W);
    c.rot('victim', { 'arm-r-upper': 150, 'arm-r-lower': -30, torso: -14, head: -8 }, W, 380, EASE.out);
    c.move('victim', { x: -16 }, W, 380);
    c.twKeys('victim', 'arm-r-upper', [{ r: 158 }, { r: 150 }], W + 380, 80, { iterations: 3 });
    // Hero windmill.
    c.expr('hero', 'smug', W + 150);
    c.rot('hero', { 'arm-r-lower': -6, torso: -4 }, W + 150, 120);
    c.twKeys('hero', 'arm-r-upper', [{ r: -400 }, { r: -760 }, { r: -812 }], W + 200, 440, { easing: EASE.in, offsets: [0.55, 0.85] });
    c.move('hero', { x: 26 }, W + 520, 120, EASE.in);
    const HIT = W + 640;
    c.cam(W + 300, 320, [{ s: 1.3, x: 0, y: -60 }, { s: 1.5, x: 40, y: -50 }, { s: 1.2, x: -30, y: -40 }][c.variant(3, 'cam')]);
    c.slowmo(HIT - 60, HIT + 420, 0.2);
    c.flash(HIT);
    c.shake(HIT, 26, 520);
    c.impact('whap', HIT, 650);
    c.show(c.prop('printV2'), HIT, 1);
    c.expr('victim', 'ko', HIT);
    c.tw('hero', 'arm-r-upper', { r: -92 }, HIT - 1, 1, EASE.linear);
    c.rot('hero', { 'arm-r-upper': -60, torso: 16 }, HIT, 200);
    // Victim spins (flip-flop scale reads as a spin) and flies back.
    c.rot('victim', { head: -40, 'arm-r-upper': -120, 'arm-l-upper': 130, 'arm-r-lower': 10, 'arm-l-lower': -10, torso: -10 }, HIT, 120, EASE.out);
    c.moveKeys(
      'victim',
      [{ sx: -1, x: -40, y: -30 }, { sx: 1, x: -70, y: -50 }, { sx: -1, x: -90, y: -40 }, { sx: 1, x: -100, y: -10 }, { x: -100, y: 0 }],
      HIT,
      900,
      { easing: EASE.linear, offsets: [0.2, 0.45, 0.7, 0.9] },
    );
    c.cam(HIT + 450, 500, { s: 1 });
    // ...and folds into a heap.
    const HEAP = HIT + 900;
    c.rot('victim', { 'leg-l-upper': -90, 'leg-r-upper': -84, 'leg-l-lower': 6, 'leg-r-lower': 10, torso: -18, head: 24, 'arm-l-upper': 18, 'arm-r-upper': -12, 'arm-l-lower': 0, 'arm-r-lower': 0 }, HEAP, 200, EASE.in);
    c.move('victim', { y: 86, r: -6 }, HEAP, 200, EASE.in);
    c.shake(HEAP + 200, 10, 260);
    c.show(c.prop('dizzy'), HEAP + 200, 1);
    c.d.keys(c.prop('dizzy'), [{ r: 360 }], HEAP + 200, 800, { iterations: 4, easing: EASE.linear });
    c.twKeys('victim', 'head', [{ r: 34 }, { r: 18 }], HEAP + 300, 500, { iterations: 4 });
    c.impact('down', HEAP + 300, 1000);
    crowdReact(c, 'h', 'laugh', HEAP, 1600);
    crowdReact(c, 'v', 'slump', HEAP + 200);

    // Hero: blow on the palm, then a seeded celebration.
    c.expr('hero', 'smug', HEAP);
    c.move('hero', { x: 0 }, HEAP, 400);
    c.rot('hero', { 'arm-r-upper': -150, 'arm-r-lower': -95, torso: 0, head: 6 }, HEAP + 100, 300, EASE.back);
    c.twKeys('hero', 'hand-r', [{ r: -20 }, { r: 10 }], HEAP + 400, 200, { iterations: 3 });
    c.pose('hero', 'stand', HEAP + 1000, 200, EASE.out);
    celebrate(c, 'hero', HEAP + 1200);
    c.wrap(HEAP + 2400);
  },
};
