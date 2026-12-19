// Prop art for recap scenes, drawn in the same bold inked style as the avatar rig.
// Animated pieces carry data-prop; scenes find them with c.prop(name) / c.props(prefix).
// An element that is animated must not also use a transform attribute: wrap it instead.
import type { CSSProperties, ReactNode } from 'react';

export const INK = '#1b1117';
export const SW = 3;
const ink = { stroke: INK, strokeWidth: SW, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** Pivot for an animated prop group (SVG CSS transforms need a box + origin). */
export const pivot = (origin = '50% 50%', box: 'fill-box' | 'view-box' = 'fill-box'): CSSProperties => ({ transformBox: box, transformOrigin: origin });

/** Animated group. `hidden` starts it at opacity 0 (shown by the scene). */
export function P({ name, origin, box, hidden, children, style }: { name: string; origin?: string; box?: 'fill-box' | 'view-box'; hidden?: boolean; children?: ReactNode; style?: CSSProperties }) {
  return (
    <g data-prop={name} data-hidden={hidden ? '' : undefined} style={{ ...pivot(origin, box), ...(hidden ? { opacity: 0 } : {}), ...style }}>
      {children}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Small FX
// ---------------------------------------------------------------------------

export const Star = ({ x, y, r, fill = '#ffd23f' }: { x: number; y: number; r: number; fill?: string }) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`);
  }
  return <polygon points={pts.join(' ')} fill={fill} {...ink} strokeWidth={2.4} />;
};

export const Drop = ({ x, y, s = 1, fill = '#8fd6ff' }: { x: number; y: number; s?: number; fill?: string }) => (
  <path
    d={`M${x} ${y - 9 * s}Q${x + 7 * s} ${y} ${x + 5 * s} ${y + 4 * s}Q${x} ${y + 9 * s} ${x - 5 * s} ${y + 4 * s}Q${x - 7 * s} ${y} ${x} ${y - 9 * s}Z`}
    fill={fill}
    {...ink}
    strokeWidth={2}
  />
);

export const Puff = ({ x, y, r, fill = '#d9d4cf' }: { x: number; y: number; r: number; fill?: string }) => (
  <path
    d={`M${x - r} ${y}a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 0.5} ${-r * 0.7}a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 1.2} ${-r * 0.1}a${r * 0.55} ${r * 0.55} 0 0 1 ${r * 0.4} ${r * 0.9}a${r * 0.5} ${r * 0.5} 0 0 1 ${-r * 0.5} ${r * 0.6}l${-r * 1.1} 0a${r * 0.5} ${r * 0.5} 0 0 1 ${-r * 0.5} ${-r * 0.7}Z`}
    fill={fill}
    {...ink}
    strokeWidth={2.4}
  />
);

export const QMark = ({ x, y, s = 1, fill = '#ffd23f' }: { x: number; y: number; s?: number; fill?: string }) => (
  <text
    x={x}
    y={y}
    fontSize={34 * s}
    fontWeight={900}
    fontFamily="Montserrat, system-ui, sans-serif"
    textAnchor="middle"
    fill={fill}
    stroke={INK}
    strokeWidth={2.6}
    paintOrder="stroke"
  >
    ?
  </text>
);

/** Red handprint on a cheek (rig units, centred on x, y). */
export const Handprint = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={0.85}>
    <ellipse cx={0} cy={2} rx={7} ry={6} fill="#e2465a" />
    {[-7, -3.5, 0, 3.5].map((dx, i) => (
      <rect key={i} x={dx - 1.6} y={-9 + Math.abs(dx) * 0.3} width={3.2} height={9} rx={1.6} fill="#e2465a" />
    ))}
    <rect x={6} y={-1} width={3} height={7} rx={1.5} fill="#e2465a" transform="rotate(-35 7 2)" />
  </g>
);

/** Motion "whoosh" arcs. */
export const Whoosh = ({ d, color = '#ffffff', w = 5 }: { d: string; color?: string; w?: number }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" />
);

/** Cartoon dust cloud row. */
export const Dust = ({ x, y, w = 80 }: { x: number; y: number; w?: number }) => (
  <g>
    <Puff x={x - w * 0.3} y={y} r={w * 0.22} fill="#e7d9c2" />
    <Puff x={x + w * 0.1} y={y + 2} r={w * 0.26} fill="#efe3cf" />
    <Puff x={x + w * 0.42} y={y} r={w * 0.18} fill="#e7d9c2" />
  </g>
);

// ---------------------------------------------------------------------------
// Props held in a hand (rig units; the hand sits around x 132, y 234-253 for the -r hand)
// ---------------------------------------------------------------------------

/** Bar chair hanging from the hand (top rail at the grip). `hx` is the hand x. */
export function HeldChair({ hx }: { hx: number }) {
  const x = hx - 6;
  const y = 244;
  return (
    <P name="chair" origin={`${hx}px ${y}px`} box="view-box" hidden>
      <g transform={`translate(${hx} ${y}) scale(1.3) translate(${-hx} ${-y})`}>
        {/* back rail and slats */}
        <rect x={x - 6} y={y - 6} width={64} height={12} rx={4} fill="#a5642e" {...ink} />
        <rect x={x + 2} y={y + 6} width={8} height={40} fill="#8a4f22" {...ink} />
        <rect x={x + 22} y={y + 6} width={8} height={40} fill="#8a4f22" {...ink} />
        <rect x={x + 42} y={y + 6} width={8} height={40} fill="#8a4f22" {...ink} />
        {/* seat */}
        <rect x={x - 10} y={y + 44} width={72} height={13} rx={4} fill="#b9763a" {...ink} />
        {/* legs */}
        <path d={`M${x - 4} ${y + 57}L${x - 10} ${y + 110}M${x + 54} ${y + 57}L${x + 60} ${y + 110}`} {...ink} strokeWidth={9} />
        <path d={`M${x - 4} ${y + 57}L${x - 10} ${y + 110}M${x + 54} ${y + 57}L${x + 60} ${y + 110}`} stroke="#8a4f22" strokeWidth={4} strokeLinecap="round" />
        <path d={`M${x - 6} ${y + 86}L${x + 56} ${y + 86}`} {...ink} strokeWidth={7} />
        <path d={`M${x - 6} ${y + 86}L${x + 56} ${y + 86}`} stroke="#a5642e" strokeWidth={3} />
      </g>
    </P>
  );
}

/** Beer can in the hand. `crushed` draws the flattened can. */
export function Can({ hx, color = '#d22f3c', crushed = false, name }: { hx: number; color?: string; crushed?: boolean; name?: string }) {
  const x = hx;
  const y = 238;
  const body = crushed ? (
    <g>
      <path d={`M${x - 13} ${y - 4}L${x + 13} ${y - 4}L${x + 10} ${y + 4}L${x + 15} ${y + 10}L${x + 9} ${y + 16}L${x + 13} ${y + 22}L${x - 13} ${y + 22}L${x - 9} ${y + 15}L${x - 15} ${y + 9}L${x - 10} ${y + 3}Z`} fill={color} {...ink} />
      <path d={`M${x - 10} ${y + 9}L${x + 10} ${y + 11}`} stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" />
    </g>
  ) : (
    <g>
      <rect x={x - 12} y={y - 22} width={24} height={44} rx={5} fill={color} {...ink} />
      <rect x={x - 10} y={y - 24} width={20} height={6} rx={2} fill="#c9c9cf" {...ink} strokeWidth={2.2} />
      <path d={`M${x - 12} ${y - 4}L${x + 12} ${y - 4}`} stroke="#ffffff" strokeWidth={4} />
      <path d={`M${x - 7} ${y - 16}L${x - 7} ${y + 16}`} stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" opacity={0.7} />
    </g>
  );
  return name ? (
    <P name={name} origin={`${x}px ${y}px`} box="view-box" hidden={crushed}>
      {body}
    </P>
  ) : (
    body
  );
}

// ---------------------------------------------------------------------------
// Set pieces (world units, 720 x 640 stage)
// ---------------------------------------------------------------------------

/** Back wall of a dive bar: shelves of bottles and a neon sign. */
export function BarBackdrop({ sign = 'OPEN', floorY = 540, wall = '#3a2418' }: { sign?: string; floorY?: number; wall?: string }) {
  const bottles = ['#2f7a3c', '#7a3a1c', '#c9a227', '#3b5bab', '#8a1f3a', '#2f7a3c', '#c9a227', '#7a3a1c', '#3b5bab', '#8a1f3a'];
  return (
    <g>
      <rect x={-2000} y={-2000} width={4720} height={2000 + floorY} fill={wall} />
      {/* wood panelling */}
      {Array.from({ length: 46 }, (_, i) => (
        <rect key={i} x={-1000 + i * 60} y={250} width={60} height={floorY - 250} fill={i % 2 ? '#5a3720' : '#61401f'} stroke="#2a180f" strokeWidth={3} />
      ))}
      {/* shelves */}
      {[110, 190].map(y => (
        <g key={y}>
          <rect x={60} y={y} width={600} height={12} fill="#7b4b26" {...ink} />
          {bottles.map((c, i) => (
            <g key={i} transform={`translate(${86 + i * 58} ${y})`}>
              <rect x={-8} y={-44} width={16} height={44} rx={5} fill={c} {...ink} strokeWidth={2.4} />
              <rect x={-4} y={-58} width={8} height={16} rx={2} fill={c} {...ink} strokeWidth={2.4} />
              <rect x={-6} y={-30} width={12} height={12} fill="#f2e6c9" stroke={INK} strokeWidth={1.6} />
            </g>
          ))}
        </g>
      ))}
      {/* neon sign */}
      <g transform="translate(360 40)">
        <rect x={-92} y={-26} width={184} height={52} rx={12} fill="#24121c" {...ink} />
        <text x={0} y={13} textAnchor="middle" fontSize={34} fontWeight={900} fontFamily="Montserrat, system-ui, sans-serif" fill="#ff4fa3" stroke="#ffd0ea" strokeWidth={1.4} letterSpacing={4}>
          {sign}
        </text>
      </g>
    </g>
  );
}

/** Bar counter across the front (top surface at y). */
export function BarCounter({ y, x0 = -200, x1 = 920 }: { y: number; x0?: number; x1?: number }) {
  return (
    <g>
      <rect x={x0} y={y} width={x1 - x0} height={22} rx={6} fill="#b9763a" {...ink} />
      <rect x={x0} y={y + 22} width={x1 - x0} height={400} fill="#6e3f1d" {...ink} />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M${x0 + 40 + i * 100} ${y + 40}L${x0 + 40 + i * 100} ${y + 400}`} stroke="#5a3218" strokeWidth={4} />
      ))}
      <rect x={x0} y={y + 52} width={x1 - x0} height={8} fill="#c9a227" stroke={INK} strokeWidth={2} />
    </g>
  );
}

