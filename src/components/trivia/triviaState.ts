// Pure game logic and storage for the hosted trivia game. No React here.
import { allQuestions, type TriviaCategory, type TriviaQuestion } from '@/data/trivia';
import { triviaGameKey, triviaSeenKey, triviaUsedKey } from './storageKeys';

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
  markSeen(ids);
}

/** Questions this device has played in any competition, oldest first. */
export function loadSeen(): string[] {
  try {
    const raw = localStorage.getItem(triviaSeenKey);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return isStringArray(parsed) ? parsed.filter(id => QUESTION_BY_ID.has(id)) : [];
  } catch {
    return [];
  }
}

function markSeen(ids: string[]) {
  try {
    const now = new Set(ids);
    // Re-played questions move to the end, so the list stays ordered by when each was last seen.
    const seen = [...loadSeen().filter(id => !now.has(id)), ...ids];
    localStorage.setItem(triviaSeenKey, JSON.stringify(seen));
  } catch {
    // Not critical.
  }
}

export const poolFor = (categories: TriviaCategory[]) =>
  categories.length ? allQuestions.filter(q => categories.includes(q.category)) : allQuestions;

/** Share of the game each category should get, in any units (percentages, usually). */
export type CategoryMix = Partial<Record<TriviaCategory, number>>;

/** Categories the mix gives a share to. */
export const mixCategories = (mix: CategoryMix) =>
  (Object.keys(mix) as TriviaCategory[]).filter(c => (mix[c] ?? 0) > 0);

/**
 * How many questions each category gets: shares scaled to `count` (largest remainder),
 * capped at what each category has, with any shortfall handed to the others in proportion.
 */
export function allocateMix(count: number, mix: CategoryMix, available: Partial<Record<TriviaCategory, number>>) {
  const out: Partial<Record<TriviaCategory, number>> = {};
  let open = mixCategories(mix).filter(c => (available[c] ?? 0) > 0);
  let left = Math.min(count, open.reduce((n, c) => n + (available[c] ?? 0), 0));
  while (left > 0 && open.length) {
    const total = open.reduce((n, c) => n + (mix[c] ?? 0), 0);
    const exact = open.map(c => ({ c, x: (left * (mix[c] ?? 0)) / total }));
    const give = new Map(exact.map(e => [e.c, Math.floor(e.x)]));
    let rest = left - [...give.values()].reduce((a, b) => a + b, 0);
    [...exact].sort((a, b) => (b.x % 1) - (a.x % 1)).forEach(e => {
      if (rest > 0) { give.set(e.c, give.get(e.c)! + 1); rest--; }
    });
    let handed = 0;
    for (const c of open) {
      const room = (available[c] ?? 0) - (out[c] ?? 0);
      const n = Math.min(give.get(c)!, room);
      out[c] = (out[c] ?? 0) + n;
      handed += n;
    }
    left -= handed;
    open = open.filter(c => (out[c] ?? 0) < (available[c] ?? 0));
    if (handed === 0) break;
  }
  return out;
}

/**
 * Random questions, in order of preference:
 *   1. never played on this device,
 *   2. not yet played in this competition (least recently played elsewhere first),
 *   3. already played in this competition (least recently played first).
 * Recency is a soft preference: the oldest questions are likeliest but not guaranteed, so repeats still vary.
 * With a mix, each category gets its share of the game; otherwise categories come up in proportion to the pool.
 * The picked set is then ordered so the same category rarely comes up twice in a row.
 */
export function sampleQuestions(
  pool: TriviaQuestion[],
  count: number,
  used: Set<string>,
  exclude: Set<string> = new Set(),
  seen: string[] = loadSeen(),
  mix?: CategoryMix,
) {
  const lastSeen = new Map(seen.map((id, i) => [id, i]));
  const ranked = (qs: TriviaQuestion[]) => {
    const available = qs.filter(q => !exclude.has(q.id));
    return [
      ...shuffle(available.filter(q => !used.has(q.id) && !lastSeen.has(q.id))),
      ...oldestFirst(available.filter(q => !used.has(q.id) && lastSeen.has(q.id)), lastSeen),
      ...oldestFirst(available.filter(q => used.has(q.id)), lastSeen),
    ];
  };
  if (mix && mixCategories(mix).length) {
    const byCategory = new Map<TriviaCategory, TriviaQuestion[]>();
    mixCategories(mix).forEach(c => byCategory.set(c, ranked(pool.filter(q => q.category === c))));
    const counts = allocateMix(count, mix, Object.fromEntries([...byCategory].map(([c, qs]) => [c, qs.length])));
    const picked = [...byCategory].flatMap(([c, qs]) => qs.slice(0, counts[c] ?? 0));
    return spreadCategories(picked).map(q => q.id);
  }
  return spreadCategories(ranked(pool).slice(0, count)).map(q => q.id);
}

/** Least recently seen first, jittered so the same oldest few don't always lead. */
function oldestFirst(qs: TriviaQuestion[], lastSeen: Map<string, number>) {
  const span = Math.max(lastSeen.size, 1);
  const key = new Map(qs.map(q => [q.id, (lastSeen.get(q.id) ?? -1) / span + Math.random() * 0.35]));
  return [...qs].sort((a, b) => key.get(a.id)! - key.get(b.id)!);
}

/** Shuffle, then avoid back-to-back questions from the same category wherever another category is left. */
export function spreadCategories(qs: TriviaQuestion[]): TriviaQuestion[] {
  const left = shuffle(qs);
  const out: TriviaQuestion[] = [];
  while (left.length) {
    const prev = out[out.length - 1]?.category;
    // Draw from the most plentiful remaining categories first, so the rarest aren't all left for the end.
    const counts = new Map<string, number>();
    left.forEach(q => counts.set(q.category, (counts.get(q.category) ?? 0) + 1));
    const options = left.filter(q => q.category !== prev);
    if (!options.length) {
      out.push(left.shift()!);
      continue;
    }
    const most = Math.max(...options.map(q => counts.get(q.category)!));
    const pick = options.find(q => counts.get(q.category)! === most)!;
    left.splice(left.indexOf(pick), 1);
    out.push(pick);
  }
  return out;
}

export const newOrders = (ids: string[]) => Object.fromEntries(ids.map(id => [id, shuffle([0, 1, 2, 3])]));

export function newGame(
  teamIds: [string, string],
  categories: TriviaCategory[],
  count: number,
  used: Set<string>,
  mix?: CategoryMix,
): TriviaGameState {
  // A mix decides the categories: only those with a share are in play (skips draw from them too).
  if (mix && mixCategories(mix).length) categories = mixCategories(mix);
  const queue = sampleQuestions(poolFor(categories), count, used, undefined, undefined, mix);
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

/** A stand-in for a skipped question: same category if one is left, so the game keeps its mix. */
export function replacementFor(skippedId: string, categories: TriviaCategory[], used: Set<string>, exclude: Set<string>) {
  const category = QUESTION_BY_ID.get(skippedId)?.category;
  const same = category ? sampleQuestions(poolFor([category]), 1, used, exclude) : [];
  return same.length ? same : sampleQuestions(poolFor(categories), 1, used, exclude);
}

/** Swap the current question for a fresh one so the count stays the same. */
export function skip(g: TriviaGameState, used: Set<string>): TriviaGameState {
  if (g.finished) return g;
  const current = g.queue[g.index];
  const skipped = [...g.skipped, current];
  const [replacement] = replacementFor(current, g.categories, used, new Set([...g.queue, ...skipped]));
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
