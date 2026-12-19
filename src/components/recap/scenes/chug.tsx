// Chug-off: countdown, both chug, the loser sputters and gets soaked, slumps on the bar; the
// winner slams the can, crushes it on their own forehead and belches.
import { partOrigins } from '@/components/avatar/rigSpec';
import { BarBackdrop, BarCounter, Can, Drop, INK, P } from '../art';
import { EASE } from '../director';
import type { SceneDef } from '../sceneKit';
import { FLOOR, crowdReact, duelIntro, duelLayout, pickV } from './common';

const COUNTER_Y = 478;
const BEER = '#f2b632';

// Can to the mouth, head back.
const CHUG = { 'arm-r-upper': -160, 'arm-r-lower': -112, 'hand-r': -10, head: -18, torso: -6, 'arm-l-upper': 30, 'arm-l-lower': -70 } as const;

export const chug: SceneDef = {
  id: 'chug',
  title: () => 'Chug-Off',
  backdrop: { wall: '#3a2418', floor: '#5a3720', floorY: FLOOR - 20 },
  layout: script => {
    const hx = partOrigins(script.heroes[0].traits.build)['hand-r'][0];
    const vx = partOrigins(script.victims[0].traits.build)['hand-r'][0];
    return duelLayout(script, {
      heroX: 250,
      victimX: 470,
      heroProps: [
        { part: 'hand-r', node: <Can hx={hx} name="canH" color="#1368ce" /> },
        { part: 'hand-r', node: <Can hx={hx} name="crushed" color="#1368ce" crushed /> },
      ],
      victimProps: [
        { part: 'hand-r', node: <Can hx={vx} name="canV" color="#e21b3c" /> },
        {
          // Beer pouring down the face: drawn on the head so it follows every wobble.
          part: 'head',
          node: (
            <P name="pour" hidden>
              <path d="M112 106q-6 40 -2 90M120 108q2 30 8 80M104 110q-10 26 -6 60" fill="none" stroke={BEER} strokeWidth={7} strokeLinecap="round" />
              <path d="M112 106q-6 40 -2 90M120 108q2 30 8 80M104 110q-10 26 -6 60" fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round" strokeDasharray="2 10" />
            </P>
          ),
        },
        {
          part: 'head',
          node: (
            <P name="spray" hidden origin="118px 108px" box="view-box">
              {[0, 1, 2, 3, 4, 5, 6].map(i => (
                <Drop key={i} x={130 + (i % 3) * 14} y={92 + i * 6} s={0.7 + (i % 2) * 0.3} fill={BEER} />
              ))}
            </P>
          ),
        },
        {
          part: 'torso',
          node: (
            <P name="soaked" hidden>
              <path d="M70 150q8 30 0 52q10 -8 14 6q6 -20 14 -2q6 -18 16 0q8 -16 14 -4q4 -26 12 -52z" fill={BEER} stroke={INK} strokeWidth={2} />
              <Drop x={78} y={214} fill={BEER} />
              <Drop x={122} y={220} fill={BEER} />
            </P>
          ),
        },
        {
          part: 'fx',
          node: (
            <P name="drips" hidden>
              <Drop x={70} y={52} fill={BEER} />
              <Drop x={134} y={46} fill={BEER} s={1.2} />
              <Drop x={100} y={34} fill={BEER} s={0.8} />
            </P>
          ),
        },
      ],
    });
  },
  Back: () => (
    <g>
      <BarBackdrop sign="BOTTOMS UP" />
    </g>
  ),
  Front: () => (
    <g>
      <BarCounter y={COUNTER_Y} />
      {/* spare empties on the bar */}
      {[120, 150, 590].map((x, i) => (
        <g key={x} transform={`translate(${x} ${COUNTER_Y - 30})`}>
          <rect x={-9} y={0} width={18} height={30} rx={4} fill={i === 2 ? '#e21b3c' : '#1368ce'} stroke={INK} strokeWidth={2.5} />
        </g>
      ))}
      <P name="puddle" hidden origin="50% 50%">
        <ellipse cx={500} cy={COUNTER_Y + 4} rx={70} ry={7} fill={BEER} stroke={INK} strokeWidth={2.5} />
      </P>
    </g>
  ),
  impacts: script => [
    { id: 'c3', text: '3', color: '#ffffff', burst: null, x: 50, y: 40, size: 0.16, rot: 0 },
    { id: 'c2', text: '2', color: '#ffffff', burst: null, x: 50, y: 40, size: 0.16, rot: 0 },
    { id: 'c1', text: '1', color: '#ffffff', burst: null, x: 50, y: 40, size: 0.16, rot: 0 },
    { id: 'chug', text: 'CHUG!', color: '#ffd23f', burst: '#e21b3c', x: 50, y: 40, size: 0.16, rot: -6 },
    { id: 'glug', text: 'glug glug glug', color: '#ffffff', burst: null, x: 30, y: 30, size: 0.05, rot: -8 },
    { id: 'pfft', text: 'PFFFT', color: BEER, burst: null, x: 66, y: 36, size: 0.1, rot: 10 },
    { id: 'crunch', text: pickV(script, 'crunch', ['CRUNCH', 'CRUMPLE', 'SCRUNCH']), color: '#ffffff', burst: '#1368ce', x: 34, y: 34, size: 0.12, rot: -8 },
    { id: 'burp', text: pickV(script, 'burp', ['BUUURP', 'BRAAAP', 'URRRP']), color: '#7bdc5a', burst: null, x: 40, y: 22, size: 0.13, rot: 6 },
  ],
  play: c => {
    duelIntro(c, 1100);
    // Belly up to the bar, cans ready.
    for (const k of ['hero', 'victim']) {
      c.rot(k, { 'arm-r-upper': -40, 'arm-r-lower': -70, 'arm-l-upper': 20, 'arm-l-lower': -60, torso: 4 }, 1150, 260, EASE.back);
      c.expr(k, 'angry', 1150);
    }
    c.impact('c3', 1450, 300);
    c.impact('c2', 1800, 300);
    c.impact('c1', 2150, 300);
    c.impact('chug', 2500, 450);

    // Both chug.
    const G = 2500;
    for (const k of ['hero', 'victim']) c.rot(k, CHUG, G, 220, EASE.back);
    c.twKeys('hero', 'head', [{ r: -26 }, { r: -18 }], G + 220, 260, { iterations: 6 });
    c.twKeys('hero', 'arm-r-upper', [{ r: -168 }, { r: -160 }], G + 220, 260, { iterations: 6 });
    c.impact('glug', G + 400, 1000);
    crowdReact(c, 'h', 'cheer', G + 200, 1600);
    crowdReact(c, 'v', 'cheer', G + 200, 600);

    // Victim goes wrong: too much, too fast.
    c.twKeys('victim', 'head', [{ r: -22 }, { r: -12 }], G + 220, 200, { iterations: 3 });
    const SP = G + 900;
    c.expr('victim', 'shocked', SP);
    c.show(c.prop('pour'), SP, 60);
    c.show(c.prop('spray'), SP + 120, 1);
    c.d.keys(c.prop('spray'), [{ x: 40, y: -20, sx: 1.6, sy: 1.6 }, { x: 70, y: 30, o: 0 }], SP + 120, 600, { easing: EASE.out });
    c.impact('pfft', SP + 120, 500);
    c.rot('victim', { head: 20, torso: 14, 'arm-r-upper': -120, 'arm-r-lower': -60 }, SP + 120, 160, EASE.out);
    c.shake(SP + 120, 8, 200);
    c.show(c.prop('soaked'), SP + 300, 200);
    c.show(c.prop('drips'), SP + 300, 200);
    c.d.loop(c.prop('drips'), [{ y: 10 }, { y: 0 }], SP + 300, 500, 8);
    crowdReact(c, 'v', 'shock', SP + 200);
    // Coughing fit.
    c.twKeys('victim', 'torso', [{ r: 26 }, { r: 10 }], SP + 300, 160, { iterations: 4 });

    // Winner: slam the empty, crush the can on the forehead, belch.
    const W = G + 1600;
    c.expr('hero', 'happy', W);
    c.rot('hero', { 'arm-r-upper': -30, 'arm-r-lower': -20, head: 0, torso: 10 }, W, 120, EASE.in);
    c.shake(W + 120, 8, 200);
    const CR = W + 500;
    c.rot('hero', { 'arm-r-upper': -176, 'arm-r-lower': -38, 'hand-r': -20, head: 6, torso: -4 }, CR - 260, 260, EASE.back);
    c.expr('hero', 'angry', CR - 260);
    c.hide(c.prop('canH'), CR, 1);
    c.show(c.prop('crushed'), CR, 1);
    c.twKeys('hero', 'head', [{ sy: 0.86, sx: 1.08 }, { sy: 1, sx: 1 }], CR, 260, { easing: EASE.out });
    c.shake(CR, 14, 300);
    c.impact('crunch', CR, 500);
    c.expr('hero', 'happy', CR + 300);
    // Toss the can, chest out, belch.
    c.rot('hero', { 'arm-r-upper': 60, 'arm-r-lower': -10, 'hand-r': 0 }, CR + 500, 200, EASE.out);
    c.hide(c.prop('crushed'), CR + 640, 1);
    const BU = CR + 900;
    c.rot('hero', { torso: -16, head: -26, 'arm-l-upper': 40, 'arm-r-upper': -40, 'arm-l-lower': -100, 'arm-r-lower': -100 }, BU - 200, 200, EASE.out);
    c.impact('burp', BU, 900);
    c.twKeys('hero', 'head', [{ r: -30 }, { r: -20 }], BU, 120, { iterations: 6 });
    c.shake(BU, 6, 500);
    crowdReact(c, 'h', 'laugh', BU, 1400);

    // Loser: slow motion slump onto the bar, face down, arms flopped.
    const SL = SP + 900;
    c.expr('victim', 'ko', SL);
    c.rot('victim', { torso: 62, head: 24, 'arm-r-upper': -150, 'arm-r-lower': 0, 'arm-l-upper': -120, 'arm-l-lower': 10 }, SL, 700, EASE.in);
    c.move('victim', { y: 18 }, SL, 700, EASE.in);
    c.hide(c.prop('canV'), SL + 600, 1);
    c.show(c.prop('puddle'), SL + 700, 200);
    c.d.keys(c.prop('puddle'), [{ sx: 1.3 }], SL + 700, 1500, { easing: EASE.out });
    c.shake(SL + 700, 8, 220);
    c.twKeys('victim', 'torso', [{ r: 58 }, { r: 62 }], SL + 1200, 900, { iterations: 3 });
    crowdReact(c, 'v', 'slump', SL + 800);
    c.wrap(Math.max(BU + 1100, SL + 1700));
  },
};
