// The player site's "it's over" card: shown once the host ends the competition. The player's
// own avatar celebrates (or sulks), the champions line up, and confetti fires once for winners.
import { useEffect, useRef } from 'react';
import { Crown } from 'lucide-react';
import { Avatar } from '@/components/avatar/Avatar';
import { AvatarRig } from '@/components/avatar/AvatarRig';
import { parseTraits } from '@/components/avatar/traits';
import { fireConfetti } from '@/components/trivia/podiumFx';
import { ordinal } from '@/lib/activityFormat';

interface FinalTeam {
  id: string;
  name: string;
  total_score: number;
}

interface FinalCardProps {
  /** Teams, best first. */
  teams: FinalTeam[];
  participants: { id: string; name: string; team_id: string | null; avatar: unknown }[];
  me: { id: string; name: string; teamId: string | null; avatar: unknown };
  colourOf: (teamId: string | null | undefined) => string;
}

export function FinalCard({ teams, participants, me, colourOf }: FinalCardProps) {
  const top = teams[0];
  const champs = top ? teams.filter(t => t.total_score === top.total_score) : [];
  const tie = champs.length > 1;
  const myTeam = teams.find(t => t.id === me.teamId);
  const won = !!myTeam && champs.some(t => t.id === myTeam.id);
  const myRank = myTeam ? 1 + teams.filter(t => t.total_score > myTeam.total_score).length : 0;
  const traits = parseTraits(me.avatar);
  const champMembers = participants.filter(p => champs.some(t => t.id === p.team_id)).slice(0, 10);

  const fired = useRef(false);
  useEffect(() => {
    if (!won || fired.current) return;
    fired.current = true;
    fireConfetti(true);
  }, [won]);

  if (!top) return null;
  const headline = tie ? `${champs.map(t => t.name).join(' & ')} share it` : `${top.name} win it all`;
  const line = won
    ? tie
      ? 'Co-champions. Half the glory, all of the gloating.'
      : "You're a champion. Try to be humble about it. (You won't.)"
    : myTeam
      ? `${myTeam.name} finished ${ordinal(myRank)}, ${top.total_score - myTeam.total_score} behind. There's always next year.`
      : 'That is a wrap.';

  return (
    <section className="surface overflow-hidden p-4" data-testid="final-card">
      <p className="eyebrow flex items-center gap-1.5 text-primary">
        <Crown className="h-3.5 w-3.5" /> Final result
      </p>
      <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{headline}</h1>
      <div className="mt-3 flex items-end gap-4">
        <div className="shrink-0" style={{ width: 96, height: traits ? 170 : 96 }}>
          {traits ? (
            <AvatarRig
              traits={traits}
              pose={won ? 'cheer' : 'slump'}
              expression={won ? 'happy' : 'sad'}
              title={`${me.name}'s avatar`}
              style={{ width: '100%', height: '100%' }}
            />
          ) : (
            <div className="flex h-full items-end justify-center pb-2">
              <Avatar name={me.name} color={colourOf(me.teamId)} size={80} />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 pb-2">
          <p className="text-sm font-semibold">{line}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Final score: {top.name} {top.total_score}
            {teams[1] && !tie ? `, ${teams[1].name} ${teams[1].total_score}` : ''}
          </p>
        </div>
      </div>
      {champMembers.length > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <p className="eyebrow">Champions</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {champMembers.map(p => (
              <li key={p.id} className="flex items-center gap-1.5 rounded-full border border-border py-0.5 pl-0.5 pr-2.5 text-xs font-semibold">
                <Avatar traits={p.avatar} name={p.name} color={colourOf(p.team_id)} size="xs" decorative />
                {p.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default FinalCard;
