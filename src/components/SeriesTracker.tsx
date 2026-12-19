import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AnswerShape } from '@/components/trivia/AnswerShape';

import { seriesWinner, seriesWins, type Series } from '@/lib/series';

// Team colours follow the team’s order: the same four Kahoot fills as the lineup.
const TONES = ['red', 'blue', 'yellow', 'green'] as const;
const SHAPE_INK = [
  'text-[hsl(var(--k-red))]',
  'text-[hsl(var(--k-blue))]',
  'text-[hsl(var(--k-yellow))]',
  'text-[hsl(var(--k-green))]',
];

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
    <div className="space-y-3" data-testid="series-tracker">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-lg font-bold text-foreground">Best of {series.bestOf}</h4>
          <span className="chip">First to {need}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3" aria-live="polite">
          <span className="tabular text-3xl font-black leading-none text-foreground">{teams.map(t => wins[t.id]).join('–')}</span>
          {winner && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-bold text-primary-foreground">
              <Crown className="h-4 w-4 shrink-0 fill-current" />
              {teams.find(t => t.id === winner)?.name} takes it
            </span>
          )}
        </div>
      </div>
      <ol className="space-y-2">
        {games.map((g, i) => {
          // Once the series is decided, unplayed games aren’t needed.
          const moot = !!winner && !g;
          return (
            <li key={i} className={cn('grid grid-cols-[4.5rem_1fr] items-center gap-2', moot && 'opacity-50')}>
              <span className="text-sm font-bold text-muted-foreground">Game <span className="tabular text-foreground">{i + 1}</span></span>
              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${teams.length}, minmax(0, 1fr))` }}>
                {teams.map((t, ti) => {
                  const on = g === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={moot || (i > nextOpen && nextOpen !== -1 && !g)}
                      aria-pressed={on}
                      onClick={() => setGame(i, t.id)}
                      data-tone={on ? TONES[ti % TONES.length] : undefined}
                      className={cn(
                        'min-w-0 justify-center disabled:cursor-not-allowed',
                        on
                          ? 'answer-btn'
                          : 'flex min-h-[3.75rem] items-center gap-2 rounded-lg border-2 border-border bg-card px-3 py-2 text-sm font-bold text-foreground shadow-[0_3px_0_hsl(var(--border))] transition-[transform,box-shadow,border-color] hover:border-primary/60 active:translate-y-[2px] active:shadow-none disabled:hover:border-border motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                      )}
                    >
                      {on
                        ? <Crown className="h-5 w-5 shrink-0 fill-current" />
                        : <AnswerShape index={ti % 4} className={cn('h-4 w-4 fill-current', SHAPE_INK[ti % 4])} />}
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
