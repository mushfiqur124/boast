// Final battle: the Dawg Olympics champions charge the rest in an arena, armed to the teeth.
// The winners bring an AK, an RPG, Semtex and a pistol; the losers bring pool noodles and
// water pistols. Each lane is one fight: the loser fires first and whiffs, the winner lights
// them up (tracers, a rocket, a sticky bomb that beeps), cartoon blood, the loser flies or
// drops into a puddle. Callouts say who did what to whom. Extra winners cheer from the back;
// extra losers run for it.
import { partOrigins } from '@/components/avatar/rigSpec';
import { Drop, INK, P } from '../art';
import { EASE } from '../director';
import { celebrate, runCycle, type ActorSpec, type ImpactSpec, type PlayCtx, type SceneDef } from '../sceneKit';
import type { RecapActor, RecapScript } from '../types';
import { pickV, squareUp } from './common';
import { sfx } from '@/lib/sound';

const BLOOD = '#d0021b';
const BLOOD_DARK = '#8c0012';
const FIRE = '#ff8a00';
const FIRE_CORE = '#ffe14d';
const MAX_LANES = 5;
const BACK_FLOOR = 452;
const BACK_H = 150;
/** Meeting points across the arena, front lane first. */
const LANE_DX = [0, -40, 40, -20, 20];
/** Sideline spots (world x) and how far back they stand. */
const SIDE_STEP = 44;
const SIDE_SCALE = 0.62;
const SIDE_LIFT = -40;

type Gun = 'ak' | 'rpg' | 'semtex' | 'pistol';
type Toy = 'noodle' | 'water' | 'spatula';
const HERO_WEAPONS: Gun[] = ['ak', 'rpg', 'semtex', 'pistol', 'ak'];
const VICTIM_WEAPONS: Toy[] = ['noodle', 'water', 'spatula', 'water', 'noodle'];
const VERBS: Record<Gun, string[]> = {
  ak: ['SWISS-CHEESED', 'LIT UP', 'AIRED OUT'],
  rpg: ['LAUNCHED', 'SENT', 'DELETED'],
  semtex: ['STICKY-BOMBED', 'GIFT-WRAPPED', 'DETONATED'],
  pistol: ['CAPPED', 'POPPED', 'CLAPPED'],
};
const SOUND_WORD: Record<Gun, string[]> = {
  ak: ['BRRRRT!', 'RAT-A-TAT!'],
  rpg: ['KABOOM!', 'BOOM!'],
  semtex: ['BEEP... BOOM!', 'KA-BLAM!'],
  pistol: ['PEW PEW!', 'BLAM!'],
};
const EXPLODES = (g: Gun) => g === 'rpg' || g === 'semtex';

const first = (name: string) => (name.trim().split(/\s+/)[0] || name).toUpperCase();
const laneCount = (s: RecapScript) => Math.max(1, Math.min(MAX_LANES, s.heroes.length, s.victims.length));

function laneGeom(k: number) {
  // Every fight happens centre stage, one at a time; the rest wait on the sidelines.
  const floor = 600;
  const h = 228;
  const u = h / 360;
  const xm = 360 + LANE_DX[k];
  const hx = xm - h * 0.62;
  const vx = xm + h * 0.62;
  return {
    floor, h, u, xm, hx, vx,
    /** Where the shots leave the barrel, and where they land. */
    muzzle: { x: hx + 270 * u, y: floor - h + 140 * u },
    chest: { x: vx - 10 * u, y: floor - h + 175 * u },
    head: { x: vx - 8 * u, y: floor - h + 80 * u },
  };
}

