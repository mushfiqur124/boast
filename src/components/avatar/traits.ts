// Avatar traits: the JSON stored per participant, every option list, defaults, a seeded
// randomiser and a strict normaliser for untrusted input (DB rows, the selfie API, the model).
//
// Pure TypeScript with no imports: api/avatar-traits.ts imports this file at runtime, so it
// must not use path aliases, the DOM or React.

export interface Swatch {
  readonly id: string;
  readonly label: string;
  readonly hex: string;
}
export interface Choice {
  readonly id: string;
  readonly label: string;
}

/** Skin tones, ordered from very light to very dark. */
export const SKIN_TONES = [
  { id: 'porcelain', label: 'Porcelain', hex: '#fbe2d1' },
  { id: 'ivory', label: 'Ivory', hex: '#f5d0b5' },
  { id: 'fair', label: 'Fair', hex: '#edbf9c' },
  { id: 'light', label: 'Light', hex: '#e3ab84' },
  { id: 'light_medium', label: 'Light medium', hex: '#d69a70' },
  { id: 'olive', label: 'Olive', hex: '#c49464' },
  { id: 'medium', label: 'Medium', hex: '#c0845a' },
  { id: 'tan', label: 'Tan', hex: '#a86f45' },
  { id: 'brown', label: 'Brown', hex: '#8e5937' },
  { id: 'deep_brown', label: 'Deep brown', hex: '#74452a' },
  { id: 'dark', label: 'Dark', hex: '#5c3420' },
  { id: 'very_dark', label: 'Very dark', hex: '#432517' },
] as const satisfies readonly Swatch[];

export const FACE_SHAPES = [
  { id: 'oval', label: 'Oval' },
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
  { id: 'long', label: 'Long' },
  { id: 'heart', label: 'Heart' },
  { id: 'wide', label: 'Wide jaw' },
] as const satisfies readonly Choice[];

export const BUILDS = [
  { id: 'lean', label: 'Lean' },
  { id: 'regular', label: 'Regular' },
  { id: 'broad', label: 'Broad' },
] as const satisfies readonly Choice[];

export const HAIR_STYLES = [
  { id: 'bald', label: 'Bald' },
  { id: 'buzz', label: 'Buzz cut' },
  { id: 'crew', label: 'Crew cut' },
  { id: 'side_part', label: 'Side part' },
  { id: 'quiff', label: 'Quiff' },
  { id: 'slick_back', label: 'Slicked back' },
  { id: 'curly_top', label: 'Curly top' },
  { id: 'afro', label: 'Afro' },
  { id: 'locs', label: 'Locs' },
  { id: 'braids', label: 'Box braids' },
  { id: 'cornrows', label: 'Cornrows' },
  { id: 'twists', label: 'Twists' },
  { id: 'long', label: 'Long straight' },
  { id: 'wavy', label: 'Wavy' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'bun', label: 'Bun' },
  { id: 'bob', label: 'Bob' },
  { id: 'pixie', label: 'Pixie' },
  { id: 'mullet', label: 'Mullet' },
  { id: 'mohawk', label: 'Mohawk' },
] as const satisfies readonly Choice[];

export const HAIR_COLORS = [
  { id: 'black', label: 'Black', hex: '#1d1714' },
  { id: 'dark_brown', label: 'Dark brown', hex: '#3b2619' },
  { id: 'brown', label: 'Brown', hex: '#5e3b22' },
  { id: 'light_brown', label: 'Light brown', hex: '#8a5c35' },
  { id: 'auburn', label: 'Auburn', hex: '#8c3a1f' },
  { id: 'ginger', label: 'Ginger', hex: '#c4612a' },
  { id: 'dirty_blonde', label: 'Dirty blonde', hex: '#b08a4f' },
  { id: 'blonde', label: 'Blonde', hex: '#e0bb67' },
  { id: 'platinum', label: 'Platinum', hex: '#eee0bb' },
  { id: 'grey', label: 'Grey', hex: '#8f8d8a' },
  { id: 'white', label: 'White', hex: '#e9e7e3' },
  { id: 'dyed_blue', label: 'Dyed blue', hex: '#2f6fd6' },
  { id: 'dyed_pink', label: 'Dyed pink', hex: '#e2589b' },
  { id: 'dyed_green', label: 'Dyed green', hex: '#3fa34d' },
  { id: 'dyed_purple', label: 'Dyed purple', hex: '#7b47c9' },
] as const satisfies readonly Swatch[];

