// Shared persistence for activity results. ScoreEntry and the trivia game both
// save through here so scores, activity winners and team totals stay consistent.
import { supabase } from '@/integrations/supabase/client';

export interface ScoringRules {
  teamWin: number;
  teamLoss: number;
  firstPlace: number;
  secondPlace: number;
  lastPlace: number;
}

export const DEFAULT_SCORING_RULES: ScoringRules = {
  teamWin: 50,
  teamLoss: 0,
  firstPlace: 10,
  secondPlace: 5,
  lastPlace: -5,
};

export interface ScoreInsert {
  activity_id: string;
  team_id: string | null;
  participant_id: string | null;
  value: number | null;
  individual_score: number | null;
  score_type: 'team' | 'individual';
  points_earned: number;
}

/** Competition scoring rules, falling back to the defaults when none are stored yet. */
export async function fetchScoringRules(competitionId: string): Promise<ScoringRules> {
  const { data, error } = await supabase
    .from('scoring_rules')
    .select('*')
    .eq('competition_id', competitionId)
    .single();

  if (error && error.code !== 'PGRST116') throw error; // PGRST116 means no rows found
  if (!data) return DEFAULT_SCORING_RULES;
  return {
    teamWin: data.team_win_points,
    teamLoss: data.team_loss_points,
    firstPlace: data.first_place_bonus,
    secondPlace: data.second_place_bonus,
    lastPlace: data.last_place_penalty,
  };
}

/** Points each team earns when a win/lose team activity ends level. */
export const tiePoints = (rules: ScoringRules) => Math.round((rules.teamWin + rules.teamLoss) / 2);

/**
 * Win/lose rows for a team activity: the winner earns teamWin, everyone else teamLoss.
 * value defaults to 1 for the winner and 0 otherwise; pass `values` to store a real
 * tally instead (trivia stores questions answered correctly).
 * winnerTeamId null means a tie: every team earns tiePoints.
 */
export function winLossTeamScores(
  activityId: string,
  teams: { id: string }[],
  winnerTeamId: string | null,
  rules: ScoringRules,
  values?: Record<string, number>,
): ScoreInsert[] {
  return teams.map(team => {
    const isWinner = team.id === winnerTeamId;
    return {
      activity_id: activityId,
      team_id: team.id,
      participant_id: null,
      value: values ? values[team.id] ?? 0 : isWinner ? 1 : 0,
      individual_score: null,
      score_type: 'team',
      points_earned: winnerTeamId === null ? tiePoints(rules) : isWinner ? rules.teamWin : rules.teamLoss,
    };
  });
}

/** Recalculate every team total from scratch from all of its scores. Errors are logged, not thrown. */
export async function recalculateTeamTotals(teamIds: string[]) {
  try {
    for (const teamId of teamIds) {
      const { data: teamScores, error: scoresError } = await supabase
        .from('scores')
        .select('points_earned')
        .eq('team_id', teamId);

      if (scoresError) throw scoresError;

      const totalScore = teamScores?.reduce((sum, score) => sum + score.points_earned, 0) || 0;

      const { error: updateError } = await supabase
        .from('teams')
        .update({ total_score: totalScore })
        .eq('id', teamId);

      if (updateError) throw updateError;
    }
  } catch (error) {
    console.error('Error recalculating team totals:', error);
  }
}

/**
 * Replace an activity's scores, mark it completed with its winner, then recalculate team totals.
 * `afterDelete` runs once the old scores are gone and before the new ones are inserted
 * (head-to-head activities rewrite their matches there). Throws on failure.
 */
export async function saveActivityResults({
  activityId,
  teamIds,
  scoreInserts,
  winner,
  afterDelete,
}: {
  activityId: string;
  teamIds: string[];
  scoreInserts: ScoreInsert[];
  winner: string;
  afterDelete?: () => Promise<void>;
}) {
  await supabase.from('scores').delete().eq('activity_id', activityId);

  if (afterDelete) await afterDelete();

  if (scoreInserts.length > 0) {
    const { error: scoresError } = await supabase.from('scores').insert(scoreInserts);
    if (scoresError) throw scoresError;
  }

  const { error: activityError } = await supabase
    .from('activities')
    .update({ completed: true, winner })
    .eq('id', activityId);

  if (activityError) throw activityError;

  await recalculateTeamTotals(teamIds);
}
