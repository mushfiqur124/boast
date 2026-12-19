// Tie: both sides wind up the same haymaker, land it at the same time, and K.O. each other.
// They end up propped against each other, out cold, then slide down together.
import { Floorboards, INK } from '../art';
import { EASE } from '../director';
import type { SceneDef } from '../sceneKit';
import { FLOOR, crowdReact, duelIntro, duelLayout, pickV, squareUp } from './common';

const HERO_X = 286;
const VICTIM_X = 434;

export const doubleKo: SceneDef = {
  id: 'doubleko',
  title: () => 'Dead Even',
  backdrop: { wall: '#20304a', floor: '#3b4a63', floorY: FLOOR - 20 },
  layout: script => duelLayout(script, { heroX: HERO_X, victimX: VICTIM_X }),
  Back: () => (
    <g>
      {/* boxing ring ropes */}
      {[300, 350, 400].map((y, i) => (
        <path key={y} d={`M-2000 ${y}L2720 ${y}`} stroke={['#e21b3c', '#ffffff', '#1368ce'][i]} strokeWidth={8} />
      ))}
      {[60, 660].map(x => (
        <rect key={x} x={x - 12} y={270} width={24} height={FLOOR - 290} rx={6} fill="#d9d4cf" stroke={INK} strokeWidth={3} />
      ))}
      <Floorboards y={FLOOR - 20} color="#3b4a63" line="#33415a" />
    </g>
  ),
  impacts: script => [
    { id: 'tick', text: 'Ding ding', color: '#ffd23f', burst: null, x: 50, y: 30, size: 0.07, rot: -4 },
    { id: 'double', text: 'DOUBLE', color: '#ffffff', burst: '#1368ce', x: 50, y: 34, size: 0.14, rot: -8 },
    { id: 'ko', text: 'K.O.', color: '#ffd23f', burst: '#e21b3c', x: 50, y: 52, size: 0.2, rot: 6 },
    { id: 'draw', text: pickV(script, 'draw', ['Nobody wins', 'Dead even', 'Call it a draw']), color: '#ffffff', burst: null, x: 50, y: 24, size: 0.08, rot: -3 },
  ],
  play: c => {
    duelIntro(c, 1200);
    c.impact('tick', 1200, 500);
    squareUp(c, 'hero', 1250, 1100);
    squareUp(c, 'victim', 1250, 1100);
    // Mirror-image wind-ups.
    const W = 2400;
    for (const k of ['hero', 'victim']) {
      c.rot(k, { 'arm-r-upper': 70, 'arm-r-lower': -90, torso: -14, head: -6 }, W, 420, EASE.out);
      c.move(k, { x: -18 }, W, 420);
      c.twKeys(k, 'arm-r-upper', [{ r: 76 }, { r: 70 }], W + 420, 80, { iterations: 3 });
    }
    c.cam(W + 300, 300, [{ s: 1.35, y: -70 }, { s: 1.55, y: -60 }, { s: 1.2, y: -50 }][c.variant(3, 'cam')]);
    const HIT = W + 760;
    c.slowmo(HIT - 80, HIT + 500, 0.2);
    for (const k of ['hero', 'victim']) {
      c.rot(k, { 'arm-r-upper': -100, 'arm-r-lower': -12, torso: 18, head: 0 }, HIT - 120, 120, EASE.in);
      c.move(k, { x: 18 }, HIT - 120, 120, EASE.in);
      c.expr(k, 'ko', HIT);
      c.twKeys(k, 'head', [{ r: -40 }, { r: -24 }], HIT, 400, { easing: EASE.out, offsets: [0.3] });
    }
    c.flash(HIT);
    c.shake(HIT, 26, 560);
    c.impact('double', HIT, 700);
    c.impact('ko', HIT + 160, 900);
    c.cam(HIT + 500, 500, { s: 1 });

    // Both topple forward into each other and stay propped up, heads together.
    const T = HIT + 600;
    for (const k of ['hero', 'victim']) {
      c.rot(k, { 'arm-r-upper': -10, 'arm-l-upper': 10, 'arm-r-lower': 0, 'arm-l-lower': 0, torso: 6, head: 18 }, T, 300, EASE.in);
      c.moveKeys(k, [{ x: 4, r: 12 }, { x: 4, r: 8 }, { x: 4, r: 10 }], T, 600, { easing: EASE.out, offsets: [0.5, 0.8] });
      c.twKeys(k, 'fx', [{ r: 360 }], T, 900, { iterations: 4, easing: EASE.linear });
    }
    c.shake(T + 300, 8, 200);
    crowdReact(c, 'h', 'shock', T);
    crowdReact(c, 'v', 'shock', T + 80);
    // Knees go. Down they slide, still leaning on each other.
    const K = T + 1300;
    for (const k of ['hero', 'victim']) {
      c.rot(k, { 'leg-l-upper': -60, 'leg-r-upper': -54, 'leg-l-lower': 90, 'leg-r-lower': 84 }, K, 500, EASE.in);
      // Bent knees shorten the legs: drop only a little so the feet stay on the ring floor.
      c.moveKeys(k, [{ x: 6, y: 22, r: 15 }], K, 500, { easing: EASE.in });
    }
    c.shake(K + 500, 8, 200);
    c.impact('draw', K + 600, 1200);
    crowdReact(c, 'h', 'slump', K + 600);
    crowdReact(c, 'v', 'slump', K + 700);
    c.wrap(K + 1850);
  },
};
