// A player's profile on the player site: tap anyone in Stats or "Who's carrying".
// Same numbers as the Me view, for whoever was tapped. Stays live: it reads from the board.
import { Crown } from 'lucide-react';
import type { Json } from '@/integrations/supabase/types';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { ordinal } from '@/lib/activityFormat';
import type { PlayerStats, StatTeam } from '@/lib/playerStats';
import { PlayerAvatarSlot } from './slots';
import { PlayerStatsView } from './PlayerStats';

export function PlayerProfileSheet({
  stats, team, teamRank, captain, avatar, color, self, onClose,
}: {
  /** The player to show; null closes the sheet. */
  stats: PlayerStats | null;
  team: StatTeam | null;
  teamRank: number;
  captain?: boolean;
  avatar: Json | null;
  color: string;
  self: boolean;
  onClose: () => void;
}) {
  const p = stats?.participant;
  return (
    <Sheet open={!!stats} onOpenChange={open => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="page-bg mx-auto max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[1.5rem] border-0 px-4 pb-10 pt-6"
        data-testid="player-profile"
      >
        {stats && p && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 pr-8">
              <PlayerAvatarSlot name={p.name} teamId={p.team_id} avatar={avatar} size={72} color={color} />
              <div className="min-w-0 flex-1">
                <SheetTitle className="truncate text-3xl font-extrabold tracking-tight">{p.name}</SheetTitle>
                <SheetDescription asChild>
                  <p className="mt-1.5 flex flex-wrap gap-1.5">
                    {team && (
                      <span className="chip max-w-full">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                        <span className="truncate">{team.name}</span>
                        {captain && <Crown className="h-3.5 w-3.5 shrink-0 text-gold" aria-label="Captain" />}
                      </span>
                    )}
                    {team && teamRank > 0 && <span className="chip tabular">{ordinal(teamRank)} place team</span>}
                    {self && <span className="chip">You</span>}
                  </p>
                </SheetDescription>
              </div>
            </div>
            <PlayerStatsView stats={stats} self={self} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
