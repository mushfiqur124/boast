// Shared constants and path helpers for the rig art (rigHead.tsx, rigBody.tsx).
import type { CSSProperties } from 'react';
import type { AvatarTraits, FaceShape, HairColor, Top } from './traits';
import { BUILD_METRICS, POSE_ROTATIONS, partOrigins, type BuildMetrics, type Expression, type PartName, type Point, type Pose } from './rigSpec';
import { bottomHex, clothingHex, hairHex, hashString, luminance, mix, mulberry32, shade, skinHex } from './traits';

/** Ink colour for every outline. Near-black with a warm tint. */
export const INK = '#1b1117';
export const BODY_STROKE = 3;
export const FACE_STROKE = 2.5;

/** Vertical capsule from y0 to y1 (cap centres), width w, centred on x. */
export function capsule(x: number, y0: number, y1: number, w: number): string {
  const r = w / 2;
  return `M${x - r} ${y0}L${x - r} ${y1}A${r} ${r} 0 0 0 ${x + r} ${y1}L${x + r} ${y0}A${r} ${r} 0 0 0 ${x - r} ${y0}Z`;
}

/** Outline of a capsule's sides and bottom cap only (top left open so it blends into a joint). */
export function capsuleOpenTop(x: number, y0: number, y1: number, w: number): string {
  const r = w / 2;
  return `M${x - r} ${y0}L${x - r} ${y1}A${r} ${r} 0 0 0 ${x + r} ${y1}L${x + r} ${y0}`;
}

/** Tapered limb segment: width w0 at y0, w1 at y1, round bottom cap, open top. */
export function taper(x: number, y0: number, y1: number, w0: number, w1: number, closed = true): string {
  const a = w0 / 2;
  const b = w1 / 2;
  const body = `M${x - a} ${y0}L${x - b} ${y1}A${b} ${b} 0 0 0 ${x + b} ${y1}L${x + a} ${y0}`;
  return closed ? `${body}A${a} ${a} 0 0 0 ${x - a} ${y0}Z` : body;
}

export type SleeveKind = 'none' | 'short' | 'long' | 'rolled';
export const SLEEVES: Record<Top, SleeveKind> = {
  tee: 'short',
  vneck: 'short',
  polo: 'short',
  hoodie: 'long',
  flannel: 'long',
  jacket: 'long',
  sweater: 'long',
  button_up: 'rolled',
  jersey: 'none',
  tank: 'none',
};

/** Face measurements per shape, used to fit hair and beards. */
export interface FaceGeom {
  path: string;
  /** Half width at ear height. */
  half: number;
  /** Lowest point of the chin. */
  chin: number;
  /** Top of the skull. */
  top: number;
}

export const FACE_GEOM: Record<FaceShape, FaceGeom> = {
  oval: {
    path: 'M100 36C123 36 137 52 137 78C137 106 121 124 100 124C79 124 63 106 63 78C63 52 77 36 100 36Z',
    half: 37,
    chin: 124,
    top: 36,
  },
  round: {
    path: 'M100 37C126 37 140 55 140 81C140 107 124 123 100 123C76 123 60 107 60 81C60 55 74 37 100 37Z',
    half: 40,
    chin: 123,
    top: 37,
  },
  square: {
    path: 'M100 36C125 36 138 49 138 72L138 99C138 114 130 121 118 124L82 124C70 121 62 114 62 99L62 72C62 49 75 36 100 36Z',
    half: 38,
    chin: 124,
    top: 36,
  },
  long: {
    path: 'M100 32C122 32 135 48 135 74L135 94C135 115 120 130 100 130C80 130 65 115 65 94L65 74C65 48 78 32 100 32Z',
    half: 35,
    chin: 130,
    top: 32,
  },
  heart: {
    path: 'M100 36C126 36 139 50 139 74C139 99 121 117 100 126C79 117 61 99 61 74C61 50 74 36 100 36Z',
    half: 38,
    chin: 126,
    top: 36,
  },
  wide: {
    path: 'M100 37C122 37 135 50 136 70C137 84 141 98 137 110C131 121 116 125 100 125C84 125 69 121 63 110C59 98 63 84 64 70C65 50 78 37 100 37Z',
    half: 37,
    chin: 125,
    top: 37,
  },
};

