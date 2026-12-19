// The layered SVG avatar. Every body part is a <g data-part="..."> with a pivot set via CSS
// transform-origin, so callers (the recap engine) can animate parts with the Web Animations API:
//
//   const rig = useRef<AvatarRigHandle>(null);
//   rig.current?.getPart('arm-r-upper')?.animate(
//     [{ transform: 'rotate(-7deg)' }, { transform: 'rotate(-100deg)' }],
//     { duration: 200, easing: 'ease-out', fill: 'forwards' });
//
// Part names, pivots and the skeleton hierarchy are documented in rigSpec.ts.
import { forwardRef, memo, useId, useImperativeHandle, useMemo, useRef, type CSSProperties } from 'react';
import { DEFAULT_TRAITS, STAND_IN_TRAITS, type AvatarTraits } from './traits';
import { buildCtx } from './rigGeom';
import { BodyArt } from './rigBody';
import { CROP_VIEWBOX, PART_NAMES, RIG_VIEWBOX, partOrigins, type Crop, type Expression, type PartName, type Point, type Pose } from './rigSpec';

export type { Crop, Expression, PartName, Pose } from './rigSpec';

export interface AvatarRigHandle {
  /** The outer <svg>. */
  svg: SVGSVGElement | null;
  /** A part's <g>, or null before mount. */
  getPart: (name: PartName) => SVGGElement | null;
  /** Every part keyed by name. */
  getParts: () => Partial<Record<PartName, SVGGElement>>;
  /** A part's pivot in viewBox units (depends on build). */
  origin: (name: PartName) => Point;
  /** Cancel every running Web Animation on the rig and return parts to the static pose. */
  reset: () => void;
}

export interface AvatarRigProps {
  traits?: AvatarTraits | null;
  expression?: Expression;
  pose?: Pose;
  /** Which way the figure faces. 'left' mirrors the art (and the "-r" side with it). */
  facing?: 'left' | 'right';
  /** full body, bust (head + shoulders, for round avatars) or a tight head crop. */
  crop?: Crop;
  /** Rendered height in CSS px. Width follows the crop's aspect ratio. Omit to fill the parent. */
  size?: number;
  className?: string;
  style?: CSSProperties;
  /** Accessible label; the SVG is decorative (aria-hidden) without one. */
  title?: string;
  /**
   * Team colour hex: draw a generic grey dummy in a team jersey instead of the traits, for
   * people who have not made an avatar (so scenes never guess what someone looks like).
   */
  standIn?: string | null;
  /** Stand-ins only: initials printed on the jersey. */
  standInLabel?: string | null;
  /**
   * Static use only: add a per-person resting stance on top of `pose` (head tilt and, for
   * `stand`, weight on one leg and uneven arms; some people stand with a hand on the hip).
   * Leave off when animating parts (the recap engine tweens from the exact POSE_ROTATIONS).
   */
  natural?: boolean;
}

const AvatarRigInner = forwardRef<AvatarRigHandle, AvatarRigProps>(function AvatarRig(
  { traits, expression = 'neutral', pose = 'stand', facing = 'right', crop = 'full', size, className, style, title, standIn, standInLabel, natural = false },
  ref,
) {
  const rawId = useId();
  const uid = useMemo(() => `av${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId]);
  const svgRef = useRef<SVGSVGElement>(null);
  const t = standIn ? STAND_IN_TRAITS : traits ?? DEFAULT_TRAITS;
  const mirrored = facing === 'left';
  const ctx = useMemo(
    () => buildCtx(t, uid, expression, pose, mirrored, standIn, standInLabel, natural),
    [t, uid, expression, pose, mirrored, standIn, standInLabel, natural],
  );

  useImperativeHandle(
    ref,
    () => {
      const getPart = (name: PartName) => svgRef.current?.querySelector<SVGGElement>(`[data-part="${name}"]`) ?? null;
      return {
        get svg() {
          return svgRef.current;
        },
        getPart,
        getParts: () => {
          const out: Partial<Record<PartName, SVGGElement>> = {};
          for (const name of PART_NAMES) {
            const el = getPart(name);
            if (el) out[name] = el;
          }
          return out;
        },
        origin: (name: PartName) => partOrigins(t.build)[name],
        reset: () => {
          svgRef.current?.querySelectorAll<SVGGElement>('[data-part]').forEach(el => el.getAnimations().forEach(a => a.cancel()));
        },
      };
    },
    [t.build],
  );

  const viewBox = CROP_VIEWBOX[crop];
  const [, , vw, vh] = viewBox.split(' ').map(Number);
  const height = size;
  const width = size === undefined ? undefined : (size * vw) / vh;

  return (
    <svg
      ref={svgRef}
      viewBox={viewBox}
      width={width}
      height={height}
      className={className}
      style={{ overflow: crop === 'full' ? 'visible' : 'hidden', display: 'block', ...style }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-avatar-rig=""
      data-facing={facing}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Nested viewport keeps part pivots in the same 200x360 space whatever the crop. */}
      <svg x={0} y={0} width={RIG_VIEWBOX.width} height={RIG_VIEWBOX.height} viewBox={`0 0 ${RIG_VIEWBOX.width} ${RIG_VIEWBOX.height}`} overflow="visible">
        <g transform={mirrored ? `matrix(-1 0 0 1 ${RIG_VIEWBOX.width} 0)` : undefined}>
          <BodyArt ctx={ctx} />
        </g>
      </svg>
    </svg>
  );
});

/** Memoised: re-renders only when its props change. */
export const AvatarRig = memo(AvatarRigInner);
export default AvatarRig;
