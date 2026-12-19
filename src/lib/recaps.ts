// Recaps glue: after an activity's results are saved, build its RecapScript from the saved
// rows, store it in `recaps` (phones pick it up over realtime) and caption it with KD.
// Every function here swallows its errors: a recap must never break or block a save.
import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';
import { buildRecapScript, parseRecapScript, type RecapSource } from '@/components/recap/buildRecap';
import { requestRecapCaption } from '@/components/recap/captions';
import type { RecapScript } from '@/components/recap/types';

export type RecapRow = Tables<'recaps'>;
export { mergeRecapRow } from './recapRow';

/** Load the saved results of one activity in the shape buildRecapScript wants. Null on failure. */
export async function loadRecapSource(activityId: string): Promise<{ competitionId: string; source: RecapSource } | null> {
  try {
    const { data: activity, error: e1 } = await supabase
      .from('activities')
      .select('id, name, format, type, unit, competition_id')
      .eq('id', activityId)
      .single();
    if (e1 || !activity) throw e1 ?? new Error('Activity not found');

    const [{ data: teams, error: e2 }, { data: scores, error: e3 }, { data: matches, error: e4 }, liveTrivia] = await Promise.all([
      supabase.from('teams').select('id, name, captain').eq('competition_id', activity.competition_id).order('created_at'),
      supabase
        .from('scores')
        .select('team_id, participant_id, value, individual_score, points_earned, score_type')
        .eq('activity_id', activityId),
      activity.format === 'matches'
        ? supabase.from('matches').select('player1_id, player2_id, player1b_id, player2b_id, winner_id').eq('activity_id', activityId).order('created_at')
        : Promise.resolve({ data: [] as { player1_id: string; player2_id: string; winner_id: string }[], error: null }),
      // Live phone trivia stores game points per team; host-read trivia stores correct answers.
      activity.format === 'trivia'
        ? supabase.from('trivia_sessions').select('id', { count: 'exact', head: true }).eq('activity_id', activityId)
        : Promise.resolve({ count: 0, error: null }),
    ]);
    if (e2 || e3 || e4) throw e2 ?? e3 ?? e4;

    const teamIds = (teams ?? []).map(t => t.id);
    const { data: participants, error: e5 } = teamIds.length
      ? await supabase.from('participants').select('id, name, team_id, avatar').in('team_id', teamIds)
      : { data: [], error: null };
    if (e5) throw e5;

    return {
      competitionId: activity.competition_id,
      source: {
        activity: {
          id: activity.id,
          name: activity.name,
          format: activity.format,
          type: activity.type,
          unit: activity.unit,
          ...(activity.format === 'trivia' && !liveTrivia.error ? { triviaPoints: (liveTrivia.count ?? 0) > 0 } : {}),
        },
        teams: teams ?? [],
        participants: participants ?? [],
        scores: scores ?? [],
        matches: matches ?? [],
      },
    };
  } catch (error) {
    console.error('Recap: could not load results:', error);
    return null;
  }
}

/** Build the recap script for an activity from what is saved now (no insert). */
export async function buildActivityRecap(activityId: string): Promise<{ competitionId: string; script: RecapScript } | null> {
  const loaded = await loadRecapSource(activityId);
  if (!loaded) return null;
  try {
    const script = buildRecapScript(loaded.source);
    return script ? { competitionId: loaded.competitionId, script } : null;
  } catch (error) {
    console.error('Recap: could not build the script:', error);
    return null;
  }
}

/**
 * After a save: build the script, insert the recaps row (phones play it live) and return it.
 * Null when nothing was scored or anything failed. Call captionRecap() next.
 */
export async function publishRecap(activityId: string): Promise<{ row: RecapRow; script: RecapScript } | null> {
  const built = await buildActivityRecap(activityId);
  if (!built) return null;
  try {
    const { data, error } = await supabase
      .from('recaps')
      .insert({
        competition_id: built.competitionId,
        activity_id: activityId,
        kind: built.script.scene,
        payload: built.script as unknown as Json,
        caption: null,
      })
      .select()
      .single();
    if (error) throw error;
    return { row: data, script: built.script };
  } catch (error) {
    console.error('Recap: could not store the recap:', error);
    return null;
  }
}

/** Ask KD for the caption (canned fallback) and store it on the row. Returns the caption. */
export async function captionRecap(row: Pick<RecapRow, 'id' | 'competition_id'>, script: RecapScript): Promise<string> {
  const { caption } = await requestRecapCaption(script, { competitionId: row.competition_id });
  const { error } = await supabase.from('recaps').update({ caption }).eq('id', row.id);
  if (error) console.error('Recap: could not store the caption:', error);
  return caption;
}

/** The newest stored recap for an activity, with its parsed script, or null. */
export async function latestRecap(activityId: string): Promise<{ row: RecapRow; script: RecapScript } | null> {
  try {
    const { data, error } = await supabase
      .from('recaps')
      .select('*')
      .eq('activity_id', activityId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    const script = data ? parseRecapScript(data.payload) : null;
    return data && script ? { row: data, script } : null;
  } catch (error) {
    console.error('Recap: could not load the recap:', error);
    return null;
  }
}
