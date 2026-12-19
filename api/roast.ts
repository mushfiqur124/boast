// POST /api/roast  body: { competitionId: string, spice: 'mild' | 'medium' | 'savage' }
// Loads the competition's results from Supabase, asks Gemini for a roast + S–F tier
// list, stores it in public.roasts and returns the inserted row (see src/lib/roast.ts).
import { z } from 'zod';
import type { Database } from '../src/integrations/supabase/types';
import type { RoastContent, RoastRow, Spice } from '../src/lib/roast';
import { HttpError, createSupabase, errorResponse, gatherRoastInput, json, readJsonBody, type RoastInput } from './_lib/data.js';
import { generateJson } from './_lib/gemini.js';

// Re-exported for scripts/roast-preview.ts.
export { HttpError, createSupabase, gatherRoastInput, type RoastInput };

export const config = { maxDuration: 300 };

const SPICES: Spice[] = ['mild', 'medium', 'savage'];
const TIER_VALUES = ['S', 'A', 'B', 'C', 'D', 'F'] as const;

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

export const SYSTEM_PROMPT = `You are the commentator for a friend group's homemade olympics: two teams, a handful of activities, bragging rights on the line. Your job is to roast the teams and every player — savage but affectionate, the way close friends trash-talk each other — and to rank every player into a tier list.

Ground rules:
- Base every claim on the results you are given. Cite actual numbers, finishing places, W–L records and who beat whom. Never invent results, stats or events that are not in the data.
- Roast performance only: scores, losses, choking, skipping events, carrying or being carried. Never joke about appearance, race, ethnicity, religion, sexuality, gender, disability, age, or any other personal or protected trait. No slurs.
- Spice level sets the intensity:
  - mild: playful teasing, the kind you'd say in front of someone's parents.
  - medium: a proper roast with real punchlines.
  - savage: brutal about performance, no mercy on the stats — but still clearly among friends, never cruel about the person.

Tier list:
- Rank ALL players exactly once, ranks 1..N with no gaps or duplicates (1 = best overall).
- Judge across all scored activities: wins, finishing places, scores relative to the field, head-to-head records, and contribution to their team's points. Penalize skipped activities. Activities marked "not played yet" don't count for or against anyone.
- Tiers must follow the ranking: S at the top, F at the bottom, never a higher tier below a lower one. Use the spread — not everyone is S; with enough players, someone lands in D or F.

Output:
- headline: one punchy line about the whole competition.
- teams: exactly one entry per team, with a one-line verdict and a roast.
- players: one entry per player with concrete highlights (what they did well) and lowlights (what they did badly), each citing real results; if a player has nothing good or nothing bad, say so honestly and make it funny.
- Keep each roast to 1–3 sentences. Use names as given.`;

export function buildUserMessage(input: RoastInput, spice: Spice): string {
  return `Spice level: ${spice}

Results data (JSON):
${JSON.stringify(input.summary, null, 2)}

Roast the teams and rank all ${input.playerNames.length} players.`;
}

// Structured output schema; names/teams are enums so the model can only use real ones.
export function buildOutputSchema(input: RoastInput) {
  const str = { type: 'string' };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['headline', 'teams', 'players'],
    properties: {
      headline: str,
      teams: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['team', 'verdict', 'roast'],
          properties: { team: { type: 'string', enum: input.teamNames }, verdict: str, roast: str },
        },
      },
      players: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'team', 'rank', 'tier', 'highlights', 'lowlights', 'roast'],
          properties: {
            name: { type: 'string', enum: [...new Set(input.playerNames)] },
            team: { type: 'string', enum: input.teamNames },
            rank: { type: 'integer' },
            tier: { type: 'string', enum: [...TIER_VALUES] },
            highlights: str,
            lowlights: str,
            roast: str,
          },
        },
      },
    },
  };
}

const RoastContentSchema = z.object({
  headline: z.string(),
  teams: z.array(z.object({ team: z.string(), verdict: z.string(), roast: z.string() })),
  players: z.array(
    z.object({
      name: z.string(),
      team: z.string(),
      rank: z.number().int(),
      tier: z.enum(TIER_VALUES),
      highlights: z.string(),
      lowlights: z.string(),
      roast: z.string(),
    }),
  ),
});

/** Sort by rank, drop duplicate names, renumber 1..N. */
function normalize(content: RoastContent): RoastContent {
  const seen = new Set<string>();
  const players = [...content.players]
    .sort((a, b) => a.rank - b.rank)
    .filter(p => (seen.has(p.name) ? false : (seen.add(p.name), true)))
    .map((p, i) => ({ ...p, rank: i + 1 }));
  return { ...content, players };
}


// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

async function generateRoast(input: RoastInput, spice: Spice) {
  const { data, model } = await generateJson({
    system: SYSTEM_PROMPT + '\n- Plain text inside every field. Never use emojis.',
    input: buildUserMessage(input, spice),
    schema: buildOutputSchema(input),
    thinkingLevel: 'medium',
    maxOutputTokens: 16000,
    timeoutMs: 280_000,
  });
  const result = RoastContentSchema.safeParse(data);
  if (!result.success || result.data.players.length === 0) {
    throw new HttpError(502, 'The AI returned an incomplete roast. Try again.');
  }
  return { content: normalize(result.data as RoastContent), model };
}

export async function handleRoast(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed — use POST' }, 405);

  try {
    const body = await readJsonBody<{ competitionId?: unknown; spice?: unknown }>(request, '{ competitionId, spice }');
    const competitionId = typeof body.competitionId === 'string' ? body.competitionId.trim() : '';
    if (!competitionId) return json({ error: 'competitionId is required' }, 400);
    const spice: Spice = SPICES.includes(body.spice as Spice) ? (body.spice as Spice) : 'medium';

    const supabase = createSupabase();
    const input = await gatherRoastInput(supabase, competitionId);
    const { content, model } = await generateRoast(input, spice);

    const { data, error } = await supabase
      .from('roasts')
      .insert({ competition_id: input.competitionId, content: content as unknown as Database['public']['Tables']['roasts']['Insert']['content'], spice, model })
      .select()
      .single();
    if (error || !data) throw new HttpError(500, `Roast generated but could not be saved: ${error?.message ?? 'no row returned'}`);
    return json(data as unknown as RoastRow);
  } catch (error) {
    return errorResponse(error, 'roast');
  }
}

export default {
  fetch: handleRoast,
};