/** Everything the art needs, resolved once per render. */
export interface RigCtx {
  t: AvatarTraits;
  uid: string;
  expression: Expression;
  pose: Pose;
  mirrored: boolean;
  m: BuildMetrics;
  face: FaceGeom;
  origins: Record<PartName, Point>;
  rotations: Partial<Record<PartName, number>>;
  skin: string;
  skinShade: string;
  skinDeep: string;
  hair: string;
  hairShade: string;
  hairLight: string;
  brow: string;
  top: string;
  topShade: string;
  accent: string;
  accentShade: string;
  bottom: string;
  bottomShade: string;
  shoe: string;
  shoeShade: string;
  sleeve: SleeveKind;
  /** Hair is clipped under a hat that covers the crown. */
  hatCovers: boolean;
  /** Generic stand-in for someone without an avatar: team-tinted dummy, team beanie and jersey. */
  standIn: boolean;
  /** Stand-ins only: the person's initials, printed on the jersey (null shows "?"). */
  standInLabel: string | null;
  /** Resting-face variant 0-5 (mouth, lids and gaze at the neutral expression), stable per look. */
  rest: number;
  /** Small per-person asymmetries, seeded from the traits (all zero / 1 for stand-ins). */
  quirk: Quirk;
  /**
   * Light edge drawn around brows and facial hair when they would vanish into the skin (dark
   * hair on deep skin tones), or null.
   */
  featureEdge: string | null;
}

/** Per-person face quirks. Deterministic per look, so the same person reads the same everywhere. */
export interface Quirk {
  /** Smile variant 0-2 for `happy` (open grin, closed beam, toothy grin). */
  smile: number;
  /** Extra brow height per side (negative = higher), in rig units. */
  browL: number;
  browR: number;
  /** Extra brow rotation (degrees, mirrored for the right brow). */
  browTilt: number;
  /** Eye size multiplier. */
  eyeScale: number;
  /** Mouth width multiplier and sideways shift. */
  mouthW: number;
  mouthX: number;
  /** Resting head tilt (degrees), used by the natural stance. */
  tilt: number;
  /** Standing variant 0-2 for the natural stance: relaxed, hand on hip, weight shifted. */
  stance: number;
  /** Raw 0-1 numbers for the stance angles. */
  a: number;
  b: number;
  c: number;
}

const FLAT_QUIRK: Quirk = { smile: 0, browL: 0, browR: 0, browTilt: 0, eyeScale: 1, mouthW: 1, mouthX: 0, tilt: 0, stance: 0, a: 0.5, b: 0.5, c: 0.5 };

function quirkOf(t: AvatarTraits): Quirk {
  const r = mulberry32(hashString(`${t.face}|${t.nose}|${t.eyes}|${t.brows}|${t.facialHair}|${t.hair}|${t.skin}|${t.build}|${t.glasses}`));
  const span = (lo: number, hi: number) => lo + (hi - lo) * r();
  const lift = span(-2.4, 1.2);
  const asym = r() < 0.55 ? span(-2.2, 2.2) : 0;
  return {
    smile: Math.floor(r() * 3),
    browL: lift + Math.max(0, asym),
    browR: lift + Math.max(0, -asym),
    browTilt: span(-4, 4),
    eyeScale: span(0.92, 1.08),
    mouthW: span(0.9, 1.12),
    mouthX: span(-1.6, 1.6),
    tilt: span(-5, 5),
    stance: Math.floor(r() * 3),
    a: r(),
    b: r(),
    c: r(),
  };
}

/**
 * Natural standing stance: weight on one leg, arms hanging at slightly different angles, head
 * tilted. Offsets are added to the pose's rotations (only for `stand`, the others keep theirs).
 */
function naturalRotations(pose: Pose, q: Quirk): Partial<Record<PartName, number>> {
  const base = POSE_ROTATIONS[pose];
  const out: Partial<Record<PartName, number>> = { ...base };
  const add = (k: PartName, v: number) => (out[k] = (out[k] ?? 0) + v);
  add('head', q.tilt);
  if (pose === 'cheer') {
    // Fists up close beside the head, so they read inside a round avatar too.
    out['arm-l-upper'] = 160 + q.b * 6;
    out['arm-r-upper'] = -160 - q.c * 6;
    out['arm-l-lower'] = 14;
    out['arm-r-lower'] = -14;
  }
  if (pose !== 'stand') return out;
  const lean = q.a < 0.5 ? -1 : 1;
  // Weight on one leg: that hip drops, the other leg steps out a touch, feet stay flat.
  const step = 2 + q.b * 4;
  add(lean < 0 ? 'leg-l-upper' : 'leg-r-upper', lean * -step);
  add(lean < 0 ? 'leg-l-lower' : 'leg-r-lower', lean * step);
  add('torso', lean * (1 + q.c * 1.6));
  add('head', -lean * 1.5);
  if (q.stance === 1) {
    // One hand on the hip.
    out['arm-l-upper'] = 33 + q.b * 4;
    out['arm-l-lower'] = -78 - q.c * 6;
    add('arm-r-upper', -2 - q.a * 4);
  } else if (q.stance === 2) {
    // Arms loose and uneven, one elbow cocked forward.
    add('arm-l-upper', -3 + q.b * 4);
    add('arm-l-lower', 6 + q.c * 6);
    add('arm-r-upper', -2 - q.a * 4);
    add('arm-r-lower', -10 - q.b * 8);
  } else {
    add('arm-l-upper', q.b * 6 - 2);
    add('arm-r-upper', -(q.c * 6 - 2));
    add('arm-l-lower', -q.a * 10);
    add('arm-r-lower', q.c * 10);
  }
  return out;
}

