import { cn } from '@/lib/utils';

/** The four Kahoot-style answer shapes: triangle, diamond, circle, square. */
export function AnswerShape({ index, className }: { index: number; className?: string }) {
  const cls = cn('h-5 w-5 shrink-0 fill-white', className);
  switch (index) {
    case 0:
      return <svg viewBox="0 0 24 24" className={cls} aria-hidden><path d="M12 3 22 20H2z" /></svg>;
    case 1:
      return <svg viewBox="0 0 24 24" className={cls} aria-hidden><path d="M12 2 22 12 12 22 2 12z" /></svg>;
    case 2:
      return <svg viewBox="0 0 24 24" className={cls} aria-hidden><circle cx="12" cy="12" r="10" /></svg>;
    default:
      return <svg viewBox="0 0 24 24" className={cls} aria-hidden><rect x="3" y="3" width="18" height="18" rx="1" /></svg>;
  }
}