export const FACIAL_HAIR = [
  { id: 'none', label: 'Clean shaven' },
  { id: 'stubble', label: 'Stubble' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'handlebar', label: 'Handlebar' },
  { id: 'goatee', label: 'Goatee' },
  { id: 'soul_patch', label: 'Soul patch' },
  { id: 'chinstrap', label: 'Chinstrap' },
  { id: 'short_beard', label: 'Short beard' },
  { id: 'full_beard', label: 'Full beard' },
  { id: 'big_beard', label: 'Big beard' },
] as const satisfies readonly Choice[];

export const BROWS = [
  { id: 'natural', label: 'Natural' },
  { id: 'thick', label: 'Thick' },
  { id: 'thin', label: 'Thin' },
  { id: 'arched', label: 'Arched' },
  { id: 'straight', label: 'Straight' },
  { id: 'bushy', label: 'Bushy' },
] as const satisfies readonly Choice[];

export const EYES = [
  { id: 'round', label: 'Round' },
  { id: 'almond', label: 'Almond' },
  { id: 'hooded', label: 'Hooded' },
  { id: 'wide', label: 'Wide' },
  { id: 'lashes', label: 'Lashes' },
  { id: 'tired', label: 'Tired' },
] as const satisfies readonly Choice[];

export const NOSES = [
  { id: 'button', label: 'Button' },
  { id: 'round', label: 'Round' },
  { id: 'straight', label: 'Straight' },
  { id: 'broad', label: 'Broad' },
  { id: 'pointed', label: 'Pointed' },
  { id: 'big', label: 'Big' },
] as const satisfies readonly Choice[];

export const GLASSES = [
  { id: 'none', label: 'None' },
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
  { id: 'thick', label: 'Thick frames' },
  { id: 'aviator', label: 'Aviators' },
  { id: 'shades', label: 'Shades' },
  { id: 'sport', label: 'Sport wraps' },
] as const satisfies readonly Choice[];

export const TOPS = [
  { id: 'tee', label: 'T-shirt' },
  { id: 'vneck', label: 'V-neck' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'jersey', label: 'Jersey' },
  { id: 'tank', label: 'Tank top' },
  { id: 'button_up', label: 'Button-up' },
  { id: 'polo', label: 'Polo' },
  { id: 'flannel', label: 'Flannel' },
  { id: 'jacket', label: 'Jacket' },
  { id: 'sweater', label: 'Sweater' },
] as const satisfies readonly Choice[];

/** Clothing colours, shared by top, accent, hat and shoes. */
export const CLOTHING_COLORS = [
  { id: 'white', label: 'White', hex: '#f4f2ee' },
  { id: 'black', label: 'Black', hex: '#24222a' },
  { id: 'charcoal', label: 'Charcoal', hex: '#4a4b52' },
  { id: 'grey', label: 'Heather grey', hex: '#a3a5ab' },
  { id: 'red', label: 'Red', hex: '#d62f3a' },
  { id: 'maroon', label: 'Maroon', hex: '#7c2032' },
  { id: 'orange', label: 'Orange', hex: '#f07b1e' },
  { id: 'yellow', label: 'Yellow', hex: '#f4c430' },
  { id: 'lime', label: 'Lime', hex: '#8fcf3c' },
  { id: 'green', label: 'Green', hex: '#2f8f4e' },
  { id: 'teal', label: 'Teal', hex: '#1f9e9a' },
  { id: 'sky', label: 'Sky blue', hex: '#5aaee8' },
  { id: 'blue', label: 'Royal blue', hex: '#2453c7' },
  { id: 'navy', label: 'Navy', hex: '#1d2b52' },
  { id: 'purple', label: 'Purple', hex: '#6d3fc0' },
  { id: 'pink', label: 'Pink', hex: '#ec6fa6' },
  { id: 'tan', label: 'Tan', hex: '#c9a477' },
  { id: 'olive', label: 'Olive', hex: '#6b6d34' },
] as const satisfies readonly Swatch[];

