// Final battle: the Dawg Olympics champions charge the rest in an arena, everyone armed.
// Each lane is one fight: the loser swings first and whiffs, the winner winds up and lands
// it, a cartoon blood splat, a tooth, the loser timbers into a puddle. Name callouts say
// who did what to whom. Extra winners cheer from the back; extra losers run for it.
import { partOrigins } from '@/components/avatar/rigSpec';
import { Drop, INK, P } from '../art';
import { EASE } from '../director';
import { celebrate, runCycle, type ActorSpec, type ImpactSpec, type PlayCtx, type SceneDef } from '../sceneKit';
import type { RecapActor, RecapScript } from '../types';
import { pickV, squareUp } from './common';
import { sfx } from '@/lib/sound';

const BLOOD = '#d0021b';
const BLOOD_DARK = '#8c0012';
const MAX_LANES = 5;
const BACK_FLOOR = 452;
const BACK_H = 150;
/** Meeting points across the arena, front lane first. */
const LANE_DX = [0, -140, 140, -255, 255];

type Weapon = 'bat' | 'pan' | 'sword' | 'hammer' | 'noodle' | 'spatula';
const HERO_WEAPONS: Weapon[] = ['bat', 'sword', 'pan', 'hammer', 'bat'];
const VICTIM_WEAPONS: Weapon[] = ['noodle', 'spatula', 'noodle', 'spatula', 'noodle'];
const VERBS = ['BONKED', 'SMOKED', 'FOLDED', 'COOKED', 'CLOBBERED', 'DELETED', 'YEETED', 'BODIED', 'FLATTENED', 'DESTROYED'];

const first = (name: string) => (name.trim().split(/\s+/)[0] || name).toUpperCase();
const laneCount = (s: RecapScript) => Math.max(1, Math.min(MAX_LANES, s.heroes.length, s.victims.length));

function laneGeom(k: number) {
  const floor = 604 - k * 30;
  const h = 232 - k * 16;
  const xm = 360 + LANE_DX[k];
  return { floor, h, xm, hx: xm - h * 0.26, vx: xm + h * 0.26 };
}

const ink = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** A weapon hanging from the fist (grip at hx, 244 in rig units); it points along the arm. */
function WeaponArt({ hx, kind }: { hx: number; kind: Weapon }) {
  const y = 240;
  switch (kind) {
    case 'bat':
      return (
        <g>
          <path d={`M${hx - 5} ${y}L${hx + 5} ${y}L${hx + 12} ${y + 104}Q${hx} ${y + 118} ${hx - 12} ${y + 104}Z`} fill="#c98a4b" {...ink} />
          <rect x={hx - 6} y={y - 4} width={12} height={22} rx={3} fill="#2b2b33" {...ink} />
        </g>
      );
    case 'pan':
      return (
        <g>
          <rect x={hx - 5} y={y - 4} width={10} height={60} rx={4} fill="#2b2b33" {...ink} />
          <circle cx={hx} cy={y + 88} r={32} fill="#3d3d46" {...ink} />
          <circle cx={hx} cy={y + 88} r={22} fill="#5b5b68" />
        </g>
      );
    case 'sword':
      return (
        <g>
          <rect x={hx - 5} y={y - 6} width={10} height={26} rx={3} fill="#7a4a24" {...ink} />
          <rect x={hx - 22} y={y + 18} width={44} height={9} rx={3} fill="#f0b323" {...ink} />
          <path d={`M${hx - 8} ${y + 27}L${hx + 8} ${y + 27}L${hx + 8} ${y + 118}L${hx} ${y + 134}L${hx - 8} ${y + 118}Z`} fill="#e3e9f0" {...ink} />
          <path d={`M${hx} ${y + 32}L${hx} ${y + 120}`} stroke="#aab4c0" strokeWidth={2} />
        </g>
      );
    case 'hammer':
      return (
        <g>
          <rect x={hx - 5} y={y - 4} width={10} height={98} rx={3} fill="#b07a40" {...ink} />
          <rect x={hx - 30} y={y + 80} width={60} height={34} rx={5} fill="#8a8f99" {...ink} />
        </g>
      );
    case 'noodle':
      return <rect x={hx - 9} y={y - 6} width={18} height={130} rx={9} fill="#ff6fb5" {...ink} />;
    case 'spatula':
      return (
        <g>
          <rect x={hx - 4} y={y - 4} width={8} height={56} rx={3} fill="#2b2b33" {...ink} />
          <rect x={hx - 15} y={y + 50} width={30} height={34} rx={5} fill="#f2a33a" {...ink} />
        </g>
      );
  }
}

