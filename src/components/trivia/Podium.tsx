// End-of-game podium: a drumroll, then 3rd, 2nd and 1st rise in turn, then confetti.
import { sfx } from '@/lib/sound';
import { useEffect, useRef, useState } from 'react';
import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AvatarRig, type Expression, type Pose } from '@/components/avatar/AvatarRig';
import { initialsOf, parseTraits, teamColor } from '@/components/avatar/traits';
import { PODIUM_TIMING, fireConfetti } from './podiumFx';

export interface PodiumEntry {
  id: string;
  name: string;
  team?: string;
  points: number;
  correct: number;
  rank: number;
  /** participants.avatar: shown standing on the block; a team-colour stand-in with initials when missing. */
  avatar?: unknown;
  /** Team id, for the fallback colour. */
  colorKey?: string | null;
}

/** How each place celebrates (by actual, possibly tied, rank). */
const CELEBRATE: Record<1 | 2 | 3, { pose: Pose; expression: Expression }> = {
  1: { pose: 'cheer', expression: 'happy' },
  2: { pose: 'hips', expression: 'smug' },
  3: { pose: 'shrug', expression: 'neutral' },
};

function PodiumFigure({ entry, place }: { entry: PodiumEntry; place: 1 | 2 | 3 }) {
  const traits = parseTraits(entry.avatar);
  const mood = CELEBRATE[Math.min(entry.rank, 3) as 1 | 2 | 3];
  // Everyone stands on the block full-body: players without an avatar get the same stand-in
  // figure the recaps use (team colour, initials on the shirt), never a lone round badge.
  return (
    <div className="-mb-1" data-testid="podium-figure">
      <AvatarRig
        traits={traits}
        standIn={traits ? null : teamColor(entry.colorKey ?? entry.name)}
        standInLabel={traits ? null : initialsOf(entry.name)}
        pose={mood.pose}
        expression={mood.expression}
        facing={place === 3 ? 'left' : 'right'}
        size={entry.rank === 1 ? 168 : 128}
      />
    </div>
  );
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const PLACE = {
  1: { height: 'h-44 sm:h-60', block: 'bg-[#ffb81c] text-[#3b2600]', edge: 'shadow-[0_6px_0_#a36b00]', label: '1st' },
  2: { height: 'h-32 sm:h-44', block: 'bg-[#c9cbe0] text-[#24263a]', edge: 'shadow-[0_6px_0_#7d8099]', label: '2nd' },
  3: { height: 'h-24 sm:h-32', block: 'bg-[#e0915a] text-[#3a1b06]', edge: 'shadow-[0_6px_0_#9a5527]', label: '3rd' },
} as const;

export default function Podium({ entries, onDone, instant = false }: { entries: PodiumEntry[]; onDone?: () => void; instant?: boolean }) {
  const still = instant || prefersReducedMotion();
  const [shown, setShown] = useState<number>(() => (still ? 3 : 0));
  const [done, setDone] = useState(still);
  const timers = useRef<number[]>([]);
  const reveal = (n: number) => setShown(s => Math.max(s, n));

  useEffect(() => {
    if (still) {
      onDone?.();
      return;
    }
    sfx('drumroll');
    timers.current = [
      window.setTimeout(() => { reveal(1); sfx('pop'); }, PODIUM_TIMING.third),
      window.setTimeout(() => { reveal(2); sfx('pop'); }, PODIUM_TIMING.second),
      window.setTimeout(() => {
        reveal(3);
        fireConfetti(true);
        sfx('fanfare');
        sfx('cheer', 0.3);
      }, PODIUM_TIMING.first),
      window.setTimeout(() => {
        setDone(true);
        onDone?.();
      }, PODIUM_TIMING.done),
    ];
    return () => timers.current.forEach(window.clearTimeout);
    // Runs once per mount: the show is a one-off.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => {
    if (done) return;
    timers.current.forEach(window.clearTimeout);
    setShown(3);
    setDone(true);
    fireConfetti(false);
    onDone?.();
  };

  // Columns left to right: 2nd, 1st, 3rd. Index into entries by place.
  // Empty places are left out; tied players share a rank and its colour.
  const columns = [
    { place: 2 as const, entry: entries[1], step: 2 },
    { place: 1 as const, entry: entries[0], step: 3 },
    { place: 3 as const, entry: entries[2], step: 1 },
  ].filter(c => c.entry);

  return (
    <div className="relative select-none" onClick={skip} role="presentation">
      <p
        className={cn(
          'text-center text-lg font-semibold text-muted-foreground transition-opacity duration-500',
          shown === 3 ? 'opacity-0' : 'animate-drumroll',
        )}
        aria-live="polite"
      >
        {shown === 0 ? 'And the podium is...' : shown < 3 ? 'Drumroll...' : '\u00a0'}
      </p>
      <div
        className={cn('mx-auto mt-6 grid items-end gap-2 sm:gap-4', columns.length === 3 ? 'max-w-2xl grid-cols-3' : columns.length === 2 ? 'max-w-md grid-cols-2' : 'max-w-[14rem] grid-cols-1')}
        data-testid="podium"
      >
        {columns.map(({ place, entry, step }) => {
          const visible = !!entry && shown >= step;
          // Height, colour, label and crown all follow the actual (possibly tied) rank, so two
          // players tied on 2nd stand on equal blocks. Empty slots keep their slot's height.
          const p = PLACE[Math.min(entry?.rank ?? place, 3) as 1 | 2 | 3];
          const height = p.height;
          return (
            <div key={place} className="flex flex-col items-center justify-end">
              {entry && (
                <div
                  className={cn('mb-3 flex min-w-0 max-w-full flex-col items-center text-center', visible ? (still ? '' : 'animate-podium-pop') : 'invisible')}
                  data-testid={`podium-${place}`}
                >
                  {entry.rank === 1 && <Crown className={cn('mb-1 h-8 w-8 text-[#ffb81c] sm:h-10 sm:w-10', !still && 'animate-crown-drop')} />}
                  <PodiumFigure entry={entry} place={place} />
                  <span className="max-w-full truncate text-lg font-extrabold tracking-tight sm:text-2xl">{entry.name}</span>
                  {entry.team && <span className="max-w-full truncate text-xs text-muted-foreground">{entry.team}</span>}
                  <span className="tabular mt-1 font-mono text-sm font-semibold sm:text-base">{entry.points.toLocaleString()}</span>
                  <span className="text-[11px] text-muted-foreground">{entry.correct} correct</span>
                </div>
              )}
              <div
                className={cn(
                  'flex w-full origin-bottom flex-col items-center justify-start rounded-t-xl pt-3',
                  height,
                  p.block,
                  p.edge,
                  entry ? (visible ? (still ? '' : 'animate-podium-rise') : 'scale-y-0') : 'opacity-25',
                )}
              >
                <span className="font-mono text-3xl font-black sm:text-5xl">{entry ? entry.rank : place}</span>
                <span className="text-sm font-bold opacity-80">{p.label}</span>
              </div>
            </div>
          );
        })}
      </div>
      {!done && <p className="mt-4 text-center text-[11px] text-muted-foreground">Click to skip</p>}
    </div>
  );
}