export const BOTTOMS = [
  { id: 'jeans', label: 'Jeans' },
  { id: 'chinos', label: 'Chinos' },
  { id: 'joggers', label: 'Joggers' },
  { id: 'shorts', label: 'Shorts' },
] as const satisfies readonly Choice[];

export const BOTTOM_COLORS = [
  { id: 'denim', label: 'Denim', hex: '#3f5f8f' },
  { id: 'light_denim', label: 'Light denim', hex: '#7d9cc4' },
  { id: 'black', label: 'Black', hex: '#26252b' },
  { id: 'grey', label: 'Grey', hex: '#7c7f86' },
  { id: 'khaki', label: 'Khaki', hex: '#c2a878' },
  { id: 'olive', label: 'Olive', hex: '#5f6236' },
  { id: 'navy', label: 'Navy', hex: '#222c48' },
  { id: 'brown', label: 'Brown', hex: '#6b4a32' },
  { id: 'red', label: 'Red', hex: '#b5303a' },
] as const satisfies readonly Swatch[];

export const HEADWEAR = [
  { id: 'none', label: 'None' },
  { id: 'cap', label: 'Cap' },
  { id: 'cap_back', label: 'Backwards cap' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'headband', label: 'Sweatband' },
  { id: 'bucket', label: 'Bucket hat' },
  { id: 'bandana', label: 'Bandana' },
] as const satisfies readonly Choice[];

export const ACCESSORIES = [
  { id: 'none', label: 'None' },
  { id: 'chain', label: 'Gold chain' },
  { id: 'earring', label: 'Earring' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'wristbands', label: 'Wristbands' },
  { id: 'watch', label: 'Watch' },
  { id: 'toothpick', label: 'Toothpick' },
] as const satisfies readonly Choice[];

export type SkinTone = (typeof SKIN_TONES)[number]['id'];
export type FaceShape = (typeof FACE_SHAPES)[number]['id'];
export type Build = (typeof BUILDS)[number]['id'];
export type HairStyle = (typeof HAIR_STYLES)[number]['id'];
export type HairColor = (typeof HAIR_COLORS)[number]['id'];
export type FacialHair = (typeof FACIAL_HAIR)[number]['id'];
export type Brows = (typeof BROWS)[number]['id'];
export type Eyes = (typeof EYES)[number]['id'];
export type Nose = (typeof NOSES)[number]['id'];
export type Glasses = (typeof GLASSES)[number]['id'];
export type Top = (typeof TOPS)[number]['id'];
export type ClothingColor = (typeof CLOTHING_COLORS)[number]['id'];
export type Bottom = (typeof BOTTOMS)[number]['id'];
export type BottomColor = (typeof BOTTOM_COLORS)[number]['id'];
export type Headwear = (typeof HEADWEAR)[number]['id'];
export type Accessory = (typeof ACCESSORIES)[number]['id'];

/** Stored on participants as JSON. `v` is the schema version. */
export interface AvatarTraits {
  v: 1;
  skin: SkinTone;
  face: FaceShape;
  build: Build;
  hair: HairStyle;
  hairColor: HairColor;
  facialHair: FacialHair;
  brows: Brows;
  eyes: Eyes;
  nose: Nose;
  glasses: Glasses;
  top: Top;
  topColor: ClothingColor;
  /** Trim, stripes, inner tee, hat. */
  accentColor: ClothingColor;
  /** Jersey number, 0-99. */
  number: number;
  bottom: Bottom;
  bottomColor: BottomColor;
  shoeColor: ClothingColor;
  headwear: Headwear;
  accessory: Accessory;
}

