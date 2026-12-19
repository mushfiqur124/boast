// Small round avatar: head-and-shoulders crop of the rig on a team-colour disc, or the
// person's initials in the team colour when they have no avatar yet.
//
// Props worth knowing:
//   expression  'neutral' (default) | 'happy' | 'smug' | 'angry' | 'shocked' | 'sad' | 'laugh'
//               | 'determined' | 'wink' | 'cry' | 'nervous' | 'ko'. Neutral and happy vary a
//               little per person (seeded from the traits), so a team doesn't share one face.
//   pose        'stand' (default, the old behaviour) | 'cheer' | 'flex' | 'fight' | 'shrug'
//               | 'hips' | 'point' | 'slump' | 'facepalm'. The bust crop shows the arms, so
//               'cheer' puts both fists up beside the head (e.g. a winners screen).
//   The figure always gets a small per-person resting tilt (AvatarRig `natural`).
import { memo, useMemo, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { AvatarRig, type Expression, type Pose } from './AvatarRig';
import { AVATAR_SIZES, type AvatarSize } from './rigSpec';
import { initialsOf, luminance, mix, parseTraits, teamColor, type AvatarTraits } from './traits';

export type { AvatarSize } from './rigSpec';

export interface AvatarProps {
  /** Traits, or the raw DB value (object / JSON / null); anything invalid shows initials. */
  traits?: AvatarTraits | unknown;
  /** Used for the initials and the accessible label. */
  name: string;
  /** Team colour (any CSS hex). Defaults to a stable colour derived from `colorKey` or the name. */
  color?: string | null;
  /** Key for the default colour, e.g. the team id, so a whole team shares one colour. */
  colorKey?: string | null;
  size?: AvatarSize | number;
  expression?: Expression;
  /** Body pose, visible in the bust crop (arms). Defaults to 'stand'. */
  pose?: Pose;
  /** Mirror the figure (e.g. the right-hand player in a face-off). */
  facing?: 'left' | 'right';
  className?: string;
  style?: CSSProperties;
  /** Hide from screen readers when the name is already shown next to it. */
  decorative?: boolean;
}

function AvatarInner({ traits, name, color, colorKey, size = 'md', expression, pose, facing, className, style, decorative }: AvatarProps) {
  const px = typeof size === 'number' ? size : AVATAR_SIZES[size];
  const base = color || teamColor(colorKey ?? name);
  const parsed = useMemo(() => parseTraits(traits), [traits]);
  const ring = Math.max(1.5, Math.round(px / 22));
  const common: CSSProperties = {
    width: px,
    height: px,
    boxShadow: `inset 0 0 0 ${ring}px ${base}`,
    ...style,
  };
  const label = decorative ? undefined : name;

  if (!parsed) {
    const text = luminance(base) > 0.45 ? '#1b1117' : '#ffffff';
    return (
      <span
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold leading-none', className)}
        style={{ ...common, background: base, color: text, fontSize: Math.max(9, px * 0.4), boxShadow: undefined }}
      >
        {initialsOf(name)}
      </span>
    );
  }

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('relative inline-block shrink-0 overflow-hidden rounded-full', className)}
      style={{ ...common, background: mix(base, '#ffffff', 0.62) }}
    >
      <AvatarRig traits={parsed} crop={px <= 40 ? 'head' : 'bust'} expression={expression} pose={pose} facing={facing} natural style={{ width: '100%', height: '100%' }} />
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: `inset 0 0 0 ${ring}px ${base}` }} />
    </span>
  );
}

export const Avatar = memo(AvatarInner);
export default Avatar;
