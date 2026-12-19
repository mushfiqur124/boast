// Arm wrestle: grip, sweaty stalemate, a fake-out, then the loser's arm folds with a cartoon snap.
import { Drop, Floorboards, INK, P } from '../art';
import { EASE } from '../director';
import { celebrate, type SceneDef } from '../sceneKit';
import { FLOOR, crowdReact, duelIntro, duelLayout, pickV } from './common';

const HERO_X = 262;
const VICTIM_X = 458;
const TABLE_Y = 430;
/** Where the pinned hands land on the table (the snap burst centres here). */
const CRACK_X = 404;
const CRACK_Y = 412;

/** A spiky star outline for the snap. */
function burstPath(cx: number, cy: number, r: number, r2: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI / n) * i - Math.PI / 2;
    const rr = i % 2 ? r2 : r * (0.85 + ((i * 7) % 5) * 0.06);
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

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
      {/* The snap: a starburst with a crack bolt over the pinned hands (world ~400, 410). */}
      <P name="crack" hidden origin="50% 50%">
        <path d={burstPath(CRACK_X, CRACK_Y, 46, 22, 12)} fill="#ffd23f" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        <path d={`M${CRACK_X - 22} ${CRACK_Y - 16}l16 -10l-4 16l20 -10l-10 18l18 -2`} fill="none" stroke="#ffffff" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M${CRACK_X - 22} ${CRACK_Y - 16}l16 -10l-4 16l20 -10l-10 18l18 -2`} fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </P>
    </g>
  ),
  impacts: script => [
    { id: 'go', text: 'GO!', color: '#ffd23f', burst: '#e21b3c', x: 50, y: 34, wy: 200, size: 0.12, rot: -6 },
    { id: 'nngh', text: 'NNNGH', color: '#ffffff', burst: null, x: 50, y: 30, wy: 180, size: 0.07, rot: 4 },
    { id: 'almost', text: `${script.victims[0].name.split(' ')[0]} might...`, color: '#ffffff', burst: null, x: 66, y: 28, wy: 190, size: 0.055, rot: -3 },
    { id: 'nope', text: pickV(script, 'nope', ['nope.', 'cute.', 'anyway.']), color: '#ffd23f', burst: null, x: 34, y: 28, wy: 190, size: 0.08, rot: 5 },
    { id: 'snap', text: pickV(script, 'snap', ['SNAP!', 'CRACK!', 'CRUNCH!']), color: '#ffffff', burst: '#e21b3c', x: 50, y: 42, wy: 500, size: 0.17, rot: -10 },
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

    // The slam. Camera punches in on the locked hands, the hero gives the camera a look, then
    // slams in slow-mo: the victim's hand hits the table first (beat), THEN the arm folds the
    // wrong way with the SNAP, so the gag reads as cause and effect.
    const SLAM = B + 700;
    c.cam(SLAM - 360, 240, { s: 1.75, x: 0, y: 14 }, EASE.out);
    c.twKeys('hero', 'head', [{ r: 14 }, { r: 10 }], SLAM - 330, 220, { easing: EASE.out });
    c.expr('victim', 'shocked', SLAM - 200);
    c.slowmo(SLAM - 40, SLAM + 560, 0.22);
    // Both forearms tip over together around the locked fists (equal and opposite turns keep
    // the hands joined), so the victim's hand is visibly driven into the table on their side.
    c.rot('hero', { 'arm-r-lower': GRIP['arm-r-lower'] + 88, torso: 27, head: 8 }, SLAM, 110, EASE.in);
    c.rot('victim', { 'arm-r-lower': GRIP['arm-r-lower'] - 88, torso: 21, head: -20 }, SLAM, 110, EASE.in);
    const PIN = SLAM + 110;
    c.shake(PIN, 10, 160);
    c.d.keys(c.prop('table'), [{ sy: 0.94 }, { sy: 1.02 }, { sy: 1 }], PIN, 300, { easing: EASE.out });
    // ...a held beat on the pinned hand, then the snap.
    const HIT = PIN + 140;
    c.flash(HIT);
    c.shake(HIT, 22, 460);
    c.impact('snap', HIT, 1100);
    c.d.init(c.prop('crack'), { o: 0, sx: 0.4, sy: 0.4 });
    c.d.keys(c.prop('crack'), [{ o: 1, sx: 1.5, sy: 1.5 }, { sx: 1.2, sy: 1.2 }, { sx: 1.3, sy: 1.3, o: 0 }], HIT, 820, { easing: EASE.out, offsets: [0.18, 0.75] });
    // The fold: the elbow pops, the forearm bends the wrong way, then flops like a wet noodle.
    c.expr('victim', 'ko', HIT);
    c.rot('victim', { 'arm-r-lower': -300, 'arm-r-upper': -100, 'hand-r': 60, head: -34 }, HIT, 90, EASE.out);
    c.cam(HIT + 520, 460, { s: 1 });
    const FLOP = HIT + 560;
    c.twKeys('victim', 'arm-r-lower', [{ r: -330 }, { r: -290 }, { r: -320 }], FLOP, 600, { easing: EASE.inOut });
    // Victim slides off the stool and under the table.
    c.rot('victim', { torso: -30, head: -30, 'arm-l-upper': 160, 'arm-l-lower': 20, 'leg-l-upper': -70, 'leg-r-upper': -60 }, FLOP, 300, EASE.in);
    c.moveKeys('victim', [{ x: 12, y: 40, r: -10 }, { x: 34, y: 108, r: -18 }], FLOP + 100, 500, { easing: EASE.in });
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
    celebrate(c, 'hero', H + 750);
    c.wrap(H + 1900);
  },
};
