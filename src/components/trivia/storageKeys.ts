// Kept free of the question data so callers outside the lazy trivia chunk can use it.
export const triviaGameKey = (activityId: string) => `boast:trivia:game:${activityId}`;
export const triviaUsedKey = (competitionId: string) => `boast:trivia:used:${competitionId}`;

/** Whether an unsaved trivia game is stored for this activity. */
export function hasSavedTriviaGame(activityId: string) {
  try {
    return localStorage.getItem(triviaGameKey(activityId)) !== null;
  } catch {
    return false;
  }
}
