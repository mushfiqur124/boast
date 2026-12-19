// Best-of-N series for team activities (e.g. flip cup). Stored in activities.lineup as { series }.
export interface Series { bestOf: number; games: (string | null)[] }

export const SERIES_OPTIONS = [1, 3, 5, 7];

export function seriesWins(series: Series, teamIds: string[]) {
  const wins = Object.fromEntries(teamIds.map(id => [id, 0])) as Record<string, number>;
  series.games.forEach(g => { if (g && g in wins) wins[g] += 1; });
  return wins;
}

/** The team that has won a majority of the games, if any. */
export function seriesWinner(series: Series, teamIds: string[]) {
  const need = Math.floor(series.bestOf / 2) + 1;
  const wins = seriesWins(series, teamIds);
  return teamIds.find(id => wins[id] >= need) ?? null;
}

export function parseSeries(value: unknown): Series | null {
  const s = (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>).series : null) as Record<string, unknown> | null;
  if (!s || typeof s !== 'object') return null;
  const bestOf = SERIES_OPTIONS.includes(Number(s.bestOf)) ? Number(s.bestOf) : 3;
  const games = Array.isArray(s.games) ? s.games.slice(0, bestOf).map(g => (typeof g === 'string' ? g : null)) : [];
  return { bestOf, games };
}

