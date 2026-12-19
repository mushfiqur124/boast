// Shared server-side helpers for the /api functions: Supabase client, HTTP errors, and
// loading + summarizing a competition's results for the model.
// Files under api/_lib are not turned into Vercel Functions (underscore prefix).
import { createHash } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/integrations/supabase/types';

export type DB = SupabaseClient<Database>;
type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Turn any thrown error into a JSON response; unexpected errors are logged without details leaking out. */
export function errorResponse(error: unknown, what: string): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  console.error(`${what} failed`, error instanceof Error ? error.message : error);
  return json({ error: `Something went wrong generating the ${what}` }, 500);
}

/** Parse a JSON request body, or throw a 400 with a usage hint. */
export async function readJsonBody<T>(request: Request, usage: string): Promise<T> {
  try {
    const body = (await request.json()) as T;
    if (!body || typeof body !== 'object') throw new Error('not an object');
    return body;
  } catch {
    throw new HttpError(400, `Request body must be JSON: ${usage}`);
  }
}

export function createSupabase(): DB {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new HttpError(500, 'Supabase env vars (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are not set on the server');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

// ---------------------------------------------------------------------------
// Data gathering
// ---------------------------------------------------------------------------

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const fmt = (n: number | null | undefined) => (n == null ? '?' : Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(2));

export interface RoastInput {
  competitionId: string;
  playerNames: string[];
  teamNames: string[];
  summary: unknown; // compact JSON handed to the model
  hasScores: boolean; // any score or match recorded
  scoring: unknown; // raw scoring-relevant rows, used for change detection (see scoringHash)
}

export interface GatherOptions {
  /** Throw 409 when nothing has been scored yet (default true). */
  requireScores?: boolean;
  /** Throw 400 when the competition has no players (default true). */
  requirePlayers?: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new HttpError(500, `Failed to load ${what}: ${error.message}`);
  return (data ?? []) as T;
}

/** Load everything for a competition (by id, or by join code) and summarize it for the model. */
export async function gatherRoastInput(supabase: DB, idOrCode: string, options: GatherOptions = {}): Promise<RoastInput> {
  const { requireScores = true, requirePlayers = true } = options;
  const ref = idOrCode.trim();
  const { data: competition, error: compError } = UUID_RE.test(ref)
    ? await supabase.from('competitions').select('*').eq('id', ref).maybeSingle()
    : await supabase.from('competitions').select('*').eq('code', ref.toUpperCase()).maybeSingle();
  if (compError) throw new HttpError(500, `Failed to load competition: ${compError.message}`);
  if (!competition) throw new HttpError(400, 'Competition not found');

  const teams = await must<Row<'teams'>[]>(
    supabase.from('teams').select('*').eq('competition_id', competition.id).order('created_at'),
    'teams',
  );
  const teamIds = teams.map(t => t.id);
  const [participants, activities, rulesRows] = await Promise.all([
    teamIds.length
      ? must<Row<'participants'>[]>(supabase.from('participants').select('*').in('team_id', teamIds).order('created_at'), 'participants')
      : Promise.resolve([] as Row<'participants'>[]),
    must<Row<'activities'>[]>(
      supabase.from('activities').select('*').eq('competition_id', competition.id).order('created_at'),
      'activities',
    ),
    must<Row<'scoring_rules'>[]>(supabase.from('scoring_rules').select('*').eq('competition_id', competition.id), 'scoring rules'),
  ]);
  if (requirePlayers && participants.length === 0) throw new HttpError(400, 'This competition has no players yet');

  const activityIds = activities.map(a => a.id);
  const [scores, matches] = activityIds.length
    ? await Promise.all([
        must<Row<'scores'>[]>(supabase.from('scores').select('*').in('activity_id', activityIds), 'scores'),
        must<Row<'matches'>[]>(supabase.from('matches').select('*').in('activity_id', activityIds).order('created_at'), 'matches'),
      ])
    : [[] as Row<'scores'>[], [] as Row<'matches'>[]];

  const hasScores = scores.length > 0 || matches.length > 0;
  if (requireScores && !hasScores) {
    throw new HttpError(409, 'Nothing has been scored yet. Enter some results first.');
  }

  const teamName = new Map(teams.map(t => [t.id, t.name]));
  const playerName = new Map(participants.map(p => [p.id, p.name]));
  const playerTeam = new Map(participants.map(p => [p.id, teamName.get(p.team_id) ?? '?']));
  const rules = rulesRows[0];

  // Per player: list of { activity, result } lines, plus skipped activities.
  const playerLog = new Map<string, { activity: string; result: string }[]>(participants.map(p => [p.id, []]));
  const playerSkipped = new Map<string, string[]>(participants.map(p => [p.id, []]));

  const activitySummaries = activities.map(activity => {
    const actScores = scores.filter(s => s.activity_id === activity.id);
    const actMatches = matches.filter(m => m.activity_id === activity.id);
    const scored = actScores.length > 0 || actMatches.length > 0;
    const isTeam = activity.type === 'team';
    const format = isTeam ? null : activity.format;
    const kind = isTeam
      ? 'team event (whole team competes together)'
      : format === 'placement'
        ? 'individual — finishing places (1st is best)'
        : format === 'matches'
          ? 'individual — head-to-head singles/doubles matches; team with the most match wins takes it'
          : format === 'rounds'
            ? 'individual — several rounds; score is rounds won, team total is the sum'
          : `individual — score, higher is better${activity.unit ? ` (unit: ${activity.unit})` : ''}`;

    const base = { activity: activity.name, kind };
    if (!scored) return { ...base, status: 'not played yet' };

    const teamRows = actScores.filter(s => s.score_type === 'team' && s.team_id);
    const team_points = Object.fromEntries(teamRows.map(s => [teamName.get(s.team_id!) ?? '?', s.points_earned]));
    const winner_team = activity.winner ?? (() => {
      const best = [...teamRows].sort((a, b) => b.points_earned - a.points_earned);
      return best.length && (best.length === 1 || best[0].points_earned > best[1].points_earned) ? teamName.get(best[0].team_id!) ?? null : null;
    })();

    if (isTeam) {
      const team_results = teamRows.map(s => ({ team: teamName.get(s.team_id!) ?? '?', result_value: s.value, points_earned: s.points_earned }));
      for (const p of participants) {
        const row = teamRows.find(s => s.team_id === p.team_id);
        const won = winner_team && winner_team === playerTeam.get(p.id);
        playerLog.get(p.id)!.push({
          activity: activity.name,
          result: `team event — ${won ? 'their team won' : winner_team ? 'their team lost' : 'no clear winner'}${row ? ` (${row.points_earned} team pts)` : ''}`,
        });
      }
      return { ...base, completed: activity.completed, winner_team, team_points, team_results };
    }

    const indiv = actScores.filter(s => s.score_type === 'individual' && s.participant_id && playerName.has(s.participant_id));
    const team_totals = teamRows.map(s => ({ team: teamName.get(s.team_id!) ?? '?', combined_individual_total: s.value, points_earned: s.points_earned }));
    let player_results: unknown[];

    if (format === 'matches') {
      // Doubles: each side is one or two players; everyone on the winning side gets the win.
      const sides = actMatches.map(m => {
        const s1 = [m.player1_id, m.player1b_id].filter(Boolean) as string[];
        const s2 = [m.player2_id, m.player2b_id].filter(Boolean) as string[];
        const won = m.winner_id === m.player1_id ? s1 : s2;
        return { won, lost: won === s1 ? s2 : s1, stage: m.stage };
      });
      const names = (ids: string[]) => ids.map(id => playerName.get(id) ?? '?').join(' & ');
      const ids = new Set<string>();
      sides.forEach(m => [...m.won, ...m.lost].forEach(id => ids.add(id)));
      indiv.forEach(s => ids.add(s.participant_id!));
      const rec = [...ids].filter(id => playerName.has(id)).map(id => {
        const beat = sides.filter(m => m.won.includes(id)).map(m => names(m.lost));
        const lostTo = sides.filter(m => m.lost.includes(id)).map(m => names(m.won));
        const row = indiv.find(s => s.participant_id === id);
        const wins = actMatches.length ? beat.length : row?.individual_score ?? 0;
        const losses = actMatches.length ? lostTo.length : row?.value ?? 0;
        return { id, wins, losses, beat, lostTo };
      }).sort((a, b) => b.wins - a.wins || a.losses - b.losses);
      player_results = rec.map(r => ({ player: playerName.get(r.id), team: playerTeam.get(r.id), record: `${fmt(r.wins)}W–${fmt(r.losses)}L`, beat: r.beat, lost_to: r.lostTo }));
      for (const p of participants) {
        const r = rec.find(x => x.id === p.id);
        if (!r) playerSkipped.get(p.id)!.push(activity.name);
        else playerLog.get(p.id)!.push({
          activity: activity.name,
          result: `${fmt(r.wins)}W–${fmt(r.losses)}L${r.beat.length ? `; beat ${r.beat.join(', ')}` : ''}${r.lostTo.length ? `; lost to ${r.lostTo.join(', ')}` : ''}`,
        });
      }
      return { ...base, completed: activity.completed, winner_team, team_points, team_totals, player_results, match_log: sides.map(m => `${names(m.won)} beat ${names(m.lost)}${m.stage === 'tiebreak' ? ' (tiebreak)' : ''}`) };
    }

    if (format === 'placement') {
      const placed = [...indiv].sort((a, b) => (a.value ?? 999) - (b.value ?? 999));
      player_results = placed.map(s => ({ player: playerName.get(s.participant_id!), team: playerTeam.get(s.participant_id!), place: s.value, placement_points: s.individual_score }));
      for (const p of participants) {
        const s = placed.find(x => x.participant_id === p.id);
        if (!s) playerSkipped.get(p.id)!.push(activity.name);
        else playerLog.get(p.id)!.push({ activity: activity.name, result: `${s.value != null ? ordinal(Number(s.value)) : '?'} place of ${placed.length}` });
      }
      return { ...base, completed: activity.completed, winner_team, team_points, team_totals, player_results };
    }

    // format 'score'
    const ranked = [...indiv].sort((a, b) => (b.individual_score ?? 0) - (a.individual_score ?? 0));
    const unit = activity.unit ? ` ${activity.unit}` : '';
    player_results = ranked.map((s, i) => ({ player: playerName.get(s.participant_id!), team: playerTeam.get(s.participant_id!), score: `${fmt(s.individual_score)}${unit}`, rank_in_activity: i + 1 }));
    for (const p of participants) {
      const i = ranked.findIndex(x => x.participant_id === p.id);
      if (i < 0) playerSkipped.get(p.id)!.push(activity.name);
      else playerLog.get(p.id)!.push({ activity: activity.name, result: `${fmt(ranked[i].individual_score)}${unit} (${ordinal(i + 1)} of ${ranked.length})` });
    }
    return { ...base, completed: activity.completed, winner_team, team_points, team_totals, player_results };
  });

  const standings = [...teams]
    .sort((a, b) => b.total_score - a.total_score)
    .map((t, i) => ({
      position: i + 1,
      team: t.name,
      captain: t.captain,
      total_points: t.total_score,
      players: participants.filter(p => p.team_id === t.id).map(p => p.name),
    }));

  const players = participants.map(p => {
    const team = teams.find(t => t.id === p.team_id);
    return {
      name: p.name,
      team: team?.name ?? '?',
      is_captain: !!team && team.captain.trim().toLowerCase() === p.name.trim().toLowerCase(),
      results: playerLog.get(p.id)!,
      skipped_activities: playerSkipped.get(p.id)!,
    };
  });

  const summary = {
    competition: competition.name,
    scoring_rules: rules
      ? {
          team_event_win_points: rules.team_win_points,
          team_event_loss_points: rules.team_loss_points,
          individual_first_place_bonus: rules.first_place_bonus,
          individual_second_place_bonus: rules.second_place_bonus,
          individual_last_place_penalty: rules.last_place_penalty,
        }
      : 'defaults',
    standings,
    activities: activitySummaries,
    players,
  };

  return {
    competitionId: competition.id,
    playerNames: participants.map(p => p.name),
    teamNames: teams.map(t => t.name),
    summary,
    hasScores,
    scoring: buildScoringSnapshot({ teams, participants, activities, scores, matches }),
  };
}

// ---------------------------------------------------------------------------
// Change detection
// ---------------------------------------------------------------------------

const byKey = <T>(rows: T[], key: (r: T) => string) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));

