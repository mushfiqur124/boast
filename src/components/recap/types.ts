// Recap script: everything a recap scene needs to play, stored as recaps.payload so phones
// can replay it without loading anything else. Built by buildRecapScript() in buildRecap.ts.
import type { AvatarTraits } from '../avatar/traits';
import type { CaptionFacts, SceneId } from './captionFacts';

export type { SceneId, CaptionFacts } from './captionFacts';

export interface RecapActor {
  id: string;
  name: string;
  teamId: string | null;
  teamName: string | null;
  /** Team colour (hex). */
  color: string;
  /** The player's traits, or a stand-in generated from their name. */
  traits: AvatarTraits;
  /** False when `traits` is the stand-in. */
  hasAvatar: boolean;
}

export interface RecapResultLine {
  label: string;
  sub?: string | null;
  /** Display value, e.g. "1st", "3W-1L", "21 pts". */
  value: string;
  /** Competition points earned, when known. */
  points?: number | null;
  tone: 'win' | 'lose' | 'mid';
  color?: string | null;
  /** A "+N more" placeholder for people left off a long list. */
  more?: boolean;
}

export interface RecapScript {
  v: 1;
  scene: SceneId;
  /** Stable 0-999 number for picking scene variants and canned lines. */
  seed: number;
  activityId: string | null;
  activityName: string;
  format: string;
  mode: 'team' | 'individual';
  tie: boolean;
  /** Winning side. [0] is the lead; the rest are teammates shown as the crowd. */
  heroes: RecapActor[];
  /** Losing side. [0] is the lead. */
  victims: RecapActor[];
  /** Everyone in finishing order, for placement scenes (race). Empty otherwise. */
  field: RecapActor[];
  /** "Alex" / "Team Red", and their team line. */
  winnerLabel: string;
  winnerSub: string | null;
  loserLabel: string;
  loserSub: string | null;
  /** Big score line for the result card, e.g. "7 – 4", or null. */
  scoreLine: string | null;
  /** Short margin text, e.g. "won by 3" or "3W-0L". */
  margin: string | null;
  /** Individual results (top few + last), best first. */
  lines: RecapResultLine[];
  /** Team points from this activity, best first. */
  teamLines: RecapResultLine[];
  facts: CaptionFacts;
}
