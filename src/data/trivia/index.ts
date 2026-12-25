// The full trivia pool: the group's own Kahoot questions plus the generated batches.
import type { TriviaCategory, TriviaQuestion } from './types';
import { kahootQuestions } from './kahoot';
import { batch1 } from './batch-1';
import { batch2 } from './batch-2';
import { batch3 } from './batch-3';
import { batch4 } from './batch-4';
import { batch5 } from './batch-5';
import { batch6 } from './batch-6';
import { batch7 } from './batch-7';
import { batch8 } from './batch-8';
import { batch9 } from './batch-9';
import { batch10 } from './batch-10';
import { batch11 } from './batch-11';
import { batch12 } from './batch-12';
import { batch13 } from './batch-13';
import { batch14 } from './batch-14';

export type { TriviaCategory, TriviaQuestion } from './types';

const seen = new Set<string>();

/** Every question, deduped by id (first occurrence wins). */
export const allQuestions: TriviaQuestion[] = [
  ...kahootQuestions,
  ...batch1,
  ...batch2,
  ...batch3,
  ...batch4,
  ...batch5,
  ...batch6,
  ...batch7,
  ...batch8,
  ...batch9,
  ...batch10,
  ...batch11,
  ...batch12,
  ...batch13,
  ...batch14,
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
