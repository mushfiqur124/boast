// Player portal stats: pure calculations over the board the player site already loads.
// Numbers follow the host's scoring (ScoreEntry + teamScores):
//  - wins / podiums / played: completed individual events, place = 1 + players who scored
//    strictly higher (ties share a place), same as the "Who's carrying" list.
//  - points: the individual bonuses a player earned for their team (1st, 2nd, last place),
//    recomputed with ScoreEntry's dense ranking. Team placement points belong to the team,
//    so they are not split across players.
import { DEFAULT_SCORING_RULES, type ScoringRules } from '@/lib/teamScores';

export interface StatTeam { id: string; name: string; total_score: number }
export interface StatParticipant { id: string; name: string; team_id: string | null }
export interface StatActivity {
  id: string;
  name: string;
  type: string;
  format: string;
  completed: boolean;
  winner: string | null;
  unit?: string | null;
  individual_bonuses?: boolean | null;
}
export interface StatScore {
  activity_id: string;
  team_id: string | null;
  participant_id: string | null;
  points_earned: number;
  score_type: string;
  individual_score: number | null;
  value?: number | null;
}
export interface StatMatch {
  activity_id: string;
  player1_id: string;
  player2_id: string;
  player1b_id?: string | null;
  player2b_id?: string | null;
  winner_id: string;
}

export interface StatBoard {
  teams: StatTeam[];
  participants: StatParticipant[];
  activities: StatActivity[];
  scores: StatScore[];
  matches?: StatMatch[];
  rules?: ScoringRules | null;
}

export interface EventLine {
  activity: StatActivity;
  kind: 'individual' | 'team';
  /** Place among players who scored (individual), null for team events. */
  place: number | null;
  /** Players who scored in the event. */
  field: number;
  /** Short result next to the place, e.g. "40 pts out of 6", "Won 3, lost 1", "Team won". */
  result: string;
  /** Bonus points this player earned (individual events). */
  points: number;
  /** The player's team's points from the event. */
  teamPoints: number | null;
  /** Extra context, e.g. "Beat Ahnaf head-to-head" for a shared 1st settled between teammates. */
  note?: string;
}

export interface PlayerStats {
  participant: StatParticipant;
  points: number;
  wins: number;
  podiums: number;
  played: number;
  matchWins: number;
  matchLosses: number;
  /**
   * Performance points: every individual event pays out by finishing place, 10 for 1st down
   * to 0 for last, scaled to the field size (ties share). Rewards all-round consistency, not
   * just wins, and doesn't depend on the host's bonus settings.
   */
  perf: number;
  /** Sum of finishing places, for the average place. */
  placeSum: number;
  /** Bragging rights that don't change the score, e.g. "Ping Pong champ: beat Ahnaf head-to-head". */
  honors: string[];
  best: EventLine | null;
  events: EventLine[];
}

/** Performance points for one finish: 10 for 1st, 0 for last, linear in between. */
export const PERF_MAX = 10;
export function perfPoints(place: number, field: number) {
  if (field <= 1) return PERF_MAX;
  return Math.round(((field - place) / (field - 1)) * PERF_MAX * 10) / 10;
}

/** Overall individual ranking: performance points, then wins, podiums, average place. */
export function byPerformance(a: PlayerStats, b: PlayerStats) {
  return b.perf - a.perf || b.wins - a.wins || b.podiums - a.podiums || b.honors.length - a.honors.length
    || a.placeSum / Math.max(1, a.played) - b.placeSum / Math.max(1, b.played)
    || a.participant.name.localeCompare(b.participant.name);
}

export interface TeamStats {
  team: StatTeam;
  rank: number;
  /** Teammates, most points first. */
  players: PlayerStats[];
  /** Completed events this team won outright. */
  eventsWon: StatActivity[];
  matchWins: number;
  matchLosses: number;
}

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Bonus points per participant for one individual activity, as ScoreEntry awards them. */
export function individualBonuses(
  activity: StatActivity,
  rows: StatScore[],
  participants: StatParticipant[],
  teamIds: Set<string>,
  rules: ScoringRules,
): Map<string, number> {
  const out = new Map<string, number>();
  if (activity.individual_bonuses === false) return out;
  const format = activity.format || 'score';
  const effective = new Map<string, number>();
  for (const r of rows) if (r.participant_id) effective.set(r.participant_id, r.individual_score ?? 0);
  // Score and rounds rank everyone on a scoring team, players left blank count as 0.
  if (format === 'score' || format === 'rounds') {
    for (const p of participants) if (p.team_id && teamIds.has(p.team_id) && !effective.has(p.id)) effective.set(p.id, 0);
  }
  const entries = [...effective.entries()];
  if (!entries.some(([, s]) => s > 0)) return out;
  const unique = [...new Set(entries.map(([, s]) => s))].sort((a, b) => b - a);
  const placeOf = new Map(unique.map((s, i) => [s, i + 1]));
  const last = unique.length;
  const total = entries.length;
  for (const [id, score] of entries) {
    const place = placeOf.get(score)!;
    let bonus = 0;
    if (place === 1 && total > 1) bonus += rules.firstPlace;
    else if (place === 2 && total > 2) bonus += rules.secondPlace;
    if (place === last && total > 2) bonus += rules.lastPlace;
    if (bonus !== 0) out.set(id, bonus);
  }
  return out;
}

