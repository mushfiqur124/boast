// POST /api/take  body: { competitionId: string, force?: boolean }
// Short commentator card for the Standings tab. Cached in public.ai_takes per competition
// and regenerated only when the scoring data changes (or force). Contract: src/lib/ai.ts.
import { z } from 'zod';
import type { Database } from '../src/integrations/supabase/types';
import type { TakeContent, TakeResponse } from '../src/lib/ai';
import { HttpError, createSupabase, errorResponse, gatherRoastInput, json, readJsonBody, scoringHash, type DB, type RoastInput } from './_lib/data.js';
import { generateJson } from './_lib/gemini.js';

export const config = { maxDuration: 60 };

const MAX_LINE_WORDS = 25;

const TAKE_SYSTEM = `You are the play-by-play commentator for a friend group's homemade olympics, writing the live commentary card that sits on top of the standings. Think great broadcast booth: punchy, witty, a little dramatic, never corny.

Write:
- headline: one punchy line about the state of play (under 14 words).
- lines: 2 or 3 short commentator lines, each under ${MAX_LINE_WORDS} words. Cover who is leading and by how much, the momentum, and someone to watch or someone slipping.

Rules:
- Ground everything strictly in the data. Cite real points, places, records and names. Never invent results.
- Roast performance only, never personal traits. No slurs.
- Plain text. No emojis, no hashtags, no markdown.
- Use names exactly as given.`;

const TAKE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headline', 'lines'],
  properties: {
    headline: { type: 'string', description: 'One punchy line about the state of play.' },
    lines: {
      type: 'array',
      minItems: 2,
      maxItems: 3,
      items: { type: 'string', description: `A commentator line, under ${MAX_LINE_WORDS} words.` },
    },
  },
};

const TakeSchema = z.object({ headline: z.string().trim().min(1), lines: z.array(z.string().trim().min(1)).min(1) });

const clampWords = (s: string, max: number) => {
  const words = s.split(/\s+/).filter(Boolean);
  return words.length <= max ? words.join(' ') : `${words.slice(0, max).join(' ').replace(/[,;:]$/, '')}...`;
};

async function latestTake(supabase: DB, competitionId: string) {
  const { data, error } = await supabase
    .from('ai_takes')
    .select('*')
    .eq('competition_id', competitionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new HttpError(500, `Failed to load cached take: ${error.message}`);
  return data;
}

async function generateTake(input: RoastInput): Promise<{ content: TakeContent; model: string }> {
  const { data, model } = await generateJson({
    system: TAKE_SYSTEM,
    input: `Competition data (JSON):\n${JSON.stringify(input.summary)}\n\nWrite the commentary card.`,
    schema: TAKE_SCHEMA,
    thinkingLevel: 'low',
    maxOutputTokens: 2048,
    timeoutMs: 55_000,
  });
  const parsed = TakeSchema.safeParse(data);
  if (!parsed.success) throw new HttpError(502, 'The AI returned an incomplete take. Try again.');
  return {
    content: {
      headline: clampWords(parsed.data.headline, MAX_LINE_WORDS),
      lines: parsed.data.lines.slice(0, 3).map(l => clampWords(l, MAX_LINE_WORDS)),
    },
    model,
  };
}

export async function handleTake(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed — use POST' }, 405);
  try {
    const body = await readJsonBody<{ competitionId?: unknown; force?: unknown }>(request, '{ competitionId, force? }');
    const competitionId = typeof body.competitionId === 'string' ? body.competitionId.trim() : '';
    if (!competitionId) return json({ error: 'competitionId is required' }, 400);
    const force = body.force === true;

    const supabase = createSupabase();
    const input = await gatherRoastInput(supabase, competitionId); // 409 when nothing is scored
    const dataHash = scoringHash(input.scoring);

    const cached = await latestTake(supabase, input.competitionId);
    if (cached && cached.data_hash === dataHash && !force) {
      return json({ content: cached.content as unknown as TakeContent, created_at: cached.created_at, cached: true } satisfies TakeResponse);
    }

    const { content, model } = await generateTake(input);

    // Another request may have generated a take for the same data while we were waiting on the model.
    if (!force) {
      const raced = await latestTake(supabase, input.competitionId);
      if (raced && raced.data_hash === dataHash && raced.id !== cached?.id) {
        return json({ content: raced.content as unknown as TakeContent, created_at: raced.created_at, cached: true } satisfies TakeResponse);
      }
    }

    const { data, error } = await supabase
      .from('ai_takes')
      .insert({
        competition_id: input.competitionId,
        data_hash: dataHash,
        content: content as unknown as Database['public']['Tables']['ai_takes']['Insert']['content'],
        model,
      })
      .select()
      .single();
    if (error || !data) throw new HttpError(500, `Take generated but could not be saved: ${error?.message ?? 'no row returned'}`);
    return json({ content, created_at: data.created_at, cached: false } satisfies TakeResponse);
  } catch (error) {
    return errorResponse(error, 'take');
  }
}

export default {
  fetch: handleTake,
};
