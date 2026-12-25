// Head-to-head lineups: singles or doubles matches, planned ahead and filled in as they're played.
// Teams score one win per match won, whatever the side size. Tiebreak matches only count when
// the main matches end level.

export type Stage = 'main' | 'tiebreak';

export interface LineupMatch {
  id: string;
  side1: string[]; // participant ids, 1 (singles) or 2 (doubles)
  side2: string[];
  /** "Mush/Amik/Ahnaf": one of these plays, picked on the day. The side stays empty until then. */
  side1Choices?: string[];
  side2Choices?: string[];
  winner: 1 | 2 | null;
  stage: Stage;
}

export const matchReady = (m: LineupMatch) => m.side1.length > 0 && m.side2.length > 0;

export interface LineupPlayer { id: string; name: string; team_id: string }

export interface MatchRow {
  player1_id: string;
  player2_id: string;
  player1b_id?: string | null;
  player2b_id?: string | null;
  winner_id: string;
  stage?: string | null;
}

export const newMatchId = () => Math.random().toString(36).slice(2, 10);

export const sideTeam = (side: string[], players: LineupPlayer[], choices?: string[]) =>
  players.find(p => p.id === (side[0] ?? choices?.[0]))?.team_id ?? null;

export interface Tally {
  /** Games between teammates: who beat whom. They don't count as wins or losses for anyone. */
  teammateWins: Record<string, string[]>;
  mainWins: Record<string, number>;
  tiebreakWins: Record<string, number>;
  /** Wins that count for the team result: main, plus tiebreak only when main is level. */
  teamWins: Record<string, number>;
  playerWins: Record<string, number>;
  playerLosses: Record<string, number>;
  mainPlayed: number;
  mainTotal: number;
  tiebreakPlayed: number;
  tiebreakTotal: number;
  mainTied: boolean;
  tiebreakCounts: boolean;
  /** Team ids level on the most counted wins (one id when there's a clear leader). */
  leaders: string[];
}

export function tallyLineup(matches: LineupMatch[], players: LineupPlayer[], teamIds: string[]): Tally {
  const zero = () => Object.fromEntries(teamIds.map(id => [id, 0])) as Record<string, number>;
  const mainWins = zero();
  const tiebreakWins = zero();
  const playerWins: Record<string, number> = {};
  const playerLosses: Record<string, number> = {};
  const teammateWins: Record<string, string[]> = {};
  let mainPlayed = 0, mainTotal = 0, tiebreakPlayed = 0, tiebreakTotal = 0;

  for (const m of matches) {
    if (m.stage === 'tiebreak') tiebreakTotal++; else mainTotal++;
    if (!m.winner || !matchReady(m)) continue;
    const won = m.winner === 1 ? m.side1 : m.side2;
    const lost = m.winner === 1 ? m.side2 : m.side1;
    // Teammates playing each other: bragging rights only, no win or loss on the record.
    const wonTeam = sideTeam(won, players);
    if (wonTeam && wonTeam === sideTeam(lost, players)) {
      for (const id of won) {
        teammateWins[id] = [...(teammateWins[id] ?? []), ...lost];
        playerWins[id] ??= 0; playerLosses[id] ??= 0;
      }
      for (const id of lost) { playerWins[id] ??= 0; playerLosses[id] ??= 0; }
      continue;
    }
    for (const id of won) { playerWins[id] = (playerWins[id] ?? 0) + 1; playerLosses[id] ??= 0; }
    for (const id of lost) { playerLosses[id] = (playerLosses[id] ?? 0) + 1; playerWins[id] ??= 0; }
    const team = sideTeam(won, players);
    const bucket = m.stage === 'tiebreak' ? tiebreakWins : mainWins;
    if (team && team in bucket) bucket[team] += 1;
    if (m.stage === 'tiebreak') tiebreakPlayed++; else mainPlayed++;
  }

  const top = (r: Record<string, number>) => Math.max(0, ...Object.values(r));
  const mainTop = top(mainWins);
  const mainTied = teamIds.length > 1 && mainPlayed > 0 && teamIds.filter(id => mainWins[id] === mainTop).length > 1;
  const tiebreakCounts = mainTied && tiebreakPlayed > 0;
  const teamWins = Object.fromEntries(teamIds.map(id => [id, mainWins[id] + (tiebreakCounts ? tiebreakWins[id] : 0)]));
  const best = top(teamWins);
  const leaders = mainPlayed + tiebreakPlayed === 0 ? [] : teamIds.filter(id => teamWins[id] === best);

  return { teammateWins, mainWins, tiebreakWins, teamWins, playerWins, playerLosses, mainPlayed, mainTotal, tiebreakPlayed, tiebreakTotal, mainTied, tiebreakCounts, leaders };
}

