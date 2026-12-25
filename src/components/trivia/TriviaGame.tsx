import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crown, Flag, Loader2, Mic, Minus, Play, Plus, RotateCcw, SkipForward, Smartphone, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { allQuestions, CATEGORY_LABEL, type TriviaCategory } from '@/data/trivia';
import {
  DEFAULT_SCORING_RULES, fetchScoringRules, saveActivityResults, tiePoints, winLossTeamScores, type ScoringRules,
} from '@/lib/teamScores';
import {
  allocateMix, award, displayQuestion, endEarly, loadGame, loadUsed, markUsed, mixCategories, newGame, poolFor, reveal, skip,
  storeGame, tally, undo, type Award, type CategoryMix, type TriviaGameState,
} from './triviaState';
import { DiscardDialog, Kbd, Shell } from './TriviaShell';
import LiveTriviaHost, { type LiveSetup } from './LiveTriviaHost';
import { DURATION_OPTIONS } from './liveTrivia';
import { liveHostKey } from './storageKeys';

interface Team {
  id: string;
  name: string;
}

const COUNT_OPTIONS = [10, 20, 30, 50];
const LETTERS = ['A', 'B', 'C', 'D'];
const CATEGORIES = Object.keys(CATEGORY_LABEL) as TriviaCategory[];
const CATEGORY_COUNTS = allQuestions.reduce<Record<string, number>>((acc, q) => {
  acc[q.category] = (acc[q.category] || 0) + 1;
  return acc;
}, {});

const MIX_STEP = 5;
const MIX_KEY = 'boast:trivia:mix';

/** The last percentage mix this device used, so a host doesn't redo it every game. */
function loadMix(): CategoryMix | null {
  try {
    const raw = localStorage.getItem(MIX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const mix: CategoryMix = {};
    for (const c of CATEGORIES) {
      const v = (parsed as Record<string, unknown>)[c];
      if (typeof v === 'number' && v > 0 && v <= 100) mix[c] = Math.round(v);
    }
    return mixCategories(mix).length ? mix : null;
  } catch {
    return null;
  }
}

/** An even split across the given categories, in whole percentages that add up to 100. */
function evenMix(categories: TriviaCategory[]): CategoryMix {
  const base = Math.floor(100 / categories.length);
  let extra = 100 - base * categories.length;
  return Object.fromEntries(categories.map(c => [c, base + (extra-- > 0 ? 1 : 0)]));
}

const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={cn(
      'inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      active
        ? 'border-primary bg-primary/10 text-primary'
        : 'border-border bg-card text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground',
    )}
  >
    {children}
  </button>
);

function verdict(a: number, b: number, total: number) {
  const margin = Math.abs(a - b);
  if (total === 0) return 'No questions played.';
  if (margin === 0) return 'Dead even. Nobody gets bragging rights.';
  if (margin === 1) return 'Decided by a single question.';
  if (margin >= Math.max(5, total / 3)) return 'Not close. Not even a little.';
  return 'A clear win on the night.';
}