function resultLabel(activity: StatActivity, row: StatScore, field: number) {
  const format = activity.format || 'score';
  const score = row.individual_score ?? 0;
  if (format === 'placement') return `out of ${field}`;
  if (format === 'matches') return `Won ${num(score)}, lost ${num(row.value ?? 0)}`;
  if (format === 'rounds') return `${num(score)} ${score === 1 ? 'round' : 'rounds'} won`;
  return `${num(score)}${activity.unit ? ` ${activity.unit}` : ''} out of ${field}`;
}

/**
 * Match events (e.g. Ping Pong) are placed by each player's record against the other teams.
 * Games between teammates don't change the standings, but they settle bragging rights: when
 * teammates share a place and one beat the other, that player gets a note (and an honor if
 * it's 1st). Returns null when there are no recorded matches for the event.
 */
function matchStanding(activity: StatActivity, indiv: StatScore[], board: StatBoard) {
  if ((activity.format || 'score') !== 'matches') return null;
  return matchRecords(activity.id, indiv.map(r => r.participant_id!), board.matches ?? [], board.participants);
}

/**
 * Records for one match event from the stored matches: wins and losses vs other teams only,
 * plus a head-to-head note for a player who beat every teammate tied with them. Null when
 * the event has no recorded matches.
 */
export function matchRecords(activityId: string, ids: string[], matches: StatMatch[], participants: StatParticipant[]) {
  const games = matches.filter(m => m.activity_id === activityId && m.winner_id);
  if (!games.length) return null;
  const teamOf = new Map(participants.map(p => [p.id, p.team_id]));
  const nameOf = new Map(participants.map(p => [p.id, p.name]));
  const sideA = (m: StatMatch) => [m.player1_id, m.player1b_id].filter(Boolean) as string[];
  const sideB = (m: StatMatch) => [m.player2_id, m.player2b_id].filter(Boolean) as string[];
  const cross = new Map<string, number>();
  const crossLoss = new Map<string, number>();
  const beat = new Map<string, Set<string>>();
  for (const id of ids) { cross.set(id, 0); crossLoss.set(id, 0); }
  for (const m of games) {
    const a = sideA(m);
    const b = sideB(m);
    const aWon = a.includes(m.winner_id);
    const [won, lost] = aWon ? [a, b] : [b, a];
    const sameTeam = teamOf.get(a[0]) && teamOf.get(a[0]) === teamOf.get(b[0]);
    if (sameTeam) {
      for (const w of won) for (const l of lost) {
        if (!beat.has(w)) beat.set(w, new Set());
        beat.get(w)!.add(l);
      }
      continue;
    }
    for (const w of won) cross.set(w, (cross.get(w) ?? 0) + 1);
    for (const l of lost) crossLoss.set(l, (crossLoss.get(l) ?? 0) + 1);
  }
  // Head-to-head among players tied on their record vs the other teams.
  const notes = new Map<string, string>();
  for (const id of ids) {
    const tied = ids.filter(o => o !== id && cross.get(o) === cross.get(id));
    const beaten = tied.filter(o => beat.get(id)?.has(o));
    if (beaten.length && beaten.length === tied.length) {
      notes.set(id, `Beat ${beaten.map(o => nameOf.get(o) ?? 'a teammate').join(' and ')} head-to-head`);
    }
  }
  const label = (id: string) => `Went ${cross.get(id) ?? 0}-${crossLoss.get(id) ?? 0} vs the other team`;
  return { cross, crossLoss, notes, label };
}