/** A plank floor with a horizon line. */
export function Floorboards({ y, color = '#7b4b26', line = '#5c3519' }: { y: number; color?: string; line?: string }) {
  return (
    <g>
      <rect x={-2000} y={y} width={4720} height={2000} fill={color} />
      <path d={`M-2000 ${y}L2720 ${y}`} stroke={INK} strokeWidth={4} />
      {[18, 44, 80].map(d => (
        <path key={d} d={`M-2000 ${y + d}L2720 ${y + d}`} stroke={line} strokeWidth={3} />
      ))}
    </g>
  );
}

/** Spotlight cone (solid, two tones) from the top. */
export function Spotlight({ x, y, w, color = '#ffe9a8' }: { x: number; y: number; w: number; color?: string }) {
  return <path d={`M${x - 18} -40L${x + 18} -40L${x + w / 2} ${y}L${x - w / 2} ${y}Z`} fill={color} />;
}

/** Comic starburst behind an impact word (used in HTML overlays via an inline svg). */
export function BurstSvg({ fill, points = 14 }: { fill: string; points?: number }) {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI / points) * i;
    const r = i % 2 ? 34 : 50 - ((i * 7) % 5) * 1.4;
    pts.push(`${(50 + Math.cos(a) * r * 1.35).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return (
    <svg viewBox="-20 -10 140 120" preserveAspectRatio="none" aria-hidden style={{ position: 'absolute', inset: '-38% -28%', width: '156%', height: '176%', overflow: 'visible' }}>
      <polygon points={pts.join(' ')} fill={INK} transform="translate(3 4)" />
      <polygon points={pts.join(' ')} fill={fill} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
  );
}
