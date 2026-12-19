// Tiny, dependency-free helper so realtime listeners can merge recap UPDATE events
// without pulling the recap builder into their bundle.
import type { Tables } from '@/integrations/supabase/types';

type RecapRow = Tables<'recaps'>;

/**
 * Apply a realtime UPDATE to a recap row we already hold. Under the default replica identity
 * Postgres leaves unchanged TOASTed columns (the large `payload` jsonb) out of the event, so a
 * plain replace would drop the scene. Keep every field the event does not carry.
 */
export function mergeRecapRow(prev: RecapRow, update: Partial<RecapRow>): RecapRow {
  const merged = { ...prev } as Record<string, unknown>;
  for (const [k, v] of Object.entries(update)) if (v !== undefined) merged[k] = v;
  return merged as RecapRow;
}
