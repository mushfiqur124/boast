import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { AlertCircle, Check, Copy, Flame, Loader2, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { TIERS, type PlayerRoast, type RoastContent, type RoastRow, type Spice, type Tier } from '@/lib/roast';

const SPICES: { value: Spice; label: string }[] = [
  { value: 'mild', label: 'Mild' },
  { value: 'medium', label: 'Medium' },
  { value: 'savage', label: 'Savage' },
];

const SPICE_LABEL: Record<Spice, string> = { mild: 'Mild', medium: 'Medium', savage: 'Savage' };

const TIER_STYLE: Record<Tier, string> = {
  S: 'border-primary/30 bg-primary/10 text-primary',
  A: 'border-success/30 bg-success/10 text-success',
  B: 'border-gold/30 bg-gold/15 text-gold',
  C: 'border-border bg-secondary text-muted-foreground',
  D: 'border-warning/30 bg-warning/10 text-warning',
  F: 'border-destructive/30 bg-destructive/10 text-destructive',
};

const RANK_COLOR: Record<number, string> = {
  1: 'text-gold',
  2: 'text-silver',
  3: 'text-bronze',
};

const LOADING_LINES = [
  'Reviewing the tape…',
  "Counting Bob's losses…",
  'Interviewing the scorekeeper…',
  'Checking who carried and who got carried…',
  'Replaying every missed shot…',
  'Consulting the group chat archives…',
  'Sharpening the punchlines…',
  'Sorting the S tier from the F tier…',
];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Light shape check on the Json column before trusting it as RoastContent. */
function parseContent(raw: unknown): RoastContent | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.headline !== 'string' || !Array.isArray(raw.teams) || !Array.isArray(raw.players)) return null;
  const teams = raw.teams.filter(isRecord).map(t => ({
    team: String(t.team ?? ''),
    verdict: String(t.verdict ?? ''),
    roast: String(t.roast ?? ''),
  }));
  const players: PlayerRoast[] = raw.players.filter(isRecord).map((p, i) => {
    const tier = String(p.tier ?? '').toUpperCase();
    return {
      name: String(p.name ?? 'Unknown'),
      team: String(p.team ?? ''),
      rank: typeof p.rank === 'number' ? p.rank : i + 1,
      tier: (TIERS as readonly string[]).includes(tier) ? (tier as Tier) : 'C',
      highlights: String(p.highlights ?? ''),
      lowlights: String(p.lowlights ?? ''),
      roast: String(p.roast ?? ''),
    };
  });
  players.sort((a, b) => a.rank - b.rank);
  return { headline: raw.headline, teams, players };
}

function toRow(raw: unknown): RoastRow | null {
  if (!isRecord(raw)) return null;
  const content = parseContent(raw.content);
  if (!content) return null;
  const spice = (['mild', 'medium', 'savage'] as const).includes(raw.spice as Spice) ? (raw.spice as Spice) : 'medium';
  return {
    id: String(raw.id ?? ''),
    competition_id: String(raw.competition_id ?? ''),
    content,
    spice,
    model: typeof raw.model === 'string' ? raw.model : null,
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

function toPlainText(row: RoastRow): string {
  const { headline, teams, players } = row.content;
  const lines: string[] = [`"${headline}"`, ''];
  lines.push('TIER LIST');
  for (const tier of TIERS) {
    const inTier = players.filter(p => p.tier === tier);
    if (inTier.length) lines.push(`${tier}: ${inTier.map(p => p.name).join(', ')}`);
  }
  if (teams.length) {
    lines.push('', 'TEAMS');
    for (const t of teams) {
      lines.push(`${t.team}: ${t.verdict}`, `  ${t.roast}`);
    }
  }
  if (players.length) {
    lines.push('', 'RANKINGS');
    for (const p of players) {
      lines.push(`#${p.rank} ${p.name} (${p.team}) [${p.tier}]`);
      if (p.highlights) lines.push(`  + ${p.highlights}`);
      if (p.lowlights) lines.push(`  - ${p.lowlights}`);
      if (p.roast) lines.push(`  ${p.roast}`);
    }
  }
  return lines.join('\n');
}

const playerKey = (p: PlayerRoast) => `${p.rank}-${p.name}`;

export function TierBadge({ tier, size = 'md' }: { tier: Tier; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md border font-mono font-semibold',
        size === 'sm' && 'h-6 w-6 text-xs',
        size === 'md' && 'h-7 w-7 text-sm',
        size === 'lg' && 'h-12 w-12 text-xl sm:h-14 sm:w-14 sm:text-2xl',
        TIER_STYLE[tier],
      )}
      aria-label={`${tier} tier`}
    >
      {tier}
    </span>
  );
}

