// Geometry contract for the avatar rig (AvatarRig.tsx). The recap engine animates the
// rig's parts with the Web Animations API, so names and pivot points here are stable API.
//
// Coordinates are SVG user units in a 200 x 360 viewBox (feet on y = 352). Every part is a
// <g data-part="name"> with `transform-box: view-box` and `transform-origin` set to its pivot,
// so `el.animate([{ transform: 'rotate(-40deg)' }, ...])` rotates the part around its joint.
// Parts nest like a skeleton: rotating `arm-r-upper` carries `arm-r-lower` and `hand-r` with it.
//
//   body                    whole figure                pivot: between the feet (100, 352)
//   ├─ leg-l-upper / leg-r-upper   thighs              pivot: hip joints
//   │  └─ leg-*-lower              shins               pivot: knees
//   │     └─ foot-*                shoes               pivot: ankles
//   ├─ hips                        belt / pelvis       pivot: (100, 240)
//   └─ torso                       chest + arms + head pivot: waist (100, 240)
//      ├─ arm-l-upper / arm-r-upper                     pivot: shoulders
//      │  └─ arm-*-lower                                pivot: elbows
//      │     └─ hand-*                                  pivot: wrists
//      └─ head                     whole head          pivot: base of the neck (100, 126)
//         ├─ hair-back, hair-front, headwear
//         ├─ face                  all features        pivot: face centre (100, 88)
//         │  ├─ brow-l, brow-r, eye-l, eye-r, nose, mouth, facial-hair, glasses
//         └─ fx                    empty layer above the head for props (sweat, smoke, stars)
//
// Sides: "-r" is the side the avatar faces. With facing="right" it is screen right; with
// facing="left" the whole figure is mirrored, so "-r" is screen left. An animation written for
// facing right (e.g. a jab with arm-r) works unchanged for a figure facing left.
// Rotation sign: positive rotate() is clockwise on screen when facing right. For a hanging arm,
// negative swings arm-r forward/up toward the facing side; positive swings arm-l outward.

import type { Build } from './traits';

export const RIG_VIEWBOX = { width: 200, height: 360 } as const;

export const PART_NAMES = [
  'body',
  'hips',
  'torso',
  'head',
  'face',
  'hair-back',
  'hair-front',
  'headwear',
  'brow-l',
  'brow-r',
  'eye-l',
  'eye-r',
  'nose',
  'mouth',
  'facial-hair',
  'glasses',
  'fx',
  'arm-l-upper',
  'arm-l-lower',
  'hand-l',
  'arm-r-upper',
  'arm-r-lower',
  'hand-r',
  'leg-l-upper',
  'leg-l-lower',
  'foot-l',
  'leg-r-upper',
  'leg-r-lower',
  'foot-r',
] as const;

export type PartName = (typeof PART_NAMES)[number];

export type Point = readonly [number, number];

/** Body measurements that vary by build. */
export interface BuildMetrics {
  /** Half shoulder width. */
  shoulder: number;
  /** Half waist width. */
  waist: number;
  /** Upper-arm and forearm widths. */
  arm: number;
  fore: number;
  /** Thigh and shin widths. */
  thigh: number;
  shin: number;
}

export const BUILD_METRICS: Record<Build, BuildMetrics> = {
  lean: { shoulder: 35, waist: 27, arm: 15, fore: 14, thigh: 20, shin: 17 },
  regular: { shoulder: 40, waist: 30, arm: 18, fore: 16, thigh: 23, shin: 19 },
  broad: { shoulder: 46, waist: 35, arm: 21, fore: 18, thigh: 26, shin: 21 },
};

export const RIG = {
  feet: [100, 352] as Point,
  waist: [100, 240] as Point,
  neck: [100, 126] as Point,
  faceCentre: [100, 88] as Point,
  shoulderY: 148,
  elbowY: 194,
  wristY: 234,
  hipY: 246,
  hipX: 15,
  kneeY: 294,
  ankleY: 336,
  /** Top of the head, where fx props sit. */
  crown: [100, 30] as Point,
} as const;

