import {
  BicepsFlexed, Beer, Brain, CupSoda, Dices, Dumbbell, Globe, Hand, Medal, Swords, Target, Timer, Trophy, Users, User, Volleyball, Zap,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// A specific icon per activity, guessed from its name, then its format.
const BY_NAME: [RegExp, LucideIcon][] = [
  [/push|pull|sit.?up|squat|burpee|lift|bench/i, Dumbbell],
  [/plank|hold|wall sit|hang/i, Timer],
  [/arm.?wrestl|wrestl|grip|strength/i, BicepsFlexed],
  // "Beer pong" has "beer"; plain "Ping Pong" must not get the beer cup.
  [/beer|flip.?cup|chug|shot|drink|keg/i, Beer],
  [/soda|taste|blind/i, CupSoda],
  [/trivia|kahoot|quiz|tapple|word|spell/i, Brain],
  [/wiki|race|geo/i, Globe],
  [/pool|dart|golf|bowl|cornhole|throw|shoot/i, Target],
  [/ping|pong|tennis|badminton|volley|spikeball/i, Volleyball],
  [/fight|box|duel|versus/i, Swords],
  [/card|dice|poker|board|game/i, Dices],
  [/slap|rock.?paper|thumb/i, Hand],
  [/sprint|run|relay|dash/i, Zap],
];

function activityIcon(name: string, format?: string | null, type?: string | null): LucideIcon {
  const hit = BY_NAME.find(([re]) => re.test(name));
  if (hit) return hit[1];
  if (format === 'trivia') return Brain;
  if (format === 'matches') return Swords;
  if (format === 'placement') return Medal;
  if (format === 'rounds') return Trophy;
  return type === 'team' ? Users : User;
}

// Kahoot answer colours; the same activity always gets the same one.
const TONES = ['red', 'blue', 'yellow', 'green'] as const;
const toneFor = (name: string) => {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
};

export function ActivityIcon({
  name, format, type, size = 'md', className,
}: { name: string; format?: string | null; type?: string | null; size?: 'sm' | 'md'; className?: string }) {
  const Icon = activityIcon(name, format, type);
  return (
    <span
      data-tone={toneFor(name)}
      className={cn(
        'activity-tile flex shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-muted-foreground',
        size === 'sm' ? 'h-8 w-8' : 'h-9 w-9',
        className,
      )}
      aria-hidden
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}
