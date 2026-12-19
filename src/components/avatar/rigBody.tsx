// Body art for the avatar rig: legs, hips, torso + clothing, arms, hands, shoes.
// Limbs are drawn hanging straight down in their own coordinates; poses and animations rotate
// the part groups around the joints listed in rigSpec.ts.
import type { ReactNode } from 'react';
import { mix, shade } from './traits';
import { BODY_STROKE, INK, capsule, capsuleOpenTop, partStyle, svgId, url, type RigCtx } from './rigGeom';
import { RIG, type PartName } from './rigSpec';
import { HeadArt } from './rigHead';

const GOLD = '#e0b23c';

function Part({ ctx, name, children }: { ctx: RigCtx; name: PartName; children?: ReactNode }) {
  return (
    <g data-part={name} style={partStyle(ctx, name)}>
      {children}
    </g>
  );
}

const stroke = { stroke: INK, strokeWidth: BODY_STROKE, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
const Lines = ({ d, color, w = 1.8 }: { d: string; color: string; w?: number }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
);

/** Fill used for the top (the flannel gets its plaid). */
const topFill = (ctx: RigCtx) => (ctx.t.top === 'flannel' ? url(ctx.uid, 'plaid') : ctx.top);

// ---------------------------------------------------------------------------
// Arms
// ---------------------------------------------------------------------------

function Hand({ ctx, side, x }: { ctx: RigCtx; side: 'l' | 'r'; x: number }) {
  const y0 = RIG.wristY - 2;
  const inner = side === 'l' ? 1 : -1; // thumb sits toward the body
  return (
    <Part ctx={ctx} name={side === 'l' ? 'hand-l' : 'hand-r'}>
      <rect x={x - 9.5} y={y0} width={19} height={19} rx={8} fill={ctx.skin} {...stroke} />
      <Lines d={`M${x - 5} ${y0 + 13}L${x + 5} ${y0 + 13}`} color={ctx.skinDeep} w={1.6} />
      <path d={`M${x + inner * 9.5} ${y0 + 5}Q${x + inner * 2} ${y0 + 5} ${x + inner * 1} ${y0 + 10}`} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
    </Part>
  );
}

function Arm({ ctx, side }: { ctx: RigCtx; side: 'l' | 'r' }) {
  const [x] = ctx.origins[side === 'l' ? 'arm-l-upper' : 'arm-r-upper'];
  const { arm, fore } = ctx.m;
  const sleeve = ctx.sleeve;
  const sleeveFill = topFill(ctx);
  const upperFill = sleeve === 'long' || sleeve === 'rolled' ? sleeveFill : ctx.skin;
  const lowerFill = sleeve === 'long' ? sleeveFill : ctx.skin;
  const y0 = RIG.shoulderY - 2;
  const R = arm / 2 + 2.5;
  return (
    <Part ctx={ctx} name={side === 'l' ? 'arm-l-upper' : 'arm-r-upper'}>
      <path d={capsule(x, y0, RIG.elbowY, arm)} fill={upperFill} {...stroke} />
      {sleeve === 'short' && (
        <>
          <path d={`M${x - R} ${y0}L${x - R} 174Q${x} 177 ${x + R} 174L${x + R} ${y0}A${R} ${R} 0 0 0 ${x - R} ${y0}Z`} fill={sleeveFill} {...stroke} />
          {ctx.t.top === 'polo' && <Lines d={`M${x - R + 1.5} 169Q${x} 172 ${x + R - 1.5} 169`} color={ctx.accent} w={2.6} />}
          <Lines d={`M${x + R - 4} ${y0 - 2}L${x + R - 3} 170`} color={ctx.topShade} w={2.4} />
        </>
      )}
      {sleeve === 'rolled' && <path d={`M${x - R} 182L${x - R} 193Q${x} 196 ${x + R} 193L${x + R} 182Q${x} 185 ${x - R} 182Z`} fill={mix(ctx.top, '#ffffff', 0.15)} {...stroke} strokeWidth={2.4} />}
      {sleeve === 'long' && <Lines d={`M${x - 3} 186Q${x + 2} 190 ${x + 5} 188`} color={ctx.topShade} w={1.8} />}
      <Part ctx={ctx} name={side === 'l' ? 'arm-l-lower' : 'arm-r-lower'}>
        <path d={capsule(x, RIG.elbowY, RIG.wristY, fore)} fill={lowerFill} />
        <path d={capsuleOpenTop(x, RIG.elbowY, RIG.wristY, fore)} fill="none" {...stroke} />
        {sleeve === 'long' && (
          <path
            d={`M${x - fore / 2 - 1} 222L${x - fore / 2 - 1} 232Q${x} 235 ${x + fore / 2 + 1} 232L${x + fore / 2 + 1} 222Q${x} 225 ${x - fore / 2 - 1} 222Z`}
            fill={ctx.t.top === 'flannel' ? ctx.topShade : ctx.t.top === 'jacket' || ctx.t.top === 'sweater' || ctx.t.top === 'hoodie' ? ctx.topShade : ctx.top}
            {...stroke}
            strokeWidth={2.4}
          />
        )}
        {ctx.t.accessory === 'wristbands' && sleeve !== 'long' && (
          <rect x={x - fore / 2 - 1.5} y={220} width={fore + 3} height={11} rx={3} fill={ctx.accent} {...stroke} strokeWidth={2.2} />
        )}
        {ctx.t.accessory === 'watch' && side === 'l' && sleeve !== 'long' && (
          <>
            <rect x={x - fore / 2 - 1} y={222} width={fore + 2} height={7} rx={2} fill="#2a2a30" stroke={INK} strokeWidth={1.8} />
            <rect x={x - 4.5} y={220.5} width={9} height={10} rx={2.5} fill={GOLD} stroke={INK} strokeWidth={1.8} />
          </>
        )}
        <Hand ctx={ctx} side={side} x={x} />
      </Part>
    </Part>
  );
}

// ---------------------------------------------------------------------------
// Legs
// ---------------------------------------------------------------------------

function Shoe({ ctx, side, x }: { ctx: RigCtx; side: 'l' | 'r'; x: number }) {
  const y = RIG.ankleY;
  const soleFill = ctx.t.shoeColor === 'white' ? '#d8d4cc' : '#f4f2ee';
  return (
    <Part ctx={ctx} name={side === 'l' ? 'foot-l' : 'foot-r'}>
      <path d={`M${x - 11} ${y - 2}Q${x - 12} ${y - 9} ${x - 4} ${y - 9}L${x + 4} ${y - 8}Q${x + 9} ${y - 3} ${x + 15} ${y}Q${x + 23} ${y + 3} ${x + 22} ${y + 10}L${x - 12} ${y + 10}Q${x - 14} ${y + 4} ${x - 11} ${y - 2}Z`} fill={ctx.shoe} {...stroke} />
      <Lines d={`M${x + 2} ${y - 5}L${x + 6} ${y - 1}M${x + 6} ${y - 6}L${x + 9} ${y - 2}`} color={ctx.shoeShade} w={1.8} />
      <rect x={x - 13} y={y + 8} width={36} height={7} rx={3} fill={soleFill} {...stroke} strokeWidth={2.6} />
      <Lines d={`M${x - 6} ${y + 2}Q${x + 4} ${y + 4} ${x + 12} ${y + 2}`} color={ctx.shoeShade === ctx.shoe ? INK : ctx.shoeShade} w={1.6} />
    </Part>
  );
}

function Leg({ ctx, side }: { ctx: RigCtx; side: 'l' | 'r' }) {
  const [x] = ctx.origins[side === 'l' ? 'leg-l-upper' : 'leg-r-upper'];
  const { thigh, shin } = ctx.m;
  const shorts = ctx.t.bottom === 'shorts';
  const y0 = RIG.hipY - 6;
  const R = thigh / 2 + 2;
  return (
    <Part ctx={ctx} name={side === 'l' ? 'leg-l-upper' : 'leg-r-upper'}>
      <path d={capsule(x, y0, RIG.kneeY, thigh)} fill={shorts ? ctx.skin : ctx.bottom} {...stroke} />
      {shorts && <path d={`M${x - R} ${y0}L${x - R} 282Q${x} 285 ${x + R} 282L${x + R} ${y0}Z`} fill={ctx.bottom} {...stroke} />}
      {ctx.t.bottom === 'chinos' && <Lines d={`M${x + 2} ${y0 + 8}L${x + 2} ${RIG.kneeY}`} color={ctx.bottomShade} />}
      {ctx.t.bottom === 'joggers' && <Lines d={`M${x + thigh / 2 - 2} ${y0 + 4}L${x + thigh / 2 - 2} ${RIG.kneeY}`} color={mix(ctx.bottom, '#ffffff', 0.55)} w={2.2} />}
      {!shorts && <Lines d={`M${x + thigh / 2 - 5} ${y0 + 4}L${x + thigh / 2 - 4} ${RIG.kneeY - 4}`} color={ctx.bottomShade} w={2.6} />}
      <Part ctx={ctx} name={side === 'l' ? 'leg-l-lower' : 'leg-r-lower'}>
        <path d={capsule(x, RIG.kneeY, RIG.ankleY - 4, shin)} fill={shorts ? ctx.skin : ctx.bottom} />
        <path d={capsuleOpenTop(x, RIG.kneeY, RIG.ankleY - 4, shin)} fill="none" {...stroke} />
        {shorts && <rect x={x - shin / 2 - 0.5} y={RIG.ankleY - 14} width={shin + 1} height={9} rx={2} fill="#f4f2ee" {...stroke} strokeWidth={2.2} />}
        {ctx.t.bottom === 'jeans' && <path d={`M${x - shin / 2 - 1} ${RIG.ankleY - 12}L${x + shin / 2 + 1} ${RIG.ankleY - 12}`} stroke={ctx.bottomShade} strokeWidth={2.2} />}
        {ctx.t.bottom === 'joggers' && (
          <rect x={x - shin / 2 + 0.5} y={RIG.ankleY - 13} width={shin - 1} height={9} rx={3} fill={ctx.bottomShade} {...stroke} strokeWidth={2.2} />
        )}
        {ctx.t.bottom === 'chinos' && <Lines d={`M${x + 2} ${RIG.kneeY + 4}L${x + 2} ${RIG.ankleY - 6}`} color={ctx.bottomShade} />}
        <Shoe ctx={ctx} side={side} x={x} />
      </Part>
    </Part>
  );
}

// ---------------------------------------------------------------------------
// Torso
// ---------------------------------------------------------------------------

function torsoPath(ctx: RigCtx, neck: string) {
  const S = ctx.m.shoulder;
  const W = ctx.m.waist;
  return `M${100 - S + 7} 134Q${100 - S} 136 ${100 - S} 148L${100 - W} 238Q100 243 ${100 + W} 238L${100 + S} 148Q${100 + S} 136 ${100 + S - 7} 134${neck}Z`;
}

const NECK_CREW = 'L112 131Q100 146 88 131';
const NECK_V = 'L112 131L100 156L88 131';

function garmentPath(ctx: RigCtx): string {
  const S = ctx.m.shoulder;
  const W = ctx.m.waist;
  switch (ctx.t.top) {
    case 'tank':
      return `M${100 - S + 13} 133L90 133Q100 160 110 133L${100 + S - 13} 133Q${100 + S - 11} 162 ${100 + W + 1} 178L${100 + W} 238Q100 243 ${100 - W} 238L${100 - W - 1} 178Q${100 - S + 11} 162 ${100 - S + 13} 133Z`;
    case 'jersey':
      return `M${100 - S + 9} 133L89 131L100 158L111 131L${100 + S - 9} 133Q${100 + S - 6} 158 ${100 + W + 2} 174L${100 + W} 238Q100 243 ${100 - W} 238L${100 - W - 2} 174Q${100 - S + 6} 158 ${100 - S + 9} 133Z`;
    case 'vneck':
      return torsoPath(ctx, NECK_V);
    default:
      return torsoPath(ctx, NECK_CREW);
  }
}

function TopDetails({ ctx }: { ctx: RigCtx }) {
  const W = ctx.m.waist;
  const S = ctx.m.shoulder;
  switch (ctx.t.top) {
    case 'tee':
      return <path d="M88 131Q100 146 112 131" fill="none" stroke={ctx.topShade} strokeWidth={4} strokeLinecap="round" />;
    case 'vneck':
      return <path d="M88 131L100 156L112 131" fill="none" stroke={ctx.topShade} strokeWidth={3.4} strokeLinejoin="round" />;
    case 'sweater':
      return (
        <>
          <path d="M86 131Q100 149 114 131" fill="none" stroke={ctx.topShade} strokeWidth={6} strokeLinecap="round" />
          <path d={`M${100 - W - 4} 168L${100 + W + 4} 168L${100 + W + 4} 180L${100 - W - 4} 180Z`} fill={ctx.accent} clipPath={url(ctx.uid, 'garment')} />
          <path d={`M${100 - W - 1} 226L${100 + W + 1} 226L${100 + W} 238Q100 243 ${100 - W} 238Z`} fill={ctx.topShade} {...stroke} strokeWidth={2.4} />
          <Lines d={[-20, -12, -4, 4, 12, 20].map(dx => `M${100 + dx} 229L${100 + dx} 238`).join('')} color={shade(ctx.top, 0.3)} w={1.3} />
        </>
      );
    case 'hoodie':
      return (
        <>
          <path d="M88 131Q100 146 112 131" fill="none" stroke={ctx.topShade} strokeWidth={4} strokeLinecap="round" />
          <path d="M94 140L93 170M106 140L107 168" stroke={ctx.accent} strokeWidth={2.6} strokeLinecap="round" />
          <rect x={90.5} y={168} width={5} height={7} rx={1.5} fill={ctx.accentShade} stroke={INK} strokeWidth={1.4} />
          <rect x={104.5} y={166} width={5} height={7} rx={1.5} fill={ctx.accentShade} stroke={INK} strokeWidth={1.4} />
          <path d="M80 200Q100 196 120 200L126 228L74 228Z" fill={ctx.topShade} {...stroke} strokeWidth={2.4} />
          <path d={`M${100 - W - 1} 230L${100 + W + 1} 230L${100 + W} 238Q100 243 ${100 - W} 238Z`} fill={ctx.topShade} {...stroke} strokeWidth={2.4} />
        </>
      );
    case 'jersey':
      return (
        <>
          <path d="M89 131L100 158L111 131" fill="none" stroke={ctx.accent} strokeWidth={4.4} strokeLinejoin="round" />
          <path d={`M${100 - S + 9} 133Q${100 - S + 6} 158 ${100 - W - 2} 174`} fill="none" stroke={ctx.accent} strokeWidth={3.4} />
          <path d={`M${100 + S - 9} 133Q${100 + S - 6} 158 ${100 + W + 2} 174`} fill="none" stroke={ctx.accent} strokeWidth={3.4} />
          <text
            x={100}
            y={204}
            textAnchor="middle"
            fontSize={ctx.standInLabel && ctx.standInLabel.length > 1 ? 30 : 34}
            fontWeight={900}
            fontFamily="'Arial Black', 'Helvetica Neue', Impact, sans-serif"
            fill={ctx.standIn ? '#ffffff' : ctx.accent}
            stroke={INK}
            strokeWidth={2.4}
            paintOrder="stroke"
            letterSpacing={-1}
            transform={ctx.mirrored ? 'matrix(-1 0 0 1 200 0)' : undefined}
          >
            {ctx.standIn ? ctx.standInLabel ?? '?' : ctx.t.number}
          </text>
        </>
      );
    case 'tank':
      return null;
    case 'button_up':
    case 'flannel':
    case 'polo': {
      const buttons = ctx.t.top === 'polo' ? [152, 162] : [158, 178, 198, 218];
      const collarFill = ctx.t.top === 'flannel' ? ctx.topShade : mix(ctx.top, '#ffffff', 0.12);
      const placketEnd = ctx.t.top === 'polo' ? 168 : 238;
      return (
        <>
          <Lines d={`M100 138L100 ${placketEnd}`} color={ctx.topShade} w={2.4} />
          {buttons.map(y => (
            <circle key={y} cx={102.5} cy={y} r={2.2} fill={ctx.t.top === 'polo' ? ctx.accent : '#f4f2ee'} stroke={INK} strokeWidth={1.2} />
          ))}
          {ctx.t.top !== 'polo' && <path d="M76 162L92 162L92 176Q84 179 76 176Z" fill="none" stroke={ctx.topShade} strokeWidth={2} strokeLinejoin="round" />}
          <path d="M88 128L84 145L99 148L100 135Z" fill={collarFill} {...stroke} strokeWidth={2.4} />
          <path d="M112 128L116 145L101 148L100 135Z" fill={collarFill} {...stroke} strokeWidth={2.4} />
          {ctx.t.top === 'polo' && <path d="M85 141L98 145M115 141L102 145" stroke={ctx.accent} strokeWidth={1.8} />}
        </>
      );
    }
    case 'jacket':
      return (
        <>
          <path d="M90 134L110 134L109 238Q100 240 91 238Z" fill={ctx.accent} />
          <path d="M90 134L91 238M110 134L109 238" stroke={INK} strokeWidth={2.4} />
          <Lines d="M93 140L93 236" color={shade(ctx.top, 0.35)} w={1.4} />
          <path d="M82 131Q100 143 118 131L120 138Q100 152 80 138Z" fill={ctx.topShade} {...stroke} strokeWidth={2.4} />
          <path d={`M${100 - W - 1} 229L91 229L91 238L${100 - W} 238Z`} fill={ctx.topShade} {...stroke} strokeWidth={2.2} />
          <path d={`M${100 + W + 1} 229L109 229L109 238L${100 + W} 238Z`} fill={ctx.topShade} {...stroke} strokeWidth={2.2} />
          <path d="M78 170L86 168" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        </>
      );
  }
}

function Torso({ ctx }: { ctx: RigCtx }) {
  const S = ctx.m.shoulder;
  const W = ctx.m.waist;
  const neckW = ctx.t.build === 'broad' ? 14 : ctx.t.build === 'lean' ? 10 : 12;
  const g = garmentPath(ctx);
  const clipId = svgId(ctx.uid, 'garment');
  const showSkinTorso = ctx.t.top === 'tank' || ctx.t.top === 'jersey';
  return (
    <>
      {ctx.t.top === 'hoodie' && <path d="M74 142C70 120 82 111 100 112C118 111 130 120 126 142Z" fill={ctx.topShade} {...stroke} />}
      {/* neck */}
      <path d={`M${100 - neckW} 106L${100 - neckW} 146L${100 + neckW} 146L${100 + neckW} 106Z`} fill={ctx.skin} />
      <path d={`M${100 - neckW} 106L${100 - neckW} 140M${100 + neckW} 106L${100 + neckW} 140`} fill="none" {...stroke} />
      <path d={`M${100 - neckW} 116Q100 132 ${100 + neckW} 116L${100 + neckW} 124Q100 138 ${100 - neckW} 124Z`} fill={ctx.skinShade} />
      {showSkinTorso && <path d={torsoPath(ctx, '')} fill={ctx.skin} {...stroke} />}
      <clipPath id={clipId}>
        <path d={g} />
      </clipPath>
      <path d={g} fill={topFill(ctx)} />
      <g clipPath={`url(#${clipId})`}>
        <path d={`M${100 + S - 10} 130L${100 + S + 4} 130L${100 + W + 4} 244L${100 + W - 9} 244Z`} fill={ctx.top === ctx.topShade ? INK : ctx.topShade} opacity={ctx.t.top === 'flannel' ? 0.35 : 1} />
      </g>
      <path d={g} fill="none" {...stroke} />
      <TopDetails ctx={ctx} />
      {ctx.t.accessory === 'chain' && (
        <>
          <path d="M87 134Q100 164 113 134" fill="none" stroke={INK} strokeWidth={4.6} strokeLinecap="round" />
          <path d="M87 134Q100 164 113 134" fill="none" stroke={GOLD} strokeWidth={2.6} strokeLinecap="round" strokeDasharray="3 1.4" />
          <circle cx={100} cy={150} r={4.2} fill={GOLD} stroke={INK} strokeWidth={1.8} />
        </>
      )}
      {ctx.t.accessory === 'headphones' && (
        <>
          <path d="M80 132Q100 152 120 132" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
          <path d="M80 132Q100 152 120 132" fill="none" stroke={ctx.accent} strokeWidth={2.6} strokeLinecap="round" />
          <rect x={72} y={124} width={13} height={17} rx={5} fill={ctx.accentShade} {...stroke} strokeWidth={2.4} />
          <rect x={115} y={124} width={13} height={17} rx={5} fill={ctx.accentShade} {...stroke} strokeWidth={2.4} />
        </>
      )}
    </>
  );
}

function Hips({ ctx }: { ctx: RigCtx }) {
  const W = ctx.m.waist;
  const d = `M${100 - W - 1} 224L${100 + W + 1} 224L${100 + W + 3} 252Q${100 + 4} 258 100 252Q${100 - 4} 258 ${100 - W - 3} 252Z`;
  return (
    <Part ctx={ctx} name="hips">
      <path d={d} fill={ctx.bottom} {...stroke} />
      {ctx.t.bottom === 'jeans' && <Lines d="M100 236L100 252" color={ctx.bottomShade} w={2} />}
      {ctx.t.bottom === 'joggers' && <Lines d="M97 236L95 246M103 236L105 246" color="#f4f2ee" w={1.8} />}
    </Part>
  );
}

function Plaid({ ctx }: { ctx: RigCtx }) {
  if (ctx.t.top !== 'flannel') return null;
  const stripe = mix(ctx.top, ctx.accent, 0.45);
  const cross = mix(ctx.top, ctx.accent, 0.75);
  return (
    <pattern id={svgId(ctx.uid, 'plaid')} patternUnits="userSpaceOnUse" width={18} height={18}>
      <rect width={18} height={18} fill={ctx.top} />
      <rect y={6} width={18} height={6} fill={stripe} />
      <rect x={6} width={6} height={18} fill={stripe} />
      <rect x={6} y={6} width={6} height={6} fill={cross} />
      <path d="M0 15.5H18M15.5 0V18" stroke={shade(ctx.top, 0.4)} strokeWidth={1.2} />
    </pattern>
  );
}

/** The full figure. */
export function BodyArt({ ctx }: { ctx: RigCtx }) {
  return (
    <Part ctx={ctx} name="body">
      <defs>
        <Plaid ctx={ctx} />
      </defs>
      <Leg ctx={ctx} side="l" />
      <Leg ctx={ctx} side="r" />
      <Hips ctx={ctx} />
      <Part ctx={ctx} name="torso">
        <Torso ctx={ctx} />
        <HeadArt ctx={ctx} />
        <Arm ctx={ctx} side="l" />
        <Arm ctx={ctx} side="r" />
      </Part>
    </Part>
  );
}
