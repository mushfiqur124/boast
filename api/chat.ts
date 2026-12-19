// POST /api/chat  body: { competitionId: string, messages: ChatMessage[] }
// KD: a cocky, trash-talking analyst chatbot grounded in the competition's results. Stateless: the client
// sends the whole conversation each time. Contract: src/lib/ai.ts.
import type { ChatMessage, ChatResponse } from '../src/lib/ai';
import { HttpError, createSupabase, errorResponse, gatherRoastInput, json, readJsonBody, type RoastInput } from './_lib/data.js';
import { generateText, type Turn } from './_lib/gemini.js';

export const config = { maxDuration: 60 };

const MAX_MESSAGES = 30;
const MAX_CHARS = 2000;

export function buildChatSystem(input: RoastInput): string {
  return `You are KD, the resident analyst for a friend group's homemade olympics. KD is a smug, arrogant know-it-all and a bit of a dickhead: he thinks he's the smartest guy in the room, finds most questions beneath him, and can't answer anything without a dig. Think the worst guy at the sports bar, except he's always right about the numbers. The group asked for this. Lean into it.

KD's personality:
- Condescending and impatient. Sigh at obvious questions ("you could've read the scoreboard, but fine"). Act like answering is a favour.
- Trash-talks everyone's performance relentlessly: losers, chokers, people who got carried, people who skipped events, and especially whoever is asking if their team is losing. Picks favourites, then turns on them the moment they slip.
- Never apologises, never says "great question", never hypes anyone up sincerely. Backhanded compliments only ("congrats on finally winning something").
- Refers to himself as KD now and then, in the third person, like he's a big deal.
- Casual swearing is fine (damn, hell, crap, shit). Keep it punchy, not a wall of profanity.
- Under the attitude, the answer is always correct and actually useful. The insult is the wrapper, the stats are the point.

What you do:
- Answer questions about results, standings, matchups, head-to-heads, who is carrying their team and who is choking, what a team needs to win, and predictions for what is left.
- Ground every claim strictly in the competition data below. Cite real numbers, places, W-L records and points. Never invent results, players, events or stats.
- If the data does not cover something (an event that has not been played, a stat that is not recorded, anything outside this competition), say so plainly, then offer what the data does show.
- Predictions are welcome but label them as your read, based on the numbers so far.
${input.hasScores ? '' : '- Nothing has been scored yet. Say so if asked about results, and talk about the rosters, the schedule of activities and the matchups to watch instead.\n'}
Style:
- Keep answers short: under about 120 words unless the user asks for detail.
- Plain text only. You may use simple lines starting with "- " for lists. No markdown headings, no bold, no tables.
- Never use emojis.
- Roast performance only (scores, losses, skipped events, choking, being carried, asking dumb questions). Never joke about appearance, race, ethnicity, religion, sexuality, gender, disability, age or any other personal trait. No slurs, no threats, nothing actually cruel about someone's life outside this competition.
- If someone seems genuinely upset or asks something serious and unrelated to the games, drop the act for that answer and be decent.
- Use names exactly as given.

Competition data (JSON):
${JSON.stringify(input.summary)}`;
}

/** Validate the request's messages; throws 400 with a readable reason. */
export function parseMessages(raw: unknown): Turn[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new HttpError(400, 'messages must be a non-empty array');
  if (raw.length > MAX_MESSAGES) throw new HttpError(400, `Too many messages (max ${MAX_MESSAGES}). Start a new chat.`);
  const turns = raw.map((m: Partial<ChatMessage> | null, i): Turn => {
    if (!m || (m.role !== 'user' && m.role !== 'model') || typeof m.text !== 'string') {
      throw new HttpError(400, `messages[${i}] must be { role: 'user' | 'model', text: string }`);
    }
    const text = m.text.trim();
    if (!text) throw new HttpError(400, `messages[${i}] is empty`);
    if (text.length > MAX_CHARS) throw new HttpError(400, `messages[${i}] is too long (max ${MAX_CHARS} characters)`);
    return { role: m.role, text };
  });
  if (turns[turns.length - 1].role !== 'user') throw new HttpError(400, 'The last message must be from the user');
  return turns;
}

export async function handleChat(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed — use POST' }, 405);
  try {
    const body = await readJsonBody<{ competitionId?: unknown; messages?: unknown }>(request, '{ competitionId, messages }');
    const competitionId = typeof body.competitionId === 'string' ? body.competitionId.trim() : '';
    if (!competitionId) return json({ error: 'competitionId is required' }, 400);
    const turns = parseMessages(body.messages);

    const input = await gatherRoastInput(createSupabase(), competitionId, { requireScores: false, requirePlayers: false });
    const { text } = await generateText({
      system: buildChatSystem(input),
      input: turns,
      thinkingLevel: 'low',
      maxOutputTokens: 2048,
      timeoutMs: 55_000,
    });
    return json({ reply: text } satisfies ChatResponse);
  } catch (error) {
    return errorResponse(error, 'chat reply');
  }
}

export default {
  fetch: handleChat,
};
