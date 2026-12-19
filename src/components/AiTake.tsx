import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { TakeContent, TakeResponse } from '@/lib/ai';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parseTake(body: unknown): TakeResponse | null {
  if (!isRecord(body) || !isRecord(body.content)) return null;
  const { headline, lines } = body.content;
  if (typeof headline !== 'string' || !headline.trim()) return null;
  const content: TakeContent = {
    headline: headline.trim(),
    lines: Array.isArray(lines) ? lines.filter((l): l is string => typeof l === 'string' && !!l.trim()) : [],
  };
  return {
    content,
    created_at: typeof body.created_at === 'string' ? body.created_at : new Date().toISOString(),
    cached: body.cached === true,
  };
}

function ago(iso: string): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return '';
  }
}

interface AiTakeProps {
  competitionId: string;
  /** Any serializable value that changes when results change; triggers a (debounced) refresh. */
  refreshKey?: unknown;
}

type Status = 'loading' | 'ready' | 'locked' | 'error';

const AiTake = ({ competitionId, refreshKey }: AiTakeProps) => {
  const [take, setTake] = useState<TakeResponse | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [, setTick] = useState(0);
  const requestId = useRef(0);

  const load = useCallback(
    async (force = false) => {
      const id = ++requestId.current;
      setRefreshing(true);
      try {
        const res = await fetch('/api/take', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(force ? { competitionId, force: true } : { competitionId }),
        });
        let body: unknown = null;
        try {
          body = await res.json();
        } catch {
          body = null;
        }
        if (id !== requestId.current) return;
        if (res.status === 409) {
          setTake(null);
          setStatus('locked');
          setError(null);
          return;
        }
        if (!res.ok) {
          throw new Error(isRecord(body) && typeof body.error === 'string' ? body.error : `Request failed (${res.status})`);
        }
        const parsed = parseTake(body);
        if (!parsed) throw new Error('Commentary came back in an unexpected format.');
        setTake(parsed);
        setStatus('ready');
        setError(null);
      } catch (e) {
        if (id !== requestId.current) return;
        // The raw reason is for the console; the admin just gets a friendly line.
        console.warn('KD commentary failed:', e);
        setError("KD is off the clock right now. Try again in a bit.");
        setStatus('error');
      } finally {
        if (id === requestId.current) setRefreshing(false);
      }
    },
    [competitionId],
  );

  // Load immediately on mount / competition change; debounce later refreshKey changes.
  const keyString = JSON.stringify(refreshKey ?? null);
  const lastKey = useRef<string | null>(null);
  const lastCompetition = useRef<string | null>(null);
  useEffect(() => {
    const first = lastCompetition.current !== competitionId;
    lastCompetition.current = competitionId;
    if (!first && lastKey.current === keyString) return;
    lastKey.current = keyString;
    if (first) {
      setStatus('loading');
      setTake(null);
      void load();
      return;
    }
    const t = window.setTimeout(() => void load(), 1500);
    return () => window.clearTimeout(t);
  }, [competitionId, keyString, load]);

  // Keep "Updated X ago" fresh.
  useEffect(() => {
    const id = window.setInterval(() => setTick(n => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (status === 'locked') {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" aria-hidden />
        Commentary unlocks after the first result.
      </p>
    );
  }

  if (status === 'error' && !take) {
    return (
      <div className="flex items-start justify-between gap-3 text-sm text-muted-foreground">
        <p className="min-w-0 break-words">
          <span className="font-medium text-foreground/80">No commentary yet.</span> {error}
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-muted-foreground"
          onClick={() => void load()}
          disabled={refreshing}
          aria-label="Try again"
        >
          <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
        </Button>
      </div>
    );
  }

  return (
    <section className="surface relative overflow-hidden p-5 sm:p-6" aria-live="polite" aria-busy={status === 'loading'}>
      <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" aria-hidden />
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow flex items-center gap-2 text-primary">
          <span className="relative flex h-1.5 w-1.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
          </span>
          Live commentary
        </p>
        <div className="flex items-center gap-1">
          {take && <span className="text-xs text-muted-foreground">Updated {ago(take.created_at)}</span>}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={() => void load(true)}
            disabled={refreshing}
            aria-label="Refresh commentary"
            title="Refresh commentary"
          >
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {status === 'loading' || !take ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-7 w-4/5" />
          <div className="space-y-2.5 pt-1">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      ) : (
        <div key={take.created_at + take.content.headline} className="animate-in fade-in-0 duration-500">
          <h3 className="mt-3 text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{take.content.headline}</h3>
          {take.content.lines.length > 0 && (
            <ol className="mt-4 space-y-2.5">
              {take.content.lines.map((line, i) => (
                <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-foreground/85">
                  <span className="mt-[3px] shrink-0 font-mono text-xs text-muted-foreground tabular">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0">{line}</span>
                </li>
              ))}
            </ol>
          )}
          {status === 'error' && error && (
            <p className="mt-4 break-words text-xs text-muted-foreground">Refresh failed: {error}</p>
          )}
        </div>
      )}
    </section>
  );
};

export default AiTake;
