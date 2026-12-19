import React from 'react';
import { SoundToggle } from '@/components/SoundToggle';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { ThemeBackdrop } from '@/components/theme/theme';

export const Kbd = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <kbd
    className={cn(
      'hidden min-w-[1.25rem] items-center justify-center rounded border border-border bg-surface-2 px-1 font-mono text-[10px] font-medium leading-4 text-muted-foreground md:inline-flex',
      className,
    )}
  >
    {children}
  </kbd>
);

export function DiscardDialog({ open, onOpenChange, onConfirm }: { open: boolean; onOpenChange: (o: boolean) => void; onConfirm: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard this game?</AlertDialogTitle>
          <AlertDialogDescription>The tally is thrown away and nothing is saved. You'll go back to setup.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Discard</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Full-screen host view. Closing keeps the game; it resumes next time it opens. */
export function Shell({
  title,
  onClose,
  progress,
  actions,
  children,
}: {
  title: string;
  onClose: () => void;
  progress?: { current: number; total: number };
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open onOpenChange={open => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto page-bg duration-200 focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
          aria-describedby={undefined}
          // Don't focus the close button on open: Space would close the host instead of advancing.
          onOpenAutoFocus={e => e.preventDefault()}
        >
          <ThemeBackdrop />
          <header className="sticky top-0 z-10 border-b border-border bg-background">
            <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4 sm:px-6">
              <div className="min-w-0 flex-1">
                                <DialogPrimitive.Title className="truncate text-base font-semibold tracking-tight">{title}</DialogPrimitive.Title>
              </div>
              {progress && (
                <div className="tabular font-mono text-xs text-muted-foreground sm:text-sm">
                  Question <span className="font-semibold text-foreground">{progress.current}</span> of {progress.total}
                </div>
              )}
              <div className="flex flex-1 items-center justify-end gap-1">
                {actions}
                <SoundToggle />
                <DialogPrimitive.Close asChild>
                  <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground" aria-label="Close trivia (game is kept)">
                    <X />
                  </Button>
                </DialogPrimitive.Close>
              </div>
            </div>
            {progress && (
              <div className="h-0.5 w-full bg-secondary">
                <div className="h-full w-full origin-left bg-primary transition-transform duration-500" style={{ transform: `scaleX(${(progress.current - 1) / progress.total})` }} />
              </div>
            )}
          </header>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