/** Every enumerated trait key with its option list. `number` is the only non-enum field. */
export const TRAIT_OPTIONS = {
  skin: SKIN_TONES,
  face: FACE_SHAPES,
  build: BUILDS,
  hair: HAIR_STYLES,
  hairColor: HAIR_COLORS,
  facialHair: FACIAL_HAIR,
  brows: BROWS,
  eyes: EYES,
  nose: NOSES,
  glasses: GLASSES,
  top: TOPS,
  topColor: CLOTHING_COLORS,
  accentColor: CLOTHING_COLORS,
  bottom: BOTTOMS,
  bottomColor: BOTTOM_COLORS,
  shoeColor: CLOTHING_COLORS,
  headwear: HEADWEAR,
  accessory: ACCESSORIES,
} as const;

export type EnumTraitKey = keyof typeof TRAIT_OPTIONS;
export const ENUM_TRAIT_KEYS = Object.keys(TRAIT_OPTIONS) as EnumTraitKey[];

export const DEFAULT_TRAITS: AvatarTraits = {
  v: 1,
  skin: 'light_medium',
  face: 'oval',
  build: 'regular',
  hair: 'crew',
  hairColor: 'dark_brown',
  facialHair: 'none',
  brows: 'natural',
  eyes: 'round',
  nose: 'round',
  glasses: 'none',
  top: 'tee',
  topColor: 'blue',
  accentColor: 'white',
  number: 23,
  bottom: 'jeans',
  bottomColor: 'denim',
  shoeColor: 'white',
  headwear: 'none',
  accessory: 'none',
};

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

const index = <T extends { id: string }>(list: readonly T[]) => new Map(list.map(o => [o.id, o]));
const SKIN_BY_ID = index(SKIN_TONES);
const HAIR_COLOR_BY_ID = index(HAIR_COLORS);
const CLOTHING_BY_ID = index(CLOTHING_COLORS);
const BOTTOM_COLOR_BY_ID = index(BOTTOM_COLORS);

export const skinHex = (id: SkinTone) => SKIN_BY_ID.get(id)?.hex ?? SKIN_TONES[4].hex;
export const hairHex = (id: HairColor) => HAIR_COLOR_BY_ID.get(id)?.hex ?? HAIR_COLORS[1].hex;
export const clothingHex = (id: ClothingColor) => CLOTHING_BY_ID.get(id)?.hex ?? CLOTHING_COLORS[0].hex;
export const bottomHex = (id: BottomColor) => BOTTOM_COLOR_BY_ID.get(id)?.hex ?? BOTTOM_COLORS[0].hex;

export function optionLabel(key: EnumTraitKey, id: string): string {
  return (TRAIT_OPTIONS[key] as readonly Choice[]).find(o => o.id === id)?.label ?? id;
}

/** Index of skin tone (0 = lightest). */
export const skinIndex = (id: SkinTone) => SKIN_TONES.findIndex(s => s.id === id);

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function isOption(key: EnumTraitKey, value: unknown): boolean {
  return typeof value === 'string' && (TRAIT_OPTIONS[key] as readonly Choice[]).some(o => o.id === value);
}

function cleanNumber(value: unknown): number | null {
  const n = typeof value === 'string' && /^\s*\d{1,2}\s*$/.test(value) ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const r = Math.round(n) || 0; // "|| 0" turns -0 into 0
  return r >= 0 && r <= 99 ? r : null;
}

/**
 * Strict normaliser for untrusted input. Accepts an object (or a JSON string of one), keeps
 * only known keys with valid option ids, fills everything else from `base` (default
 * DEFAULT_TRAITS). Returns null when the input is not an object or has no valid trait at all,
 * so a junk value never turns into a "real" avatar.
 */
