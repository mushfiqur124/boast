import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';

import { seriesWinner, seriesWins, type Series } from '@/lib/series';

/** Best-of-N between two or more teams: tap who won each game; the series ends at a majority. */
export default function SeriesTracker({
  series, teams, onChange,
}: { series: Series; teams: { id: string; name: string }[]; onChange: (s: Series) => void }) {
  const ids = teams.map(t => t.id);
  const wins = seriesWins(series, ids);
  const winner = seriesWinner(series, ids);
  const need = Math.floor(series.bestOf / 2) + 1;
  const games = Array.from({ length: series.bestOf }, (_, i) => series.games[i] ?? null);
  const setGame = (i: number, teamId: string) => {
    const next = [...games];
    next[i] = next[i] === teamId ? null : teamId;
    onChange({ ...series, games: next });
  };
  const nextOpen = games.findIndex(g => !g);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4" data-testid="series-tracker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">
          Best of {series.bestOf} <span className="font-normal text-muted-foreground">· first to {need}</span>
        </p>
        <p className="tabular font-mono text-sm font-semibold text-foreground" aria-live="polite">
          {teams.map(t => wins[t.id]).join(' – ')}
          {winner && <span className="ml-2 font-sans text-primary">{teams.find(t => t.id === winner)?.name} takes it</span>}
        </p>
      </div>
      <ol className="space-y-2">
        {games.map((g, i) => {
          // Once the series is decided, unplayed games aren't needed.
          const moot = !!winner && !g;
          return (
            <li key={i} className={cn('grid grid-cols-[3.5rem_1fr] items-center gap-2', moot && 'opacity-50')}>
              <span className="text-xs font-semibold text-muted-foreground">Game {i + 1}</span>
              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${teams.length}, minmax(0, 1fr))` }}>
                {teams.map(t => {
                  const on = g === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={moot || (i > nextOpen && nextOpen !== -1 && !g)}
                      aria-pressed={on}
                      onClick={() => setGame(i, t.id)}
                      className={cn(
                        'flex items-center justify-center gap-1.5 truncate rounded-lg border px-3 py-2 text-sm font-semibold transition-colors active:scale-[0.98] disabled:cursor-not-allowed',
                        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-primary/60',
                      )}
                    >
                      {on && <Crown className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
