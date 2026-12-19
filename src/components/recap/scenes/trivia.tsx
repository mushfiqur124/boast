// Trivia: final question, the loser's brain overheats, the winner smashes the buzzer, the
// loser's head pops into a cloud of question marks, and the winner moonwalks off.
import { Drop, INK, P, Puff, QMark, Spotlight } from '../art';
import { EASE } from '../director';
import type { SceneDef } from '../sceneKit';
import { FLOOR, crowdReact, duelIntro, duelLayout, pickV } from './common';

const PODIUM_Y = 452;
const HERO_X = 230;
const VICTIM_X = 490;
const TILES = ['#e21b3c', '#1368ce', '#ffa602', '#26890c'];
const CORRECT = 3;

function Podium({ x, color, buzzer }: { x: number; color: string; buzzer: string }) {
  return (
    <g>
      <rect x={x - 70} y={PODIUM_Y} width={140} height={FLOOR - PODIUM_Y + 30} rx={6} fill={color} stroke={INK} strokeWidth={3} />
      <rect x={x - 80} y={PODIUM_Y - 10} width={160} height={18} rx={5} fill="#f4f2ee" stroke={INK} strokeWidth={3} />
      <g transform={`translate(${x} ${PODIUM_Y - 10})`}>
        <P name={buzzer} origin="50% 100%">
          <path d="M-26 0a26 22 0 0 1 52 0z" fill="#e21b3c" stroke={INK} strokeWidth={3} />
          <path d="M-14 -10q6 -8 16 -8" stroke="#ffffff" strokeWidth={4} strokeLinecap="round" fill="none" />
        </P>
      </g>
    </g>
  );
}

