import { Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { setSoundOn, sfx, useSoundOn } from '@/lib/sound';

/** Mute switch for the game-show sound. Remembered per device. */
export function SoundToggle({ className, label = false }: { className?: string; label?: boolean }) {
  const on = useSoundOn();
  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation();
        setSoundOn(!on);
        if (!on) window.setTimeout(() => sfx('pop'), 30);
      }}
      aria-pressed={on}
      aria-label={on ? 'Mute sound' : 'Turn sound on'}
      data-testid="sound-toggle"
      className={cn(
        'inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
        on ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground',
        className,
      )}
    >
      {on ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      {label && <span>{on ? 'Sound on' : 'Sound off'}</span>}
    </button>
  );
}