/**
 * Stand-ins get one warm, neutral "wooden mannequin" sand tone whatever the team: it reads as
 * a person (a pale tint of a blue team colour looked like a ghost), is the same for everyone,
 * and is clearly a placeholder rather than a guess at anyone's skin.
 */
const STAND_IN_SKIN = '#e6c497';
const standInSkin = () => STAND_IN_SKIN;

const DYED = new Set<HairColor>(['dyed_blue', 'dyed_pink', 'dyed_green', 'dyed_purple']);

/**
 * Everything the rig art needs. `standIn` (a team colour hex) swaps the person for a generic
 * dummy in that team's colour, used when someone has not made an avatar yet.
 */
export function buildCtx(
  t: AvatarTraits,
  uid: string,
  expression: Expression,
  pose: Pose,
  mirrored: boolean,
  standIn?: string | null,
  standInLabel?: string | null,
  natural = false,
): RigCtx {
  const quirk = standIn ? FLAT_QUIRK : quirkOf(t);
  const skin = standIn ? standInSkin() : skinHex(t.skin);
  const hair = hairHex(t.hairColor);
  const light = luminance(hair) > 0.35;
  const brow = standIn ? '#5a3d26' : DYED.has(t.hairColor) ? '#3b2619' : light ? shade(hair, 0.45) : shade(hair, 0.1);
  const top = standIn ?? clothingHex(t.topColor);
  // Stand-ins: dark team colour for the beanie and trim (the jersey number stays white).
  const accent = standIn ? shade(standIn, 0.32) : clothingHex(t.accentColor);
  const bottom = bottomHex(t.bottomColor);
  const shoe = clothingHex(t.shoeColor);
  // Shadows on dark colours go darker but also a touch cooler, so they still read.
  const shadeOf = (hex: string, amt: number) => (luminance(hex) < 0.05 ? mix(hex, '#000000', amt * 0.6) : shade(hex, amt));
  return {
    t,
    uid,
    expression,
    pose,
    mirrored,
    m: BUILD_METRICS[t.build],
    face: FACE_GEOM[t.face],
    origins: partOrigins(t.build),
    rotations: natural && !standIn ? naturalRotations(pose, quirk) : POSE_ROTATIONS[pose],
    skin,
    skinShade: shade(skin, 0.13),
    skinDeep: shade(skin, 0.3),
    hair,
    hairShade: shadeOf(hair, 0.25),
    hairLight: shade(hair, -0.22),
    brow,
    top,
    topShade: shadeOf(top, 0.16),
    accent,
    accentShade: shadeOf(accent, 0.18),
    bottom,
    bottomShade: shadeOf(bottom, 0.2),
    shoe,
    shoeShade: shadeOf(shoe, 0.18),
    sleeve: SLEEVES[t.top],
    hatCovers: t.headwear === 'cap' || t.headwear === 'cap_back' || t.headwear === 'beanie' || t.headwear === 'bucket' || t.headwear === 'bandana',
    standIn: !!standIn,
    standInLabel: standIn ? standInLabel?.trim().slice(0, 2).toUpperCase() || null : null,
    rest: standIn ? 0 : hashString(`${t.face}|${t.nose}|${t.eyes}|${t.brows}|${t.facialHair}|${t.hair}`) % 6,
    quirk,
    // Deep skin + dark hair: brows and beard get a soft lighter rim so the face still reads.
    featureEdge: luminance(skin) < 0.08 && Math.abs(luminance(hair) - luminance(skin)) < 0.06 ? shade(skin, -0.32) : null,
  };
}

/** Inline style that pins a part's pivot and applies its pose rotation. */
export function partStyle(ctx: RigCtx, name: PartName): CSSProperties {
  const [x, y] = ctx.origins[name];
  const deg = ctx.rotations[name];
  return {
    transformBox: 'view-box',
    transformOrigin: `${x}px ${y}px`,
    ...(deg ? { transform: `rotate(${deg}deg)` } : {}),
  };
}

export const svgId = (uid: string, name: string) => `${uid}-${name}`;
export const url = (uid: string, name: string) => `url(#${svgId(uid, name)})`;
