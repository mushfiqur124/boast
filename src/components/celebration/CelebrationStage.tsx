// Full-body avatars for the final celebration: the champions burst onto a podium (captain in
// the middle, biggest, crowned), runners-up slump in on the floor below. Timing comes from
// planCelebration(); every delay is a CSS variable so reduced motion just shows the end state.
import type { CSSProperties } from 'react';
import { Crown } from 'lucide-react';
import { AvatarRig, type Expression, type Pose } from '@/components/avatar/AvatarRig';
import { initialsOf, parseTraits } from '@/components/avatar/traits';
import { ordinal } from '@/lib/activityFormat';
import { centreCaptain } from './plan';

export interface StageMember {
  id: string;
  name: string;
  avatar?: unknown;
  /** Stand-in jersey colour when this member's team differs from the stage's. */
  colour?: string;
}

interface FigureProps {
  member: StageMember;
  colour: string;
  pose: Pose;
  expression: Expression;
  delay: number;
  role: 'captain' | 'winner' | 'loser';
  crownDelay?: number;
  showName?: boolean;
}

function Figure({ member, colour, pose, expression, delay, role, crownDelay, showName = true }: FigureProps) {
  const traits = parseTraits(member.avatar);
  return (
    <li className="cele-fig" data-role={role} style={{ '--d': delay } as CSSProperties}>
      <div className="cele-fig-body">
        {crownDelay !== undefined && (
          <Crown className="cele-crown" style={{ '--d': crownDelay } as CSSProperties} aria-hidden />
        )}
        <div className="cele-fig-hop">
          <AvatarRig
            traits={traits}
            standIn={traits ? null : member.colour ?? colour}
            standInLabel={traits ? null : initialsOf(member.name)}
            pose={pose}
            expression={expression}
            title={showName ? undefined : member.name}
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </div>
      {showName && <span className="cele-fig-name">{member.name}</span>}
    </li>
  );
}

const WIN_LOOKS: Array<[Pose, Expression]> = [['cheer', 'laugh'], ['flex', 'smug'], ['cheer', 'happy'], ['point', 'wink']];
const LOSE_LOOKS: Array<[Pose, Expression]> = [['slump', 'cry'], ['facepalm', 'nervous'], ['shrug', 'sad'], ['slump', 'shocked']];

interface ChampionStageProps {
  members: StageMember[];
  captain?: string | null;
  colour: string;
  /** Landing times for the non-captain members, left to right. */
  delays: number[];
  captainDelay: number;
  crownDelay: number;
  /** Show the crown on the middle figure (off for a shared title). */
  crowned?: boolean;
  size?: 'host' | 'phone';
}

export function ChampionStage({ members, captain, colour, delays, captainDelay, crownDelay, crowned = true, size = 'host' }: ChampionStageProps) {
  const { order, lead } = centreCaptain(members, captain);
  if (order.length === 0) return null;
  let k = 0;
  return (
    <div className="cele-stage" data-size={size} data-testid="champion-avatars">
      <ul className="cele-row" style={{ '--n': order.length } as CSSProperties} aria-label="Champions">
        {order.map((m, i) => {
          if (i === lead) {
            return (
              <Figure
                key={m.id}
                member={m}
                colour={colour}
                pose="cheer"
                expression="happy"
                delay={captainDelay}
                role="captain"
                crownDelay={crowned ? crownDelay : undefined}
              />
            );
          }
          const [pose, expression] = WIN_LOOKS[k % WIN_LOOKS.length];
          const delay = delays[k++] ?? captainDelay;
          return <Figure key={m.id} member={m} colour={colour} pose={pose} expression={expression} delay={delay} role="winner" />;
        })}
      </ul>
      <div className="cele-podium" aria-hidden />
    </div>
  );
}

export interface RunnerUpTeam {
  id: string;
  name: string;
  rank: number;
  score: number;
  colour: string;
  members: StageMember[];
}

/** The rest of the field, smaller and defeated. `delays` is flattened team by team. */
export function RunnersUp({ teams, delays }: { teams: RunnerUpTeam[]; delays: number[] }) {
  if (teams.length === 0) return null;
  let k = 0;
  return (
    <div className="cele-losers" data-count={Math.min(teams.length, 3)}>
      {teams.map(team => {
        const start = delays[k] ?? 0;
        return (
          <section key={team.id} className="cele-loser-team" style={{ '--d': start } as CSSProperties}>
            <h3 className="cele-loser-head">
              <span className="cele-loser-rank">{ordinal(team.rank)}</span>
              <span className="min-w-0 truncate">{team.name}</span>
              <span className="cele-loser-score tabular">{team.score}</span>
            </h3>
            {team.members.length > 0 && (
              <ul className="cele-row cele-row--small" style={{ '--n': team.members.length } as CSSProperties}>
                {team.members.map((m, i) => {
                  const [pose, expression] = LOSE_LOOKS[i % LOSE_LOOKS.length];
                  return (
                    <Figure
                      key={m.id}
                      member={m}
                      colour={team.colour}
                      pose={pose}
                      expression={expression}
                      delay={delays[k++] ?? start}
                      role="loser"
                      showName={false}
                    />
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
