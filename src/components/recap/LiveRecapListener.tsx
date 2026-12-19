// Plays recaps as they arrive: listens for new recaps rows in a competition (realtime) and
// opens each one full screen, updating KD's caption when it lands. Used on /play/<CODE>
// (the player site has its own recap list). Renders nothing until a recap arrives.
import { lazy, Suspense, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { mergeRecapRow } from '@/lib/recapRow';

const RecapRowPlayer = lazy(() => import('./RecapPlayer').then(m => ({ default: m.RecapRowPlayer })));

type RecapRow = Tables<'recaps'>;

export function LiveRecapListener({ competitionCode }: { competitionCode: string }) {
  const [competitionId, setCompetitionId] = useState<string | null>(null);
  const [recap, setRecap] = useState<RecapRow | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('competitions')
      .select('id')
      .eq('code', competitionCode.toUpperCase())
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setCompetitionId(data?.id ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [competitionCode]);

  useEffect(() => {
    if (!competitionId) return;
    const filter = `competition_id=eq.${competitionId}`;
    const channel = supabase
      .channel(`recaps-live-${competitionId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'recaps', filter }, payload => {
        setRecap(payload.new as RecapRow);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'recaps', filter }, payload => {
        // UPDATE events omit the unchanged (TOASTed) payload column: merge, never replace.
        const row = payload.new as Partial<RecapRow> & { id: string };
        setRecap(r => (r && r.id === row.id ? mergeRecapRow(r, row) : r));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [competitionId]);

  if (!recap) return null;
  return (
    <Suspense fallback={null}>
      <RecapRowPlayer key={recap.id} recap={recap} live onClose={() => setRecap(null)} />
    </Suspense>
  );
}
