// POST /api/dawg-highlights  body: { facts: ReturnType<highlightFacts> }
// KD writes a caption for each computed Dawg of the Year highlight and spots up to three more
// trends in the award results. Only vote counts are sent: never who voted for whom.
// Returns { captions: Record<id, string>, trends: [{ title, body, people }] }.
import { z } from 'zod';
import { HttpError, errorResponse, json, readJsonBody } from './_lib/data.js';
import { generateJson } from './_lib/gemini.js';

export const config = { maxDuration: 60 };

const MAX_CAPTION = 160;

const SYSTEM = `You are KD, the smug, funny host of a friend group's "Dawg of the Year" awards night. The group voted on superlatives (positive awards, negative "roast" awards and predictions). You get the results as vote counts.

Write:
1. captions: one caption per highlight id you are given. Riff on its stat and people. Under ${MAX_CAPTION} characters.
2. trends: up to 3 extra patterns you can actually see in the award results that the highlights don't already cover. Good ones: one person owning a theme (e.g. all the social awards), a person who's all roasts and no glory, someone who swept new awards, a rivalry where two people keep finishing 1-2, a prediction everyone agreed on. Each has a short title (under 6 words), a body under ${MAX_CAPTION} characters, and the names of the people involved.

Rules:
- Ground everything in the data. Cite real awards, names and counts. Never invent results.
- Never say or guess who voted for whom; you only know totals.
- Playful roasting of the awards is fine. Never joke about appearance, body, race, ethnicity, religion, sexuality, gender, disability or age. Nothing sexual. No slurs.
- Plain text, no emojis, no hashtags, no quotes around lines. Use names exactly as given.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['captions', 'trends'],
  properties: {
    captions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'caption'],
        properties: { id: { type: 'string' }, caption: { type: 'string' } },
      },
    },
    trends: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'body', 'people'],
        properties: { title: { type: 'string' }, body: { type: 'string' }, people: { type: 'array', items: { type: 'string' } } },
      },
    },
  },
};

const Out = z.object({
  captions: z.array(z.object({ id: z.string(), caption: z.string().trim().min(1) })),
  trends: z.array(z.object({ title: z.string().trim().min(1), body: z.string().trim().min(1), people: z.array(z.string()) })).max(3),
});

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}...`);

export async function handleDawgHighlights(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed — use POST' }, 405);
  try {
    const body = await readJsonBody<{ facts?: unknown }>(request, '{ facts }');
    const facts = body.facts as { highlights?: Array<{ id: string }>; awards?: Array<{ winners?: string[]; top3?: Array<{ name: string }> }> } | undefined;
    if (!facts || !Array.isArray(facts.awards) || !Array.isArray(facts.highlights)) throw new HttpError(400, 'facts.awards and facts.highlights are required');
    const text = JSON.stringify(facts);
    if (text.length > 60_000) throw new HttpError(413, 'Too many results to send');

    const { data } = await generateJson({
      system: SYSTEM,
      input: `Results (JSON):\n${text}\n\nWrite the captions and trends.`,
      schema: SCHEMA,
      thinkingLevel: 'low',
      maxOutputTokens: 3000,
      timeoutMs: 55_000,
    });
    const parsed = Out.safeParse(data);
    if (!parsed.success) throw new HttpError(502, 'KD returned something incomplete. Try again.');

    const ids = new Set(facts.highlights.map(h => h.id));
    const known = new Set(facts.awards.flatMap(a => [...(a.winners ?? []), ...(a.top3 ?? []).map(t => t.name)]));
    return json({
      captions: Object.fromEntries(parsed.data.captions.filter(c => ids.has(c.id)).map(c => [c.id, clip(c.caption, MAX_CAPTION + 40)])),
      trends: parsed.data.trends
        .map(t => ({ title: clip(t.title, 60), body: clip(t.body, MAX_CAPTION + 40), people: t.people.filter(p => known.has(p)).slice(0, 4) }))
        .slice(0, 3),
    });
  } catch (error) {
    return errorResponse(error, 'highlights');
  }
}

export default {
  fetch: handleDawgHighlights,
};
