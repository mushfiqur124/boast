// Individual standings for the Standings tab: the top 3 players on a podium, then everyone
// else on request. Ranked by performance points (src/lib/playerStats.ts): each individual
// event pays 10 for 1st down to 0 for last, so steady all-rounders get credit, not only winners.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Crown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { Avatar } from '@/components/avatar/Avatar';
import { byPerformance, computePlayerStats, PERF_MAX, type PlayerStats, type StatBoard } from '@/lib/playerStats';
import { fetchScoringRules } from '@/lib/teamScores';

type Board = Omit<StatBoard, 'participants'> & { participants: (StatBoard['participants'][number] & { avatar: Json | null })[] };

const rank = byPerformance;
const avgPlace = (s: PlayerStats) => (s.played ? s.placeSum / s.played : 0);
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const PLACE_TONE = ['yellow', 'blue', 'red'] as const;

export default function TopPerformers({ competitionId }: { competitionId: string }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    const [{ data: teams }, { data: activities }] = await Promise.all([
      supabase.from('teams').select('id, name, total_score').eq('competition_id', competitionId),
      supabase.from('activities').select('id, name, type, format, completed, winner, unit, individual_bonuses').eq('competition_id', competitionId),
    ]);
    const teamIds = (teams ?? []).map(t => t.id);
    const done = (activities ?? []).filter(a => a.completed).map(a => a.id);
    const [{ data: participants }, { data: scores }, { data: matches }, rules] = await Promise.all([
      teamIds.length ? supabase.from('participants').select('id, name, team_id, avatar').in('team_id', teamIds) : Promise.resolve({ data: [] }),
      done.length
        ? supabase.from('scores').select('activity_id, team_id, participant_id, points_earned, score_type, individual_score, value').in('activity_id', done)
        : Promise.resolve({ data: [] }),
      done.length
        ? supabase.from('matches').select('activity_id, player1_id, player2_id, player1b_id, player2b_id, winner_id').in('activity_id', done)
        : Promise.resolve({ data: [] }),
      fetchScoringRules(competitionId).catch(() => null),
    ]);
    setBoard({
      teams: teams ?? [], activities: activities ?? [], participants: (participants ?? []) as Board['participants'],
      scores: scores ?? [], matches: matches ?? [], rules,
    });
  }, [competitionId]);

  // Stay current while the host scores: realtime on scores, plus a slow poll and on refocus.
  useEffect(() => {
    load();
    let timer: number | undefined;
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(load, 500); };
    const channel = supabase
      .channel(`top-performers-${competitionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scores' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities', filter: `competition_id=eq.${competitionId}` }, soon)
      .subscribe();
    const poll = window.setInterval(load, 30_000);
    window.addEventListener('focus', load);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener('focus', load);
      supabase.removeChannel(channel);
    };
  }, [competitionId, load]);

  const ranked = useMemo(() => {
    if (!board) return [];
    return [...computePlayerStats(board).values()].filter(s => s.played > 0).sort(rank);
  }, [board]);

  const teamName = (id: string | null) => board?.teams.find(t => t.id === id)?.name ?? '';
  const avatarOf = (id: string) => board?.participants.find(p => p.id === id)?.avatar ?? null;

  if (!board) return null;

  const top = ranked.slice(0, 3);
  const rest = ranked.slice(3);
  // Shared places: a player ties the one above when every ranking number matches.
  const placeOf = (i: number) => {
    let p = i;
    while (p > 0 && rank(ranked[p - 1], ranked[i]) === 0) p--;
    return p + 1;
  };

  return (
    <section className="space-y-3" data-testid="top-performers">
      <div>
        <h2 className="section-title">Top performers</h2>
        <p className="mt-1 text-sm font-semibold text-muted-foreground">Points per event by finishing place ({PERF_MAX} for 1st down to 0 for last), added up, so all-rounders count. Ties go to wins, then podiums. In match events only games vs the other team count; games between teammates settle bragging rights.</p>
      </div>

      {top.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">Finish an individual event to see who’s carrying.</p>
      ) : (
        <ol className="grid gap-3 sm:grid-cols-3">
          {top.map((s, i) => {
            const place = placeOf(i);
            return (
              <li key={s.participant.id} className="stat-tile !items-start !gap-3 !p-4" data-tone={PLACE_TONE[Math.min(place, 3) - 1]}>
                <div className="flex w-full items-center gap-3">
                  <span className="text-3xl font-black leading-none tabular">{place}</span>
                  <span className="shrink-0 rounded-full bg-[hsl(var(--paper))] p-1 shadow-[0_3px_0_hsl(var(--edge-ink)/0.3)]">
                  <Avatar
                    traits={avatarOf(s.participant.id)}
                    name={s.participant.name}
                    colorKey={s.participant.team_id}
                    size="lg"
                    expression={place === 1 ? 'happy' : undefined}
                    decorative
                  />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 break-words text-lg font-black leading-tight">
                      {s.participant.name}
                      {place === 1 && <Crown className="h-4 w-4 shrink-0 fill-current" aria-label="Top performer" />}
                    </p>
                    <p className="truncate text-sm font-semibold opacity-85">{teamName(s.participant.team_id)}</p>
                  </div>
                </div>
                {s.honors.length > 0 && (
                  <ul className="flex w-full flex-wrap gap-1.5">
                    {s.honors.map(h => (
                      <li key={h} className="rounded-full bg-[hsl(var(--paper))] px-2.5 py-0.5 text-xs font-bold text-[hsl(var(--surface-ink))]">{h}</li>
                    ))}
                  </ul>
                )}
                <div className="grid w-full grid-cols-3 gap-2 text-left">
                  <Stat value={s.wins} label={s.wins === 1 ? 'win' : 'wins'} />
                  <Stat value={s.podiums} label={s.podiums === 1 ? 'podium' : 'podiums'} />
                  <Stat value={fmt(s.perf)} label="pts" />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {rest.length > 0 && (
        <>
          {showAll && (
            <ol className="space-y-2" start={4}>
              {rest.map((s, j) => {
                const i = j + 3;
                return (
                  <li key={s.participant.id} className="score-row !gap-3 !py-2.5">
                    <span className="score-row-rank tabular !text-xl">{placeOf(i)}</span>
                    <Avatar traits={avatarOf(s.participant.id)} name={s.participant.name} colorKey={s.participant.team_id} size="sm" decorative />
                    <div className="min-w-0 flex-1">
                      <h3 className="score-row-name !text-base">{s.participant.name}</h3>
                      <p className="score-row-players !text-sm">
                        {teamName(s.participant.team_id)}
                        {s.honors.length > 0 && <span className="font-bold"> · {s.honors.join(' · ')}</span>}
                      </p>
                    </div>
                    <span className="chip hidden sm:inline-flex">{s.wins} {s.wins === 1 ? 'win' : 'wins'}</span>
                    <span className="chip hidden sm:inline-flex">{s.podiums} {s.podiums === 1 ? 'podium' : 'podiums'}</span>
                    <span className="chip hidden md:inline-flex">avg {fmt(Math.round(avgPlace(s) * 10) / 10)} place</span>
                    <span className="score-row-score tabular !text-xl">
                      {fmt(s.perf)}
                      <span className="score-row-unit">pts</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          <button
            type="button"
            onClick={() => setShowAll(v => !v)}
            className="rounded-full bg-card px-4 py-2 text-sm font-bold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
            aria-expanded={showAll}
          >
            {showAll ? 'Show top 3 only' : `Show all ${ranked.length} players`}
          </button>
        </>
      )}
    </section>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div>
      <span className="block text-2xl font-black leading-none tabular">{value}</span>
      <span className="text-xs font-bold opacity-85">{label}</span>
    </div>
  );
}
