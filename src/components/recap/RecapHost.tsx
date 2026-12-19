// Host-side recaps: wrap the admin page in <RecapHostProvider>. After a save, call
// useRecapHost().afterSave(activityId): it stores the recap (phones play it over realtime),
// opens it full screen here and fills in KD's caption when it arrives. replay(activityId)
// plays the latest stored recap again (or builds one from the saved results).
// Nothing here throws: saving never depends on a recap working.
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from '@/hooks/use-toast';
import { buildActivityRecap, captionRecap, latestRecap, publishRecap } from '@/lib/recaps';
import type { RecapScript } from './types';

const RecapPlayer = lazy(() => import('./RecapPlayer').then(m => ({ default: m.RecapPlayer })));

interface RecapHostApi {
  /** Results for this activity were just saved. Fire and forget. */
  afterSave: (activityId: string) => void;
  /** Play this activity's recap again. Resolves false when there is nothing to show. */
  replay: (activityId: string) => Promise<boolean>;
}

const noop: RecapHostApi = { afterSave: () => {}, replay: async () => false };
const RecapHostContext = createContext<RecapHostApi>(noop);

// eslint-disable-next-line react-refresh/only-export-components
export const useRecapHost = () => useContext(RecapHostContext);

interface Showing {
  key: number;
  script: RecapScript;
  caption: string | null;
  live: boolean;
}

export function RecapHostProvider({ children }: { children: ReactNode }) {
  const [showing, setShowing] = useState<Showing | null>(null);
  const seq = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const afterSave = useCallback((activityId: string) => {
    const key = ++seq.current;
    void (async () => {
      const published = await publishRecap(activityId);
      if (!published || !mounted.current) return;
      setShowing({ key, script: published.script, caption: null, live: true });
      const caption = await captionRecap(published.row, published.script);
      if (mounted.current) setShowing(s => (s && s.key === key ? { ...s, caption } : s));
    })().catch(error => console.error('Recap failed:', error));
  }, []);

  const replay = useCallback(async (activityId: string) => {
    const key = ++seq.current;
    const stored = await latestRecap(activityId);
    if (stored) {
      setShowing({ key, script: stored.script, caption: stored.row.caption, live: false });
      return true;
    }
    // Saved before recaps existed: build one from the results, shown here only.
    const built = await buildActivityRecap(activityId);
    if (!built) {
      toast({ title: 'No recap yet', description: 'Save some results for this activity first.' });
      return false;
    }
    setShowing({ key, script: built.script, caption: null, live: false });
    return true;
  }, []);

  const api = useMemo(() => ({ afterSave, replay }), [afterSave, replay]);

  return (
    <RecapHostContext.Provider value={api}>
      {children}
      {showing && (
        <Suspense fallback={null}>
          <RecapPlayer
            key={showing.key}
            script={showing.script}
            caption={showing.caption}
            live={showing.live}
            onClose={() => setShowing(null)}
          />
        </Suspense>
      )}
    </RecapHostContext.Provider>
  );
}