function LoadingState({ line }: { line: string }) {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="surface flex items-center gap-3 p-4">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <p key={line} className="animate-in fade-in-0 text-sm text-muted-foreground duration-500">
          {line}
        </p>
      </div>
      <div className="space-y-3">
        <Skeleton className="h-8 w-4/5" />
        <Skeleton className="h-8 w-3/5" />
        <Skeleton className="h-3 w-40" />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-md" />
            <Skeleton className="h-8 flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}

function PlayerCard({
  player,
  highlighted,
  cardRef,
}: {
  player: PlayerRoast;
  highlighted: boolean;
  cardRef: (el: HTMLDivElement | null) => void;
}) {
  const rankColor = RANK_COLOR[player.rank] ?? 'text-muted-foreground';
  return (
    <div
      ref={cardRef}
      className={cn(
        'surface scroll-mt-24 p-4 transition-colors duration-500 sm:p-5',
        highlighted && 'border-primary/40 bg-primary/5',
      )}
    >
      <div className="flex items-center gap-3">
        <span className={cn('w-8 shrink-0 font-mono text-lg font-semibold tabular', rankColor)}>
          {String(player.rank).padStart(2, '0')}
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="truncate font-semibold tracking-tight">{player.name}</h4>
          {player.team && <p className="truncate text-xs text-muted-foreground">{player.team}</p>}
        </div>
        <TierBadge tier={player.tier} />
      </div>

      <div className="mt-4 space-y-2 text-sm">
        {player.highlights && (
          <div className="flex gap-2.5">
            <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <p>
              <span className="eyebrow mr-1.5 text-success">Did well</span>
              <span className="text-foreground/90">{player.highlights}</span>
            </p>
          </div>
        )}
        {player.lowlights && (
          <div className="flex gap-2.5">
            <TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <p>
              <span className="eyebrow mr-1.5 text-destructive">Fumbled</span>
              <span className="text-foreground/90">{player.lowlights}</span>
            </p>
          </div>
        )}
      </div>

      {player.roast && (
        <div className="mt-4 flex gap-2.5 rounded-lg border border-border bg-surface-2 p-3">
          <Flame className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p className="text-[15px] font-medium leading-relaxed">{player.roast}</p>
        </div>
      )}
    </div>
  );
}

function RoastResult({ row }: { row: RoastRow }) {
  const { headline, teams, players } = row.content;
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [highlight, setHighlight] = useState<string | null>(null);
  const timer = useRef<number>();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const jumpTo = (p: PlayerRoast) => {
    const key = playerKey(p);
    cardRefs.current[key]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlight(key);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setHighlight(null), 1800);
  };

  const tiers = TIERS.map(tier => ({ tier, players: players.filter(p => p.tier === tier) })).filter(t => t.players.length);

  let generated = '';
  try {
    generated = formatDistanceToNow(new Date(row.created_at), { addSuffix: true });
  } catch {
    generated = '';
  }

  return (
    <div className="space-y-8">
      {/* Headline */}
      <figure className="relative border-l-2 border-primary pl-5">
        <blockquote className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
          “{headline}”
        </blockquote>
        <figcaption className="mt-3 text-xs text-muted-foreground">
          Generated {generated} · {SPICE_LABEL[row.spice]}
        </figcaption>
      </figure>

      {/* Teams */}
      {teams.length > 0 && (
        <section className="space-y-3">
          <p className="eyebrow">Team verdicts</p>
          <div className="grid gap-3 md:grid-cols-2">
            {teams.map(t => (
              <div key={t.team} className="surface p-5">
                <h4 className="font-semibold tracking-tight">{t.team}</h4>
                {t.verdict && <p className="mt-0.5 text-sm text-muted-foreground">{t.verdict}</p>}
                {t.roast && <p className="mt-3 text-[15px] leading-relaxed">{t.roast}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tier list */}
      {tiers.length > 0 && (
        <section className="space-y-3">
          <p className="eyebrow">Tier list</p>
          <div className="surface divide-y divide-border overflow-hidden">
            {tiers.map(({ tier, players: inTier }) => (
              <div key={tier} className="flex items-stretch gap-3 p-3 sm:gap-4">
                <TierBadge tier={tier} size="lg" />
                <div className="flex min-w-0 flex-1 flex-wrap content-center gap-1.5">
                  {inTier.map(p => (
                    <button
                      key={playerKey(p)}
                      type="button"
                      onClick={() => jumpTo(p)}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2 py-1 text-sm transition-colors hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className={cn('font-mono text-xs tabular', RANK_COLOR[p.rank] ?? 'text-muted-foreground')}>
                        {p.rank}
                      </span>
                      <span className="truncate font-medium">{p.name}</span>
                      {p.team && <span className="hidden truncate text-xs text-muted-foreground sm:inline">{p.team}</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Rankings */}
      {players.length > 0 && (
        <section className="space-y-3">
          <p className="eyebrow">Full rankings</p>
          <div className="grid gap-3">
            {players.map(p => (
              <PlayerCard
                key={playerKey(p)}
                player={p}
                highlighted={highlight === playerKey(p)}
                cardRef={el => {
                  cardRefs.current[playerKey(p)] = el;
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

interface RoastProps {
  competitionId: string;
  readOnly?: boolean;
  /** Dev/testing only: render this roast instead of loading from the database. */
  initialRoast?: RoastRow | null;
}

const Roast = ({ competitionId, readOnly = false, initialRoast }: RoastProps) => {
  const [roast, setRoast] = useState<RoastRow | null>(initialRoast ?? null);
  const [loading, setLoading] = useState(initialRoast === undefined);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spice, setSpice] = useState<Spice>('medium');
  const [lineIndex, setLineIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const loadLatest = useCallback(async () => {
    try {
      const { data, error: loadError } = await supabase
        .from('roasts')
        .select('*')
        .eq('competition_id', competitionId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (loadError) throw loadError;
      setRoast(data && data.length ? toRow(data[0]) : null);
    } catch (e) {
      console.error('Error loading roast:', e);
    } finally {
      setLoading(false);
    }
  }, [competitionId]);

  useEffect(() => {
    if (initialRoast !== undefined) return;
    loadLatest();
  }, [loadLatest, initialRoast]);

  useEffect(() => {
    if (!generating) return;
    setLineIndex(Math.floor(Math.random() * LOADING_LINES.length));
    const id = window.setInterval(() => setLineIndex(i => (i + 1) % LOADING_LINES.length), 2800);
    return () => window.clearInterval(id);
  }, [generating]);

  const generate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/roast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competitionId, spice }),
      });
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      if (!res.ok) {
        const msg = isRecord(body) && typeof body.error === 'string' ? body.error : `Request failed (${res.status})`;
        throw new Error(msg);
      }
      const row = toRow(body);
      if (!row) throw new Error('The roast came back in an unexpected format. Try again.');
      setRoast(row);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong generating the roast.';
      setError(msg === 'Failed to fetch' ? 'Could not reach the roast server. Check your connection and try again.' : msg);
    } finally {
      setGenerating(false);
    }
  };

  const copy = async () => {
    if (!roast) return;
    try {
      await navigator.clipboard.writeText(toPlainText(roast));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ title: 'Copy failed', description: 'Your browser blocked clipboard access.', variant: 'destructive' });
    }
  };

  const header = (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Sparkles className="h-3 w-3" />
            KD's roast
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Roast &amp; tier list</h2>
        </div>
        {roast && !generating && (
          <Button variant="outline" size="sm" onClick={copy} className="self-start sm:self-auto">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        )}
      </div>
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (readOnly) {
    return (
      <div className="space-y-6">
        {header}
        {roast ? (
          <RoastResult row={roast} />
        ) : (
          <div className="surface flex flex-col items-center gap-2 p-8 text-center">
            <Flame className="h-4 w-4 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No roast yet</p>
          </div>
        )}
      </div>
    );
  }

  const controls = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <ToggleGroup
        type="single"
        value={spice}
        onValueChange={v => v && setSpice(v as Spice)}
        disabled={generating}
        className="grid h-10 grid-cols-3 gap-0 rounded-lg border border-border bg-surface-2 p-1 sm:inline-grid"
        aria-label="Spice level"
      >
        {SPICES.map(s => (
          <ToggleGroupItem
            key={s.value}
            value={s.value}
            className="h-8 rounded-md px-4 text-sm text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-[inset_0_0_0_1px_hsl(var(--border))]"
          >
            {s.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Button onClick={generate} disabled={generating} className="h-10">
        {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />}
        {generating ? 'Roasting…' : roast ? 'Roast again' : 'Generate roast'}
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      {header}

      {roast ? (
        <div className="surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">Results changed? Run it back with fresh material.</p>
          {controls}
        </div>
      ) : (
        !generating && (
          <div className="surface flex flex-col items-start gap-4 p-6 sm:p-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/25 bg-primary/10">
              <Flame className="h-4 w-4 text-primary" />
            </div>
            <p className="max-w-lg text-sm text-muted-foreground">
              AI reads every result and team score, ranks everyone into an S–F tier list, and roasts each player for what they
              did well and where they fumbled.
            </p>
            {controls}
          </div>
        )
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p className="font-medium">Couldn’t generate the roast</p>
            <p className="mt-0.5 break-words text-destructive/90">{error}</p>
          </div>
        </div>
      )}

      {generating ? (
        <>
          {!roast && <div className="flex">{controls}</div>}
          <LoadingState line={LOADING_LINES[lineIndex]} />
        </>
      ) : (
        roast && <RoastResult row={roast} />
      )}
    </div>
  );
};

export default Roast;