/** The rows that decide the standings, reduced to the fields that matter and sorted deterministically. */
export function buildScoringSnapshot(rows: {
  teams: Pick<Row<'teams'>, 'id' | 'name' | 'total_score'>[];
  participants: Pick<Row<'participants'>, 'id' | 'name' | 'team_id'>[];
  activities: Pick<Row<'activities'>, 'id' | 'name' | 'completed' | 'winner'>[];
  scores: Pick<Row<'scores'>, 'activity_id' | 'team_id' | 'participant_id' | 'score_type' | 'value' | 'individual_score' | 'points_earned'>[];
  matches: Pick<Row<'matches'>, 'activity_id' | 'player1_id' | 'player2_id' | 'winner_id'>[];
}) {
  return {
    teams: byKey(rows.teams.map(t => ({ id: t.id, name: t.name, total: t.total_score })), t => t.id),
    players: byKey(rows.participants.map(p => ({ id: p.id, name: p.name, team: p.team_id })), p => p.id),
    activities: byKey(rows.activities.map(a => ({ id: a.id, name: a.name, completed: a.completed, winner: a.winner })), a => a.id),
    scores: byKey(
      rows.scores.map(s => ({
        activity: s.activity_id,
        type: s.score_type,
        team: s.team_id,
        player: s.participant_id,
        value: s.value,
        individual: s.individual_score,
        points: s.points_earned,
      })),
      s => stableStringify(s),
    ),
    matches: byKey(
      rows.matches.map(m => ({ activity: m.activity_id, p1: m.player1_id, p2: m.player2_id, winner: m.winner_id })),
      m => stableStringify(m),
    ),
  };
}

/** JSON.stringify with object keys sorted recursively, so equal data always gives the same string. */
export function stableStringify(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** sha256 (hex) of the scoring snapshot. */
export function scoringHash(scoring: unknown): string {
  return createHash('sha256').update(stableStringify(scoring)).digest('hex');
}

