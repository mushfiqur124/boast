// POST /api/avatar-traits  body: { image: string (base64 or data: URL), mimeType?: string }
// Reads a selfie with Gemini vision and returns cartoon avatar traits: { traits: AvatarTraits }.
// The image is only forwarded to the model for this one request: it is never stored or logged,
// and the model call runs with store: false.
import { HttpError, errorResponse, json, readJsonBody } from './_lib/data.js';
import { generateJson, modelChain, type ImageInput } from './_lib/gemini.js';

const AVATAR_MODELS = () =>
  (process.env.GEMINI_AVATAR_MODELS ?? 'gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map(m => m.trim()).filter(Boolean);
import {
  ENUM_TRAIT_KEYS, TRAIT_OPTIONS, normalizeTraits, randomTraits, type AvatarTraits, type Choice, type EnumTraitKey,
} from '../src/components/avatar/traits.js';

export const config = { maxDuration: 60 };

/** Decoded size cap. The client sends ~512px JPEGs (~40-120 KB); this leaves room for a raw upload. */
export const MAX_IMAGE_BYTES = 1_500_000;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/** Sniff the real type from the first bytes; the declared type is not trusted. */
export function sniffImageType(bytes: Uint8Array): ImageInput['mimeType'] | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return 'image/png';
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/** Validate the request body's image. Throws 400/413/415 with a readable reason. */
export function parseImagePayload(body: { image?: unknown }): ImageInput {
  if (typeof body.image !== 'string' || !body.image) throw new HttpError(400, 'image is required (base64 JPEG, PNG or WebP)');
  let data = body.image.trim();
  const dataUrl = /^data:([\w/+.-]+);base64,/i.exec(data);
  if (dataUrl) data = data.slice(dataUrl[0].length);
  data = data.replace(/\s+/g, '');
  // base64 inflates by 4/3; reject before decoding anything huge.
  if (data.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 4) throw new HttpError(413, 'That photo is too big. Max 1.5 MB.');
  if (data.length < 100 || data.length % 4 !== 0 || !BASE64_RE.test(data)) throw new HttpError(400, 'image must be base64-encoded');
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'That photo is too big. Max 1.5 MB.');
  const mimeType = sniffImageType(bytes);
  if (!mimeType) throw new HttpError(415, 'Send a JPEG, PNG or WebP photo');
  return { data, mimeType };
}

/** JSON schema for the model: every trait constrained to its option ids, plus face_found. */
export function traitsSchema(): Record<string, unknown> {
  const properties: Record<string, unknown> = {
    face_found: { type: 'boolean', description: 'True only if a real human face is clearly visible.' },
  };
  for (const key of ENUM_TRAIT_KEYS) {
    properties[key] = { type: 'string', enum: (TRAIT_OPTIONS[key] as readonly Choice[]).map(o => o.id) };
  }
  return { type: 'object', properties, required: ['face_found', ...ENUM_TRAIT_KEYS] };
}

const optionList = (key: EnumTraitKey) => (TRAIT_OPTIONS[key] as readonly Choice[]).map(o => `${o.id} (${o.label})`).join(', ');

export function buildSystem(): string {
  return `You turn a selfie into settings for a bold cartoon avatar. Look only at what is visible in the photo and pick, for every field, the closest option id from the allowed list.

Fields and options:
- skin: ${optionList('skin')}. Ordered from lightest to darkest. Match the visible skin colour, allowing for the photo's lighting and white balance.
- face: ${optionList('face')}
- build: ${optionList('build')}. Use regular unless the shoulders clearly show otherwise.
- hair: ${optionList('hair')}. Pick bald only if the head is clearly shaved or bald. If a hat hides the hair, guess from what shows at the sides.
- hairColor: ${optionList('hairColor')}
- facialHair: ${optionList('facialHair')}
- brows: ${optionList('brows')}
- eyes: ${optionList('eyes')}
- nose: ${optionList('nose')}
- glasses: ${optionList('glasses')}
- top: ${optionList('top')}. The visible clothing; tee if unsure.
- topColor, accentColor, shoeColor: ${optionList('topColor')}. topColor is the main colour of the top; accentColor a secondary colour (trim, print, under-layer) or one that goes with it.
- bottom: ${optionList('bottom')}; bottomColor: ${optionList('bottomColor')}. Usually not visible in a selfie: pick a plain casual default.
- headwear: ${optionList('headwear')}
- accessory: ${optionList('accessory')}. none unless clearly visible.

Rules:
- Describe appearance only. Do not guess or mention identity, name, ethnicity, nationality, religion, age, gender, health or attractiveness, and do not add any field that is not in the schema.
- If there is no clear real human face (a drawing, an object, a screen, several faces where none is central, a blank image), set face_found to false and fill the other fields with plain defaults.
- If several people are in the photo, describe the largest, most central face.
- Answer with JSON only.`;
}

/** Model output -> validated traits. Unknown values fall back to a random look; number is always random. */
export function traitsFromModel(data: unknown, seed?: string | number): AvatarTraits {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(502, 'The AI returned something unreadable. Try again.');
  const record = data as Record<string, unknown>;
  if (record.face_found === false) throw new HttpError(422, "Couldn't find a face in that photo. Try again with your face filling the frame and decent light.");
  const fallback = randomTraits(seed);
  const { face_found: _ignored, number: _number, ...rest } = record;
  const traits = normalizeTraits(rest, fallback);
  if (!traits) throw new HttpError(502, 'The AI returned something unreadable. Try again.');
  return { ...traits, number: fallback.number };
}

export async function handleAvatarTraits(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed — use POST' }, 405);
  try {
    const declared = Number(request.headers.get('content-length') ?? 0);
    if (declared > MAX_IMAGE_BYTES * 1.5) throw new HttpError(413, 'That photo is too big. Max 1.5 MB.');
    const body = await readJsonBody<{ image?: unknown }>(request, '{ image: base64 string }');
    const image = parseImagePayload(body);
    const { data } = await generateJson({
      system: buildSystem(),
      input: 'Pick the avatar settings for the person in this selfie.',
      images: [image],
      schema: traitsSchema(),
      // Reading a face into a few enum picks is easy: fast vision models first, minimal thinking.
      models: [...AVATAR_MODELS(), ...modelChain()],
      thinkingLevel: 'minimal',
      maxOutputTokens: 600,
      timeoutMs: 50_000,
    });
    return json({ traits: traitsFromModel(data) });
  } catch (error) {
    return errorResponse(error, 'avatar');
  }
}

export default {
  fetch: handleAvatarTraits,
};
