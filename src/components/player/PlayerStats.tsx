// Player portal stats on /p/<CODE>: a Me / Team / Everyone switch over numbers from
// src/lib/playerStats.ts. Everything recomputes from the board PlayerHome keeps live.
import { useState } from 'react';
import { ChevronRight, Crown, Trophy } from 'lucide-react';
import type { Json } from '@/integrations/supabase/types';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ordinal } from '@/lib/activityFormat';
import type { PlayerStats, StatTeam, TeamStats } from '@/lib/playerStats';
import { PlayerAvatarSlot } from './slots';

type ColourOf = (teamId: string | null | undefined) => string;
type AvatarOf = (participantId: string) => Json | null;

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Tile({ label, value, tone }: { label: string; value: number | string; tone: 'red' | 'blue' | 'yellow' | 'green' | 'white' }) {
  return (
    <div className="stat-tile !min-h-[5.25rem]" data-tone={tone}>
      <span className={typeof value === 'number' ? 'stat-tile-value tabular' : 'stat-tile-value stat-tile-value--text'}>{value}</span>
      <span className="stat-tile-label">{label}</span>
    </div>
  );
}

// ---------- One player ----------

/** A player's numbers: tiles, their best event and every event they've played. Used for Me and profiles. */
export function PlayerStatsView({ stats, self }: { stats: PlayerStats; self?: boolean }) {
  const { best } = stats;
  return (
    <div className="space-y-4" data-testid="player-stats">
      <div className="grid grid-cols-2 gap-2.5">
        <Tile label={stats.points === 1 || stats.points === -1 ? 'Point' : 'Points'} value={signed(stats.points)} tone="red" />
        <Tile label={stats.wins === 1 ? 'Win' : 'Wins'} value={stats.wins} tone="blue" />
        <Tile label={stats.podiums === 1 ? 'Podium' : 'Podiums'} value={stats.podiums} tone="yellow" />
        <Tile label="Played" value={stats.played} tone="green" />
      </div>

      {best && (
        <div className="score-row !gap-3 !px-4" data-leader={best.place === 1 || undefined} data-testid="best-event">
          <Trophy className="h-6 w-6 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="score-row-name !text-lg">
              <span className="min-w-0 truncate">{best.activity.name}</span>
            </p>
            <p className="score-row-players">Best event, {best.result}{best.note ? ` · ${best.note}` : ''}</p>
          </div>
          <span className="score-row-score tabular !text-2xl">
            {ordinal(best.place!)}
          </span>
        </div>
      )}

      {stats.matchWins + stats.matchLosses > 0 && (
        <p className="flex flex-wrap gap-1.5">
          <span className="chip tabular">Matches won {stats.matchWins}</span>
          <span className="chip tabular">Matches lost {stats.matchLosses}</span>
        </p>
      )}

      <section className="surface p-4">
        <h3 className="section-title">{self ? 'Your events' : 'Events'}</h3>
        {stats.events.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {self ? 'Nothing scored for you yet. Your moment is coming.' : 'Nothing scored yet.'}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {stats.events.map(e => (
              <li key={e.activity.id} className="flex items-center gap-3 py-2.5 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold">{e.activity.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {e.place !== null && <span className="chip tabular">{ordinal(e.place)}</span>}
                    <span className="text-sm text-muted-foreground">{e.result}{e.note ? ` · ${e.note}` : ''}</span>
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular text-lg font-extrabold leading-tight">{signed(e.kind === 'individual' ? e.points : e.teamPoints ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">{e.kind === 'individual' ? (self ? 'your pts' : 'pts') : 'team pts'}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Points are bonuses for finishing 1st, 2nd or last in individual events. Team results count for the whole team.
        </p>
      </section>
    </div>
  );
}

// ---------- Player rows ----------

function PlayerRow({
  stats, colourOf, avatarOf, mine, onOpen, leader,
}: {
  stats: PlayerStats;
  colourOf: ColourOf;
  avatarOf: AvatarOf;
  mine: boolean;
  onOpen: (id: string) => void;
  leader?: boolean;
}) {
  const p = stats.participant;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(p.id)}
        className="score-row w-full !gap-3 !px-4 text-left"
        data-leader={leader || undefined}
        data-testid="player-row"
      >
        <PlayerAvatarSlot name={p.name} teamId={p.team_id} avatar={avatarOf(p.id)} size={36} color={colourOf(p.team_id)} />
        <span className="min-w-0 flex-1">
          <span className="score-row-name !text-lg">
            <span className="min-w-0 truncate">{p.name}</span>
          </span>
          <span className="score-row-players flex flex-wrap gap-x-3">
            {mine && <span className="font-extrabold">You</span>}
            <span className="tabular">{plural(stats.wins, 'win')}</span>
            <span className="tabular">{plural(stats.podiums, 'podium')}</span>
          </span>
        </span>
        <span className="score-row-score tabular !text-2xl">
          {signed(stats.points)}
          <span className="score-row-unit">pts</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
      </button>
    </li>
  );
}

// ---------- Team ----------

export function TeamStatsView({
  stats, captain, colourOf, avatarOf, meId, onOpen,
}: {
  stats: TeamStats;
  captain?: string | null;
  colourOf: ColourOf;
  avatarOf: AvatarOf;
  meId: string;
  onOpen: (id: string) => void;
}) {
  const topPoints = stats.players[0]?.points ?? 0;
  return (
    <div className="space-y-4" data-testid="team-stats">
      <div className="grid grid-cols-2 gap-2.5">
        <Tile label="Team points" value={stats.team.total_score} tone="blue" />
        <Tile label="Rank" value={ordinal(stats.rank)} tone="red" />
        <Tile label={stats.eventsWon.length === 1 ? 'Event won' : 'Events won'} value={stats.eventsWon.length} tone="green" />
        {stats.matchWins + stats.matchLosses > 0 ? (
          <Tile label="Match record" value={`${stats.matchWins}–${stats.matchLosses}`} tone="yellow" />
        ) : (
          <Tile label="Players" value={stats.players.length} tone="yellow" />
        )}
      </div>

      {stats.eventsWon.length > 0 && (
        <p className="flex flex-wrap gap-1.5" data-testid="team-events-won">
          {stats.eventsWon.map(a => (
            <span key={a.id} className="chip">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden />
              {a.name}
            </span>
          ))}
        </p>
      )}

      <div className="space-y-2.5">
        <h3 className="section-title">Who’s chipping in</h3>
        <ol className="space-y-2.5">
          {stats.players.map(s => (
            <PlayerRow
              key={s.participant.id}
              stats={s}
              colourOf={colourOf}
              avatarOf={avatarOf}
              mine={s.participant.id === meId}
              onOpen={onOpen}
              leader={topPoints > 0 && s.points === topPoints}
            />
          ))}
        </ol>
        {captain && <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Crown className="h-3.5 w-3.5 text-gold" aria-hidden /> Captain {captain}</p>}
      </div>
    </div>
  );
}

// ---------- Everyone ----------

export function EveryoneList({
  teams, players, colourOf, avatarOf, meId, onOpen,
}: {
  /** Teams, best first. */
  teams: StatTeam[];
  players: Map<string, PlayerStats>;
  colourOf: ColourOf;
  avatarOf: AvatarOf;
  meId: string;
  onOpen: (id: string) => void;
}) {
  const all = [...players.values()];
  return (
    <div className="space-y-5" data-testid="everyone">
      {teams.map(team => {
        const members = all.filter(s => s.participant.team_id === team.id).sort((a, b) => b.points - a.points || b.wins - a.wins || a.participant.name.localeCompare(b.participant.name));
        if (members.length === 0) return null;
        return (
          <section key={team.id} className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-lg font-extrabold">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: colourOf(team.id) }} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{team.name}</span>
              <span className="chip tabular">{team.total_score} pts</span>
            </h3>
            <ol className="space-y-2.5">
              {members.map(s => (
                <PlayerRow key={s.participant.id} stats={s} colourOf={colourOf} avatarOf={avatarOf} mine={s.participant.id === meId} onOpen={onOpen} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

// ---------- The section ----------

type View = 'me' | 'team' | 'everyone';

export function StatsSection({
  me, team, captain, teams, players, colourOf, avatarOf, meId, onOpen,
}: {
  me: PlayerStats | null;
  team: TeamStats | null;
  captain?: string | null;
  teams: StatTeam[];
  players: Map<string, PlayerStats>;
  colourOf: ColourOf;
  avatarOf: AvatarOf;
  meId: string;
  onOpen: (id: string) => void;
}) {
  const [view, setView] = useState<View>('me');
  return (
    <section className="space-y-4" data-testid="stats">
      <h2 className="section-title">Stats</h2>
      <ToggleGroup
        type="single"
        value={view}
        onValueChange={v => v && setView(v as View)}
        className="segmented grid w-full grid-cols-3 gap-1.5 rounded-[1.125rem] border border-border bg-card p-1.5 pb-2"
        aria-label="Whose stats"
      >
        {([
          { value: 'me', label: 'Me' },
          { value: 'team', label: 'Team' },
          { value: 'everyone', label: 'Everyone' },
        ] as const).map(o => (
          <ToggleGroupItem
            key={o.value}
            value={o.value}
            className="segmented-item h-9 rounded-xl px-2 text-sm font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            data-testid={`stats-${o.value}`}
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {view === 'me' && (me ? <PlayerStatsView stats={me} self /> : <p className="py-6 text-center text-sm text-muted-foreground">Your stats show up once you’re on a team.</p>)}
      {view === 'team' && (team
        ? <TeamStatsView stats={team} captain={captain} colourOf={colourOf} avatarOf={avatarOf} meId={meId} onOpen={onOpen} />
        : <p className="py-6 text-center text-sm text-muted-foreground">No team yet.</p>)}
      {view === 'everyone' && <EveryoneList teams={teams} players={players} colourOf={colourOf} avatarOf={avatarOf} meId={meId} onOpen={onOpen} />}
    </section>
  );
}
