// POST /api/recap-caption  body: { facts: CaptionFacts, competitionId?: string }
// KD writes one short, savage caption for a recap scene. Returns { caption: string }.
// The client (src/components/recap/captions.ts) falls back to a canned line on any error.
import { HttpError, createSupabase, errorResponse, gatherRoastInput, json, readJsonBody } from './_lib/data.js';
import { generateText } from './_lib/gemini.js';
import { SCENE_BLURBS, cleanCaption, parseCaptionFacts, type CaptionFacts } from '../src/components/recap/captionFacts.js';

export const config = { maxDuration: 30 };

export const MAX_CAPTION = 140;

export function buildCaptionSystem(): string {
  return `You are KD, the smug, trash-talking resident analyst for a friend group's homemade olympics. The group asked for this. You narrate a cartoon recap of an event that just finished with ONE caption.

Rules:
- Exactly one sentence or two very short ones, under ${MAX_CAPTION} characters total. Plain text. No quotes, no hashtags, no emojis, no "KD:" prefix.
- Smug, cocky, funny. Roast the loser's performance, give the winner a backhanded compliment at most. Mild swearing is fine (damn, hell, crap, shit, ass).
- Riff on the cartoon scene described, but ground everything in the real result facts. Never invent scores, events or people.
- Roast performance only: losing, choking, getting carried, bad margins. Never joke about appearance, body, race, ethnicity, religion, sexuality, gender, disability, age or any personal trait. Nothing sexual. No slurs, no threats.
- Use names exactly as given.`;
}

export function buildCaptionPrompt(facts: CaptionFacts, standings?: unknown): string {
  const lines = [
    `Event: ${facts.activity} (${facts.format}, ${facts.mode === 'team' ? 'team vs team' : 'individual'})`,
    facts.tie ? `Result: a tie between ${facts.winner} and ${facts.loser}.` : `Winner: ${facts.winner}${facts.winnerTeam ? ` (${facts.winnerTeam})` : ''}. Loser: ${facts.loser}${facts.loserTeam ? ` (${facts.loserTeam})` : ''}.`,
    facts.margin ? `Margin: ${facts.margin}` : '',
    facts.details?.length ? `Results:\n- ${facts.details.join('\n- ')}` : '',
    `Cartoon scene: ${SCENE_BLURBS[facts.scene]}.`,
    standings ? `Overall competition so far (JSON, for context only): ${JSON.stringify(standings).slice(0, 3000)}` : '',
    'Write the caption.',
  ];
  return lines.filter(Boolean).join('\n');
}

export async function handleRecapCaption(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed — use POST' }, 405);
  try {
    const body = await readJsonBody<{ facts?: unknown; competitionId?: unknown }>(request, '{ facts, competitionId? }');
    const facts = parseCaptionFacts(body.facts);
    if (typeof facts === 'string') throw new HttpError(400, facts);
    const competitionId = typeof body.competitionId === 'string' ? body.competitionId.trim().slice(0, 64) : '';

    // Standings are a nice-to-have: skip them if they fail or are slow.
    let standings: unknown;
    if (competitionId) {
      try {
        const input = await Promise.race([
          gatherRoastInput(createSupabase(), competitionId, { requireScores: false, requirePlayers: false }),
          new Promise<null>(resolve => setTimeout(() => resolve(null), 4_000)),
        ]);
        standings = input?.summary;
      } catch {
        standings = undefined;
      }
    }

    const { text } = await generateText({
      system: buildCaptionSystem(),
      input: buildCaptionPrompt(facts, standings),
      thinkingLevel: 'low',
      maxOutputTokens: 1024,
      timeoutMs: 22_000,
    });
    const caption = cleanCaption(text, MAX_CAPTION);
    if (!caption) throw new HttpError(502, 'The AI returned an empty caption. Try again.');
    return json({ caption });
  } catch (error) {
    return errorResponse(error, 'recap caption');
  }
}

export default {
  fetch: handleRecapCaption,
};
