// Team win: winners shake up their cans, hose everyone down and dogpile; losers sit in their
// own personal rainstorm while one of them plays the sad trombone.
import { partOrigins } from '@/components/avatar/rigSpec';
import { Can, Drop, INK, P } from '../art';
import { EASE } from '../director';
import type { ActorSpec, PlayCtx, SceneDef } from '../sceneKit';
import { FLOOR, pickV } from './common';

const H = 214;
// Packed tight so a full 4v4 still fits a phone without losing anyone off the edges.
const HERO_XS = [210, 146, 274, 88];
const VICTIM_XS = [524, 588, 460, 646];
const BEER = '#f2d04a';
/** Where the dogpile lands (feet end; bodies lie to the left). */
const PILE_X = 330;

const heroKey = (i: number) => (i === 0 ? 'hero' : `h${i}`);
const victimKey = (i: number) => (i === 0 ? 'victim' : `v${i}`);

function Spray({ hx, name }: { hx: number; name: string }) {
  // Drawn "below" the hand in hand space: when the arm points up, it sprays up.
  return (
    <P name={name} hidden origin={`${hx}px 262px`} box="view-box">
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i - 4) * 0.16;
        const d = 34 + (i % 3) * 22;
        return <Drop key={i} x={hx + Math.sin(a) * d} y={262 + Math.cos(a) * d} s={0.8 + (i % 2) * 0.4} fill={i % 3 ? BEER : '#ffffff'} />;
      })}
    </P>
  );
}

function Trombone() {
  // At the mouth, pointing forward. The slide is a separate prop.
  return (
    <P name="trombone" hidden>
      <path d="M118 108L196 108M118 116L196 116" stroke="#e0b23c" strokeWidth={5} strokeLinecap="round" />
      <path d="M118 108L196 108M118 116L196 116" stroke={INK} strokeWidth={1.4} strokeLinecap="round" />
      <path d="M190 112l30 -18l0 36z" fill="#e0b23c" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <P name="slide">
        <path d="M140 122L184 122L184 132L140 132" fill="none" stroke="#e0b23c" strokeWidth={5} strokeLinecap="round" />
        <path d="M140 122L184 122L184 132L140 132" fill="none" stroke={INK} strokeWidth={1.4} />
      </P>
    </P>
  );
}

