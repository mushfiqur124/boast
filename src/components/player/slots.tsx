// Slots on the player site. PlayerHome only talks to these exports; they are backed by the
// avatar rig, the avatar editor and the recap scene player.
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import type { Json, Tables } from '@/integrations/supabase/types';
import { savePlayerAvatar, type PlayerIdentity } from '@/lib/playerSession';
import { Avatar } from '@/components/avatar/Avatar';
import { parseTraits } from '@/components/avatar/traits';
import { ThemeBackdrop } from '@/components/theme/theme';

const AvatarEditor = lazy(() => import('@/components/avatar/AvatarEditor').then(m => ({ default: m.AvatarEditor })));
const RecapRowPlayer = lazy(() => import('@/components/recap/RecapPlayer').then(m => ({ default: m.RecapRowPlayer })));

export type RecapRow = Tables<'recaps'>;

// ---------- Avatar ----------

export interface PlayerAvatarSlotProps {
  name: string;
  /** Used to pick the fallback colour. */
  teamId?: string | null;
  /** participants.avatar (traits JSON) or null for the initials fallback. */
  avatar: Json | null | undefined;
  /** Pixel size of the square. */
  size?: number;
  /** Team colour; picked from teamId when not given. */
  color?: string;
  className?: string;
}

export function PlayerAvatarSlot({ name, teamId, avatar, size = 40, color, className }: PlayerAvatarSlotProps) {
  return <Avatar traits={avatar} name={name} color={color} colorKey={teamId ?? name} size={size} className={className} decorative />;
}

// ---------- Avatar editor ----------

export interface AvatarEditorSlotProps {
  open: boolean;
  onClose: () => void;
  /** Player session token: pass to savePlayerAvatar() from '@/lib/playerSession'. */
  token: string;
  identity: PlayerIdentity;
  /** Called after a successful save so the page shows the new avatar. */
  onSaved: (avatar: Json | null) => void;
  /** Called when the save reported the session is gone (code was reset). */
  onSignedOut: () => void;
}

/** Full-screen editor. A player with no avatar yet starts at the selfie step. */
export function AvatarEditorSlot({ open, onClose, token, identity, onSaved, onSignedOut }: AvatarEditorSlotProps) {
  const initial = useMemo(() => parseTraits(identity.avatar), [identity.avatar]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div role="dialog" aria-modal aria-label="Edit your avatar" className="fixed inset-0 z-[70] overflow-y-auto page-bg" data-testid="avatar-editor">
      <ThemeBackdrop />
      <div className="relative mx-auto w-full max-w-md px-3 pb-8 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <h2 className="min-w-0 truncate text-2xl font-extrabold tracking-tight">{initial ? 'Tweak your look' : 'Make your avatar'}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-[0_3px_0_hsl(var(--edge-ink)/0.35)] active:translate-y-[2px] active:shadow-[0_1px_0_hsl(var(--edge-ink)/0.35)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <Suspense
          fallback={
            <div className="flex justify-center py-20">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground motion-reduce:animate-none" />
            </div>
          }
        >
          <AvatarEditor
            initial={initial}
            seed={identity.participantId}
            name={identity.name}
            startWithSelfie={!initial}
            onCancel={onClose}
            onSave={async traits => {
              let ok: boolean;
              try {
                ok = await savePlayerAvatar(token, traits as unknown as Json);
              } catch (error) {
                console.error('Error saving avatar:', error);
                throw new Error("Couldn't save. Check your connection and try again.");
              }
              if (!ok) {
                onSignedOut();
                throw new Error("You've been signed out on this phone. Sign in again to save.");
              }
              onSaved(traits as unknown as Json);
            }}
          />
        </Suspense>
      </div>
    </div>,
    document.body,
  );
}

/** PlayerHome shows the "Make/Edit your avatar" entry points while true. */
export const AVATAR_EDITOR_READY = true;

// ---------- Recaps ----------

export interface RecapPlayerSlotProps {
  recap: RecapRow;
  /** True when it arrived live (just saved), false when replayed from the list. */
  live: boolean;
  onClose: () => void;
}

export function RecapPlayerSlot({ recap, live, onClose }: RecapPlayerSlotProps) {
  return (
    <Suspense fallback={null}>
      <RecapRowPlayer key={recap.id} recap={recap} live={live} onClose={onClose} />
    </Suspense>
  );
}