export function normalizeTraits(raw: unknown, base: AvatarTraits = DEFAULT_TRAITS): AvatarTraits | null {
  let value = raw;
  if (typeof value === 'string') {
    if (value.length > 4000) return null;
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const src = value as Record<string, unknown>;
  const out: AvatarTraits = { ...base, v: 1 };
  let valid = 0;
  for (const key of ENUM_TRAIT_KEYS) {
    if (!hasOwn(src, key)) continue;
    const v = typeof src[key] === 'string' ? (src[key] as string).trim().toLowerCase() : src[key];
    if (isOption(key, v)) {
      (out as unknown as Record<string, unknown>)[key] = v;
      valid++;
    }
  }
  if (hasOwn(src, 'number')) {
    const n = cleanNumber(src.number);
    if (n !== null) out.number = n;
  }
  // A shirt number alone is not an avatar: it needs at least one real trait, or the caller
  // falls back to initials instead of drawing a full default person.
  return valid > 0 ? out : null;
}

/** Display helper: traits from a DB column (object, JSON string or null), or null. */
export function parseTraits(raw: unknown): AvatarTraits | null {
  if (raw == null) return null;
  return normalizeTraits(raw);
}

/** True when every field is present and valid (what an RPC should insist on before saving). */
export function isCompleteTraits(raw: unknown): raw is AvatarTraits {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const src = raw as Record<string, unknown>;
  if (src.v !== 1) return false;
  if (!ENUM_TRAIT_KEYS.every(k => isOption(k, src[k]))) return false;
  const n = cleanNumber(src.number);
  return n !== null && n === src.number;
}

// ---------------------------------------------------------------------------
// Random
// ---------------------------------------------------------------------------

/**
 * The body behind a stand-in (someone with no avatar yet): bald, clean-shaven, plain jersey.
 * The rig paints it mannequin grey in the team colour (AvatarRig standIn), so it reads as
 * "generic player", not as a guess at the person.
 */
export const STAND_IN_TRAITS: AvatarTraits = {
  v: 1,
  skin: 'light_medium',
  face: 'oval',
  build: 'regular',
  hair: 'bald',
  hairColor: 'black',
  facialHair: 'none',
  brows: 'straight',
  eyes: 'round',
  nose: 'button',
  glasses: 'none',
  top: 'jersey',
  topColor: 'grey',
  accentColor: 'white',
  number: 0,
  bottom: 'joggers',
  bottomColor: 'black',
  shoeColor: 'white',
  // A team beanie (drawn in the team colour) instead of a bald dome.
  headwear: 'beanie',
  accessory: 'none',
};

/** Small fast deterministic PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type Weighted<T extends string> = readonly (readonly [T, number])[];
function pickWeighted<T extends string>(rand: () => number, items: Weighted<T>): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [id, w] of items) {
    r -= w;
    if (r < 0) return id;
  }
  return items[items.length - 1][0];
}
const pick = <T extends { id: string }>(rand: () => number, list: readonly T[]): T['id'] =>
  list[Math.floor(rand() * list.length)].id;

/**
 * A random but coherent look. Same seed, same avatar. Natural hair colours are far more
 * common than dyed ones, and most people get no glasses / hat / extras, so a room full of
 * random avatars looks like a crowd and not a costume party.
 */
export function randomTraits(seed?: string | number): AvatarTraits {
  const s = seed === undefined ? Math.floor(Math.random() * 2 ** 32) : typeof seed === 'number' ? seed : hashString(seed);
  const rand = mulberry32(s);
  const skin = pick(rand, SKIN_TONES);
  const si = skinIndex(skin);
  const hairColor: HairColor =
    rand() < 0.07
      ? pickWeighted<HairColor>(rand, [['dyed_blue', 1], ['dyed_pink', 1], ['dyed_green', 1], ['dyed_purple', 1], ['platinum', 1]])
      : si >= 7
        ? pickWeighted<HairColor>(rand, [['black', 6], ['dark_brown', 3], ['brown', 1], ['grey', 0.6], ['white', 0.3]])
        : pickWeighted<HairColor>(rand, [
            ['black', 2], ['dark_brown', 4], ['brown', 3], ['light_brown', 2], ['auburn', 1], ['ginger', 0.8],
            ['dirty_blonde', 1.2], ['blonde', 1.2], ['grey', 0.6], ['white', 0.3],
          ]);
  const hair = pick(rand, HAIR_STYLES);
  const top = pick(rand, TOPS);
  const topColor = pick(rand, CLOTHING_COLORS);
  let accentColor = pick(rand, CLOTHING_COLORS);
  if (accentColor === topColor) accentColor = topColor === 'white' ? 'black' : 'white';
  return {
    v: 1,
    skin,
    face: pick(rand, FACE_SHAPES),
    build: pickWeighted<Build>(rand, [['lean', 1], ['regular', 2], ['broad', 1]]),
    hair,
    hairColor,
    facialHair: pickWeighted<FacialHair>(rand, [
      ['none', 9], ['stubble', 3], ['mustache', 1], ['handlebar', 0.5], ['goatee', 1.5], ['soul_patch', 0.5],
      ['chinstrap', 0.7], ['short_beard', 2], ['full_beard', 1.5], ['big_beard', 0.6],
    ]),
    brows: pick(rand, BROWS),
    eyes: pick(rand, EYES),
    nose: pick(rand, NOSES),
    glasses: pickWeighted<Glasses>(rand, [['none', 12], ['round', 1], ['square', 1.2], ['thick', 1], ['aviator', 0.8], ['shades', 1], ['sport', 0.5]]),
    top,
    topColor,
    accentColor,
    number: Math.floor(rand() * 100),
    bottom: pickWeighted<Bottom>(rand, [['jeans', 4], ['chinos', 2], ['joggers', 2], ['shorts', 2]]),
    bottomColor: pick(rand, BOTTOM_COLORS),
    shoeColor: pickWeighted<ClothingColor>(rand, [['white', 5], ['black', 3], [topColor, 1], [accentColor, 1], ['red', 0.5], ['grey', 0.5]]),
    headwear: pickWeighted<Headwear>(rand, [['none', 12], ['cap', 1.5], ['cap_back', 1.5], ['beanie', 1.2], ['headband', 0.8], ['bucket', 0.8], ['bandana', 0.6]]),
    accessory: pickWeighted<Accessory>(rand, [['none', 9], ['chain', 1.5], ['earring', 1], ['headphones', 0.8], ['wristbands', 0.8], ['watch', 1], ['toothpick', 0.5]]),
  };
}

// ---------------------------------------------------------------------------
// Colour helpers (shared by the rig and the initials fallback)
// ---------------------------------------------------------------------------

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** Mix a colour toward black (amount > 0) or white (amount < 0). amount in -1..1. */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex);
  if (amount >= 0) return toHex(r * (1 - amount), g * (1 - amount), b * (1 - amount));
  const a = -amount;
  return toHex(r + (255 - r) * a, g + (255 - g) * a, b + (255 - b) * a);
}

