// Arm wrestle: grip, sweaty stalemate, a fake-out, then the loser's arm folds with a cartoon snap.
import { Drop, Floorboards, INK, P } from '../art';
import { EASE } from '../director';
import type { SceneDef } from '../sceneKit';
import { FLOOR, crowdReact, duelIntro, duelLayout } from './common';

const HERO_X = 262;
const VICTIM_X = 458;
const TABLE_Y = 430;

// Grip pose: lean in, elbow on the table, forearm up.
const GRIP = { torso: 24, 'arm-r-upper': -62, 'arm-r-lower': -138, 'hand-r': -10, 'arm-l-upper': -40, 'arm-l-lower': -60, head: -10 } as const;

export const armWrestle: SceneDef = {
  id: 'armwrestle',
  title: () => 'Arm Wrestle',
  backdrop: { wall: '#18465c', floor: '#7b4b26', floorY: FLOOR - 20 },
  layout: script =>
    duelLayout(script, {
      heroX: HERO_X,
      victimX: VICTIM_X,
      heroProps: [
        {
          part: 'fx',
          node: (
            <P name="sweatH" hidden>
              <Drop x={138} y={50} />
              <Drop x={62} y={64} s={0.8} />
            </P>
          ),
        },
      ],
      victimProps: [
        {
          part: 'fx',
          node: (
            <P name="sweatV" hidden>
              <Drop x={140} y={46} s={1.1} />
              <Drop x={60} y={58} />
              <Drop x={150} y={80} s={0.8} />
            </P>
          ),
        },
      ],
    }),
  Back: () => (
    <g>
      <rect x={-2000} y={-2000} width={4720} height={2560} fill="#18465c" />
      {/* gym wall: banner and posters */}
      {Array.from({ length: 30 }, (_, i) => (
        <rect key={i} x={-1000 + i * 100} y={0} width={50} height={FLOOR - 20} fill="#1c5069" />
      ))}
      <g transform="translate(360 70)">
        <rect x={-190} y={-34} width={380} height={68} rx={8} fill="#e21b3c" stroke={INK} strokeWidth={3} />
        <text x={0} y={13} textAnchor="middle" fontSize={36} fontWeight={900} fontStyle="italic" fontFamily="Montserrat, system-ui, sans-serif" fill="#ffffff" stroke={INK} strokeWidth={1.5}>
          NO PAIN NO GAIN
        </text>
      </g>
      <Floorboards y={FLOOR - 20} />
    </g>
  ),
  Front: () => (
    <g>
      <P name="table" origin="50% 100%">
        <rect x={250} y={TABLE_Y} width={220} height={22} rx={5} fill="#b9763a" stroke={INK} strokeWidth={3} />
        <rect x={268} y={TABLE_Y + 22} width={184} height={16} fill="#8a4f22" stroke={INK} strokeWidth={3} />
        <rect x={276} y={TABLE_Y + 38} width={22} height={FLOOR - TABLE_Y - 38} fill="#8a4f22" stroke={INK} strokeWidth={3} />
        <rect x={422} y={TABLE_Y + 38} width={22} height={FLOOR - TABLE_Y - 38} fill="#8a4f22" stroke={INK} strokeWidth={3} />
      </P>
      <P name="crack" hidden origin="50% 50%">
        <path d="M352 378l18 -14l-6 18l22 -10l-12 20l20 -2" fill="none" stroke="#ffffff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M352 378l18 -14l-6 18l22 -10l-12 20l20 -2" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </P>
    </g>
  ),
  impacts: script => [
    { id: 'go', text: 'GO!', color: '#ffd23f', burst: '#e21b3c', x: 50, y: 34, wy: 200, size: 0.12, rot: -6 },
    { id: 'nngh', text: 'NNNGH', color: '#ffffff', burst: null, x: 50, y: 30, wy: 180, size: 0.07, rot: 4 },
    { id: 'almost', text: `${script.victims[0].name.split(' ')[0]} might...`, color: '#ffffff', burst: null, x: 66, y: 28, wy: 190, size: 0.055, rot: -3 },
    { id: 'nope', text: 'nope.', color: '#ffd23f', burst: null, x: 34, y: 28, wy: 190, size: 0.08, rot: 5 },
    { id: 'snap', text: 'SNAP!', color: '#ffffff', burst: '#e21b3c', x: 58, y: 42, size: 0.17, rot: -10 },
  ],
  play: c => {
    duelIntro(c, 1200);
    // Sit down to it.
    for (const k of ['hero', 'victim']) {
      c.rot(k, GRIP, 1250, 320, EASE.out);
      c.move(k, { x: 6 }, 1250, 320);
      c.expr(k, 'angry', 1250);
    }
    c.impact('go', 1650, 420);

    // Stalemate: trembling arms, bulging effort.
    const S = 1700;
    for (const k of ['hero', 'victim']) {
      c.twKeys(k, 'arm-r-lower', [{ r: GRIP['arm-r-lower'] + 4 }, { r: GRIP['arm-r-lower'] - 3 }], S, 70, { iterations: 14 });
      c.twKeys(k, 'torso', [{ r: 26 }, { r: 23 }], S, 90, { iterations: 11 });
      c.twKeys(k, 'head', [{ r: -14 }, { r: -8 }], S, 110, { iterations: 9 });
    }
    c.show(c.prop('sweatH'), S + 300);
    c.show(c.prop('sweatV'), S + 200);
    c.d.loop(c.prop('sweatV'), [{ y: 8 }, { y: 0 }], S + 200, 420, 8);
    c.impact('nngh', S + 200, 700);

    // Fake-out: the victim pushes the hero to the brink.
    const F = S + 1000;
    c.rot('hero', { 'arm-r-lower': -205, torso: 12, head: -24 }, F, 420, EASE.inOut);
    c.rot('victim', { 'arm-r-lower': -88, torso: 34 }, F, 420, EASE.inOut);
    c.expr('hero', 'shocked', F + 100);
    c.expr('victim', 'happy', F + 200);
    c.impact('almost', F + 200, 600);
    crowdReact(c, 'v', 'cheer', F + 200, 700);
    crowdReact(c, 'h', 'shock', F + 200);

    // ...the hero gets bored of pretending.
    const B = F + 900;
    c.expr('hero', 'smug', B);
    c.twKeys('hero', 'head', [{ r: 0 }], B, 150);
    c.impact('nope', B + 80, 500);
    c.rot('hero', { 'arm-r-lower': -138, torso: 24 }, B + 250, 260, EASE.inOut);
    c.rot('victim', { 'arm-r-lower': -138, torso: 24 }, B + 250, 260, EASE.inOut);
    c.expr('victim', 'shocked', B + 300);

    // The slam, in slow-mo, and the snap.
    const SLAM = B + 700;
    c.cam(SLAM - 150, 260, { s: 1.35, x: 0, y: -70 });
    c.slowmo(SLAM - 40, SLAM + 460, 0.2);
    c.rot('hero', { 'arm-r-lower': -50, torso: 34, head: 6 }, SLAM, 120, EASE.in);
    c.rot('victim', { 'arm-r-lower': -232, torso: 10, head: -20 }, SLAM, 120, EASE.in);
    const HIT = SLAM + 120;
    c.flash(HIT);
    c.shake(HIT, 22, 460);
    c.impact('snap', HIT, 650);
    c.show(c.prop('crack'), HIT, 1);
    c.d.keys(c.prop('crack'), [{ sx: 1.4, sy: 1.4 }, { sx: 1.1, sy: 1.1, o: 0 }], HIT, 700, { easing: EASE.out });
    c.d.keys(c.prop('table'), [{ sy: 0.94 }, { sy: 1.02 }, { sy: 1 }], HIT, 300, { easing: EASE.out });
    // The fold: forearm bends the wrong way, then the arm flops like a wet noodle.
    c.expr('victim', 'ko', HIT);
    c.rot('victim', { 'arm-r-lower': -300, 'arm-r-upper': -100, 'hand-r': 60 }, HIT, 120, EASE.out);
    c.cam(HIT + 400, 500, { s: 1 });
    const FLOP = HIT + 520;
    c.twKeys('victim', 'arm-r-lower', [{ r: -330 }, { r: -290 }, { r: -320 }], FLOP, 600, { easing: EASE.inOut });
    // Victim slides off the stool and under the table.
    c.rot('victim', { torso: -30, head: -30, 'arm-l-upper': 160, 'arm-l-lower': 20, 'leg-l-upper': -70, 'leg-r-upper': -60 }, FLOP, 300, EASE.in);
    c.moveKeys('victim', [{ x: -40, y: 40, r: -10 }, { x: -60, y: 108, r: -18 }], FLOP + 100, 500, { easing: EASE.in });
    c.shake(FLOP + 600, 10, 240);
    crowdReact(c, 'v', 'slump', FLOP + 200);
    crowdReact(c, 'h', 'cheer', HIT + 100, 1800);

    // Hero: stand, roll the shoulder, flex at the crowd.
    const H = FLOP + 300;
    c.expr('hero', 'happy', H);
    c.rot('hero', { torso: 0, head: -6 }, H, 300);
    c.move('hero', { x: -24 }, H, 300);
    c.twKeys('hero', 'arm-r-upper', [{ r: -180 }, { r: -300 }, { r: -360 }], H + 150, 520, { easing: EASE.inOut });
    c.tw('hero', 'arm-r-upper', { r: 0 }, H + 671, 1, EASE.linear);
    c.pose('hero', 'flex', H + 750, 300, EASE.back);
    c.hop('hero', [{ y: -14 }, { y: 0 }], H + 750, 300, { iterations: 3 });
    c.expr('hero', 'smug', H + 1200);
  },
};