const ink = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** A weapon in the fist (grip at hx, 244 in rig units); it points along the arm. */
function GunArt({ hx, kind, k }: { hx: number; kind: Gun; k: number }) {
  const y = 238;
  const flash = (at: number, r: number) => (
    <P name={`muzzle${k}`} hidden origin={`${hx}px ${at}px`} box="view-box">
      <path d={starPath(hx, at + r * 0.6, r, r * 0.45, 9)} fill={FIRE_CORE} stroke={FIRE} strokeWidth={4} strokeLinejoin="round" />
    </P>
  );
  switch (kind) {
    case 'ak':
      return (
        <g>
          <path d={`M${hx - 8} ${y - 34}L${hx + 8} ${y - 34}L${hx + 12} ${y - 2}L${hx - 12} ${y - 2}Z`} fill="#8a5a2b" {...ink} />
          <rect x={hx - 10} y={y - 4} width={20} height={70} rx={3} fill="#2f3138" {...ink} />
          <path d={`M${hx + 9} ${y + 28}q26 8 30 42l-14 4q-4 -24 -18 -30z`} fill="#3d4048" {...ink} />
          <rect x={hx - 8} y={y + 64} width={16} height={40} rx={3} fill="#8a5a2b" {...ink} />
          <rect x={hx - 4} y={y + 102} width={8} height={52} fill="#2f3138" {...ink} />
          {flash(y + 154, 26)}
        </g>
      );
    case 'rpg':
      return (
        <g>
          <rect x={hx - 11} y={y - 60} width={22} height={170} rx={4} fill="#5b6b2f" {...ink} />
          <rect x={hx - 5} y={y + 8} width={10} height={22} fill="#2f3138" {...ink} />
          <P name={`warhead${k}`}>
            <path d={`M${hx - 14} ${y + 110}L${hx + 14} ${y + 110}L${hx + 9} ${y + 140}L${hx} ${y + 156}L${hx - 9} ${y + 140}Z`} fill="#7c8a3e" {...ink} />
          </P>
          {flash(y + 150, 30)}
        </g>
      );
    case 'semtex':
      return (
        <P name={`held${k}`}>
          <rect x={hx - 15} y={y - 2} width={30} height={22} rx={4} fill="#e8d9a8" {...ink} />
          <rect x={hx - 15} y={y + 6} width={30} height={5} fill="#d0021b" />
          <circle cx={hx + 9} cy={y - 4} r={4} fill="#ff2a2a" stroke={INK} strokeWidth={2} />
        </P>
      );
    case 'pistol':
      return (
        <g>
          <rect x={hx - 7} y={y - 6} width={14} height={34} rx={3} fill="#2f3138" {...ink} />
          <rect x={hx - 9} y={y + 26} width={18} height={44} rx={3} fill="#4a4d57" {...ink} />
          {flash(y + 70, 18)}
        </g>
      );
  }
}

function ToyArt({ hx, kind }: { hx: number; kind: Toy }) {
  const y = 240;
  if (kind === 'noodle') return <rect x={hx - 9} y={y - 6} width={18} height={130} rx={9} fill="#ff6fb5" {...ink} />;
  if (kind === 'spatula')
    return (
      <g>
        <rect x={hx - 4} y={y - 4} width={8} height={56} rx={3} fill="#2b2b33" {...ink} />
        <rect x={hx - 15} y={y + 50} width={30} height={34} rx={5} fill="#f2a33a" {...ink} />
      </g>
    );
  return (
    <g>
      <rect x={hx - 7} y={y - 6} width={14} height={30} rx={4} fill="#26c6da" {...ink} />
      <rect x={hx - 10} y={y + 22} width={20} height={36} rx={6} fill="#ffeb3b" {...ink} />
      <circle cx={hx} cy={y + 36} r={6} fill="#26c6da" stroke={INK} strokeWidth={2} />
    </g>
  );
}

