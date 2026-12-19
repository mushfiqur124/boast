// Gemini (Interactions API) helpers shared by /api/roast, /api/chat and /api/take.
// Never log or return the API key.
import { GoogleGenAI } from '@google/genai';
import { HttpError } from './data.js';

/** Model id: env GEMINI_MODEL, else the default. Read lazily so env loaded after import still applies. */
/** API key with pasted whitespace, quotes and invisible characters removed. */
const apiKey = () => (process.env.GEMINI_API_KEY ?? '').replace(/[\s'"`\u200B-\u200D\uFEFF]/g, '');

export const geminiModel = () => process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

/** One turn of conversation history, mapped onto Interactions API steps. */
export interface Turn {
  role: 'user' | 'model';
  text: string;
}

export interface GenerateOptions {
  system: string;
  /** A single user prompt, or full conversation history (oldest first, last turn is the user's). */
  input: string | Turn[];
  thinkingLevel?: ThinkingLevel;
  maxOutputTokens?: number;
  /** Wall-clock budget for the whole call, in ms. */
  timeoutMs?: number;
  /** Images sent alongside the (last) user turn, as base64 without a data: prefix. */
  images?: ImageInput[];
  /** Models to try in order, instead of the configured chain (e.g. fast vision models first). */
  models?: string[];
}

export interface ImageInput {
  data: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!apiKey()) {
    throw new HttpError(500, 'GEMINI_API_KEY is not set on the server. Add it in Vercel → Settings → Environment Variables, then redeploy.');
  }
  client ??= new GoogleGenAI({ apiKey: apiKey() });
  return client;
}

// ---------------------------------------------------------------------------
// Text hygiene
// ---------------------------------------------------------------------------

// Emoji / pictographs, variation selector 16, ZWJ, skin-tone modifiers, regional-indicator
// (flag) letters and the keycap combiner.
const EMOJI_RE = /\p{Extended_Pictographic}|\uFE0F|\u200D|\u20E3|[\u{1F3FB}-\u{1F3FF}]|[\u{1F1E6}-\u{1F1FF}]/gu;

/** Remove emoji from model text and tidy the whitespace they leave behind. */
export function stripEmoji(text: string): string {
  const stripped = text.replace(EMOJI_RE, '');
  if (stripped === text) return text;
  return stripped
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/^[ \t]+/gm, '')
    .trim();
}

/** stripEmoji applied to every string inside a JSON value. */
export function stripEmojiDeep<T>(value: T): T {
  if (typeof value === 'string') return stripEmoji(value) as T;
  if (Array.isArray(value)) return value.map(stripEmojiDeep) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripEmojiDeep(v)])) as T;
  }
  return value;
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

/** Conversation history -> Interactions API input steps. */
export function toSteps(turns: Turn[]) {
  return turns.map(t => ({
    type: t.role === 'user' ? ('user_input' as const) : ('model_output' as const),
    content: [{ type: 'text' as const, text: t.text }],
  }));
}

type StepContent = { type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string };

/** The request input: plain text when there are no images, otherwise steps with the images on the last user turn. */
export function buildInput(input: string | Turn[], images?: ImageInput[]) {
  if (!images?.length) return typeof input === 'string' ? input : toSteps(input);
  const turns: Turn[] = typeof input === 'string' ? [{ role: 'user', text: input }] : input;
  const lastUser = turns.map(t => t.role).lastIndexOf('user');
  return turns.map((t, i) => {
    const content: StepContent[] = [{ type: 'text', text: t.text }];
    if (i === lastUser) content.unshift(...images.map(img => ({ type: 'image' as const, data: img.data, mime_type: img.mimeType })));
    return { type: t.role === 'user' ? ('user_input' as const) : ('model_output' as const), content };
  });
}

function mapError(error: unknown): never {
  if (error instanceof HttpError) throw error;
  const status = typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : undefined;
  const message = error instanceof Error ? error.message : String(error);
  if (status === 401 || status === 403 || (status === 400 && /api[ _-]?key/i.test(message))) {
    throw new HttpError(500, 'GEMINI_API_KEY is invalid. Check the key in Vercel → Settings → Environment Variables, then redeploy.');
  }
  if (/invalid header value/i.test(describeError(error))) {
    throw new HttpError(500, 'GEMINI_API_KEY contains characters that are not allowed. Re-copy the key from Google AI Studio and paste it again in Vercel, then redeploy.');
  }
  if (status === 429) throw new HttpError(429, 'The AI is getting a lot of questions right now (rate limited). Try again in a minute.');
  if (status === 404) throw new HttpError(502, `Gemini model "${geminiModel()}" was not found. Set GEMINI_MODEL to a model your key can use.`);
  if (error instanceof Error && /timed? ?out|abort|ContinuationInterrupted/i.test(`${error.name} ${message}`)) {
    throw new HttpError(504, 'The AI took too long to answer. Try again.');
  }
  console.error('gemini request failed', status ?? '', describeError(error));
  throw new HttpError(502, `Gemini API error${status ? ` (${status})` : ''}. Try again.`);
}

