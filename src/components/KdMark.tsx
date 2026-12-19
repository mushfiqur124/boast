import { cn } from '@/lib/utils';

/** KD's mark: a smirking speech bubble. It sits beside the name "KD", so it carries no letters. */
export function KdMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('kd-mark', className)} aria-hidden>
      <path className="kd-mark-bubble" d="M6 3h20a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H13l-6.5 5.5V24H6a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" />
      <path className="kd-mark-face" d="M10 10.5h4M19 12a2 2 0 1 0 0-.01M10.5 17.5c3 1.6 7.5 1.6 11-1" />
    </svg>
  );
}