const TriviaGame = ({
  activity,
  competitionId,
  teams,
  onClose,
  onSaved,
}: {
  activity: { id: string; name: string };
  competitionId: string;
  teams: Team[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const teamIds = useMemo(() => teams.map(t => t.id), [teams]);
  const [game, setGame] = useState<TriviaGameState | null>(() => loadGame(activity.id, teamIds));
  const [rules, setRules] = useState<ScoringRules>(DEFAULT_SCORING_RULES);
  const [saving, setSaving] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Setup
  const [count, setCount] = useState(20);
  const [customCount, setCustomCount] = useState('');
  const [categories, setCategories] = useState<TriviaCategory[]>([]);
  // Percentages per category, when the host sets a mix instead of picking categories.
  const [mixOn, setMixOn] = useState(false);
  const [mix, setMix] = useState<CategoryMix>({});
  const [mode, setMode] = useState<'live' | 'host'>('live');
  const [durationSec, setDurationSec] = useState<number>(20);
  // Live mode: resume this device's session if there is one, else start one with `liveSetup`.
  const [live, setLive] = useState<boolean>(() => {
    try {
      return localStorage.getItem(liveHostKey(activity.id)) !== null;
    } catch {
      return false;
    }
  });
  const [liveSetup, setLiveSetup] = useState<LiveSetup | undefined>(undefined);
  const exitLive = useCallback(() => {
    setLive(false);
    setLiveSetup(undefined);
  }, []);

  useEffect(() => {
    fetchScoringRules(competitionId).then(setRules).catch(err => console.error('Error loading scoring rules:', err));
  }, [competitionId]);

  useEffect(() => {
    storeGame(activity.id, game);
  }, [activity.id, game]);

  const teamA = teams.find(t => t.id === game?.teamIds[0]) ?? teams[0];
  const teamB = teams.find(t => t.id === game?.teamIds[1]) ?? teams[1];

  const activeMix = mixOn && mixCategories(mix).length ? mix : undefined;
  const pool = useMemo(() => poolFor(mixOn ? mixCategories(mix) : categories), [mixOn, mix, categories]);
  const freshCount = useMemo(() => {
    const used = loadUsed(competitionId);
    return pool.filter(q => !used.has(q.id)).length;
  }, [pool, competitionId]);
  const plannedCount = Math.min(customCount ? parseInt(customCount, 10) || 0 : count, pool.length);

  const start = () => {
    if (!teamA || !teamB || plannedCount < 1) return;
    if (activeMix) {
      try {
        localStorage.setItem(MIX_KEY, JSON.stringify(activeMix));
      } catch {
        // Not critical: the mix just won't be remembered.
      }
    }
    if (mode === 'live') {
      setLiveSetup({ count: plannedCount, categories, mix: activeMix, durationMs: durationSec * 1000 });
      setLive(true);
      return;
    }
    setGame(newGame([teamA.id, teamB.id], categories, plannedCount, loadUsed(competitionId), activeMix));
  };

  const act = useCallback(
    (fn: (g: TriviaGameState) => TriviaGameState) => setGame(g => (g ? fn(g) : g)),
    [],
  );
  const doSkip = useCallback(() => act(g => skip(g, loadUsed(competitionId))), [act, competitionId]);

  const scores = game ? tally(game) : { a: 0, b: 0 };
  const played = game?.awards.length ?? 0;

  const persist = async () => {
    if (!game || !teamA || !teamB) return;
    setSaving(true);
    try {
      const { a, b } = tally(game);
      const winner = a > b ? teamA : b > a ? teamB : null;
      await saveActivityResults({
        activityId: activity.id,
        teamIds,
        scoreInserts: winLossTeamScores(activity.id, [teamA, teamB], winner?.id ?? null, rules, { [teamA.id]: a, [teamB.id]: b }),
        winner: winner?.name ?? '',
      });
      markUsed(competitionId, [...game.queue.slice(0, game.awards.length), ...game.skipped]);
      setGame(null);
      storeGame(activity.id, null);
      toast({ title: 'Trivia saved', description: winner ? `${winner.name} take ${activity.name}, ${Math.max(a, b)} to ${Math.min(a, b)}.` : `${activity.name} ends level at ${a} each.` });
      onSaved();
    } catch (error) {
      console.error('Error saving trivia results:', error);
      toast({ title: 'Error', description: 'Failed to save trivia results', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    const { count: existing, error } = await supabase
      .from('scores')
      .select('id', { count: 'exact', head: true })
      .eq('activity_id', activity.id);
    if (!error && (existing ?? 0) > 0) setConfirmOverwrite(true);
    else await persist();
  };

  // Keyboard shortcuts for hosting from a laptop
  const keyState = useRef({ game, confirm: confirmOverwrite || confirmDiscard, live });
  keyState.current = { game, confirm: confirmOverwrite || confirmDiscard, live };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { game: g, confirm } = keyState.current;
      if (!g || g.finished || confirm || keyState.current.live || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const awardKeys: Record<string, Award> = { '1': 'a', '2': 'b', '3': 'both', '0': 'none' };
      let handled = true;
      if (e.key === ' ' || e.key === 'Enter') act(reveal);
      else if (e.key in awardKeys) act(x => award(x, awardKeys[e.key]));
      else if (e.key === 's' || e.key === 'S') doSkip();
      else if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') act(undo);
      else handled = false;
      if (handled) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, doSkip]);

  if (teams.length !== 2 || !teamA || !teamB) {
    return (
      <Shell title={activity.name} onClose={onClose}>
        <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-lg font-semibold tracking-tight">Trivia needs exactly two teams</p>
          <p className="mt-1 text-sm text-muted-foreground">This competition has {teams.length}. Set up two teams in the Teams tab first.</p>
        </div>
      </Shell>
    );
  }

  if (live) {
    return (
      <LiveTriviaHost
        activity={activity}
        competitionId={competitionId}
        teams={teams}
        setup={liveSetup}
        onClose={onClose}
        onSaved={onSaved}
        onExit={exitLive}
      />
    );
  }

  // ---------- Setup ----------
  if (!game) {
    const toggleCategory = (c: TriviaCategory) =>
      setCategories(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]));
    const shown = CATEGORIES.filter(c => CATEGORY_COUNTS[c]);
    const openMix = () => {
      // Start from the last mix, else an even split over the picked categories (or all of them).
      setMix(loadMix() ?? evenMix(categories.length ? categories : shown));
      setMixOn(true);
    };
    const nudge = (c: TriviaCategory, by: number) =>
      setMix(m => ({ ...m, [c]: Math.max(0, Math.min(100, (m[c] ?? 0) + by)) }));
    const mixTotal = shown.reduce((n, c) => n + (mix[c] ?? 0), 0);
    const planned = mixOn ? allocateMix(plannedCount, mix, CATEGORY_COUNTS) : {};
    return (
      <Shell title={activity.name} onClose={onClose}>
        <div className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-5 py-8 sm:py-12">
          <div className="space-y-2">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {teamA.name} <span className="text-muted-foreground">vs</span> {teamB.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {mode === 'live'
                ? 'Everyone answers on their phone against the clock. Faster correct answers score more, and the team with the most points wins '
                : 'Read each question out loud, reveal the answer, then award it. Most correct wins '}
              <span className="tabular font-medium text-foreground">+{rules.teamWin}</span> pts.
            </p>
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold tracking-tight">How to play</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {([
                { value: 'live', icon: Smartphone, title: 'Live on phones', body: 'Signed-in players join on their phones automatically; anyone else opens the link and taps their name. Answers Kahoot-style.' },
                { value: 'host', icon: Mic, title: 'Host reads aloud', body: 'One screen. You read, reveal, and award each question.' },
              ] as const).map(o => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={mode === o.value}
                  onClick={() => setMode(o.value)}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    mode === o.value ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-muted-foreground/30',
                  )}
                >
                  <o.icon className={cn('mt-0.5 h-5 w-5 shrink-0', mode === o.value ? 'text-primary' : 'text-muted-foreground')} />
                  <span>
                    <span className="block text-sm font-semibold tracking-tight">{o.title}</span>
                    <span className="block text-xs text-muted-foreground">{o.body}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {mode === 'live' && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold tracking-tight">Time per question</h3>
              <div className="flex flex-wrap gap-2">
                {DURATION_OPTIONS.map(n => (
                  <Chip key={n} active={durationSec === n} onClick={() => setDurationSec(n)}>
                    <span className="tabular font-mono">{n}s</span>
                  </Chip>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="text-sm font-semibold tracking-tight">Questions</h3>
              <span className="tabular font-mono text-xs text-muted-foreground">
                {pool.length} in pool, {freshCount} unplayed
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {COUNT_OPTIONS.map(n => (
                <Chip key={n} active={!customCount && count === n} onClick={() => { setCount(n); setCustomCount(''); }}>
                  <span className="tabular font-mono">{n}</span>
                </Chip>
              ))}
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={pool.length}
                placeholder="Custom"
                value={customCount}
                onChange={e => setCustomCount(e.target.value.replace(/\D/g, '').slice(0, 3))}
                className={cn('tabular h-9 w-28 rounded-full font-mono', customCount && 'border-primary')}
                aria-label="Custom number of questions"
              />
            </div>
            {plannedCount < (customCount ? parseInt(customCount, 10) || 0 : count) && (
              <p className="text-xs text-warning">Only {pool.length} questions match, so the game will have {plannedCount}.</p>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="text-sm font-semibold tracking-tight">Categories</h3>
              {!mixOn && categories.length > 0 && (
                <button type="button" onClick={() => setCategories([])} className="text-xs font-medium text-primary hover:underline">
                  Use all
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip active={!mixOn} onClick={() => setMixOn(false)}>Pick categories</Chip>
              <Chip active={mixOn} onClick={() => (mixOn ? undefined : openMix())}>Set percentages</Chip>
            </div>
            {!mixOn ? (
              <div className="flex flex-wrap gap-2">
                <Chip active={categories.length === 0} onClick={() => setCategories([])}>All</Chip>
                {shown.map(c => (
                  <Chip key={c} active={categories.includes(c)} onClick={() => toggleCategory(c)}>
                    {CATEGORY_LABEL[c]}
                    <span className="tabular font-mono text-[11px] opacity-60">{CATEGORY_COUNTS[c]}</span>
                  </Chip>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                  {shown.map(c => {
                    const pct = mix[c] ?? 0;
                    const n = planned[c] ?? 0;
                    return (
                      <li key={c} className={cn('flex items-center gap-3 px-4 py-2', pct === 0 && 'text-muted-foreground')}>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{CATEGORY_LABEL[c]}</span>
                        <span className="tabular hidden w-24 text-right text-xs text-muted-foreground sm:block">
                          {pct > 0 ? `${n} question${n === 1 ? '' : 's'}` : 'Off'}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => nudge(c, -MIX_STEP)}
                          disabled={pct === 0}
                          aria-label={`Less ${CATEGORY_LABEL[c]}`}
                        >
                          <Minus />
                        </Button>
                        <span className="tabular w-12 text-center font-mono text-sm font-semibold">{pct}%</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => nudge(c, MIX_STEP)}
                          disabled={pct >= 100}
                          aria-label={`More ${CATEGORY_LABEL[c]}`}
                        >
                          <Plus />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={cn(mixTotal === 100 ? 'text-muted-foreground' : 'text-warning')}>
                    {mixTotal === 0
                      ? 'Give at least one category a share.'
                      : mixTotal === 100
                        ? 'Adds up to 100%.'
                        : `Adds up to ${mixTotal}%, so each share is scaled to fit the game.`}
                  </span>
                  <span className="flex gap-3">
                    <button type="button" onClick={() => setMix(evenMix(shown))} className="font-medium text-primary hover:underline">
                      Even split
                    </button>
                    <button type="button" onClick={() => setMix({})} className="font-medium text-primary hover:underline">
                      Clear
                    </button>
                  </span>
                </div>
              </div>
            )}
          </section>

          <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className={cn('hidden text-xs text-muted-foreground', mode === 'host' && 'md:block')}>
              Shortcuts: <Kbd>Space</Kbd> reveal, <Kbd>1</Kbd> <Kbd>2</Kbd> team, <Kbd>3</Kbd> both, <Kbd>0</Kbd> neither, <Kbd>S</Kbd> skip, <Kbd>U</Kbd> undo
            </p>
            <Button size="lg" onClick={start} disabled={plannedCount < 1}>
              <Play />
              {mode === 'live' ? 'Open lobby for' : 'Start'} {plannedCount} question{plannedCount === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      </Shell>
    );
  }

  const scoreboard = (
    <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 sm:gap-3">
      {[{ team: teamA, n: scores.a, key: '1' }, { team: teamB, n: scores.b, key: '2' }].map(({ team, n, key }, i) => {
        const leading = n > (i === 0 ? scores.b : scores.a);
        return (
          <div
            key={team.id}
            className={cn(
              'flex min-w-0 items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2.5 transition-colors sm:px-4 sm:py-3',
              leading ? 'border-primary/40' : 'border-border',
              i === 1 && 'order-3 flex-row-reverse text-right',
            )}
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold tracking-tight sm:text-base">{team.name}</div>
              <div className="label hidden sm:block">{leading ? 'Leading' : n === (i === 0 ? scores.b : scores.a) ? 'Level' : 'Chasing'}</div>
            </div>
            <span
              key={n}
              className={cn(
                'tabular font-mono text-2xl font-semibold tracking-tight duration-300 animate-in zoom-in-75 fade-in-0 sm:text-4xl',
                leading ? 'text-primary' : 'text-foreground',
              )}
            >
              {n}
            </span>
          </div>
        );
      })}
      <div className="order-2 flex items-center"><span className="vs-badge">vs</span></div>
    </div>
  );

  // ---------- End screen ----------
  if (game.finished) {
    const { a, b } = scores;
    const winner = a > b ? teamA : b > a ? teamB : null;
    const pts = (team: Team) => (winner === null ? tiePoints(rules) : winner.id === team.id ? rules.teamWin : rules.teamLoss);
    const recap = game.awards.map((x, i) => ({ x, q: displayQuestion(game, i) }));
    const who = (x: Award) => (x === 'a' ? teamA.name : x === 'b' ? teamB.name : x === 'both' ? 'Both' : 'Neither');
    return (
      <Shell title={activity.name} onClose={onClose}>
        <div className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-5 py-8 sm:py-12">
          <div className="space-y-3 text-center">
            <p className="label">{played === game.queue.length ? 'Final' : `Ended after ${played} of ${game.queue.length}`}</p>
            {winner ? (
              <h2 className="flex items-center justify-center gap-3 text-3xl font-semibold tracking-tight sm:text-5xl">
                <Crown className="h-8 w-8 shrink-0 text-gold sm:h-10 sm:w-10" />
                <span className="min-w-0 truncate">{winner.name} win</span>
              </h2>
            ) : (
              <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">It's a tie</h2>
            )}
            <p className="text-sm text-muted-foreground">{verdict(a, b, played)}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[{ team: teamA, n: a }, { team: teamB, n: b }].map(({ team, n }) => {
              const won = winner?.id === team.id;
              return (
                <div key={team.id} className={cn('rounded-2xl border bg-card p-5 text-center sm:p-6', won ? 'border-primary/40 bg-primary/5' : 'border-border')}>
                  <div className="truncate text-sm font-semibold tracking-tight sm:text-base">{team.name}</div>
                  <div className={cn('tabular mt-2 font-mono text-5xl font-semibold tracking-tight sm:text-7xl', won ? 'text-primary' : 'text-foreground')}>{n}</div>
                  <div className="label mt-1">correct</div>
                  <div className="tabular mt-4 border-t border-border pt-3 font-mono text-sm text-muted-foreground">
                    <span className={cn('font-medium', pts(team) > 0 ? 'text-success' : 'text-foreground')}>+{pts(team)}</span> pts
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
            <div className="flex gap-2">
              <Button variant="outline" size="lg" onClick={() => act(undo)}>
                <Undo2 />
                {played < game.queue.length ? 'Resume' : 'Undo last'}
              </Button>
              <Button variant="ghost" size="lg" className="text-muted-foreground hover:text-destructive" onClick={() => setConfirmDiscard(true)}>
                <RotateCcw />
                Discard
              </Button>
            </div>
            <Button size="lg" onClick={save} disabled={saving || played === 0}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />}
              Save results
            </Button>
          </div>

          {recap.length > 0 && (
            <section className="space-y-3">
              <h3 className="section-title">Recap</h3>
              <ol className="divide-y divide-border rounded-xl border border-border bg-card">
                {recap.map(({ x, q }, i) => q && (
                  <li key={q.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <span className="tabular w-6 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground">{q.question}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{q.choices[q.answer]}</p>
                    </div>
                    <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                      x === 'none' ? 'border-border text-muted-foreground' : 'border-primary/30 bg-primary/10 text-primary')}>
                      {who(x)}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <AlertDialog open={confirmOverwrite} onOpenChange={setConfirmOverwrite}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Overwrite existing results?</AlertDialogTitle>
              <AlertDialogDescription>
                {activity.name} already has scores saved. Saving replaces them with this game's result and recalculates team totals.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={persist}>Overwrite</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <DiscardDialog open={confirmDiscard} onOpenChange={setConfirmDiscard} onConfirm={() => setGame(null)} />
      </Shell>
    );
  }

  // ---------- Question ----------
  const q = displayQuestion(game);
  if (!q) return null;
  const awardButtons: { value: Award; label: string; hint: string }[] = [
    { value: 'a', label: teamA.name, hint: '1' },
    { value: 'b', label: teamB.name, hint: '2' },
    { value: 'both', label: 'Both', hint: '3' },
    { value: 'none', label: 'Neither', hint: '0' },
  ];

  return (
    <Shell
      title={activity.name}
      onClose={onClose}
      progress={{ current: game.index + 1, total: game.queue.length }}
      actions={
        <Button variant="ghost" size="sm" onClick={() => act(endEarly)} className="text-muted-foreground">
          <Flag />
          <span className="hidden sm:inline">End early</span>
        </Button>
      }
    >
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-4 sm:gap-8 sm:px-6 sm:py-6">
        {scoreboard}

        <div className="flex flex-1 flex-col justify-center gap-6 sm:gap-8">
          <div key={q.id} className="space-y-3 duration-300 animate-in fade-in-0 slide-in-from-bottom-2">
            <span className="inline-flex rounded-full border border-border bg-surface-2 px-3 py-1 text-sm font-semibold text-muted-foreground">
              {CATEGORY_LABEL[q.category]}
            </span>
            <h2 className="text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{q.question}</h2>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
            {q.choices.map((choice, i) => {
              const correct = i === q.answer;
              return (
                <button
                  key={`${q.id}-${i}`}
                  type="button"
                  onClick={() => act(reveal)}
                  disabled={game.revealed}
                  className={cn(
                    'group flex min-h-[3.75rem] items-center gap-3 rounded-xl border px-4 py-3 text-left transition-[transform,opacity,background-color,border-color] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[5rem] sm:gap-4 sm:px-5',
                    !game.revealed && 'border-border bg-card hover:border-primary/40 hover:bg-primary/5 active:scale-[0.99]',
                    game.revealed && correct && 'border-success bg-success/10',
                    game.revealed && !correct && 'border-border bg-card opacity-40',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-semibold transition-colors duration-300 sm:h-10 sm:w-10',
                      game.revealed && correct ? 'bg-success text-primary-foreground' : 'bg-secondary text-muted-foreground group-hover:text-primary',
                    )}
                  >
                    {game.revealed && correct ? <Check className="h-4 w-4" /> : LETTERS[i]}
                  </span>
                  <span className={cn('text-base font-medium sm:text-xl', game.revealed && correct && 'text-foreground')}>{choice}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          {game.revealed ? (
            <div className="space-y-2">
              <p className="label">Who got it?</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {awardButtons.map(b => (
                  <Button
                    key={b.value}
                    variant={b.value === 'a' || b.value === 'b' ? 'default' : 'outline'}
                    size="lg"
                    onClick={() => act(g => award(g, b.value))}
                    className="min-w-0 justify-between"
                  >
                    <span className="truncate">{b.label}</span>
                    <Kbd className={cn(b.value === 'a' || b.value === 'b' ? 'border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground/80' : '')}>{b.hint}</Kbd>
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <Button size="lg" className="w-full" onClick={() => act(reveal)}>
              Reveal answer
              <Kbd className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground/80">Space</Kbd>
            </Button>
          )}
          <div className="mt-2 flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={() => act(undo)} disabled={game.index === 0} className="text-muted-foreground">
              <Undo2 />
              Undo
              <Kbd>U</Kbd>
            </Button>
            <Button variant="ghost" size="sm" onClick={doSkip} className="text-muted-foreground">
              <SkipForward />
              Skip question
              <Kbd>S</Kbd>
            </Button>
          </div>
        </div>
      </div>
    </Shell>
  );
};

export default TriviaGame;
