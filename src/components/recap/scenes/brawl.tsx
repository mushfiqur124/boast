// Bar brawl: a weak jab, a duck, a chair from nowhere, slow-mo swing, K.O.
import { partOrigins } from '@/components/avatar/rigSpec';
import { BarBackdrop, Dust, Floorboards, HeldChair, INK, P } from '../art';
import { EASE } from '../director';
import type { SceneDef } from '../sceneKit';
import { FLOOR, crowdReact, duelIntro, duelLayout, squareUp } from './common';

const CHAIR = '#a5642e';

export const brawl: SceneDef = {
  id: 'brawl',
  title: () => 'Bar Brawl',
  backdrop: { wall: '#3a2418', floor: '#7b4b26', floorY: FLOOR - 20 },
  layout: script =>
    duelLayout(script, {
      heroProps: [{ part: 'hand-r', node: <HeldChair hx={partOrigins(script.heroes[0].traits.build)['hand-r'][0]} /> }],
    }),
  Back: () => (
    <g>
      <BarBackdrop sign="LAST CALL" />
      <Floorboards y={FLOOR - 20} />
      {/* the chair, waiting behind the hero */}
      <P name="floorChair" origin="50% 100%">
        <g transform="translate(120 452)">
          <rect x={0} y={0} width={10} height={60} fill="#8a4f22" stroke={INK} strokeWidth={3} />
          <rect x={44} y={0} width={10} height={60} fill="#8a4f22" stroke={INK} strokeWidth={3} />
          <rect x={-4} y={-6} width={62} height={12} rx={4} fill={CHAIR} stroke={INK} strokeWidth={3} />
          <rect x={-8} y={52} width={72} height={13} rx={4} fill="#b9763a" stroke={INK} strokeWidth={3} />
          <path d="M-2 65L-8 108M60 65L66 108" stroke={INK} strokeWidth={9} strokeLinecap="round" />
          <path d="M-2 65L-8 108M60 65L66 108" stroke="#8a4f22" strokeWidth={4} strokeLinecap="round" />
        </g>
      </P>
    </g>
  ),
  Front: () => (
    <g>
      {/* chair pieces, burst from the victim's head */}
      {[
        { d: 'M0 0h60v12h-60z', x: 440, y: 300 },
        { d: 'M0 0h10v52h-10z', x: 462, y: 296 },
        { d: 'M0 0h10v44h-10z', x: 476, y: 304 },
        { d: 'M0 0h70v13h-70z', x: 450, y: 316 },
        { d: 'M0 0l9 0l-5 44l-9 0z', x: 470, y: 320 },
      ].map((b, i) => (
        <g key={i} transform={`translate(${b.x} ${b.y})`}>
          <P name={`bit${i}`} hidden>
            <path d={b.d} fill={i % 2 ? '#8a4f22' : CHAIR} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          </P>
        </g>
      ))}
      <P name="dust" hidden origin="50% 100%">
        <Dust x={400} y={FLOOR + 4} w={110} />
      </P>
      <P name="tooth" hidden>
        <path d="M480 318q6 -3 10 0q2 8 -2 12q-3 -4 -6 0q-4 -4 -2 -12z" fill="#ffffff" stroke={INK} strokeWidth={2.2} />
      </P>
    </g>
  ),
  impacts: script => [
    { id: 'pow', text: 'POW!', color: '#ffffff', burst: '#e21b3c', x: 60, y: 40, size: 0.17, rot: -10 },
    { id: 'ko', text: 'K.O.', color: '#ffd23f', burst: null, x: 50, y: 30, wy: 170, size: 0.24, rot: -4 },
    { id: 'jab', text: 'swish', color: '#ffffff', burst: null, x: 42, y: 50, size: 0.07, rot: 8 },
    { id: 'chair', text: `${script.heroes[0].name.split(' ')[0]} found a chair`, color: '#ffd23f', burst: null, x: 30, y: 26, wy: 150, size: 0.055, rot: -4 },
  ],
  play: c => {
    duelIntro(c);
    squareUp(c, 'hero', 1300, 900);
    squareUp(c, 'victim', 1300, 900);

    // The victim's sad little jab; the hero ducks it.
    c.move('victim', { x: 46 }, 2000, 140, EASE.out);
    c.rot('victim', { 'arm-r-upper': -92, 'arm-r-lower': -4 }, 2000, 140, EASE.out);
    c.impact('jab', 2060, 300);
    c.hop('hero', [{ y: 46, sy: 0.9 }], 2010, 120, { easing: EASE.out });
    c.rot('hero', { torso: 22, head: 10 }, 2010, 120);
    c.move('victim', { x: 0 }, 2260, 260, EASE.inOut);
    c.pose('victim', 'fight', 2260, 240);
    c.hop('hero', [{ y: 0, sy: 1 }], 2300, 200, { easing: EASE.back });
    c.rot('hero', { torso: 0, head: 0 }, 2300, 200);
    c.expr('hero', 'smug', 2350);

    // Reach back... and come up with the chair.
    c.rot('hero', { torso: -28, 'arm-r-upper': 50, 'arm-r-lower': -10, head: -10 }, 2500, 220, EASE.inOut);
    c.hide(c.prop('floorChair'), 2720, 40);
    c.show(c.prop('chair'), 2720, 40);
    c.rot('hero', { torso: -8, 'arm-r-upper': -176, 'arm-r-lower': -4, 'arm-l-upper': 160, 'arm-l-lower': 10, head: -4 }, 2740, 300, EASE.back);
    c.impact('chair', 2780, 650);
    c.expr('victim', 'shocked', 2850);
    c.pose('victim', 'shrug', 2850, 200, EASE.back, { torso: -6 });
    c.move('victim', { x: -14 }, 2850, 200);
    c.twKeys('victim', 'body', [{ x: -2 }, { x: 2 }], 3050, 90, { iterations: 3 });
    crowdReact(c, 'v', 'shock', 2900);
    crowdReact(c, 'h', 'cheer', 2950, 900);

    // Wind-up, then the slow-mo swing.
    c.rot('hero', { 'arm-r-upper': -212, torso: -16, 'arm-l-upper': 190 }, 3150, 260, EASE.out);
    c.move('hero', { x: -16 }, 3150, 260);
    c.cam(3200, 320, { s: 1.28, x: 20, y: -40 });
    c.slowmo(3380, 3900, 0.22);
    c.rot('hero', { 'arm-r-upper': -108, torso: 20, 'arm-l-upper': 120, head: 8 }, 3410, 120, EASE.in);
    c.move('hero', { x: 34 }, 3410, 120, EASE.in);
    const HIT = 3530;
    c.flash(HIT);
    c.shake(HIT, 24, 520);
    c.impact('pow', HIT, 520);
    c.hide(c.prop('chair'), HIT, 1);
    c.rot('hero', { 'arm-r-upper': -54, torso: 30 }, HIT, 220, EASE.out);
    c.props('bit').forEach((el, i) => {
      const dx = [-120, 30, 150, 80, 200][i];
      const rr = [-260, 340, 420, -380, 300][i];
      c.show(el, HIT, 1);
      c.d.keys(el, [{ x: dx * 0.5, y: -90 - i * 14, r: rr * 0.4 }, { x: dx, y: 560 - 320 + (i % 2) * 8, r: rr }], HIT, 900, { easing: EASE.inOut, offsets: [0.35] });
    });
    c.show(c.prop('tooth'), HIT + 20, 1);
    c.d.keys(c.prop('tooth'), [{ x: 60, y: -120, r: 360 }, { x: 140, y: 230, r: 900 }], HIT + 20, 1100, { easing: EASE.inOut, offsets: [0.4] });

    // Victim: head snaps, then timber.
    c.expr('victim', 'ko', HIT);
    c.rot('victim', { head: -38, torso: -18, 'arm-l-upper': 120, 'arm-r-upper': -140, 'arm-l-lower': 30, 'arm-r-lower': -30 }, HIT, 160, EASE.out);
    c.moveKeys('victim', [{ x: -46, r: -22 }, { x: -40, r: -14 }, { x: -20, r: 88, y: -8 }], HIT, 900, { easing: EASE.in, offsets: [0.3, 0.55] });
    c.cam(3880, 500, { s: 1 });
    const LAND = HIT + 900;
    c.shake(LAND, 12, 300);
    c.show(c.prop('dust'), LAND, 1);
    c.d.keys(c.prop('dust'), [{ sx: 1.3, sy: 1.2 }, { sx: 1.6, sy: 1.4, o: 0 }], LAND, 700, { easing: EASE.out });
    c.moveKeys('victim', [{ r: 80, y: -18 }, { r: 88, y: -8 }], LAND, 260, { easing: EASE.out });
    c.move('hero', { x: -90 }, LAND - 300, 260, EASE.out);
    c.rot('victim', { head: -10, 'arm-l-upper': 150, 'arm-r-upper': -165, 'arm-l-lower': 0, 'arm-r-lower': 0 }, LAND, 200, EASE.back);
    c.impact('ko', LAND + 120, 1100);
    c.twKeys('victim', 'fx', [{ r: 360 }], LAND, 900, { iterations: 4, easing: EASE.linear });
    c.twKeys('victim', 'leg-r-lower', [{ r: 30 }, { r: 0 }], LAND + 500, 220, { iterations: 6 });
    c.twKeys('victim', 'foot-r', [{ r: -20 }, { r: 0 }], LAND + 500, 220, { iterations: 6 });

    // Hero: blow the knuckles, flex, point and laugh.
    c.expr('hero', 'smug', LAND);
    c.rot('hero', { torso: 0, head: -6 }, LAND, 300);
    
    c.pose('hero', 'flex', LAND + 300, 320, EASE.back);
    c.hop('hero', [{ y: -16, sy: 1.04 }, { y: 0, sy: 1 }], LAND + 300, 300, { iterations: 3, easing: EASE.inOut });
    crowdReact(c, 'h', 'cheer', LAND + 100, 1600);
    crowdReact(c, 'v', 'slump', LAND + 400);
    c.expr('hero', 'happy', LAND + 1500);
    c.pose('hero', 'point', LAND + 1500, 240, EASE.back);
    c.twKeys('hero', 'torso', [{ r: -6 }, { r: 3 }], LAND + 1500, 240, { iterations: 4 });
  },
};