/** Models to try in order: the configured one, then fallbacks for when it is overloaded or unavailable. */
export const modelChain = () => {
  const fallbacks = (process.env.GEMINI_FALLBACK_MODELS ?? 'gemini-3.8-flash,gemini-3.5-flash-lite')
    .split(',').map(m => m.trim()).filter(Boolean);
  return [...new Set([geminiModel(), ...fallbacks])];
};

const statusOf = (error: unknown) =>
  typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : undefined;

async function run(options: GenerateOptions, responseFormat?: { schema: Record<string, unknown> }) {
  const ai = getClient();
  const deadline = Date.now() + (options.timeoutMs ?? 50_000);
  const models = options.models?.length ? [...new Set(options.models)] : modelChain();
  let interaction;
  let usedModel = models[0];
  for (let i = 0; i < models.length; i++) {
    usedModel = models[i];
    const remaining = deadline - Date.now();
    try {
      interaction = await ai.interactions.create(
        {
          model: usedModel,
          input: buildInput(options.input, options.images),
          system_instruction: options.system,
          store: false,
          generation_config: {
            thinking_level: options.thinkingLevel ?? 'low',
            ...(options.maxOutputTokens ? { max_output_tokens: options.maxOutputTokens } : {}),
          },
          ...(responseFormat
            ? { response_format: { type: 'text' as const, mime_type: 'application/json', schema: responseFormat.schema } }
            : {}),
        },
        // Fail fast (no SDK retries) on all but the last model so fallbacks get time.
        i < models.length - 1
          ? { timeout_ms: Math.max(8_000, Math.floor(remaining * 0.45)), retries: { strategy: 'none' as const } }
          : { timeout_ms: Math.max(5_000, remaining) },
      );
      break;
    } catch (error) {
      const status = statusOf(error);
      const retryable = status === undefined ? /timed? ?out|abort/i.test(String((error as Error)?.message ?? error)) : [404, 429, 500, 503, 504].includes(status);
      const timeLeft = deadline - Date.now();
      if (retryable && i < models.length - 1 && timeLeft > 8_000) {
        console.warn('gemini model unavailable, falling back', usedModel, status ?? '', '->', models[i + 1]);
        continue;
      }
      mapError(error);
    }
  }
  if (!interaction) throw new HttpError(502, 'The AI is unavailable right now. Try again.');

  if (interaction.status === 'incomplete') throw new HttpError(502, 'The AI ran out of room and got cut off. Try again.');
  if (interaction.status !== 'completed') {
    const detail = interaction.errors?.map(e => e.code).filter(Boolean).join(', ');
    console.error('gemini interaction not completed', interaction.status, detail ?? '');
    throw new HttpError(502, `The AI could not finish (${interaction.status}). Try again.`);
  }

  const text = interaction.output_text ?? textFromSteps(interaction.steps);
  if (!text?.trim()) throw new HttpError(502, 'The AI returned an empty answer. Try again.');
  return { text, model: interaction.model ?? usedModel };
}

function textFromSteps(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const last = [...steps].reverse().find(s => s?.type === 'model_output');
  return (last?.content ?? []).map((c: { type?: string; text?: string }) => (c?.type === 'text' ? c.text ?? '' : '')).join('');
}

/** Plain-text generation; emoji stripped. */
export async function generateText(options: GenerateOptions): Promise<{ text: string; model: string }> {
  const { text, model } = await run(options);
  return { text: stripEmoji(text), model };
}

/** Structured JSON generation against a JSON Schema; every string emoji-stripped. Validate the result yourself. */
export async function generateJson(options: GenerateOptions & { schema: Record<string, unknown> }): Promise<{ data: unknown; model: string }> {
  const { text, model } = await run(options, { schema: options.schema });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new HttpError(502, 'The AI returned malformed output. Try again.');
  }
  return { data: stripEmojiDeep(data), model };
}

/** Error chain summary for logs, with the API key redacted. */
function describeError(error: unknown): string {
  const key = apiKey();
  const parts: string[] = [];
  let e: unknown = error;
  for (let i = 0; e && i < 4; i++) {
    const err = e as { name?: string; message?: string; code?: string; errno?: unknown; syscall?: string; cause?: unknown };
    parts.push([err.name, err.code, err.syscall, err.message?.slice(0, 200)].filter(Boolean).join(' '));
    e = err.cause;
  }
  let out = parts.join(' <- ');
  if (key) out = out.split(key).join('[redacted]');
  return out;
}
