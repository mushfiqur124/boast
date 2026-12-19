import { cn } from '@/lib/utils';

/** KD's own mark: a chunky speech bubble with his initials. Replaces the generic AI sparkle. */
export function KdMark({ className }: { className?: string }) {
  return (
    <span className={cn('kd-mark', className)} aria-hidden>
      KD
    </span>
  );
}
