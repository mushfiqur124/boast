// The MVP's moment: a dark stage, a spotlight beam, and their avatar flexing in it.
import { forwardRef, type CSSProperties } from 'react';
import { Star } from 'lucide-react';
import { AvatarRig } from '@/components/avatar/AvatarRig';
import { initialsOf, parseTraits } from '@/components/avatar/traits';

interface MvpSpotlightProps {
  name: string;
  teamName: string;
  avatar: unknown;
  colour: string;
  averageRank: number;
  ranks: Array<{ activity_name: string; rank: number; score: number }>;
  /** Entrance time in ms (matches the plan's mvp cue). */
  delay: number;
}

export const MvpSpotlight = forwardRef<HTMLElement, MvpSpotlightProps>(function MvpSpotlight(
  { name, teamName, avatar, colour, averageRank, ranks, delay },
  ref,
) {
  const traits = parseTraits(avatar);
  return (
    <section ref={ref} className="cele-mvp" style={{ '--d': delay } as CSSProperties} data-testid="mvp-spotlight">
      <div className="cele-mvp-stage" aria-hidden>
        <div className="cele-mvp-beam" />
        <div className="cele-mvp-fig">
          <AvatarRig
            traits={traits}
            standIn={traits ? null : colour}
            standInLabel={traits ? null : initialsOf(name)}
            pose="flex"
            expression="smug"
            style={{ width: '100%', height: '100%' }}
          />
        </div>
        <div className="cele-mvp-spot" />
      </div>
      <div className="cele-mvp-copy">
        <h2 className="cele-mvp-title">
          <Star className="cele-mvp-star" aria-hidden /> Most valuable player
        </h2>
        <p className="cele-mvp-name break-words">{name}</p>
        <p className="text-lg font-bold">{teamName}</p>
        <div className="flex flex-wrap items-stretch gap-3">
          <div className="stat-tile" data-tone="yellow">
            <span className="stat-tile-value tabular">{averageRank.toFixed(2)}</span>
            <span className="stat-tile-label">average place</span>
          </div>
        </div>
        {ranks.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Places by activity">
            {ranks.map((r, i) => (
              <li key={i} className="cele-mvp-rank" data-first={r.rank === 1 ? '' : undefined}>
                <span className="truncate">{r.activity_name}</span>
                <span className="tabular">#{r.rank}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
});
