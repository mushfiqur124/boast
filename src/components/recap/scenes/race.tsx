// Sweaty race: the field sprints (scrolling track), last place faceplants, the winner breaks the
// tape and taunts everyone with a crotch chop (or an obnoxious flex).
import { Drop, Dust, INK, P } from '../art';
import { EASE } from '../director';
import { runCycle, type ActorSpec, type SceneDef } from '../sceneKit';
import { pick } from './common';

const LANE0 = 470;
const LANE_GAP = 22;
const H = 276;
const TAPE_X = 560;
/** Start x of the leader and the gap to each runner behind (world px). */
const START_X = 300;
const PACK_GAP = 30;

function laneFloor(i: number) {
  return LANE0 + i * LANE_GAP;
}

/** Screen x (%) of last place's faceplant for a field of n, on the phone-safe width. */
function splatX(n: number) {
  const x = START_X - (n - 1) * PACK_GAP + 70 - (n - 1) * 22 + 70; // feet + forward fall
  return Math.round(Math.min(80, Math.max(16, ((x - 80) / 560) * 100)));
}

export const race: SceneDef = {
  id: 'race',
  title: () => 'The Race',
  backdrop: { wall: '#7fd0f0', floor: '#c4512f', floorY: 400 },
  layout: script => {
    const field = script.field.length >= 2 ? script.field : [script.heroes[0], script.victims[0]];
    // Back lanes first so front lanes overlap them. The pack is tight so the whole field
    // (and last place's faceplant) stays inside the phone-safe middle of the world.
    // Only the winner and last place get name tags: five stacked tags read as a jumble.
    return field.map((actor, i): ActorSpec => ({
      key: i === 0 ? 'hero' : i === field.length - 1 ? 'victim' : `f${i}`,
      actor,
      x: START_X - i * PACK_GAP,
      floor: laneFloor(i),
      h: H,
      facing: 'right',
      z: 2 + i,
      tag: i === 0 || i === field.length - 1,
      tagAbove: i === 0 && field.length > 2,
      props: [
        {
          part: 'fx',
          node: (
            <P name={`sweat${i}`} hidden>
              <Drop x={66} y={60} />
              <Drop x={140} y={56} s={0.8} />
            </P>
          ),
        },
      ],
    }));
  },
  Back: () => (
    <g>
      {/* stands with a cheering crowd of blobs */}
      <rect x={-2000} y={170} width={4720} height={230} fill="#2d3a8c" />
      <P name="scrollStands">
        {Array.from({ length: 70 }, (_, i) => (
          <g key={i}>
            {[0, 1, 2].map(row => (
              <circle key={row} cx={-1000 + i * 40 + (row % 2) * 20} cy={210 + row * 44} r={15} fill={['#e21b3c', '#ffa602', '#26890c', '#ffffff', '#1368ce'][(i + row) % 5]} stroke={INK} strokeWidth={2.5} />
            ))}
          </g>
        ))}
      </P>
      <rect x={-2000} y={366} width={4720} height={34} fill="#ffffff" stroke={INK} strokeWidth={3} />
      {/* track */}
      <rect x={-2000} y={400} width={4720} height={1000} fill="#c4512f" />
      {[0, 1, 2, 3, 4, 5, 6].map(i => (
        <path key={i} d={`M-2000 ${LANE0 - 14 + i * LANE_GAP}L2720 ${LANE0 - 14 + i * LANE_GAP}`} stroke="#f4e9dc" strokeWidth={3} />
      ))}
      {/* Speed chevrons along the near edge of the track (identical, so the scroll loop is seamless). */}
      <P name="scrollTrack">
        {Array.from({ length: 30 }, (_, i) => (
          <path key={i} d={`M${-1000 + i * 120} 424l18 12l-18 12M${-980 + i * 120} 424l18 12l-18 12`} fill="none" stroke="#f4e9dc" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </P>
      {/* Finish posts live behind the runners so they never cut through anyone; the tape is in front. */}
      <P name="finishPosts">
        <g transform={`translate(${TAPE_X + 1000} 0)`}>
          <rect x={-6} y={300} width={12} height={160} fill="#ffffff" stroke={INK} strokeWidth={3} />
          <rect x={-212} y={300} width={12} height={160} fill="#ffffff" stroke={INK} strokeWidth={3} />
          <rect x={-218} y={292} width={224} height={14} rx={4} fill="#e21b3c" stroke={INK} strokeWidth={3} />
        </g>
      </P>
    </g>
  ),
  Front: () => (
    <g>
      <P name="finish" origin="50% 100%">
        <g transform={`translate(${TAPE_X + 1000} 0)`}>
          <P name="tapeTop" origin="0% 50%">
            <rect x={-200} y={LANE0 - 70} width={200} height={8} fill="#e21b3c" stroke={INK} strokeWidth={2} />
          </P>
        </g>
      </P>
      <P name="dust" hidden origin="50% 100%">
        <Dust x={170} y={LANE0 + 100} w={120} />
      </P>
    </g>
  ),
  impacts: script => [
    { id: 'go', text: 'GO!', color: '#ffd23f', burst: '#e21b3c', x: 50, y: 36, size: 0.14, rot: -6 },
    // Over last place's faceplant (where they land, as a share of the phone-safe width).
    { id: 'splat', text: 'SPLAT', color: '#ffffff', burst: '#8a4f22', x: splatX(script.field.length >= 2 ? script.field.length : 2), y: 72, size: 0.1, rot: 8 },
    { id: 'win', text: `${script.heroes[0].name.split(' ')[0]} wins`, color: '#ffd23f', burst: null, x: 50, y: 34, size: 0.11, rot: -4 },
    { id: 'taunt', text: pick(script.seed, ['SUCK IT', 'SCOREBOARD', 'TOO EASY']), color: '#ffffff', burst: '#e21b3c', x: 62, y: 22, size: 0.09, rot: -8 },
  ],
  play: c => {
    const keys = c.specs.map(s => s.key);
    const last = 'victim';
    c.impact('go', 300, 500);
    // Scroll the world: stands and distance markers slide left forever.
    c.d.loop(c.prop('scrollStands'), [{ x: -200 }], 500, 1400, 4, 'linear');
    c.d.loop(c.prop('scrollTrack'), [{ x: -120 }], 500, 380, 15, 'linear');

    // Everyone runs; positions drift by rank (winner pulls ahead, last falls back).
    keys.forEach((k, i) => {
      const period = 280 + i * 18;
      runCycle(c, k, 400, 5400, period, 1);
      c.expr(k, i === 0 ? 'smug' : 'angry', 400);
      c.show(c.prop(`sweat${i}`), 1200 + i * 150);
      c.d.loop(c.prop(`sweat${i}`), [{ y: 10, x: -6 }, { y: 0, x: 0 }], 1200, 300, 14);
      // Spread out by rank, but last place never drifts past x ~190 (still on a phone screen).
      c.move(k, { x: 70 - i * 22 }, 600, 2400, EASE.inOut);
    });

    // Last place trips over their own feet and faceplants.
    const TRIP = 2700;
    if (keys.length > 1) {
      c.expr(last, 'shocked', TRIP);
      c.rot(last, { 'arm-l-upper': -150, 'arm-r-upper': -160, 'arm-l-lower': 0, 'arm-r-lower': 0, 'leg-l-upper': 30, 'leg-r-upper': 50, 'leg-l-lower': 40, 'leg-r-lower': 60 }, TRIP, 160, EASE.out);
      c.moveKeys(last, [{ y: -20, r: 30 }, { y: -10, r: 80 }, { y: -18, r: 90 }], TRIP, 420, { easing: EASE.in, offsets: [0.4, 0.8] });
      const SPLAT = TRIP + 420;
      c.shake(SPLAT, 14, 300);
      c.impact('splat', SPLAT, 500);
      c.show(c.prop('dust'), SPLAT, 1);
      c.d.keys(c.prop('dust'), [{ sx: 1.4, sy: 1.3 }, { sx: 1.8, sy: 1.5, o: 0, x: -200 }], SPLAT, 900, { easing: EASE.out });
      c.expr(last, 'ko', SPLAT);
      // ...and the track carries them off the back of the screen.
      c.move(last, { x: -900 }, SPLAT + 50, 1700, EASE.in);
      c.twKeys(last, 'leg-r-lower', [{ r: 100 }, { r: 40 }], SPLAT + 100, 200, { iterations: 6 });
    }

    // Finish line arrives; the winner hits the tape in slow-mo.
    const TAPE = 4500;
    c.d.to(c.prop('finish'), { x: -1000 }, TAPE - 1400, 1400, 'linear');
    c.d.to(c.prop('finishPosts'), { x: -1000 }, TAPE - 1400, 1400, 'linear');
    c.slowmo(TAPE - 120, TAPE + 300, 0.25);
    c.move('hero', { x: 200 }, TAPE - 600, 700, EASE.in);
    c.d.to(c.prop('tapeTop'), { r: -60, sx: 0.6 }, TAPE + 60, 300, EASE.out);
    c.flash(TAPE + 60, '#ffd23f');
    c.impact('win', TAPE + 200, 1500);
    c.confetti(TAPE + 200);

    // Stop the world, others stagger in and gasp.
    const STOP = TAPE + 500;
    keys.forEach((k, i) => {
      if (k === last || (i === 0 && keys.length === 1)) return;
      c.rot(k, { 'leg-l-upper': -8, 'leg-r-upper': 8, 'leg-l-lower': 0, 'leg-r-lower': 0, 'arm-l-upper': 20, 'arm-r-upper': -20, 'arm-l-lower': -30, 'arm-r-lower': -30, torso: 0 }, STOP, 260);
      c.hop(k, [{ y: 0 }], STOP, 200);
      if (k !== 'hero') {
        c.rot(k, { torso: 40, head: -20, 'arm-l-upper': -20, 'arm-r-upper': -24, 'arm-l-lower': -6, 'arm-r-lower': -6, 'leg-l-lower': 20, 'leg-r-lower': 20 }, STOP + 300 + i * 120, 300);
        c.expr(k, 'sad', STOP + 300);
        c.twKeys(k, 'torso', [{ r: 46 }, { r: 40 }], STOP + 600 + i * 120, 380, { iterations: 5 });
      }
    });

    // Winner: turn to the crowd and taunt.
    c.expr('hero', 'happy', STOP);
    c.move('hero', { x: 170 }, STOP, 400, EASE.out);
    const T = STOP + 600;
    if (c.variant(3, 'taunt') === 2) {
      // Obnoxious flex, kissing the biceps.
      c.pose('hero', 'flex', T, 300, EASE.back);
      c.twKeys('hero', 'head', [{ r: 20 }, { r: -4 }], T + 400, 500, { iterations: 3 });
    } else {
      // Crotch chop: arms whip down crossed in front of the hips, hips thrust, repeat.
      for (let i = 0; i < 3; i++) {
        const t = T + i * 340;
        c.rot('hero', { 'arm-l-upper': -150, 'arm-r-upper': -150, 'arm-l-lower': -20, 'arm-r-lower': -20, torso: -8 }, t, 150, EASE.out);
        c.rot('hero', { 'arm-l-upper': -28, 'arm-r-upper': -2, 'arm-l-lower': -40, 'arm-r-lower': -30, torso: -14 }, t + 150, 110, EASE.in);
        c.hop('hero', [{ x: 8, sy: 0.96 }, { x: 0, sy: 1 }], t + 150, 180, { easing: EASE.out });
      }
    }
    c.expr('hero', 'smug', T);
    c.impact('taunt', T + 160, 1100);
    c.wrap(T + 1350);
  },
};