/** Lumpy cartoon splat around (x, y). */
function splatPath(x: number, y: number, r: number, seed: number) {
  const pts: string[] = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const wob = ((seed * 7 + i * 13) % 5) / 10;
    const rr = i % 2 ? r * (0.45 + wob * 0.3) : r * (0.85 + wob);
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

const heroKey = (k: number) => `fh${k}`;
const victimKey = (k: number) => `fv${k}`;

export const battle: SceneDef = {
  id: 'battle',
  title: () => 'Final Battle',
  titleAt: { wy: 210, size: 0.14 },
  backdrop: { wall: '#2a1037', floor: '#7a4a26', floorY: 470 },
  focus: { x0: 30, x1: 690, y0: 120, y1: 636 },
  layout: script => {
    const out: ActorSpec[] = [];
    const L = laneCount(script);
    for (let k = 0; k < L; k++) {
      const g = laneGeom(k);
      const hero = script.heroes[k];
      const victim = script.victims[k];
      out.push({
        key: heroKey(k), actor: hero, x: g.hx, floor: g.floor, h: g.h, facing: 'right', z: 30 - k * 4, tag: true,
        props: [{ part: 'hand-r', node: <WeaponArt hx={partOrigins(hero.traits.build)['hand-r'][0]} kind={HERO_WEAPONS[k]} /> }],
      });
      out.push({
        key: victimKey(k), actor: victim, x: g.vx, floor: g.floor, h: g.h, facing: 'left', z: 29 - k * 4, tag: true,
        props: [{ part: 'hand-r', node: <WeaponArt hx={partOrigins(victim.traits.build)['hand-r'][0]} kind={VICTIM_WEAPONS[k]} /> }],
      });
    }
    // Everyone else watches from the back: winners on the left, losers on the right.
    script.heroes.slice(L, L + 4).forEach((actor, i) => {
      out.push({ key: `xh${i}`, actor, x: 70 + i * 58, floor: BACK_FLOOR - (i % 2) * 10, h: BACK_H, facing: 'right', z: 2, tag: true, tagAbove: true });
    });
    script.victims.slice(L, L + 4).forEach((actor, i) => {
      out.push({ key: `xv${i}`, actor, x: 650 - i * 58, floor: BACK_FLOOR - (i % 2) * 10, h: BACK_H, facing: 'left', z: 2, tag: true, tagAbove: true });
    });
    return out;
  },
  Back: ({ script }) => (
    <g>
      <circle cx={600} cy={120} r={46} fill="#ffe9a8" stroke={INK} strokeWidth={3} />
      {/* arena wall with arches */}
      <rect x={-200} y={300} width={1120} height={172} fill="#5c2a45" stroke={INK} strokeWidth={3} />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M${-150 + i * 90} 472V372Q${-120 + i * 90} 330 ${-90 + i * 90} 372V472Z`} fill="#3a1630" stroke={INK} strokeWidth={3} />
      ))}
      <rect x={150} y={250} width={420} height={56} rx={10} fill="#ffd23f" stroke={INK} strokeWidth={3} />
      <text x={360} y={288} textAnchor="middle" fontWeight={900} fontSize={30} fill={INK} style={{ fontFamily: 'Montserrat, system-ui, sans-serif' }}>
        {script.activityName.toUpperCase().slice(0, 26)}
      </text>
    </g>
  ),
  Front: ({ script }) => {
    const L = laneCount(script);
    return (
      <g>
        {Array.from({ length: L }, (_, k) => {
          const g = laneGeom(k);
          const headY = g.floor - g.h * 0.8;
          const puddleX = g.vx + g.h * 0.55;
          return (
            <g key={k}>
              <P name={`puddle${k}`} hidden origin="50% 50%">
                <path d={splatPath(puddleX, g.floor - 4, 46, k).replace(/(\d+\.\d) (\d+\.\d)/g, (_, a, b) => `${a} ${(g.floor - 4 + (Number(b) - (g.floor - 4)) * 0.22).toFixed(1)}`)} fill={BLOOD} stroke={INK} strokeWidth={2.5} />
              </P>
              <P name={`splat${k}`} hidden origin="50% 50%">
                <path d={splatPath(g.vx - 8, headY, 34, k + 3)} fill={BLOOD} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
                <path d={splatPath(g.vx - 14, headY - 6, 12, k + 5)} fill="#ff4d5e" />
              </P>
              {[0, 1, 2, 3, 4, 5].map(i => (
                <P key={i} name={`drop${k}-${i}`} hidden>
                  <Drop x={g.vx - 8} y={headY} s={0.9 + (i % 3) * 0.35} fill={i % 2 ? BLOOD : BLOOD_DARK} />
                </P>
              ))}
              <P name={`tooth${k}`} hidden>
                <path d={`M${g.vx - 4} ${headY + 10}q6 -3 10 0q2 8 -2 12q-3 -4 -6 0q-4 -4 -2 -12z`} fill="#ffffff" stroke={INK} strokeWidth={2.2} />
              </P>
            </g>
          );
        })}
      </g>
    );
  },
  impacts: script => {
    const L = laneCount(script);
    const out: ImpactSpec[] = [
      { id: 'fight', text: pickV(script, 'fight', ['FIGHT!', 'CHARGE!', 'WAR!']), color: '#ffffff', burst: '#e21b3c', x: 50, y: 30, wy: 250, size: 0.16, rot: -6 },
    ];
    for (let k = 0; k < L; k++) {
      const g = laneGeom(k);
      const verb = VERBS[(script.seed + k * 3) % VERBS.length];
      out.push({
        id: `hit${k}`,
        text: `${first(script.heroes[k].name)} ${verb} ${first(script.victims[k].name)}`,
        color: '#ffd23f',
        burst: null,
        x: Math.max(30, Math.min(68, (g.xm / 720) * 100)),
        y: 30,
        wy: 150 + (k % 2) * 46,
        size: 0.06,
        rot: k % 2 ? 5 : -5,
      });
    }
    if (script.victims.length > L) out.push({ id: 'flee', text: 'THE REST RAN AWAY', color: '#ffffff', burst: null, x: 74, y: 40, wy: 330, size: 0.045, rot: 4 });
    out.push({ id: 'win', text: `${script.winnerLabel.toUpperCase()} WIN`, color: '#ffd23f', burst: '#1368ce', x: 50, y: 28, wy: 170, size: 0.1, rot: -4 });
    return out;
  },
  play: (c: PlayCtx) => {
    const L = laneCount(c.script);
    const fighters = Array.from({ length: L }, (_, k) => [heroKey(k), victimKey(k)]).flat();

    // Charge in from both sides.
    const CHARGE = 1250;
    fighters.forEach(k => c.move(k, { x: -440 }, 0, 1, EASE.linear));
    fighters.forEach((k, i) => {
      c.move(k, { x: 0 }, CHARGE + (i % 3) * 40, 700, EASE.out);
      runCycle(c, k, CHARGE + (i % 3) * 40, 700, 240, 1.1);
      c.expr(k, 'angry', CHARGE);
    });
    c.keys('xh').forEach((k, i) => c.hop(k, [{ y: -18 }, { y: 0 }], CHARGE + i * 80, 380, { iterations: 14, easing: EASE.inOut }));
    c.keys('xh').forEach(k => c.pose(k, 'cheer', CHARGE, 220, EASE.back));
    c.keys('xv').forEach(k => c.expr(k, 'nervous', CHARGE));

    const CLASH = CHARGE + 760;
    c.shake(CLASH, 22, 420);
    c.flash(CLASH);
    c.impact('fight', CLASH, 650);
    c.d.cue(CLASH, () => sfx('crash'), true);
    fighters.forEach(k => c.rot(k, { 'leg-l-upper': 0, 'leg-l-lower': 0, 'leg-r-upper': 0, 'leg-r-lower': 0, torso: 0 }, CLASH, 160, EASE.out));

    // Losers in the back panic and leg it off the right edge.
    c.keys('xv').forEach((k, i) => {
      const t = CLASH + 500 + i * 120;
      c.expr(k, 'shocked', t - 200);
      c.move(k, { x: -460 }, t, 1100, EASE.in);
      runCycle(c, k, t, 1100, 220, 1);
    });
    if (c.keys('xv').length) c.impact('flee', CLASH + 900, 900);

    let last = CLASH;
    for (let k = 0; k < L; k++) {
      const H = heroKey(k);
      const V = victimKey(k);
      const T = CLASH + 450 + k * 760;
      squareUp(c, H, CLASH + 120, T - CLASH);
      squareUp(c, V, CLASH + 120, T - CLASH);

      // The loser swings first... and whiffs.
      c.rot(V, { 'arm-r-upper': -205, 'arm-r-lower': -10, torso: -10 }, T, 170, EASE.out);
      c.rot(V, { 'arm-r-upper': -70, 'arm-r-lower': -4, torso: 16 }, T + 170, 130, EASE.in);
      c.move(V, { x: 20 }, T + 170, 130, EASE.in);
      c.hop(H, [{ y: 44, sy: 0.88 }], T + 160, 120, { easing: EASE.out });
      c.rot(H, { torso: 24, head: 12 }, T + 160, 120);
      c.hop(H, [{ y: 0, sy: 1 }], T + 330, 160, { easing: EASE.back });
      c.expr(H, 'smug', T + 340);
      c.expr(V, 'nervous', T + 360);

      // The winner winds up and lands it.
      c.rot(H, { 'arm-r-upper': -215, 'arm-r-lower': -6, torso: -18, head: -8 }, T + 380, 200, EASE.out);
      c.move(H, { x: -12 }, T + 380, 200);
      c.rot(H, { 'arm-r-upper': -55, 'arm-r-lower': -4, torso: 22, head: 8 }, T + 600, 110, EASE.in);
      c.move(H, { x: 26 }, T + 600, 110, EASE.in);
      const HIT = T + 710;
      c.shake(HIT, 18, 380);
      if (k === L - 1) c.flash(HIT);
      c.impact(`hit${k}`, HIT, 700);
      c.d.cue(HIT + 40, () => sfx('thud', 0.8), true);

      // Cartoon gore: a splat, flying drops, a tooth.
      const splat = c.prop(`splat${k}`);
      c.show(splat, HIT, 1);
      c.d.keys(splat, [{ sx: 0.2, sy: 0.2 }, { sx: 1.25, sy: 1.25 }, { sx: 1, sy: 1, o: 0 }], HIT, 900, { easing: EASE.out, offsets: [0.25] });
      c.props(`drop${k}-`).forEach((el, i) => {
        const dx = [70, 120, 40, 150, 95, 20][i];
        const up = [-110, -70, -150, -40, -95, -130][i];
        const fall = 110 + (i % 3) * 30;
        c.show(el, HIT, 1);
        c.d.keys(el, [{ x: dx * 0.5, y: up }, { x: dx, y: fall, o: 0.9 }], HIT, 700, { easing: EASE.inOut, offsets: [0.4] });
      });
      if (k % 2 === 0) {
        const tooth = c.prop(`tooth${k}`);
        c.show(tooth, HIT + 20, 1);
        c.d.keys(tooth, [{ x: 50, y: -130, r: 360 }, { x: 120, y: 160, r: 900 }], HIT + 20, 1000, { easing: EASE.inOut, offsets: [0.4] });
      }

      // Timber.
      c.expr(V, 'ko', HIT);
      c.rot(V, { head: -38, torso: -18, 'arm-l-upper': 120, 'arm-r-upper': -140, 'arm-l-lower': 30, 'arm-r-lower': -30 }, HIT, 160, EASE.out);
      c.moveKeys(V, [{ x: -40, r: -22 }, { x: -34, r: -14 }, { x: -14, r: 88, y: -8 }], HIT, 820, { easing: EASE.in, offsets: [0.3, 0.55] });
      const LAND = HIT + 820;
      c.shake(LAND, 8, 220);
      const puddle = c.prop(`puddle${k}`);
      c.show(puddle, LAND, 1);
      c.d.keys(puddle, [{ sx: 0.1, sy: 0.1 }, { sx: 1, sy: 1 }], LAND, 900, { easing: EASE.out });
      c.rot(V, { head: -10, 'arm-l-upper': 150, 'arm-r-upper': -165, 'arm-l-lower': 0, 'arm-r-lower': 0 }, LAND, 200, EASE.back);
      c.twKeys(V, 'fx', [{ r: 360 }], LAND, 900, { iterations: 4, easing: EASE.linear });
      c.twKeys(V, 'leg-r-lower', [{ r: 30 }, { r: 0 }], LAND + 300, 220, { iterations: 5 });

      // The winner poses over them.
      c.rot(H, { torso: 0, head: -6 }, HIT + 300, 260);
      c.pose(H, 'flex', HIT + 420, 260, EASE.back);
      c.expr(H, 'smug', HIT + 420);
      last = LAND;
    }

    // Everyone on the winning side celebrates; the final word.
    const END = last + 300;
    for (let k = 0; k < L; k++) celebrate(c, heroKey(k), END + k * 90);
    c.keys('xh').forEach((k, i) => celebrate(c, k, END + i * 70, 2));
    c.impact('win', END + 150, 1500);
    c.confetti(END + 150, true);
    c.wrap(END + 1900);
  },
};

/** The final battle for the Dawg Olympics: the champions against everyone else. */
export function buildBattleScript(input: {
  competitionName: string;
  winner: { id: string; name: string; score: number };
  others: { id: string; name: string; score: number }[];
  heroes: RecapActor[];
  victims: RecapActor[];
}): RecapScript | null {
  const { winner, others, heroes, victims } = input;
  if (!heroes.length || !victims.length) return null;
  const loserLabel = others.length === 1 ? others[0].name : 'Everyone else';
  return {
    v: 1,
    scene: 'battle',
    seed: [...winner.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 1000, 7),
    activityId: null,
    activityName: input.competitionName || 'Dawg Olympics',
    format: 'score',
    mode: 'team',
    tie: false,
    heroes,
    victims,
    field: [],
    winnerLabel: winner.name,
    winnerSub: null,
    loserLabel,
    loserSub: others.length > 1 ? others.map(o => o.name).join(', ') : null,
    scoreLine: null,
    margin: null,
    lines: [],
    teamLines: [winner, ...others].map((t, i) => ({ label: t.name, value: `${t.score} pts`, points: t.score, tone: i === 0 ? 'win' : 'lose' })),
    facts: { scene: 'battle', activity: input.competitionName || 'Dawg Olympics', format: 'score', mode: 'team', tie: false, winner: winner.name, loser: loserLabel },
  };
}
