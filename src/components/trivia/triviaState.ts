// Pure game logic and storage for the hosted trivia game. No React here.
import { allQuestions, type TriviaCategory, type TriviaQuestion } from '@/data/trivia';
import { triviaGameKey, triviaUsedKey } from './storageKeys';

export type Award = 'a' | 'b' | 'both' | 'none';

export interface TriviaGameState {
  v: 1;
  teamIds: [string, string];
  categories: TriviaCategory[]; // empty = every category
  queue: string[]; // question ids; length is the planned question count
  orders: Record<string, number[]>; // display order of each question's choices (indices into choices)
  index: number; // current question
  revealed: boolean;
  awards: Award[]; // awards[i] belongs to queue[i]
  skipped: string[];
  finished: boolean;
}

export const QUESTION_BY_ID = new Map<string, TriviaQuestion>(allQuestions.map(q => [q.id, q]));

const gameKey = triviaGameKey;
const usedKey = triviaUsedKey;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');
const AWARDS: readonly string[] = ['a', 'b', 'both', 'none'];

export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const isPermutation = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === 4 && [0, 1, 2, 3].every(i => v.includes(i));

export function loadGame(activityId: string, teamIds: string[]): TriviaGameState | null {
  try {
    const raw = localStorage.getItem(gameKey(activityId));
    if (!raw) return null;
    const g: unknown = JSON.parse(raw);
    if (!isRecord(g) || g.v !== 1) return null;
    if (!isStringArray(g.teamIds) || g.teamIds.length !== 2) return null;
    // Teams changed since the game started: the tallies no longer mean anything.
    if (!g.teamIds.every(id => teamIds.includes(id))) return null;
    if (!isStringArray(g.queue) || !g.queue.every(id => QUESTION_BY_ID.has(id))) return null;
    if (!Array.isArray(g.awards) || !g.awards.every(a => typeof a === 'string' && AWARDS.includes(a))) return null;
    if (typeof g.index !== 'number' || g.index < 0 || g.index > g.queue.length || g.awards.length !== g.index) return null;
    const orders: Record<string, number[]> = {};
    const rawOrders = isRecord(g.orders) ? g.orders : {};
    for (const id of g.queue) {
      const o = rawOrders[id];
      orders[id] = isPermutation(o) ? o : shuffle([0, 1, 2, 3]);
    }
    return {
      v: 1,
      teamIds: [g.teamIds[0], g.teamIds[1]],
      categories: isStringArray(g.categories) ? (g.categories as TriviaCategory[]) : [],
      queue: g.queue,
      orders,
      index: g.index,
      revealed: g.revealed === true,
      awards: g.awards as Award[],
      skipped: isStringArray(g.skipped) ? g.skipped : [],
      finished: g.finished === true || g.index >= g.queue.length,
    };
  } catch {
    return null;
  }
}

export function storeGame(activityId: string, game: TriviaGameState | null) {
  try {
    if (game) localStorage.setItem(gameKey(activityId), JSON.stringify(game));
    else localStorage.removeItem(gameKey(activityId));
  } catch {
    // Storage blocked or full: the game just won't survive a reload.
  }
}

export function loadUsed(competitionId: string): Set<string> {
  try {
    const raw = localStorage.getItem(usedKey(competitionId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(isStringArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function markUsed(competitionId: string, ids: string[]) {
  try {
    const used = loadUsed(competitionId);
    ids.forEach(id => used.add(id));
    localStorage.setItem(usedKey(competitionId), JSON.stringify([...used]));
  } catch {
    // Not critical: worst case a question repeats in a later game.
  }
}

export const poolFor = (categories: TriviaCategory[]) =>
  categories.length ? allQuestions.filter(q => categories.includes(q.category)) : allQuestions;

/** Random questions, fresh (unused in this competition) first, then previously used ones. */
export function sampleQuestions(pool: TriviaQuestion[], count: number, used: Set<string>, exclude: Set<string> = new Set()) {
  const available = pool.filter(q => !exclude.has(q.id));
  const fresh = shuffle(available.filter(q => !used.has(q.id)));
  const stale = shuffle(available.filter(q => used.has(q.id)));
  return [...fresh, ...stale].slice(0, count).map(q => q.id);
}

export const newOrders = (ids: string[]) => Object.fromEntries(ids.map(id => [id, shuffle([0, 1, 2, 3])]));

export function newGame(teamIds: [string, string], categories: TriviaCategory[], count: number, used: Set<string>): TriviaGameState {
  const queue = sampleQuestions(poolFor(categories), count, used);
  return {
    v: 1,
    teamIds,
    categories,
    queue,
    orders: newOrders(queue),
    index: 0,
    revealed: false,
    awards: [],
    skipped: [],
    finished: queue.length === 0,
  };
}

export const reveal = (g: TriviaGameState): TriviaGameState => (g.finished ? g : { ...g, revealed: true });

export function award(g: TriviaGameState, a: Award): TriviaGameState {
  if (g.finished || !g.revealed) return g;
  const index = g.index + 1;
  return { ...g, awards: [...g.awards, a], index, revealed: false, finished: index >= g.queue.length };
}

/** Swap the current question for a fresh one so the count stays the same. */
export function skip(g: TriviaGameState, used: Set<string>): TriviaGameState {
  if (g.finished) return g;
  const current = g.queue[g.index];
  const skipped = [...g.skipped, current];
  const [replacement] = sampleQuestions(poolFor(g.categories), 1, used, new Set([...g.queue, ...skipped]));
  if (replacement) {
    const queue = [...g.queue];
    queue[g.index] = replacement;
    return { ...g, queue, skipped, revealed: false, orders: { ...g.orders, [replacement]: shuffle([0, 1, 2, 3]) } };
  }
  // Pool exhausted: drop the question and play one fewer.
  const queue = g.queue.filter((_, i) => i !== g.index);
  return { ...g, queue, skipped, revealed: false, finished: g.index >= queue.length };
}

export function undo(g: TriviaGameState): TriviaGameState {
  // Ended early: resume on the question that was showing.
  if (g.finished && g.index < g.queue.length) return { ...g, finished: false };
  if (g.index === 0) return { ...g, finished: false };
  return { ...g, index: g.index - 1, awards: g.awards.slice(0, -1), revealed: true, finished: false };
}

export const endEarly = (g: TriviaGameState): TriviaGameState => ({ ...g, revealed: false, finished: true });

export function tally(g: TriviaGameState) {
  let a = 0;
  let b = 0;
  g.awards.forEach(x => {
    if (x === 'a' || x === 'both') a++;
    if (x === 'b' || x === 'both') b++;
  });
  return { a, b };
}

/** The current question with its choices in this game's shuffled order. */
export function displayQuestion(g: TriviaGameState, index = g.index) {
  const q = QUESTION_BY_ID.get(g.queue[index]);
  if (!q) return null;
  const order = g.orders[q.id] ?? [0, 1, 2, 3];
  return { ...q, choices: order.map(i => q.choices[i]), answer: order.indexOf(q.answer) };
}