/** Played matches as rows for the matches table (winner_id is the winning side's lead player). */
export function toMatchRows(matches: LineupMatch[], activityId: string) {
  return matches
    .filter(m => m.winner && matchReady(m))
    .map(m => ({
      activity_id: activityId,
      player1_id: m.side1[0],
      player1b_id: m.side1[1] ?? null,
      player2_id: m.side2[0],
      player2b_id: m.side2[1] ?? null,
      winner_id: m.winner === 1 ? m.side1[0] : m.side2[0],
      stage: m.stage,
    }));
}

export function fromMatchRows(rows: MatchRow[]): LineupMatch[] {
  return rows.map(r => ({
    id: newMatchId(),
    side1: [r.player1_id, r.player1b_id].filter(Boolean) as string[],
    side2: [r.player2_id, r.player2b_id].filter(Boolean) as string[],
    winner: r.winner_id === r.player1_id ? 1 : 2,
    stage: r.stage === 'tiebreak' ? 'tiebreak' : 'main',
  }));
}

/** Reads a stored lineup, dropping anything malformed or naming unknown players. */
export function parseStoredLineup(value: unknown, players: LineupPlayer[]): LineupMatch[] | null {
  if (!Array.isArray(value)) return null;
  const known = new Set(players.map(p => p.id));
  const ids = (v: unknown, max: number) =>
    Array.isArray(v) ? (v.filter(x => typeof x === 'string' && known.has(x)).slice(0, max) as string[]) : [];
  const side = (v: unknown) => ids(v, 2);
  const choices = (v: unknown) => { const c = ids(v, 12); return c.length > 1 ? c : undefined; };
  return value
    .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
    .map(m => ({
      id: typeof m.id === 'string' ? m.id : newMatchId(),
      side1: side(m.side1),
      side2: side(m.side2),
      side1Choices: choices(m.side1Choices),
      side2Choices: choices(m.side2Choices),
      winner: m.winner === 1 ? 1 as const : m.winner === 2 ? 2 as const : null,
      stage: m.stage === 'tiebreak' ? 'tiebreak' as const : 'main' as const,
    }))
    .map((m): LineupMatch => (matchReady(m) ? m : { ...m, winner: null }))
    .filter(m => (m.side1.length || m.side1Choices) && (m.side2.length || m.side2Choices));
}

// ---------- Pasting a lineup ----------

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

function findPlayer(raw: string, players: LineupPlayer[]): LineupPlayer | null {
  const n = norm(raw);
  if (!n) return null;
  const exact = players.filter(p => norm(p.name) === n);
  if (exact.length === 1) return exact[0];
  const first = players.filter(p => norm(p.name.split(/\s+/)[0]) === n);
  if (first.length === 1) return first[0];
  const prefix = players.filter(p => norm(p.name).startsWith(n) || n.startsWith(norm(p.name)));
  return prefix.length === 1 ? prefix[0] : null;
}

export interface ParsedLineup {
  matches: LineupMatch[];
  unknown: string[];
  skipped: string[]; // match-looking lines that couldn't be used
}