function starPath(x: number, y: number, r: number, inner: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const rr = i % 2 ? inner : r;
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

/** Lumpy cartoon splat around (x, y), squashed vertically by `sy`. */
function splatPath(x: number, y: number, r: number, seed: number, sy = 1) {
  const pts: string[] = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const wob = ((seed * 7 + i * 13) % 5) / 10;
    const rr = i % 2 ? r * (0.45 + wob * 0.3) : r * (0.85 + wob);
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr * sy).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

const heroKey = (k: number) => `fh${k}`;
const victimKey = (k: number) => `fv${k}`;
/** Where a beaten loser ends up lying: explosions throw them further. */
const restX = (k: number) => {
  const g = laneGeom(k);
  return g.vx + (EXPLODES(HERO_WEAPONS[k]) ? 130 : 14) + g.h * 0.55;
};

export const battle: SceneDef = {
  id: 'battle',
  title: () => 'Final Battle',
  titleAt: { wy: 210, size: 0.14 },
  backdrop: { wall: '#2a1037', floor: '#7a4a26', floorY: 470 },
  focus: { x0: 20, x1: 700, y0: 110, y1: 636 },
  layout: script => {
    const out: ActorSpec[] = [];
    const L = laneCount(script);
    for (let k = 0; k < L; k++) {
      const g = laneGeom(k);
      const hero = script.heroes[k];
      const victim = script.victims[k];
      out.push({
        key: heroKey(k), actor: hero, x: g.hx, floor: g.floor, h: g.h, facing: 'right', z: 12 + k * 4, tag: true,
        props: [{ part: 'hand-r', node: <GunArt hx={partOrigins(hero.traits.build)['hand-r'][0]} kind={HERO_WEAPONS[k]} k={k} /> }],
      });
      out.push({
        key: victimKey(k), actor: victim, x: g.vx, floor: g.floor, h: g.h, facing: 'left', z: 11 + k * 4, tag: true,
        props: [{ part: 'hand-r', node: <ToyArt hx={partOrigins(victim.traits.build)['hand-r'][0]} kind={VICTIM_WEAPONS[k]} /> }],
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
          const gun = HERO_WEAPONS[k];
          return (
            <g key={k}>
              <P name={`puddle${k}`} hidden origin="50% 50%">
                <path d={splatPath(restX(k), g.floor - 4, 46, k, 0.22)} fill={BLOOD} stroke={INK} strokeWidth={2.5} />
              </P>
              <P name={`splat${k}`} hidden origin="50% 50%">
                <path d={splatPath(g.chest.x, g.chest.y, 30, k + 3)} fill={BLOOD} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
                <path d={splatPath(g.chest.x - 6, g.chest.y - 6, 10, k + 5)} fill="#ff4d5e" />
              </P>
              {[0, 1, 2, 3, 4, 5].map(i => (
                <P key={i} name={`drop${k}-${i}`} hidden>
                  <Drop x={g.chest.x} y={g.chest.y} s={0.9 + (i % 3) * 0.35} fill={i % 2 ? BLOOD : BLOOD_DARK} />
                </P>
              ))}
              {(gun === 'ak' || gun === 'pistol') &&
                [0, 1, 2, 3, 4].slice(0, gun === 'ak' ? 5 : 2).map(i => (
                  <P key={i} name={`tracer${k}-${i}`} hidden>
                    <rect x={g.muzzle.x} y={g.muzzle.y + (i % 3) * 3 - 3} width={22} height={6} rx={3} fill={FIRE_CORE} stroke={INK} strokeWidth={1.8} />
                  </P>
                ))}
              {gun === 'rpg' && (
                <P name={`rocket${k}`} hidden>
                  <g>
                    <path d={`M${g.muzzle.x - 34} ${g.muzzle.y - 4}l-18 -6l4 10l-4 10l18 -6z`} fill={FIRE} stroke={INK} strokeWidth={2} />
                    <path d={`M${g.muzzle.x - 34} ${g.muzzle.y - 9}h30l14 9l-14 9h-30z`} fill="#7c8a3e" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
                  </g>
                </P>
              )}
              {gun === 'semtex' && (
                <P name={`bomb${k}`} hidden>
                  <rect x={g.muzzle.x - 15} y={g.muzzle.y - 40} width={30} height={22} rx={4} fill="#e8d9a8" stroke={INK} strokeWidth={3} />
                  <rect x={g.muzzle.x - 15} y={g.muzzle.y - 32} width={30} height={5} fill="#d0021b" />
                  <P name={`light${k}`}>
                    <circle cx={g.muzzle.x + 9} cy={g.muzzle.y - 44} r={5} fill="#ff2a2a" stroke={INK} strokeWidth={2} />
                  </P>
                </P>
              )}
              {EXPLODES(gun) && (
                <P name={`boom${k}`} hidden origin="50% 50%">
                  <path d={starPath(g.chest.x, g.chest.y, 92, 50, 12)} fill={FIRE} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
                  <path d={starPath(g.chest.x, g.chest.y, 58, 32, 10)} fill={FIRE_CORE} />
                  <circle cx={g.chest.x - 40} cy={g.chest.y - 50} r={26} fill="#5a5560" stroke={INK} strokeWidth={3} />
                  <circle cx={g.chest.x + 36} cy={g.chest.y - 62} r={20} fill="#6e6873" stroke={INK} strokeWidth={3} />
                </P>
              )}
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
      const gun = HERO_WEAPONS[k];
      out.push({ id: `sfx${k}`, text: pickV(script, `s${k}`, SOUND_WORD[gun]), color: '#ffffff', burst: EXPLODES(gun) ? '#ff8a00' : '#e21b3c', x: 64, y: 40, size: EXPLODES(gun) ? 0.11 : 0.08, rot: k % 2 ? -8 : 8 });
      out.push({
        id: `hit${k}`,
        text: `${first(script.heroes[k].name)} ${pickV(script, `v${k}`, VERBS[gun])} ${first(script.victims[k].name)}`,
        color: '#ffd23f',
        burst: null,
        x: 50,
        y: 22,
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

    // Sideline spot for a fighter, as a move in their own facing frame.
    const side = (k: number, hero: boolean) => {
      const g = laneGeom(k);
      const dx = hero ? 40 + k * SIDE_STEP - g.hx : -(680 - k * SIDE_STEP - g.vx);
      return { x: dx, y: SIDE_LIFT, sx: SIDE_SCALE, sy: SIDE_SCALE };
    };
    const center = { x: 0, y: 0, sx: 1, sy: 1 };

    // Charge in from both sides to the sidelines.
    const CHARGE = 1250;
    for (let k = 0; k < L; k++) {
      for (const hero of [true, false]) {
        const key = hero ? heroKey(k) : victimKey(k);
        const spot = side(k, hero);
        c.move(key, { ...spot, x: spot.x - 440 }, 0, 1, EASE.linear);
        c.move(key, spot, CHARGE + k * 40, 700, EASE.out);
        runCycle(c, key, CHARGE + k * 40, 700, 240, 1.1);
        c.expr(key, 'angry', CHARGE);
      }
    }
    c.keys('xh').forEach((k, i) => c.hop(k, [{ y: -18 }, { y: 0 }], CHARGE + i * 80, 380, { iterations: 18, easing: EASE.inOut }));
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

    let T = CLASH + 450;
    let last = CLASH;
    for (let k = 0; k < L; k++) {
      const H = heroKey(k);
      const V = victimKey(k);
      const g = laneGeom(k);
      const gun = HERO_WEAPONS[k];
      const lastLane = k === L - 1;
      // This pair steps into the middle; the camera goes with them.
      for (const key of [H, V]) {
        c.move(key, center, T, 550, EASE.inOut);
        runCycle(c, key, T, 550, 260, 1);
        c.rot(key, { 'leg-l-upper': 0, 'leg-l-lower': 0, 'leg-r-upper': 0, 'leg-r-lower': 0, torso: 0 }, T + 560, 140, EASE.out);
      }
      c.cam(T, 550, { s: 1.4, x: g.xm - 360, y: g.floor - g.h * 0.5 - 384 }, EASE.inOut);
      squareUp(c, H, T + 600, 700);
      squareUp(c, V, T + 600, 700);
      T += 1000;

      // The loser goes first... with a pool noodle or a water pistol. Nothing.
      c.rot(V, { 'arm-r-upper': -205, 'arm-r-lower': -10, torso: -10 }, T, 170, EASE.out);
      c.rot(V, { 'arm-r-upper': -80, 'arm-r-lower': -4, torso: 12 }, T + 170, 130, EASE.in);
      c.hop(H, [{ y: 30, sy: 0.92 }], T + 160, 120, { easing: EASE.out });
      c.hop(H, [{ y: 0, sy: 1 }], T + 300, 160, { easing: EASE.back });
      c.expr(H, 'smug', T + 320);
      c.expr(V, 'nervous', T + 360);

      // The winner aims.
      const AIM = T + 520;
      let HIT: number;
      if (gun === 'semtex') {
        // Overhand throw; it sticks to their chest and beeps three times.
        c.rot(H, { 'arm-r-upper': -200, 'arm-r-lower': -20, torso: -12 }, AIM, 200, EASE.out);
        c.rot(H, { 'arm-r-upper': -80, 'arm-r-lower': -4, torso: 14 }, AIM + 200, 120, EASE.in);
        c.hide(c.prop(`held${k}`), AIM + 260, 1);
        const bomb = c.prop(`bomb${k}`);
        c.show(bomb, AIM + 260, 1);
        const dx = g.chest.x - g.muzzle.x;
        const dy = g.chest.y - (g.muzzle.y - 30);
        c.d.keys(bomb, [{ x: dx * 0.5, y: dy * 0.5 - 90, r: 200 }, { x: dx, y: dy, r: 360 }], AIM + 260, 650, { easing: EASE.inOut, offsets: [0.5] });
        c.d.cue(AIM + 910, () => sfx('thud'), true);
        c.expr(V, 'shocked', AIM + 930);
        c.rot(V, { 'arm-l-upper': 160, 'arm-r-upper': -160, head: 14 }, AIM + 930, 160, EASE.back);
        for (let b = 0; b < 3; b++) {
          const at = AIM + 1100 + b * 380;
          c.d.keys(c.prop(`light${k}`), [{ sx: 1.8, sy: 1.8 }, { sx: 1, sy: 1 }], at, 180, { easing: EASE.out });
          c.d.cue(at, () => sfx('beep'), true);
        }
        c.move(H, { x: -60 }, AIM + 1100, 500, EASE.out);
        c.rot(H, { 'arm-l-upper': 150, 'arm-r-upper': -150, 'arm-l-lower': 100, 'arm-r-lower': -100, head: 10 }, AIM + 1150, 200, EASE.out);
        HIT = AIM + 2300;
        c.hide(bomb, HIT, 1);
      } else {
        c.rot(H, { 'arm-r-upper': -95, 'arm-r-lower': -4, 'arm-l-upper': -60, 'arm-l-lower': -40, torso: -4 }, AIM, 200, EASE.back);
        c.expr(H, 'determined', AIM);
        c.d.cue(AIM, () => sfx('cock'), true);
        const FIRE_AT = AIM + 650;
        const muzzle = c.prop(`muzzle${k}`);
        if (gun === 'rpg') {
          c.show(muzzle, FIRE_AT, 1);
          c.hide(muzzle, FIRE_AT + 260, 120);
          c.hide(c.prop(`warhead${k}`), FIRE_AT, 1);
          c.move(H, { x: -26 }, FIRE_AT, 160, EASE.out);
          c.d.cue(FIRE_AT, () => sfx('rocket'), true);
          const rocket = c.prop(`rocket${k}`);
          c.show(rocket, FIRE_AT, 1);
          c.d.keys(rocket, [{ x: g.chest.x - g.muzzle.x + 10, y: g.chest.y - g.muzzle.y }], FIRE_AT, 800, { easing: EASE.in });
          c.expr(V, 'shocked', FIRE_AT + 200);
          HIT = FIRE_AT + 800;
          c.hide(rocket, HIT, 1);
        } else {
          const shots = gun === 'ak' ? 5 : 2;
          const gap = gun === 'ak' ? 170 : 420;
          c.props(`tracer${k}-`).forEach((el, i) => {
            const at = FIRE_AT + i * gap;
            c.show(muzzle, at, 1);
            c.hide(muzzle, at + 110, 1);
            c.d.cue(at, () => sfx('gunshot'), true);
            c.twKeys(H, 'arm-r-upper', [{ r: -104 }, { r: -95 }], at, gap * 0.8);
            c.show(el, at, 1);
            c.d.keys(el, [{ x: g.chest.x - g.muzzle.x - 10, y: g.chest.y - g.muzzle.y + (i % 3) * 6 - 6 }], at, 280, { easing: EASE.linear });
            c.hide(el, at + 280, 1);
            // Each round lands: a jolt.
            c.hop(V, [{ x: -10, y: -5 }, { x: 0, y: 0 }], at + 280, Math.min(160, gap * 0.8), { easing: EASE.out });
          });
          HIT = FIRE_AT + (shots - 1) * gap + 280;
        }
      }

      if (lastLane) {
        c.slowmo(HIT - 160, HIT + 420, 0.28);
      }
      c.shake(HIT, EXPLODES(gun) ? 30 : 16, EXPLODES(gun) ? 600 : 360);
      if (EXPLODES(gun) || lastLane) c.flash(HIT, EXPLODES(gun) ? '#ffe14d' : undefined);
      c.impact(`sfx${k}`, HIT, 700);
      c.impact(`hit${k}`, HIT + 300, 1100);
      if (EXPLODES(gun)) c.d.cue(HIT, () => sfx('explosion'), true);
      else c.d.cue(HIT, () => sfx('thud'), true);

      if (EXPLODES(gun)) {
        const boom = c.prop(`boom${k}`);
        c.show(boom, HIT, 1);
        c.d.keys(boom, [{ sx: 0.15, sy: 0.15 }, { sx: 1.3, sy: 1.3 }, { sx: 1.5, sy: 1.5, o: 0 }], HIT, 800, { easing: EASE.out, offsets: [0.35] });
      }
      const splat = c.prop(`splat${k}`);
      c.show(splat, HIT, 1);
      c.d.keys(splat, [{ sx: 0.2, sy: 0.2 }, { sx: 1.25, sy: 1.25 }, { sx: 1, sy: 1, o: 0 }], HIT, 900, { easing: EASE.out, offsets: [0.25] });
      c.props(`drop${k}-`).forEach((el, i) => {
        const dx = [70, 120, 40, 150, 95, 20][i] * (EXPLODES(gun) ? 1.6 : 1);
        const up = [-110, -70, -150, -40, -95, -130][i];
        c.show(el, HIT, 1);
        c.d.keys(el, [{ x: dx * 0.5, y: up }, { x: dx, y: 120 + (i % 3) * 30, o: 0.9 }], HIT, 720, { easing: EASE.inOut, offsets: [0.4] });
      });

      c.expr(V, 'ko', HIT);
      c.rot(V, { head: -38, torso: -18, 'arm-l-upper': 120, 'arm-r-upper': -140, 'arm-l-lower': 30, 'arm-r-lower': -30 }, HIT, 160, EASE.out);
      let LAND: number;
      if (EXPLODES(gun)) {
        // Blown up, spun round, slammed down.
        c.moveKeys(V, [{ x: -70, y: -190, r: -200 }, { x: -130, y: -8, r: -272 }], HIT, 900, { easing: EASE.out, offsets: [0.45] });
        c.twKeys(V, 'leg-l-upper', [{ r: 40 }, { r: -30 }], HIT, 200, { iterations: 4 });
        LAND = HIT + 900;
      } else {
        c.moveKeys(V, [{ x: -30, r: -18 }, { x: -24, r: -10 }, { x: -14, r: 88, y: -8 }], HIT, 820, { easing: EASE.in, offsets: [0.3, 0.55] });
        LAND = HIT + 820;
      }
      c.shake(LAND, 8, 220);
      const puddle = c.prop(`puddle${k}`);
      c.show(puddle, LAND, 1);
      c.d.keys(puddle, [{ sx: 0.1, sy: 0.1 }, { sx: 1, sy: 1 }], LAND, 900, { easing: EASE.out });
      c.rot(V, { head: -10, 'arm-l-upper': 150, 'arm-r-upper': -165, 'arm-l-lower': 0, 'arm-r-lower': 0 }, LAND, 200, EASE.back);
      c.twKeys(V, 'fx', [{ r: 360 }], LAND, 900, { iterations: 4, easing: EASE.linear });
      c.twKeys(V, 'leg-r-lower', [{ r: 30 }, { r: 0 }], LAND + 300, 220, { iterations: 5 });

      // The winner blows the smoke off and poses.
      c.rot(H, { torso: 0, head: -6, 'arm-l-upper': 10, 'arm-l-lower': -12 }, HIT + 320, 260);
      c.pose(H, 'flex', HIT + 520, 260, EASE.back);
      c.expr(H, 'smug', HIT + 520);
      // ...then struts back to the sideline; the body slides off to the pile at the right
      // so the next fight has a clean floor.
      if (!lastLane) {
        const pileX = 680 + (k % 3) * 26;
        c.move(V, { x: -(pileX - g.vx), y: 64 + (k % 2) * 14, sx: 0.72, sy: 0.72 }, LAND + 700, 650, EASE.inOut);
        c.move(H, side(k, true), LAND + 500, 600, EASE.inOut);
        c.hop(H, [{ y: -10 }, { y: 0 }], LAND + 500, 200, { iterations: 3, easing: EASE.inOut });
      }
      last = LAND;
      T = LAND + 700;
    }

    // Everyone on the winning side celebrates; the final word.
    const END = last + 600;
    c.cam(last + 200, 500, { s: 1 });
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