export const teamWin: SceneDef = {
  id: 'teamwin',
  title: script => `${script.winnerLabel} win`,
  backdrop: { wall: '#ffb347', floor: '#5aa83c', floorY: FLOOR - 30 },
  // Everyone on both sides, the sun and the storm cloud: the frame hugs the two teams.
  focus: script => {
    const n = Math.min(4, Math.max(1, script.heroes.length));
    const m = Math.min(4, Math.max(1, script.victims.length));
    const half = H * 0.3;
    return { x0: Math.min(80, Math.min(...HERO_XS.slice(0, n)) - half), x1: Math.max(640, Math.max(...VICTIM_XS.slice(0, m)) + half), y0: 40, y1: 600 };
  },
  layout: script => {
    const out: ActorSpec[] = [];
    script.heroes.slice(0, 4).forEach((actor, i) => {
      const hx = partOrigins(actor.traits.build)['hand-r'][0];
      out.push({
        key: heroKey(i),
        actor,
        x: HERO_XS[i],
        floor: FLOOR - (i % 2) * 10,
        h: H,
        facing: 'right',
        z: 6 - i,
        props: [
          { part: 'hand-r', node: <Can hx={hx} name={`can${i}`} color={['#1368ce', '#26890c', '#e21b3c', '#7b3fe4'][i]} /> },
          { part: 'hand-r', node: <Spray hx={hx} name={`spray${i}`} /> },
        ],
      });
    });
    script.victims.slice(0, 4).forEach((actor, i) => {
      out.push({
        key: victimKey(i),
        actor,
        x: VICTIM_XS[i],
        floor: FLOOR - (i % 2) * 10,
        h: H,
        facing: 'left',
        z: 6 - i,
        props: i === 0 ? [{ part: 'head', node: <Trombone /> }] : undefined,
      });
    });
    return out;
  },
  Back: () => (
    <g>
      {/* sunny side */}
      <circle cx={120} cy={90} r={56} fill="#ffe066" stroke={INK} strokeWidth={3} />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI / 5) * i;
        return <path key={i} d={`M${120 + Math.cos(a) * 70} ${90 + Math.sin(a) * 70}L${120 + Math.cos(a) * 92} ${90 + Math.sin(a) * 92}`} stroke={INK} strokeWidth={4} strokeLinecap="round" />;
      })}
      <rect x={-2000} y={FLOOR - 30} width={4720} height={14} fill="#4a8f30" />
      {/* the storm moves in over the losers */}
      <P name="storm" hidden>
        <rect x={372} y={-2000} width={2400} height={2000 + FLOOR - 30} fill="#5b6475" />
        <rect x={372} y={FLOOR - 30} width={2400} height={2000} fill="#3f6b35" />
        <rect x={366} y={-2000} width={10} height={4000} fill={INK} />
      </P>
    </g>
  ),
  Front: () => (
    <g>
      <P name="rain" hidden>
        <P name="rainFall">
          {Array.from({ length: 40 }, (_, i) => {
            const x = 390 + ((i * 53) % 340);
            const y = 150 + ((i * 97) % 420) - 420;
            return <path key={i} d={`M${x} ${y}l-6 26`} stroke="#9fd3ff" strokeWidth={4} strokeLinecap="round" />;
          })}
          {Array.from({ length: 40 }, (_, i) => {
            const x = 390 + ((i * 53) % 340);
            const y = 150 + ((i * 97) % 420);
            return <path key={`b${i}`} d={`M${x} ${y}l-6 26`} stroke="#9fd3ff" strokeWidth={4} strokeLinecap="round" />;
          })}
        </P>
      </P>
      <g transform="translate(40 -40)">
        <P name="cloud" hidden origin="50% 50%">
          <path
            d="M400 170a40 40 0 0 1 50 -44a56 56 0 0 1 104 -10a46 46 0 0 1 84 14a40 40 0 0 1 20 74l-236 0a36 36 0 0 1 -22 -34z"
            fill="#3d4352"
            stroke={INK}
            strokeWidth={3}
          />
          <path d="M520 214l-16 30l16 0l-14 32" fill="none" stroke="#ffd23f" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
        </P>
      </g>
    </g>
  ),
  impacts: script => [
    { id: 'pop', text: 'PSSHHH', color: '#ffffff', burst: '#1368ce', x: 28, y: 30, size: 0.1, rot: -8 },
    { id: 'pile', text: pickV(script, 'pile', ['DOGPILE!', 'PILE ON!', 'SQUISH!']), color: '#ffd23f', burst: '#e21b3c', x: 28, y: 44, size: 0.12, rot: -6 },
    { id: 'champs', text: pickV(script, 'champs', ['CHAMPS', 'WINNERS', 'UNDEFEATED']), color: '#ffd23f', burst: '#26890c', x: 28, y: 30, size: 0.11, rot: -5 },
    { id: 'w1', text: 'wah', color: '#ffffff', burst: null, x: 66, y: 34, size: 0.07, rot: 6 },
    { id: 'w2', text: 'wah', color: '#ffffff', burst: null, x: 74, y: 40, size: 0.06, rot: 18 },
    { id: 'w3', text: 'wahhhh', color: '#ffffff', burst: null, x: 80, y: 50, size: 0.05, rot: 38 },
    { id: 'losers', text: `${script.loserLabel}...`, color: '#cfd6e3', burst: null, x: 72, y: 24, size: 0.06, rot: -4 },
  ],
  play: c => {
    const heroes = c.keys('h').filter(k => k === 'hero' || /^h\d$/.test(k));
    const victims = c.keys('v').filter(k => k === 'victim' || /^v\d$/.test(k));
    // Pop in from both sides.
    heroes.forEach((k, i) => {
      c.move(k, { x: -260 }, 0, 1);
      c.move(k, { x: 0 }, 60 * i, 700, EASE.back);
    });
    victims.forEach((k, i) => {
      c.move(k, { x: -260 }, 0, 1);
      c.move(k, { x: 0 }, 100 + 60 * i, 700, EASE.back);
    });

    // Winners: cans up, shake them, spray.
    heroes.forEach((k, i) => {
      const t = 1000 + i * 70;
      c.expr(k, 'happy', t);
      c.rot(k, { 'arm-r-upper': -165, 'arm-r-lower': -6, 'arm-l-upper': 140, 'arm-l-lower': 20, head: -8 }, t, 260, EASE.back);
      c.twKeys(k, 'arm-r-lower', [{ r: -26 }, { r: 10 }], t + 260, 120, { iterations: 4 });
      c.hop(k, [{ y: -26 }, { y: 0 }], t, 380, { iterations: 4 });
    });
    const SPRAY = 1800;
    c.impact('pop', SPRAY, 500);
    heroes.forEach((k, i) => {
      const s = c.prop(`spray${i}`);
      c.d.init(s, { o: 0, sx: 0.3, sy: 0.3 });
      c.d.keys(s, [{ o: 1, sx: 1.5, sy: 1.5 }, { sx: 1.9, sy: 1.8 }, { sx: 1.4, sy: 1.6 }, { sx: 1.9, sy: 1.8, o: 0 }], SPRAY + i * 60, 900, { easing: EASE.inOut });
      c.twKeys(k, 'arm-r-upper', [{ r: -150 }, { r: -190 }, { r: -165 }], SPRAY + i * 60, 900, { easing: EASE.inOut });
    });
    c.confetti(SPRAY + 100);

    // Dogpile on the captain.
    const PILE = 2900;
    c.impact('pile', PILE + 300, 800);
    c.rot('hero', { 'arm-r-upper': -150, 'arm-l-upper': 150, 'arm-l-lower': 0, 'arm-r-lower': 0, 'leg-l-upper': 20, 'leg-r-upper': -10 }, PILE, 200);
    c.move('hero', { x: PILE_X - HERO_XS[0], r: -90, y: -16 }, PILE, 300, EASE.in);
    c.expr('hero', 'shocked', PILE);
    heroes.slice(1).forEach((k, i) => {
      const spec = c.specs.find(s => s.key === k)!;
      const dx = PILE_X - 26 * i - spec.x;
      const t = PILE + 140 + i * 130;
      c.expr(k, 'happy', t);
      c.rot(k, { 'arm-r-upper': -170, 'arm-l-upper': 170, 'leg-l-upper': 30, 'leg-r-upper': -30 }, t, 150);
      c.moveKeys(k, [{ x: dx * 0.5, y: -150, r: -50 }, { x: dx, y: -44 - i * 34, r: -90 + (i % 2 ? -8 : 6) }], t, 460, { easing: EASE.inOut, offsets: [0.5] });
      c.shake(t + 460, 8 + i * 3, 220);
    });
    // The pile wriggles, cans still up.
    heroes.forEach((k, i) => c.twKeys(k, 'leg-l-lower', [{ r: 60 }, { r: 0 }], PILE + 900 + i * 60, 260, { iterations: 6 }));
    heroes.forEach((k, i) => c.twKeys(k, 'arm-r-upper', [{ r: -120 }, { r: -170 }], PILE + 900 + i * 80, 300, { iterations: 5 }));
    c.expr('hero', 'happy', PILE + 900);
    // ...then the pile springs back up into a victory line, cans in the air, so the last frame
    // reads as a celebration rather than a heap of KO'd winners.
    const UP = PILE + 2600;
    const STAND_XS = [240, 172, 308, 104];
    heroes.forEach((k, i) => {
      const spec = c.specs.find(s => s.key === k)!;
      const t = UP + i * 90;
      c.moveKeys(k, [{ x: STAND_XS[i] - spec.x, y: -40, r: -10 }, { x: STAND_XS[i] - spec.x, y: 0, r: 0 }], t, 420, { easing: EASE.out, offsets: [0.6] });
      c.pose(k, 'cheer', t + 120, 260, EASE.back);
      c.expr(k, 'happy', t + 120);
      c.hop(k, [{ y: -22 }, { y: 0 }], t + 460, 360, { iterations: 3, easing: EASE.inOut });
    });
    c.impact('champs', UP + 300, 1000);
    c.confetti(UP + 400);
    c.wrap(UP + 1500);

    // Losers: the storm rolls in, everyone sits down in it.
    const ST = 1300;
    c.show(c.prop('storm'), ST, 300);
    c.d.init(c.prop('cloud'), { o: 0, y: -200 });
    c.d.to(c.prop('cloud'), { o: 1, y: 0 }, ST, 500, EASE.back);
    c.show(c.prop('rain'), ST + 400, 200);
    c.d.loop(c.prop('rainFall'), [{ y: 420 }], ST + 400, 700, 9, 'linear');
    c.d.loop(c.prop('cloud'), [{ x: 6 }, { x: -6 }, { x: 0 }], ST + 600, 600, 9);
    c.impact('losers', ST + 500, 900);
    victims.forEach((k, i) => {
      const t = ST + 500 + i * 120;
      c.expr(k, 'sad', t);
      c.rot(k, { 'leg-l-upper': -88, 'leg-r-upper': -82, 'leg-l-lower': 14, 'leg-r-lower': 8, 'arm-l-upper': -40, 'arm-r-upper': -46, 'arm-l-lower': -40, 'arm-r-lower': -46, head: 22, torso: 10 }, t, 400, EASE.inOut);
      c.move(k, { y: 62 }, t, 400, EASE.in);
      c.twKeys(k, 'torso', [{ r: 14 }, { r: 8 }], t + 600, 900, { iterations: 5 });
    });

    // Sad trombone.
    const TB = 2600;
    const tb = c.prop('trombone');
    c.show(tb, TB, 120);
    c.rot('victim', { 'arm-r-upper': -100, 'arm-r-lower': -50, head: 0 }, TB, 200);
    tromboneNotes(c, TB + 300);
  },
};

function tromboneNotes(c: PlayCtx, at: number) {
  const slide = c.prop('slide');
  const ids = ['w1', 'w2', 'w3'];
  ids.forEach((id, i) => {
    const t = at + i * 520;
    c.d.keys(slide, [{ x: 18 + i * 12 }, { x: 4 }], t, 480, { easing: EASE.inOut });
    c.twKeys('victim', 'head', [{ r: 8 + i * 6 }, { r: 2 }], t, 480);
    c.impact(id, t, i === 2 ? 1200 : 420);
  });
  // The last note droops the whole body.
  c.rot('victim', { torso: 24, head: 30 }, at + 1560, 900, EASE.inOut);
}
