// Shared contract between the /api/roast serverless function and the Roast UI.

export type Spice = 'mild' | 'medium' | 'savage';

export const TIERS = ['S', 'A', 'B', 'C', 'D', 'F'] as const;
export type Tier = (typeof TIERS)[number];

export interface TeamRoast {
  team: string;
  verdict: string; // one-line summary of how the team did
  roast: string;
}

export interface PlayerRoast {
  name: string;
  team: string;
  rank: number; // 1 = best overall, unique, top to bottom
  tier: Tier;
  highlights: string; // what they did well, citing real results
  lowlights: string; // what they did badly, citing real results
  roast: string;
}

export interface RoastContent {
  headline: string; // one punchy line about the whole competition
  teams: TeamRoast[];
  players: PlayerRoast[]; // sorted by rank ascending
}

export interface RoastRow {
  id: string;
  competition_id: string;
  content: RoastContent;
  spice: Spice;
  model: string | null;
  created_at: string;
}

// POST /api/roast  body: { competitionId: string, spice: Spice }
// 200 -> RoastRow (already inserted into public.roasts)
// 4xx/5xx -> { error: string }
