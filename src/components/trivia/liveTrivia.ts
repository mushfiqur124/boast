// Shared logic for live (Kahoot-style) trivia: the host screen and the players' phones.
// No question data is imported here so the player page stays small.
import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';

export type SessionRow = Tables<'trivia_sessions'>;
export type PlayerRow = Tables<'trivia_players'>;
export type AnswerRow = Tables<'trivia_answers'>;
export type SessionStatus = 'lobby' | 'question' | 'reveal' | 'finished';

/** The current question as players see it. The answer is never in here. */
export interface LiveQuestion {
  id: string;
  category: string;
  question: string;
  choices: string[];
}

export interface LeaderEntry {
  participant_id: string;
  points: number;
  /** Points from the most recently revealed question. */
  last: number;
  /** Correct answers so far. */
  correct: number;
}

export interface HostState {
  teamIds: [string, string];
  categories: string[];
  queue: string[];
  orders: Record<string, number[]>;
  skipped: string[];
  /** Questions revealed so far; queue.slice(0, revealed) were played. */
  revealed: number;
}

export const DURATION_OPTIONS = [10, 20, 30] as const;
export const MAX_POINTS = 1000;

/** Kahoot scoring: a correct answer is worth 500 to 1000, more the faster it came in. */
export function pointsFor(elapsedMs: number, durationMs: number) {
  const t = Math.min(Math.max(elapsedMs / durationMs, 0), 1);
  return Math.round(MAX_POINTS * (1 - t / 2));
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseQuestion(v: Json | null): LiveQuestion | null {
  if (!isRecord(v)) return null;
  const { id, category, question, choices } = v;
  if (typeof id !== 'string' || typeof question !== 'string' || !Array.isArray(choices)) return null;
  return { id, category: typeof category === 'string' ? category : '', question, choices: choices.map(String) };
}

export function parseLeaderboard(v: Json): LeaderEntry[] {
  if (!Array.isArray(v)) return [];
  return (v as unknown[]).filter(isRecord).map(e => ({
    participant_id: String(e.participant_id),
    points: Number(e.points) || 0,
    last: Number(e.last) || 0,
    correct: Number(e.correct) || 0,
  }));
}

export function parseHostState(v: Json): HostState | null {
  if (!isRecord(v)) return null;
  const { teamIds, categories, queue, orders, skipped, revealed } = v;
  if (!Array.isArray(teamIds) || teamIds.length !== 2 || !Array.isArray(queue)) return null;
  return {
    teamIds: [String(teamIds[0]), String(teamIds[1])],
    categories: Array.isArray(categories) ? categories.map(String) : [],
    queue: queue.map(String),
    orders: isRecord(orders) ? (orders as Record<string, number[]>) : {},
    skipped: Array.isArray(skipped) ? skipped.map(String) : [],
    revealed: typeof revealed === 'number' ? revealed : 0,
  };
}

/** Add one revealed question's answers to the running leaderboard. Every joined player gets an entry. */
export function applyAnswers(
  prev: LeaderEntry[],
  answers: Pick<AnswerRow, 'participant_id' | 'choice' | 'elapsed_ms'>[],
  correct: number,
  durationMs: number,
  playerIds: string[],
): LeaderEntry[] {
  const byId = new Map(prev.map(e => [e.participant_id, { ...e, last: 0 }]));
  for (const id of playerIds) if (!byId.has(id)) byId.set(id, { participant_id: id, points: 0, last: 0, correct: 0 });
  for (const a of answers) {
    const entry = byId.get(a.participant_id) ?? { participant_id: a.participant_id, points: 0, last: 0, correct: 0 };
    if (a.choice === correct) {
      const pts = pointsFor(a.elapsed_ms, durationMs);
      entry.points += pts;
      entry.last = pts;
      entry.correct += 1;
    }
    byId.set(a.participant_id, entry);
  }
  return sortLeaderboard([...byId.values()]);
}

export const sortLeaderboard = (entries: LeaderEntry[]) =>
  [...entries].sort((a, b) => b.points - a.points || b.correct - a.correct || a.participant_id.localeCompare(b.participant_id));

/**
 * Team score: the average points of the team's players who joined, so a team with
 * more phones in the game (or someone who never joined) is not favoured or punished.
 */
export function teamTotals(board: LeaderEntry[], teamOf: (participantId: string) => string | undefined) {
  const sums: Record<string, { points: number; n: number }> = {};
  for (const e of board) {
    const team = teamOf(e.participant_id);
    if (!team) continue;
    sums[team] = sums[team] ?? { points: 0, n: 0 };
    sums[team].points += e.points;
    sums[team].n += 1;
  }
  return Object.fromEntries(Object.entries(sums).map(([team, { points, n }]) => [team, Math.round(points / n)]));
}

/** 1-based rank where equal points share a rank; 0 if not on the board. */
export function rankOf(board: LeaderEntry[], participantId: string | null) {
  const me = board.find(e => e.participant_id === participantId);
  return me ? 1 + board.filter(e => e.points > me.points).length : 0;
}

/** A stable random id for this browser, so a player keeps their seat across reloads. */
export function deviceId() {
  const key = 'boast:device';
  try {
    // ?device=name gives a tab its own identity, so one laptop can test several players.
    const override = new URLSearchParams(window.location.search).get('device');
    if (override) sessionStorage.setItem(key, override);
    const tab = sessionStorage.getItem(key);
    if (tab) return tab;
    let id = localStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'ephemeral-' + Math.random().toString(36).slice(2);
  }
}

/** Offset to add to Date.now() to get the database clock, measured once per page. */
export async function measureClockOffset(): Promise<number> {
  const t0 = Date.now();
  const { data, error } = await supabase.rpc('trivia_now');
  const t1 = Date.now();
  if (error || !data) return 0;
  return new Date(data).getTime() - (t0 + t1) / 2;
}

/** Milliseconds left on the live question, by the database clock. */
export function msLeft(session: Pick<SessionRow, 'question_started_at' | 'duration_ms'>, clockOffset: number) {
  if (!session.question_started_at) return session.duration_ms;
  const started = new Date(session.question_started_at).getTime();
  return Math.max(0, started + session.duration_ms - (Date.now() + clockOffset));
}

export const playUrl = (code: string) => `${window.location.origin}/play/${code}`;

export { liveHostKey } from './storageKeys';

export const ANSWER_STYLES = [
  { bg: 'bg-[#e21b3c]', ring: 'ring-[#e21b3c]', shape: 'triangle' },
  { bg: 'bg-[#1368ce]', ring: 'ring-[#1368ce]', shape: 'diamond' },
  { bg: 'bg-[#d89e00]', ring: 'ring-[#d89e00]', shape: 'circle' },
  { bg: 'bg-[#26890c]', ring: 'ring-[#26890c]', shape: 'square' },
] as const;