export const trivia: SceneDef = {
  id: 'trivia',
  title: () => 'Final Question',
  // Between the question board (ends ~world y 215) and the contestants' heads.
  titleAt: { wy: 238, size: 0.1 },
  // The question board is part of the gag: keep it in frame above the contestants.
  focus: { x0: 80, x1: 640, y0: 14, y1: 600 },
  backdrop: { wall: '#1c0d45', floor: '#2b1466', floorY: FLOOR - 20 },
  layout: script =>
    duelLayout(script, {
      heroX: HERO_X,
      victimX: VICTIM_X,
      crowdMax: 2,
      victimProps: [
        {
          part: 'fx',
          node: (
            <g>
              <P name="sweatV" hidden>
                <Drop x={142} y={58} />
                <Drop x={58} y={66} s={0.8} />
              </P>
              <P name="smoke" hidden origin="100px 30px" box="view-box">
                <Puff x={84} y={26} r={16} fill="#bdb8c4" />
                <Puff x={112} y={10} r={20} fill="#d9d4cf" />
                <Puff x={96} y={-14} r={14} fill="#8f8a99" />
              </P>
            </g>
          ),
        },
        {
          part: 'torso',
          node: (
            <P name="qmarks" hidden origin="100px 120px" box="view-box">
              {[
                [100, 100, 1.4],
                [70, 84, 1],
                [132, 80, 1.1],
                [88, 52, 0.9],
                [118, 40, 1.2],
                [100, 12, 1],
                [60, 30, 0.8],
                [142, 20, 0.8],
              ].map(([x, y, s], i) => (
                <QMark key={i} x={x} y={y} s={s} fill={TILES[i % 4]} />
              ))}
            </P>
          ),
        },
        {
          part: 'torso',
          node: (
            <P name="popPuff" hidden origin="100px 80px" box="view-box">
              <Puff x={70} y={90} r={30} fill="#ffffff" />
              <Puff x={110} y={70} r={34} fill="#f4f2ee" />
            </P>
          ),
        },
      ],
    }),
  Back: () => (
    <g>
      {/* game-show set: question board, lights */}
      <Spotlight x={HERO_X} y={FLOOR - 20} w={260} color="#3a1f86" />
      <Spotlight x={VICTIM_X} y={FLOOR - 20} w={260} color="#3a1f86" />
      <g transform="translate(360 0)">
        <rect x={-220} y={20} width={440} height={64} rx={12} fill="#ffffff" stroke={INK} strokeWidth={3} />
        <text x={0} y={62} textAnchor="middle" fontSize={22} fontWeight={900} fontFamily="Montserrat, system-ui, sans-serif" fill={INK}>
          WHICH OF YOU IS THE IDIOT?
        </text>
        {TILES.map((color, i) => (
          <g key={color} transform={`translate(${(i % 2 ? 6 : -216)} ${96 + Math.floor(i / 2) * 50})`}>
            <P name={`tile${i}`} origin="50% 50%">
              <rect x={0} y={0} width={210} height={42} rx={8} fill={color} stroke={INK} strokeWidth={3} />
              <text x={105} y={28} textAnchor="middle" fontSize={17} fontWeight={900} fontFamily="Montserrat, system-ui, sans-serif" fill="#ffffff">
                {['Them', 'Also them', 'Still them', 'Definitely them'][i]}
              </text>
            </P>
          </g>
        ))}
      </g>
      {/* blinking marquee bulbs */}
      <P name="bulbs">
        {Array.from({ length: 18 }, (_, i) => (
          <circle key={i} cx={20 + i * 40} cy={210} r={7} fill={i % 2 ? '#ffd23f' : '#ffffff'} stroke={INK} strokeWidth={2} />
        ))}
      </P>
    </g>
  ),
  // Each podium wears its contestant's team colour.
  Front: ({ script }) => (
    <g>
      <Podium x={HERO_X + 30} color={script.heroes[0]?.color ?? '#1368ce'} buzzer="buzzerH" />
      <Podium x={VICTIM_X - 30} color={script.victims[0]?.color ?? '#e21b3c'} buzzer="buzzerV" />
    </g>
  ),
  impacts: script => [
    { id: 'think', text: 'thinking...', color: '#ffffff', burst: null, x: 72, y: 30, wy: 244, size: 0.055, rot: 4 },
    { id: 'bzz', text: pickV(script, 'bzz', ['BZZZT!', 'DING!', 'BWAMP!']), color: '#ffffff', burst: '#e21b3c', x: 38, y: 42, size: 0.16, rot: -8 },
    { id: 'correct', text: 'CORRECT', color: '#ffffff', burst: '#26890c', x: 50, y: 22, wy: 236, size: 0.11, rot: -3 },
    { id: 'pop', text: 'POP', color: '#ffd23f', burst: null, x: 66, y: 34, wy: 244, size: 0.15, rot: 10 },
    { id: 'moon', text: pickV(script, 'moon', ['hee-hee', 'too smart', 'bye bye']), color: '#ffffff', burst: null, x: 26, y: 30, wy: 244, size: 0.07, rot: -8 },
  ],
  play: c => {
    duelIntro(c, 1200);
    c.d.loop(c.prop('bulbs'), [{ o: 0.6 }, { o: 1 }], 0, 500, 18, 'steps(1)');
    // Step up to the podiums.
    c.pose('hero', 'hips', 1250, 260, EASE.back);
    c.expr('hero', 'smug', 1250);
    c.pose('victim', 'facepalm', 1300, 300, EASE.inOut, { 'arm-r-upper': -140, 'arm-r-lower': -120 });
    c.expr('victim', 'sad', 1300);
    c.props('tile').forEach((el, i) => {
      c.d.init(el, { sx: 0, sy: 0 });
      c.d.to(el, { sx: 1, sy: 1 }, 1350 + i * 110, 260, EASE.back);
    });

    // The victim's brain overheats.
    c.impact('think', 1900, 900);
    c.show(c.prop('sweatV'), 1900);
    c.d.loop(c.prop('sweatV'), [{ y: 10 }, { y: 0 }], 1900, 360, 9);
    c.twKeys('victim', 'hand-r', [{ r: -30 }, { r: 10 }], 1900, 160, { iterations: 6 });
    c.show(c.prop('smoke'), 2500, 200);
    c.d.loop(c.prop('smoke'), [{ y: -14, sx: 1.15, sy: 1.15 }, { y: 0, sx: 1, sy: 1 }], 2500, 500, 8);

    // Hero raises a hand... and smashes the buzzer.
    const UP = 2700;
    c.rot('hero', { 'arm-r-upper': -175, 'arm-r-lower': -10, torso: -6, head: -10 }, UP, 400, EASE.out);
    c.cam(UP + 200, 300, [{ s: 1.25, x: -80, y: -20 }, { s: 1.45, x: -110, y: 0 }, { s: 1.15, x: -50, y: -30 }][c.variant(3, 'cam')]);
    const SMASH = UP + 760;
    c.slowmo(SMASH - 60, SMASH + 360, 0.22);
    c.rot('hero', { 'arm-r-upper': -48, 'arm-r-lower': -40, torso: 22, head: 10 }, SMASH - 110, 110, EASE.in);
    c.d.keys(c.prop('buzzerH'), [{ sy: 0.45, sx: 1.25 }, { sy: 1, sx: 1 }], SMASH, 300, { easing: EASE.out, offsets: [0.3] });
    c.flash(SMASH);
    c.shake(SMASH, 22, 460);
    c.impact('bzz', SMASH, 600);
    c.expr('hero', 'happy', SMASH);
    c.cam(SMASH + 360, 400, { s: 1 });
    // Correct answer lights up, the rest go dark.
    c.props('tile').forEach((el, i) => {
      if (i === CORRECT) c.d.keys(el, [{ sx: 1.12, sy: 1.12 }, { sx: 1, sy: 1 }], SMASH + 400, 300, { iterations: 3 });
      else c.d.to(el, { o: 0.25 }, SMASH + 400, 200);
    });
    c.impact('correct', SMASH + 450, 800);
    crowdReact(c, 'h', 'cheer', SMASH + 300, 2200);

    // Victim: smoke billows, head shakes, POP.
    c.expr('victim', 'shocked', SMASH + 200);
    c.rot('victim', { 'arm-r-upper': -160, 'arm-l-upper': 160, 'arm-r-lower': -40, 'arm-l-lower': 40 }, SMASH + 300, 200, EASE.back);
    c.twKeys('victim', 'head', [{ r: -6, sx: 1.04 }, { r: 6, sx: 1 }], SMASH + 450, 80, { iterations: 8 });
    c.d.to(c.prop('smoke'), { sx: 1.8, sy: 1.8, y: -30 }, SMASH + 800, 500, EASE.in);
    const POP = SMASH + 1300;
    c.tw('victim', 'head', { sx: 1.6, sy: 1.6, o: 0 }, POP, 120, EASE.out);
    c.hide(c.prop('smoke'), POP, 80);
    c.show(c.prop('popPuff'), POP, 1);
    c.d.keys(c.prop('popPuff'), [{ sx: 1.6, sy: 1.6 }, { sx: 2.2, sy: 2.2, o: 0 }], POP, 500, { easing: EASE.out });
    c.d.init(c.prop('qmarks'), { o: 0, sx: 0.2, sy: 0.2 });
    c.d.to(c.prop('qmarks'), { o: 1, sx: 1.5, sy: 1.5 }, POP + 40, 300, EASE.back);
    c.d.loop(c.prop('qmarks'), [{ r: 8, y: -6 }, { r: -8, y: 0 }, { r: 0 }], POP + 360, 900, 4);
    c.impact('pop', POP, 600);
    c.shake(POP, 12, 260);
    crowdReact(c, 'v', 'shock', POP + 100);
    c.twKeys('victim', 'arm-r-upper', [{ r: -120 }, { r: -170 }], POP + 300, 300, { iterations: 5 });
    c.twKeys('victim', 'arm-l-upper', [{ r: 120 }, { r: 170 }], POP + 300, 300, { iterations: 5 });

    // Hero moonwalks: glide backwards, legs swapping heel-toe, hand on the head.
    const M = POP + 200;
    c.rot('hero', { torso: 0, head: -6, 'arm-r-upper': -168, 'arm-r-lower': -120, 'arm-l-upper': 40, 'arm-l-lower': -40 }, M, 260, EASE.back);
    c.impact('moon', M + 300, 900);
    for (let i = 0; i < 4; i++) {
      const t = M + 300 + i * 420;
      const a = i % 2 ? 'l' : 'r';
      const b = i % 2 ? 'r' : 'l';
      c.rot('hero', { [`leg-${a}-upper`]: -10, [`leg-${a}-lower`]: 50, [`foot-${a}`]: 40, [`leg-${b}-upper`]: 8, [`leg-${b}-lower`]: 0, [`foot-${b}`]: 0 }, t, 200, EASE.inOut);
    }
    // A short glide: narrow phone frames crop the sides of the set.
    c.move('hero', { x: -56 }, M + 300, 1700, 'linear');
    c.confetti(M + 400, false);
    c.rot('hero', { 'leg-l-upper': 0, 'leg-r-upper': 0, 'leg-l-lower': 0, 'leg-r-lower': 0, 'foot-l': 0, 'foot-r': 0 }, M + 2000, 200);
    c.pose('hero', 'point', M + 2100, 260, EASE.back);
    c.expr('hero', 'smug', M + 2100);
    c.wrap(M + 2450);
  },
};