/** Stats for every participant, keyed by participant id. */
export function computePlayerStats(board: StatBoard): Map<string, PlayerStats> {
  const rules = board.rules ?? DEFAULT_SCORING_RULES;
  const teamIds = new Set(board.teams.map(t => t.id));
  const teamName = new Map(board.teams.map(t => [t.id, t.name]));
  const stats = new Map<string, PlayerStats>(
    board.participants.map(p => [p.id, { participant: p, points: 0, wins: 0, podiums: 0, played: 0, matchWins: 0, matchLosses: 0, perf: 0, placeSum: 0, honors: [], best: null, events: [] }]),
  );

  for (const activity of board.activities) {
    if (!activity.completed) continue;
    const rows = board.scores.filter(s => s.activity_id === activity.id);
    const teamRow = (teamId: string | null) => rows.find(s => s.score_type === 'team' && s.team_id === teamId) ?? null;

    if (activity.type === 'team') {
      const teamRows = rows.filter(s => s.score_type === 'team' && s.team_id);
      if (teamRows.length === 0) continue;
      for (const st of stats.values()) {
        const row = teamRow(st.participant.team_id);
        if (!row) continue;
        const name = st.participant.team_id ? teamName.get(st.participant.team_id) : undefined;
        const result = activity.winner ? (activity.winner === name ? 'Team won' : 'Team lost') : 'No outright winner';
        st.events.push({ activity, kind: 'team', place: null, field: teamRows.length, result, points: 0, teamPoints: row.points_earned });
      }
      continue;
    }

    const indiv = rows.filter(s => s.score_type === 'individual' && s.participant_id && s.individual_score !== null);
    if (indiv.length === 0) continue;
    const bonuses = individualBonuses(activity, indiv, board.participants, teamIds, rules);
    const h2h = matchStanding(activity, indiv, board);
    const scoreOf = (o: StatScore) => h2h?.cross.get(o.participant_id!) ?? o.individual_score ?? 0;
    for (const r of indiv) {
      const st = stats.get(r.participant_id!);
      if (!st) continue;
      const place = 1 + indiv.filter(o => scoreOf(o) > scoreOf(r)).length;
      const note = h2h?.notes.get(r.participant_id!);
      if (note && place === 1) st.honors.push(`${activity.name} champ: ${note.charAt(0).toLowerCase()}${note.slice(1)}`);
      const points = bonuses.get(r.participant_id!) ?? 0;
      st.played += 1;
      st.points += points;
      st.perf = Math.round((st.perf + perfPoints(place, indiv.length)) * 10) / 10;
      st.placeSum += place;
      if (place === 1) st.wins += 1;
      // Top 3, but last place is never a podium (2nd of 2 is a loss).
      const someoneBelow = indiv.some(o => scoreOf(o) < scoreOf(r));
      if (place === 1 || (place <= 3 && someoneBelow)) st.podiums += 1;
      if ((activity.format || 'score') === 'matches') {
        st.matchWins += r.individual_score ?? 0;
        st.matchLosses += r.value ?? 0;
      }
      st.events.push({
        activity, kind: 'individual', place, field: indiv.length,
        result: h2h ? h2h.label(r.participant_id!) : resultLabel(activity, r, indiv.length),
        points, teamPoints: teamRow(st.participant.team_id)?.points_earned ?? null,
        ...(note ? { note } : {}),
      });
    }
  }

  for (const st of stats.values()) {
    st.best = st.events
      .filter(e => e.kind === 'individual')
      .reduce<EventLine | null>((b, e) => {
        if (!b) return e;
        if (e.place! !== b.place!) return e.place! < b.place! ? e : b;
        if (e.points !== b.points) return e.points > b.points ? e : b;
        return e.field > b.field ? e : b;
      }, null);
  }
  return stats;
}

/** Order used by the "Who's carrying" list: wins, then podiums, then events played. */
export function byWins(a: PlayerStats, b: PlayerStats) {
  return b.wins - a.wins || b.podiums - a.podiums || b.played - a.played || a.participant.name.localeCompare(b.participant.name);
}

/** Order used inside a team: points, then wins. */
export function byPoints(a: PlayerStats, b: PlayerStats) {
  return b.points - a.points || byWins(a, b);
}

/** Team stats: rank, teammate contributions, events won and head-to-head match record. */
export function computeTeamStats(board: StatBoard, players: Map<string, PlayerStats>, teamId: string): TeamStats | null {
  const team = board.teams.find(t => t.id === teamId);
  if (!team) return null;
  const rank = 1 + board.teams.filter(t => t.total_score > team.total_score).length;
  const teamOf = new Map(board.participants.map(p => [p.id, p.team_id]));
  const completed = new Set(board.activities.filter(a => a.completed).map(a => a.id));
  let matchWins = 0;
  let matchLosses = 0;
  for (const m of board.matches ?? []) {
    if (!completed.has(m.activity_id)) continue;
    const t1 = teamOf.get(m.player1_id);
    const t2 = teamOf.get(m.player2_id);
    if (t1 !== teamId && t2 !== teamId) continue;
    const winner = teamOf.get(m.winner_id);
    if (winner === teamId) matchWins += 1;
    else matchLosses += 1;
  }
  return {
    team,
    rank,
    players: [...players.values()].filter(s => s.participant.team_id === teamId).sort(byPoints),
    eventsWon: board.activities.filter(a => a.completed && a.winner === team.name),
    matchWins,
    matchLosses,
  };
}