/** Mix two colours; t=0 gives a, t=1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** Relative luminance 0..1. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Strong, distinct colours for teams. */
export const TEAM_PALETTE = ['#e21b3c', '#1368ce', '#d89e00', '#26890c', '#7b3fe4', '#e0570f', '#0f9b9b', '#c2187a'] as const;

/**
 * Colours for one competition's teams: sorted by id, then one palette colour each, so teams
 * never share a colour (up to 8 teams) and every screen that knows the same teams agrees.
 * Pure.
 */
export function teamColorMap(teamIds: readonly string[]): Map<string, string> {
  const ids = [...new Set(teamIds)].sort();
  return new Map(ids.map((id, i) => [id, TEAM_PALETTE[i % TEAM_PALETTE.length]]));
}

const registeredTeamColors = new Map<string, string>();
/**
 * Remember a competition's team colours for teamColor(). Call with ALL of its teams whenever
 * a screen loads them (before rendering avatars), so colorKey={team.id} matches everywhere.
 */
export function registerTeamColors(teamIds: readonly string[]) {
  for (const [id, color] of teamColorMap(teamIds)) registeredTeamColors.set(id, color);
}

/** A team's colour: the registered one, or a stable colour hashed from the key. */
export const teamColor = (key: string | null | undefined) =>
  (key && registeredTeamColors.get(key)) || TEAM_PALETTE[hashString(key ?? '') % TEAM_PALETTE.length];

/** Up to two initials for the fallback avatar. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = [...words[0]][0] ?? '';
  const second = words.length > 1 ? [...words[words.length - 1]][0] ?? '' : '';
  return (first + second).toUpperCase() || '?';
}
