export type TriviaCategory =
  | 'pop-culture'
  | 'music'
  | 'movies-tv'
  | 'sports'
  | 'history'
  | 'geography'
  | 'canada'
  | 'science'
  | 'brands-business'
  | 'food-drink'
  | 'weird-facts';

export interface TriviaQuestion {
  id: string; // unique, stable, kebab-case with batch prefix, e.g. "b2-017"
  category: TriviaCategory;
  question: string;
  choices: [string, string, string, string];
  answer: 0 | 1 | 2 | 3; // index into choices
}
