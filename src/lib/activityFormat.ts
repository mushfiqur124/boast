// How an activity is scored. Stored in activities.format.
//   score     - each player enters a number, higher is better
//   placement - each player gets a finishing place, 1 is best
//   matches   - 1v1 matches between players on different teams; wins count
//   rounds    - several rounds; each player's score is how many rounds they won
//   trivia    - team activity hosted in-app; each team's value is questions answered correctly
export type ActivityFormat = 'score' | 'placement' | 'matches' | 'trivia' | 'rounds';

export const formatLabel = (format?: string | null) =>
  format === 'placement' ? 'Placement'
    : format === 'matches' ? 'Head-to-head'
    : format === 'trivia' ? 'Trivia'
    : format === 'rounds' ? 'Rounds won'
    : 'Score';

export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

// Placement points: with N players placed, 1st earns N points and last earns 1.
// Higher is better, so placements add up into team totals like any other score.
export const placementPoints = (place: number, playersPlaced: number) =>
  Math.max(playersPlaced + 1 - place, 0);
