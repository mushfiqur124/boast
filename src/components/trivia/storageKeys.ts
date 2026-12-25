// Kept free of the question data so callers outside the lazy trivia chunk can use it.
export const triviaGameKey = (activityId: string) => `boast:trivia:game:${activityId}`;
export const triviaUsedKey = (competitionId: string) => `boast:trivia:used:${competitionId}`;
/** Every question this device has played, across all competitions, oldest first. */
export const triviaSeenKey = 'boast:trivia:seen';
/** The live session this device is hosting for an activity, so the host screen can resume it. */
export const liveHostKey = (activityId: string) => `boast:trivia:live:${activityId}`;

/** Whether an unsaved trivia game (read-aloud or live) is stored for this activity. */
export function hasSavedTriviaGame(activityId: string) {
  try {
    return localStorage.getItem(triviaGameKey(activityId)) !== null || localStorage.getItem(liveHostKey(activityId)) !== null;
  } catch {
    return false;
  }
}
