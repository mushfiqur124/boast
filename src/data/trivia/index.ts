// The full trivia pool: the group's own Kahoot questions plus the generated batches.
import type { TriviaCategory, TriviaQuestion } from './types';
import { kahootQuestions } from './kahoot';
import { batch1 } from './batch-1';
import { batch2 } from './batch-2';
import { batch3 } from './batch-3';
import { batch4 } from './batch-4';

export type { TriviaCategory, TriviaQuestion } from './types';

const seen = new Set<string>();

/** Every question, deduped by id (first occurrence wins). */
export const allQuestions: TriviaQuestion[] = [
  ...kahootQuestions,
  ...batch1,
  ...batch2,
  ...batch3,
  ...batch4,
].filter(q => {
  if (seen.has(q.id)) return false;
  seen.add(q.id);
  return true;
});

export const CATEGORY_LABEL: Record<TriviaCategory, string> = {
  'pop-culture': 'Pop culture',
  'music': 'Music',
  'movies-tv': 'Movies and TV',
  'sports': 'Sports',
  'history': 'History',
  'geography': 'Geography',
  'canada': 'Canada',
  'science': 'Science and tech',
  'brands-business': 'Brands and business',
  'food-drink': 'Food and drink',
  'weird-facts': 'Weird facts',
};