/**
 * Parses lines like "1. Kaustav & Harshal vs Ahnaf & Amik" or "Ash vs Mush".
 * A line mentioning a tie / tiebreak / decider switches the following matches to the tiebreak stage.
 */
export function parseLineupText(text: string, players: LineupPlayer[]): ParsedLineup {
  const matches: LineupMatch[] = [];
  const unknown = new Set<string>();
  const skipped: string[] = [];
  let stage: Stage = 'main';

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.replace(/^\s*(?:\d+|[a-z])\s*[.):-]\s*/i, '').split(/\s+(?:vs\.?|v\.?|versus)\s+/i);
    if (parts.length !== 2) {
      if (/\btie|tied|tiebreak|tie-break|decider|sudden/i.test(line)) stage = 'tiebreak';
      continue;
    }
    const resolve = (name: string) => {
      const p = findPlayer(name, players);
      if (!p) unknown.add(name);
      return p;
    };
    // "A & B" (also +, comma, "and") is a doubles pair; "A/B/C" means one of them plays.
    const sides = parts.map(part => {
      if (part.includes('/')) {
        const opts = part.split('/').map(s => s.trim()).filter(Boolean).map(resolve);
        if (!opts.every(Boolean)) return null;
        const ids = [...new Set(opts.map(p => p!.id))];
        return ids.length === 1 ? { ids, choices: undefined } : { ids: [] as string[], choices: ids };
      }
      const names = part.split(/\s*(?:&|\+|,|\band\b)\s*/i).map(s => s.trim()).filter(Boolean);
      const found = names.map(resolve);
      if (!found.length || found.length > 2 || !found.every(Boolean)) return null;
      return { ids: found.map(p => p!.id), choices: undefined };
    });
    const [a, b] = sides;
    const fixed = a && b ? [...a.ids, ...b.ids] : [];
    if (!a || !b || new Set(fixed).size !== fixed.length) {
      skipped.push(line);
      continue;
    }
    matches.push({
      id: newMatchId(), side1: a.ids, side2: b.ids,
      ...(a.choices ? { side1Choices: a.choices } : {}),
      ...(b.choices ? { side2Choices: b.choices } : {}),
      winner: null, stage,
    });
  }
  return { matches, unknown: [...unknown], skipped };
}

// ---------- Everyone plays everyone ----------

/**
 * Every singles pairing between two teams, ordered in rounds so each player plays once a round
 * (nobody plays back to back when it can be avoided). Pairs already in `existing` are skipped.
 */
export function roundRobinSingles(
  teamA: string[], teamB: string[], existing: LineupMatch[] = [],
): LineupMatch[] {
  const key = (x: string, y: string) => [x, y].sort().join('|');
  const have = new Set(
    existing.filter(m => m.stage === 'main' && m.side1.length === 1 && m.side2.length === 1)
      .map(m => key(m.side1[0], m.side2[0])),
  );
  const todo: [string, string][] = [];
  for (const a of teamA) for (const b of teamB) if (!have.has(key(a, b))) todo.push([a, b]);
  // Greedy order: never repeat a player from the last match when avoidable; rest whoever waited longest.
  const lastPlayed: Record<string, number> = {};
  const out: LineupMatch[] = [];
  let prev: string[] = [];
  while (todo.length) {
    let best = 0, bestScore = Infinity;
    todo.forEach(([a, b], k) => {
      const score = (prev.includes(a) || prev.includes(b) ? 1e6 : 0) + (lastPlayed[a] ?? -1) + (lastPlayed[b] ?? -1);
      if (score < bestScore) { bestScore = score; best = k; }
    });
    const [a, b] = todo.splice(best, 1)[0];
    lastPlayed[a] = lastPlayed[b] = out.length;
    prev = [a, b];
    out.push({ id: newMatchId(), side1: [a], side2: [b], winner: null, stage: 'main' });
  }
  return out;
}