/** Pivot (transform-origin) of every part, in viewBox units, for a given build. */
export function partOrigins(build: Build = 'regular'): Record<PartName, Point> {
  const m = BUILD_METRICS[build];
  const sx = m.shoulder - m.arm / 2 + 1;
  const [cx] = RIG.feet;
  const sL = cx - sx;
  const sR = cx + sx;
  const hipL = cx - RIG.hipX;
  const hipR = cx + RIG.hipX;
  return {
    body: RIG.feet,
    hips: RIG.waist,
    torso: RIG.waist,
    head: RIG.neck,
    face: RIG.faceCentre,
    'hair-back': RIG.faceCentre,
    'hair-front': RIG.faceCentre,
    headwear: [100, 48],
    'brow-l': [86, 66],
    'brow-r': [114, 66],
    'eye-l': [86, 80],
    'eye-r': [114, 80],
    nose: [101, 94],
    mouth: [100, 108],
    'facial-hair': [100, 108],
    glasses: [100, 80],
    fx: RIG.crown,
    'arm-l-upper': [sL, RIG.shoulderY],
    'arm-l-lower': [sL, RIG.elbowY],
    'hand-l': [sL, RIG.wristY],
    'arm-r-upper': [sR, RIG.shoulderY],
    'arm-r-lower': [sR, RIG.elbowY],
    'hand-r': [sR, RIG.wristY],
    'leg-l-upper': [hipL, RIG.hipY],
    'leg-l-lower': [hipL, RIG.kneeY],
    'foot-l': [hipL, RIG.ankleY],
    'leg-r-upper': [hipR, RIG.hipY],
    'leg-r-lower': [hipR, RIG.kneeY],
    'foot-r': [hipR, RIG.ankleY],
  };
}

/**
 * Facial expressions. `neutral` and `happy` are drawn a little differently per person (seeded
 * from the traits), so a row of avatars doesn't share one face. `ko` stays last: the editor
 * cycles every expression but the last one.
 *   laugh: eyes squeezed into arcs, mouth wide open   determined: narrowed eyes, set jaw
 *   wink: one eye shut, lopsided grin                 cry: eyes shut, wailing, tear streams
 *   nervous: wide eyes, tiny pupils, teeth-clenched grimace, sweat drop
 */
export const EXPRESSIONS = ['neutral', 'happy', 'smug', 'angry', 'shocked', 'sad', 'laugh', 'determined', 'wink', 'cry', 'nervous', 'ko'] as const;
export type Expression = (typeof EXPRESSIONS)[number];

/** Static body poses. Each is a set of part rotations in degrees (facing right). */
export const POSES = ['stand', 'cheer', 'flex', 'fight', 'shrug', 'hips', 'point', 'slump', 'facepalm', 'raise', 'stomp'] as const;
export type Pose = (typeof POSES)[number];

export const POSE_ROTATIONS: Record<Pose, Partial<Record<PartName, number>>> = {
  // A touch of asymmetry (one elbow bent, head tilted) so the default isn't a stiff A-pose.
  stand: { 'arm-l-upper': 10, 'arm-r-upper': -5, 'arm-l-lower': -12, 'arm-r-lower': 8, head: 2 },
  cheer: { 'arm-l-upper': 152, 'arm-r-upper': -152, 'arm-l-lower': 18, 'arm-r-lower': -18, head: -4 },
  flex: { 'arm-l-upper': 88, 'arm-r-upper': -88, 'arm-l-lower': 92, 'arm-r-lower': -92 },
  fight: { 'arm-l-upper': 52, 'arm-r-upper': -58, 'arm-l-lower': -184, 'arm-r-lower': 190, torso: 3, head: 4 },
  shrug: { 'arm-l-upper': 35, 'arm-r-upper': -35, 'arm-l-lower': 100, 'arm-r-lower': -100, head: -8 },
  hips: { 'arm-l-upper': 32, 'arm-r-upper': -32, 'arm-l-lower': -70, 'arm-r-lower': 70, head: -4 },
  point: { 'arm-l-upper': 7, 'arm-r-upper': -95, 'arm-l-lower': -3, 'arm-r-lower': -4 },
  slump: { 'arm-l-upper': 2, 'arm-r-upper': -2, head: 14, torso: 4 },
  facepalm: { 'arm-l-upper': 7, 'arm-r-upper': -150, 'arm-l-lower': -3, 'arm-r-lower': -93, head: 8 },
  // One fist straight up (holding a title belt or a flag), the other hand on the hip.
  raise: { 'arm-l-upper': 32, 'arm-r-upper': -150, 'arm-l-lower': -70, 'arm-r-lower': -10, head: -6 },
  // Front foot up on something knee-high (a beaten rival), both arms flexing, leaning back.
  stomp: { 'leg-r-upper': -95, 'leg-r-lower': 95, 'arm-l-upper': 88, 'arm-r-upper': -88, 'arm-l-lower': 92, 'arm-r-lower': -92, torso: -5, head: -6 },
};

/** viewBox per crop. `bust` is head and shoulders (round avatars); `head` is tighter. */
export type Crop = 'full' | 'bust' | 'head';
export const CROP_VIEWBOX: Record<Crop, string> = {
  full: '0 0 200 360',
  bust: '24 -2 152 152',
  head: '34 4 132 132',
};

/** Pixel sizes of the round <Avatar>. */
export const AVATAR_SIZES = { xs: 24, sm: 32, md: 40, lg: 56, xl: 80, '2xl': 120 } as const;
export type AvatarSize = keyof typeof AVATAR_SIZES;
