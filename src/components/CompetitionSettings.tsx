import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { THEMES, type ThemeId } from '@/components/theme/themeConfig';
import PlayerLogins from '@/components/player/PlayerLogins';

/** A small static picture of each theme, so the choice is visible before it's made. */
function ThemePreview({ id }: { id: ThemeId }) {
  if (id === 'party') {
    return (
      <div className="relative h-28 overflow-hidden rounded-lg bg-[#281058]">
        <div className="absolute -left-6 -top-10 h-36 w-36 rounded-full bg-[#32136b]" />
        <div className="absolute right-4 -top-4 h-28 w-28 rounded-full bg-[#3e1780]" />
        <div className="absolute -bottom-10 left-16 h-24 w-24 rounded-full bg-[#4a1c94]" />
        <svg viewBox="0 0 24 24" className="absolute left-6 top-14 h-4 w-4 fill-[#e21b3c]/80"><path d="M12 3 22 20H2z" /></svg>
        <svg viewBox="0 0 24 24" className="absolute right-10 top-6 h-3.5 w-3.5 fill-[#1368ce]/80"><path d="M12 2 22 12 12 22 2 12z" /></svg>
        <svg viewBox="0 0 24 24" className="absolute right-6 bottom-6 h-3 w-3 fill-[#ffa602]/80"><circle cx="12" cy="12" r="10" /></svg>
        <svg viewBox="0 0 24 24" className="absolute left-1/2 top-4 h-3 w-3 fill-[#26890c]/80"><rect x="3" y="3" width="18" height="18" rx="2" /></svg>
        <div className="absolute inset-x-6 bottom-5 flex items-center justify-between rounded-lg bg-[#3a1678] px-3 py-2 shadow-[0_4px_0_rgba(10,2,30,0.45)]">
          <span className="h-2 w-14 rounded-full bg-white" />
          <span className="rounded-md bg-[#ffc21a] px-2 py-0.5 text-[10px] font-extrabold text-[#1d0a45] shadow-[0_2px_0_#a36b00]">GO</span>
        </div>
      </div>
    );
  }
  return (
    <div className="relative h-28 overflow-hidden rounded-lg border border-[#e6e6ec] bg-[#fcfcfc] [background-image:radial-gradient(rgba(20,20,30,0.07)_1px,transparent_1px)] [background-size:12px_12px]">
      <div className="absolute inset-x-6 bottom-5 flex items-center justify-between rounded-lg border border-[#e6e6ec] bg-white px-3 py-2">
        <span className="h-2 w-14 rounded-full bg-[#111116]" />
        <span className="rounded-md bg-[#5b3fe0] px-2 py-0.5 text-[10px] font-semibold text-white">Go</span>
      </div>
      <span className="absolute left-6 top-5 h-2 w-20 rounded-full bg-[#d9d9e0]" />
      <span className="absolute left-6 top-9 h-2 w-12 rounded-full bg-[#e8e8ee]" />
    </div>
  );
}

const CompetitionSettings = ({
  competitionId,
  theme,
  onThemeChange,
}: {
  competitionId: string;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
}) => {
  const [saving, setSaving] = useState<ThemeId | null>(null);

  const choose = async (next: ThemeId) => {
    if (next === theme || saving) return;
    const previous = theme;
    onThemeChange(next); // Show it right away; roll back if the save fails.
    setSaving(next);
    const { error } = await supabase.from('competitions').update({ theme: next }).eq('id', competitionId);
    setSaving(null);
    if (error) {
      console.error('Error saving theme:', error);
      onThemeChange(previous);
      toast({ title: 'Error', description: 'Could not save the theme', variant: 'destructive' });
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <section className="space-y-4">
        <div>
          <p className="eyebrow">Appearance</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">Theme</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Applies to everyone in this competition: this page, the view-only link, and players' phones during live trivia.
          </p>
        </div>
        <div role="radiogroup" aria-label="Theme" className="grid gap-4 sm:grid-cols-2">
          {THEMES.map(t => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`theme-${t.id}`}
                onClick={() => choose(t.id)}
                className={cn(
                  'group rounded-xl border bg-card p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'border-primary ring-2 ring-primary/40' : 'border-border hover:border-muted-foreground/40',
                )}
              >
                <ThemePreview id={t.id} />
                <div className="mt-3 flex items-start justify-between gap-3 px-1 pb-1">
                  <div>
                    <p className="font-semibold tracking-tight">{t.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>
                  </div>
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                      active ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                    )}
                  >
                    {saving === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : active && <Check className="h-3.5 w-3.5" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <PlayerLogins competitionId={competitionId} />
    </div>
  );
};

export default CompetitionSettings;
