// Host screen for live (Kahoot-style) trivia. This browser drives the session row;
// players' phones follow it over Supabase Realtime and answer through an RPC.
import { music, sfx } from '@/lib/sound';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Crown, Flag, Loader2, Play, RotateCcw, Share2, SkipForward, Smartphone, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { cn } from '@/lib/utils';
import { CATEGORY_LABEL, type TriviaCategory } from '@/data/trivia';
import {
  DEFAULT_SCORING_RULES, fetchScoringRules, saveActivityResults, tiePoints, winLossTeamScores, type ScoringRules,
} from '@/lib/teamScores';
import { QUESTION_BY_ID, loadUsed, markUsed, newGame, replacementFor, shuffle, type CategoryMix } from './triviaState';
import {
  ANSWER_STYLES, applyAnswers, liveHostKey, measureClockOffset, msLeft, parseHostState, parseLeaderboard, parseQuestion,
  playUrl, rankOf, teamTotals, type AnswerRow, type HostState, type LiveQuestion, type PlayerRow, type SessionRow,
} from './liveTrivia';
import { AnswerShape } from './AnswerShape';
import Podium, { type PodiumEntry } from './Podium';
import { DiscardDialog, Kbd, Shell } from './TriviaShell';
import { pulsePartyBackground } from '@/components/theme/themeConfig';
import { Avatar } from '@/components/avatar/Avatar';
import { registerTeamColors, teamColor } from '@/components/avatar/traits';
import { playerSiteUrl } from '@/lib/playerSession';

interface Team {
  id: string;
  name: string;
}
interface Participant {
  id: string;
  name: string;
  team_id: string;
  avatar: Json | null;
}

export interface LiveSetup {
  count: number;
  categories: TriviaCategory[];
  /** Optional share per category; when set it decides the categories. */
  mix?: CategoryMix;
  durationMs: number;
}

/** Answers that land within this long after the timer still count (the RPC allows 1.5s). */
const LATE_GRACE_MS = 1600;

const readKey = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const writeKey = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    // Storage blocked: the host just can't resume after a reload.
  }
};

/** A question in this session's shuffled choice order, with its answer index. */
function hostQuestion(hs: HostState, index: number): (LiveQuestion & { answer: number }) | null {
  const q = QUESTION_BY_ID.get(hs.queue[index]);
  if (!q) return null;
  const order = hs.orders[q.id] ?? [0, 1, 2, 3];
  return { id: q.id, category: q.category, question: q.question, choices: order.map(i => q.choices[i]), answer: order.indexOf(q.answer) };
}

const LiveTriviaHost = ({
  activity,
  competitionId,
  teams,
  setup,
  onClose,
  onSaved,
  onExit,
}: {
  activity: { id: string; name: string };
  competitionId: string;
  teams: Team[];
  /** Start a new session with these settings when there is none to resume. */
  setup?: LiveSetup;
  onClose: () => void;
  onSaved: () => void;
  /** Leave live mode (the session was discarded or could not be found). */
  onExit: () => void;
}) => {
  const [session, setSession] = useState<SessionRow | null>(null);
  const [code, setCode] = useState('');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [answers, setAnswers] = useState<AnswerRow[]>([]);
  const [clockOffset, setClockOffset] = useState(0);
  const [rules, setRules] = useState<ScoringRules>(DEFAULT_SCORING_RULES);
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [copied, setCopied] = useState(false);
  const initStarted = useRef(false);
  // The podium show plays when this screen watched the game end; a resumed finished game skips it.
  const sawLive = useRef(false);
  const [finaleDone, setFinaleDone] = useState(false);
  const transition = useRef(false);

  const sessionId = session?.id;
  const hs = useMemo(() => (session ? parseHostState(session.host_state) : null), [session]);
  const board = useMemo(() => (session ? parseLeaderboard(session.leaderboard) : []), [session]);
  // Same team colours as every other screen (registered before any avatar renders).
  useMemo(() => registerTeamColors(teams.map(t => t.id)), [teams]);
  const teamA = teams.find(t => t.id === hs?.teamIds[0]) ?? teams[0];
  const teamB = teams.find(t => t.id === hs?.teamIds[1]) ?? teams[1];
  const participantById = useMemo(() => new Map(participants.map(p => [p.id, p])), [participants]);
  const playerIds = useMemo(() => players.map(p => p.participant_id), [players]);
  const status = session?.status;
  const index = session?.question_index ?? -1;
  const current = useMemo(
    () => answers.filter(a => a.question_index === index && playerIds.includes(a.participant_id)),
    [answers, index, playerIds],
  );

  // ---------- Load or create the session ----------
  useEffect(() => {
    if (initStarted.current) return;
    initStarted.current = true;
    (async () => {
      try {
        const [{ data: comp }, { data: parts }, offset] = await Promise.all([
          supabase.from('competitions').select('code').eq('id', competitionId).single(),
          supabase.from('participants').select('id, name, team_id, avatar').in('team_id', teams.map(t => t.id)).order('created_at'),
          measureClockOffset(),
        ]);
        setCode(comp?.code ?? '');
        setParticipants(parts ?? []);
        setClockOffset(offset);

        let row: SessionRow | null = null;
        const savedId = readKey(liveHostKey(activity.id));
        if (savedId) {
          const { data } = await supabase.from('trivia_sessions').select('*').eq('id', savedId).maybeSingle();
          row = data;
        }
        if (!row && setup && teams.length === 2) {
          const game = newGame([teams[0].id, teams[1].id], setup.categories, setup.count, loadUsed(competitionId), setup.mix);
          const host: HostState = { teamIds: game.teamIds, categories: game.categories, queue: game.queue, orders: game.orders, skipped: [], revealed: 0 };
          const { data, error } = await supabase
            .from('trivia_sessions')
            .insert({
              competition_id: competitionId,
              activity_id: activity.id,
              status: 'lobby',
              total_questions: game.queue.length,
              duration_ms: setup.durationMs,
              host_state: host as unknown as Json,
            })
            .select()
            .single();
          if (error) throw error;
          row = data;
        }
        if (!row) {
          writeKey(liveHostKey(activity.id), null);
          onExit();
          return;
        }
        writeKey(liveHostKey(activity.id), row.id);
        setSession(row);
      } catch (error) {
        console.error('Error starting live trivia:', error);
        toast({ title: 'Error', description: 'Could not start live trivia', variant: 'destructive' });
        onExit();
      }
    })();
    fetchScoringRules(competitionId).then(setRules).catch(err => console.error('Error loading scoring rules:', err));
  }, [activity.id, competitionId, teams, setup, onExit]);

  // ---------- Realtime: who joined, who answered ----------
  const refetchPlayers = useCallback(async () => {
    if (!sessionId) return;
    const { data } = await supabase.from('trivia_players').select('*').eq('session_id', sessionId).order('joined_at');
    if (data) setPlayers(data);
  }, [sessionId]);
  const refetchAnswers = useCallback(async () => {
    if (!sessionId) return;
    const { data } = await supabase.from('trivia_answers').select('*').eq('session_id', sessionId);
    if (data) setAnswers(data);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    const channel = supabase
      .channel(`trivia-host-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trivia_players', filter: `session_id=eq.${sessionId}` }, () => {
        refetchPlayers();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'trivia_answers', filter: `session_id=eq.${sessionId}` }, payload => {
        const a = payload.new as AnswerRow;
        setAnswers(prev =>
          prev.some(x => x.question_index === a.question_index && x.participant_id === a.participant_id) ? prev : [...prev, a],
        );
      })
      .subscribe(state => {
        if (state === 'SUBSCRIBED') {
          refetchPlayers();
          refetchAnswers();
        }
      });
    // Safety net for missed events (deletes are not filterable, sleeping laptops drop sockets).
    const poll = window.setInterval(() => {
      refetchPlayers();
      refetchAnswers();
    }, 4000);
    return () => {
      window.clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [sessionId, refetchPlayers, refetchAnswers]);

  useEffect(() => {
    if (status === 'reveal' || status === 'finished') pulsePartyBackground();
    if (status && status !== 'finished') sawLive.current = true;
    if (status === 'finished' && !sawLive.current) setFinaleDone(true);
  }, [status, index]);

  // Game-show music per phase; a sting when the answer is revealed.
  useEffect(() => {
    if (status === 'lobby') music.play('lobby');
    else if (status === 'question') music.play('question');
    else if (status === 'reveal') { music.stop(0.2); sfx('sting'); }
    else music.stop();
  }, [status, index]);
  useEffect(() => () => music.stop(), []);

  // Timer tick while a question is live.
  useEffect(() => {
    if (status !== 'question') return;
    const id = window.setInterval(() => setTick(t => t + 1), 200);
    return () => window.clearInterval(id);
  }, [status]);

  // ---------- Transitions ----------
  const update = useCallback(
    async (patch: Partial<SessionRow>) => {
      if (!sessionId) return false;
      const { data, error } = await supabase.from('trivia_sessions').update(patch).eq('id', sessionId).select().single();
      if (error || !data) {
        console.error('Error updating trivia session:', error);
        toast({ title: 'Connection problem', description: 'That change did not reach players. Try again.', variant: 'destructive' });
        return false;
      }
      setSession(data);
      return true;
    },
    [sessionId],
  );

  /** Run one transition at a time so auto-reveal and a click never double up. */
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    if (transition.current) return;
    transition.current = true;
    setBusy(true);
    try {
      await fn();
    } finally {
      transition.current = false;
      setBusy(false);
    }
  }, []);

  const startQuestion = useCallback(
    (i: number, host: HostState) => {
      const q = hostQuestion(host, i);
      if (!q) return Promise.resolve(false);
      const { answer: _answer, ...question } = q;
      return update({
        status: 'question',
        question_index: i,
        question: question as unknown as Json,
        correct: null,
        host_state: host as unknown as Json,
      });
    },
    [update],
  );

  const reveal = useCallback(
    () =>
      run(async () => {
        if (!session || !hs || session.status !== 'question') return;
        const q = hostQuestion(hs, session.question_index);
        if (!q) return;
        // Close answers first: submits lock the session row, so once this lands every
        // accepted answer is committed and the read below sees it.
        if (!(await update({ answers_closed: true }))) return;
        // Read answers from the database: it is the source of truth, not what the socket delivered.
        const { data } = await supabase
          .from('trivia_answers')
          .select('*')
          .eq('session_id', session.id)
          .eq('question_index', session.question_index);
        const rows = (data ?? []).filter(a => playerIds.includes(a.participant_id));
        const leaderboard = applyAnswers(board, rows, q.answer, session.duration_ms, playerIds);
        await update({
          status: 'reveal',
          correct: q.answer,
          leaderboard: leaderboard as unknown as Json,
          host_state: { ...hs, revealed: session.question_index + 1 } as unknown as Json,
        });
      }),
    [run, session, hs, board, playerIds, update],
  );

  const next = useCallback(
    () =>
      run(async () => {
        if (!session || !hs) return;
        const i = session.status === 'lobby' ? 0 : session.question_index + 1;
        if (i >= hs.queue.length) await update({ status: 'finished' });
        else await startQuestion(i, hs);
      }),
    [run, session, hs, update, startQuestion],
  );

  const skip = useCallback(
    () =>
      run(async () => {
        if (!session || !hs || session.status !== 'question') return;
        const i = session.question_index;
        const used = loadUsed(competitionId);
        const [replacement] = replacementFor(hs.queue[i], hs.categories as TriviaCategory[], used, new Set([...hs.queue, ...hs.skipped]));
        if (!replacement) {
          toast({ title: 'No more questions', description: 'Every question in these categories is already in this game.' });
          return;
        }
        const queue = [...hs.queue];
        const skipped = [...hs.skipped, queue[i]];
        queue[i] = replacement;
        const host: HostState = { ...hs, queue, skipped, orders: { ...hs.orders, [replacement]: shuffle([0, 1, 2, 3]) } };
        // Close answers before clearing them so none land on the replacement question.
        if (!(await update({ answers_closed: true }))) return;
        await supabase.from('trivia_answers').delete().eq('session_id', session.id).eq('question_index', i);
        setAnswers(prev => prev.filter(a => a.question_index !== i));
        await startQuestion(i, host);
      }),
    [run, session, hs, competitionId, startQuestion, update],
  );

  const endEarly = useCallback(() => run(() => update({ status: 'finished' })), [run, update]);

  // Auto-reveal when everyone has answered or the clock (plus grace) runs out.
  const left = session && status === 'question' ? msLeft(session, clockOffset) : 0;
  const everyoneIn = playerIds.length > 0 && current.length >= playerIds.length;
  const secLeft = status === 'question' ? Math.ceil(left / 1000) : 0;
  const lastTick = useRef(0);
  useEffect(() => {
    if (status !== 'question' || secLeft <= 0 || secLeft > 5 || lastTick.current === secLeft) return;
    lastTick.current = secLeft;
    sfx('tickUrgent');
  }, [status, secLeft]);
  useEffect(() => { lastTick.current = 0; }, [index]);
  useEffect(() => {
    if (status !== 'question' || busy || !session?.question_started_at) return;
    const deadline = new Date(session.question_started_at).getTime() + session.duration_ms + LATE_GRACE_MS;
    const wait = everyoneIn ? 400 : deadline - (Date.now() + clockOffset);
    const id = window.setTimeout(reveal, Math.max(0, wait));
    return () => window.clearTimeout(id);
  }, [status, busy, session, everyoneIn, clockOffset, reveal]);

  // ---------- Save / discard ----------
  const teamOf = useCallback((pid: string) => participantById.get(pid)?.team_id, [participantById]);
  const totals = useMemo(() => teamTotals(board, teamOf), [board, teamOf]);
  const totalA = teamA ? totals[teamA.id] ?? 0 : 0;
  const totalB = teamB ? totals[teamB.id] ?? 0 : 0;

  const persist = async () => {
    if (!session || !hs || !teamA || !teamB) return;
    setSaving(true);
    try {
      const winner = totalA > totalB ? teamA : totalB > totalA ? teamB : null;
      await saveActivityResults({
        activityId: activity.id,
        teamIds: teams.map(t => t.id),
        scoreInserts: winLossTeamScores(activity.id, [teamA, teamB], winner?.id ?? null, rules, { [teamA.id]: totalA, [teamB.id]: totalB }),
        winner: winner?.name ?? '',
      });
      markUsed(competitionId, [...hs.queue.slice(0, hs.revealed), ...hs.skipped]);
      writeKey(liveHostKey(activity.id), null);
      toast({
        title: 'Trivia saved',
        description: winner
          ? `${winner.name} take ${activity.name}, ${Math.max(totalA, totalB).toLocaleString()} to ${Math.min(totalA, totalB).toLocaleString()}.`
          : `${activity.name} ends level.`,
      });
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

  const discard = async () => {
    if (session) {
      // Players hear about the update (deletes carry no competition_id to filter on), then it goes.
      await supabase.from('trivia_sessions').update({ status: 'finished' }).eq('id', session.id);
      await supabase.from('trivia_sessions').delete().eq('id', session.id);
    }
    writeKey(liveHostKey(activity.id), null);
    onExit();
  };

  // ---------- Keyboard ----------
  const keyState = useRef({ status, busy, confirm: false, next, reveal, skip });
  keyState.current = { status, busy, confirm: confirmOverwrite || confirmDiscard, next, reveal, skip };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keyState.current;
      if (k.confirm || k.busy || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      let handled = true;
      if (e.key === ' ' || e.key === 'Enter') {
        if (k.status === 'question') k.reveal();
        else if (k.status === 'lobby' || k.status === 'reveal') k.next();
        else handled = false;
      } else if ((e.key === 's' || e.key === 'S') && k.status === 'question') k.skip();
      else handled = false;
      if (handled) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---------- Render ----------
  if (!session || !hs || !teamA || !teamB) {
    return (
      <Shell title={activity.name} onClose={onClose}>
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Setting up live trivia...
        </div>
      </Shell>
    );
  }

  const url = code ? playUrl(code) : '';
  const nameOf = (pid: string) => participantById.get(pid)?.name ?? 'Unknown';
  const avatarOf = (pid: string) => participantById.get(pid)?.avatar ?? null;
  const joined = new Set(playerIds);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast({ title: 'Copy failed', description: url });
    }
  };
  const shareLink = () => {
    navigator.share?.({ title: activity.name, text: `Join ${activity.name} and pick your name`, url }).catch(() => {});
  };

  const joinBar = (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Smartphone className="h-3.5 w-3.5" />
      <span>
        Join at <span className="font-mono font-medium text-foreground">{url.replace(/^https?:\/\//, '')}</span>
      </span>
      <span className="chip tabular">{players.length} playing</span>
    </div>
  );

  const teamBar = (
    <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 sm:gap-3">
      {[{ team: teamA, n: totalA }, { team: teamB, n: totalB }].map(({ team, n }, i) => {
        const leading = n > (i === 0 ? totalB : totalA);
        return (
          <div
            key={team.id}
            className={cn(
              'flex min-w-0 items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2.5 sm:px-4 sm:py-3',
              leading ? 'border-primary/40' : 'border-border',
              i === 1 && 'order-3 flex-row-reverse text-right',
            )}
          >
            <div className="min-w-0 truncate text-sm font-semibold tracking-tight sm:text-base">{team.name}</div>
            <span className={cn('tabular font-mono text-xl font-semibold tracking-tight sm:text-3xl', leading ? 'text-primary' : 'text-foreground')}>
              {n.toLocaleString()}
            </span>
          </div>
        );
      })}
      <div className="order-2 flex items-center"><span className="vs-badge">vs</span></div>
    </div>
  );

  // ---------- Lobby ----------
  if (status === 'lobby') {
    return (
      <Shell title={activity.name} onClose={onClose}>
        <div className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-5 py-8 sm:py-12">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <div className="space-y-5 rounded-2xl border border-border bg-card p-6 sm:p-8">
              <p className="label">Join on your phone</p>
              <p className="font-mono text-xl font-semibold tracking-tight sm:text-3xl">
                <span className="break-all">{url.replace(/^https?:\/\//, '').replace(/[^/]+$/, '')}</span>
                <span className="whitespace-nowrap text-primary">{code}</span>
              </p>
              <p className="text-xs text-muted-foreground">Team scores are the average points of each team's players, so uneven numbers are fair.</p>
              <p className="text-sm text-muted-foreground">
                Signed in on the player site (<span className="font-mono font-medium text-foreground">{code ? playerSiteUrl(code).replace(/^https?:\/\//, '') : '/p/'}</span>)? The game opens on your phone by itself, no name picking. Everyone else: open the link above and tap your name. Keep the page open; questions show up the moment they go live.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={copyLink} variant="outline">
                  {copied ? <Check /> : <Copy />}
                  {copied ? 'Copied' : 'Copy link'}
                </Button>
                {typeof navigator !== 'undefined' && 'share' in navigator && (
                  <Button onClick={shareLink} variant="outline">
                    <Share2 />
                    Share
                  </Button>
                )}
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
                  <Users className="h-4 w-4" /> Players
                </h3>
                <span className="tabular font-mono text-xs text-muted-foreground">
                  {players.length} of {participants.length} joined
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[teamA, teamB].map(team => (
                  <div key={team.id} className="rounded-xl border border-border bg-card p-3">
                    <p className="mb-2 truncate text-sm font-semibold tracking-tight">{team.name}</p>
                    <ul className="space-y-1">
                      {participants.filter(p => p.team_id === team.id).map(p => (
                        <li
                          key={p.id}
                          data-testid="lobby-player"
                          data-joined={joined.has(p.id)}
                          className={cn('flex items-center gap-2 text-sm', joined.has(p.id) ? 'text-foreground' : 'text-muted-foreground/60')}
                        >
                          <Avatar traits={p.avatar} name={p.name} colorKey={p.team_id} size="sm" decorative className={joined.has(p.id) ? '' : 'grayscale'} />
                          <span className="min-w-0 flex-1 truncate">{p.name}</span>
                          <span className={cn('h-2 w-2 shrink-0 rounded-full', joined.has(p.id) ? 'bg-success' : 'bg-border')} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={() => setConfirmDiscard(true)}>
                <RotateCcw />
                Cancel game
              </Button>
              <span className="hidden text-xs text-muted-foreground md:inline">
                {hs.queue.length} question{hs.queue.length === 1 ? '' : 's'}, {Math.round(session.duration_ms / 1000)}s each
              </span>
            </div>
            <Button size="lg" onClick={next} disabled={busy || players.length === 0}>
              {busy ? <Loader2 className="animate-spin" /> : <Play />}
              {players.length === 0 ? 'Waiting for players' : `Start with ${players.length} player${players.length === 1 ? '' : 's'}`}
              <Kbd className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground/80">Space</Kbd>
            </Button>
          </div>
        </div>
        <DiscardDialog open={confirmDiscard} onOpenChange={setConfirmDiscard} onConfirm={discard} />
      </Shell>
    );
  }

  // ---------- Finished ----------
  if (status === 'finished') {
    const winner = totalA > totalB ? teamA : totalB > totalA ? teamB : null;
    const pts = (team: Team) => (winner === null ? tiePoints(rules) : winner.id === team.id ? rules.teamWin : rules.teamLoss);
    const podium: PodiumEntry[] = board.slice(0, 3).map(e => ({
      id: e.participant_id,
      name: nameOf(e.participant_id),
      team: teams.find(t => t.id === teamOf(e.participant_id))?.name,
      points: e.points,
      correct: e.correct,
      rank: rankOf(board, e.participant_id),
      avatar: participantById.get(e.participant_id)?.avatar ?? null,
      colorKey: teamOf(e.participant_id) ?? null,
    }));
    return (
      <Shell title={activity.name} onClose={onClose}>
        <div className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-5 py-8 sm:py-12">
          {podium.length > 0 && <Podium entries={podium} instant={!sawLive.current} onDone={() => setFinaleDone(true)} />}
          <div className={cn('space-y-8', finaleDone ? 'animate-rise-in' : 'invisible')}>
          <div className="space-y-3 text-center">
            <p className="label">{hs.revealed === hs.queue.length ? 'Final' : `Ended after ${hs.revealed} of ${hs.queue.length}`}</p>
            {winner ? (
              <h2 className="flex items-center justify-center gap-3 text-3xl font-semibold tracking-tight sm:text-5xl">
                <Crown className="h-8 w-8 shrink-0 text-gold sm:h-10 sm:w-10" />
                <span className="min-w-0 truncate">{winner.name} win</span>
              </h2>
            ) : (
              <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">It's a tie</h2>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[{ team: teamA, n: totalA }, { team: teamB, n: totalB }].map(({ team, n }) => {
              const won = winner?.id === team.id;
              return (
                <div key={team.id} className={cn('rounded-2xl border bg-card p-5 text-center sm:p-6', won ? 'border-primary/40 bg-primary/5' : 'border-border')}>
                  <div className="truncate text-sm font-semibold tracking-tight sm:text-base">{team.name}</div>
                  <div className={cn('tabular mt-2 font-mono text-4xl font-semibold tracking-tight sm:text-6xl', won ? 'text-primary' : 'text-foreground')}>{n.toLocaleString()}</div>
                  <div className="label mt-1">avg points</div>
                  <div className="tabular mt-4 border-t border-border pt-3 font-mono text-sm text-muted-foreground">
                    <span className={cn('font-medium', pts(team) > 0 ? 'text-success' : 'text-foreground')}>+{pts(team)}</span> pts
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
            <Button variant="outline" size="lg" onClick={() => setConfirmDiscard(true)}>
              <RotateCcw />
              Discard
            </Button>
            <Button size="lg" onClick={save} disabled={saving || hs.revealed === 0}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />}
              Save results
            </Button>
          </div>
          <Leaderboard board={board} nameOf={nameOf} avatarOf={avatarOf} teamOf={teamOf} teamA={teamA} />
          </div>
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
        <DiscardDialog open={confirmDiscard} onOpenChange={setConfirmDiscard} onConfirm={discard} />
      </Shell>
    );
  }

  // ---------- Question / reveal ----------
  const q = hostQuestion(hs, index);
  if (!q) return null;
  const revealed = status === 'reveal';
  const seconds = Math.ceil(left / 1000);
  const counts = [0, 1, 2, 3].map(c => current.filter(a => a.choice === c).length);
  const isLast = index + 1 >= hs.queue.length;

  return (
    <Shell
      title={activity.name}
      onClose={onClose}
      progress={{ current: index + 1, total: hs.queue.length }}
      actions={
        <Button variant="ghost" size="sm" onClick={endEarly} disabled={busy} className="text-muted-foreground">
          <Flag />
          <span className="hidden sm:inline">End early</span>
        </Button>
      }
    >
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-4 sm:gap-6 sm:px-6 sm:py-6">
        {teamBar}
        <div className="flex flex-1 flex-col justify-center gap-6">
          <div className="flex items-start justify-between gap-4">
            <div key={q.id} className="min-w-0 space-y-3 duration-300 animate-in fade-in-0 slide-in-from-bottom-2">
              <span className="inline-flex rounded-full border border-border bg-surface-2 px-3 py-1 text-sm font-semibold text-muted-foreground">
                {CATEGORY_LABEL[q.category as TriviaCategory] ?? q.category}
              </span>
              <h2 data-testid="host-question" className="text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">{q.question}</h2>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-1">
              <div
                data-testid="host-timer"
                className={cn(
                  'tabular flex h-16 w-16 items-center justify-center rounded-full border-4 font-mono text-2xl font-semibold sm:h-20 sm:w-20 sm:text-3xl',
                  revealed ? 'border-border text-muted-foreground' : seconds <= 5 ? 'border-destructive text-destructive' : 'border-primary text-foreground',
                )}
              >
                {revealed ? <Check className="h-7 w-7" /> : seconds}
              </div>
              <span data-testid="host-answered" className="tabular font-mono text-xs text-muted-foreground">
                {current.length}/{players.length} in
              </span>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
            {q.choices.map((choice, i) => {
              const correct = i === q.answer;
              const style = ANSWER_STYLES[i];
              return (
                <div
                  key={`${q.id}-${i}`}
                  data-testid="host-choice"
                  data-correct={revealed ? String(correct) : undefined}
                  className={cn(
                    'relative flex min-h-[3.75rem] items-center gap-3 overflow-hidden rounded-xl px-4 py-3 text-white transition-[transform,opacity,background-color] duration-300 sm:min-h-[5rem] sm:gap-4 sm:px-5',
                    style.bg,
                    revealed && !correct && 'opacity-30',
                    revealed && correct && 'ring-4 ring-offset-2 ring-offset-background ' + style.ring,
                  )}
                >
                  <AnswerShape index={i} className="h-6 w-6 sm:h-7 sm:w-7" />
                  <span className="min-w-0 flex-1 text-base font-semibold sm:text-xl">{choice}</span>
                  {revealed && (
                    <span className="tabular flex items-center gap-1.5 font-mono text-lg font-semibold">
                      {correct && <Check className="h-5 w-5" />}
                      {counts[i]}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {!revealed && players.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {players.map(p => {
                const answered = current.some(a => a.participant_id === p.participant_id);
                return (
                  <span
                    key={p.participant_id}
                    className={cn(
                      'flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-3 text-xs font-semibold transition-colors',
                      answered ? 'border-transparent bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground',
                    )}
                  >
                    <Avatar traits={participantById.get(p.participant_id)?.avatar} name={nameOf(p.participant_id)} colorKey={teamOf(p.participant_id)} size="xs" decorative />
                    {nameOf(p.participant_id)}
                  </span>
                );
              })}
            </div>
          )}

          {revealed && <Leaderboard board={board} nameOf={nameOf} avatarOf={avatarOf} teamOf={teamOf} teamA={teamA} limit={5} showLast />}
        </div>

        <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-2 rounded-2xl border border-border bg-card p-2 pl-3 sm:static">
          {revealed ? (
            <>
              <div className="min-w-0">{joinBar}</div>
              <Button size="lg" onClick={next} disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                {isLast ? 'See final results' : 'Next question'}
                <Kbd className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground/80">Space</Kbd>
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={skip} disabled={busy} className="text-muted-foreground">
                <SkipForward />
                Skip question
                <Kbd>S</Kbd>
              </Button>
              <Button size="lg" variant="outline" onClick={reveal} disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                Reveal now
                <Kbd>Space</Kbd>
              </Button>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
};

function Leaderboard({
  board,
  nameOf,
  avatarOf,
  teamOf,
  teamA,
  limit,
  showLast,
}: {
  board: ReturnType<typeof parseLeaderboard>;
  nameOf: (id: string) => string;
  avatarOf: (id: string) => Json | null;
  teamOf: (id: string) => string | undefined;
  teamA: Team;
  limit?: number;
  showLast?: boolean;
}) {
  const rows = limit ? board.slice(0, limit) : board;
  if (rows.length === 0) return null;
  return (
    <section className="space-y-2">
      <h3 className="section-title">Leaderboard</h3>
      <ol data-testid="leaderboard" className="divide-y divide-border rounded-xl border border-border bg-card">
        {rows.map(e => (
          <li key={e.participant_id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span className="tabular w-5 shrink-0 font-mono text-xs text-muted-foreground">{rankOf(board, e.participant_id)}</span>
            <Avatar traits={avatarOf(e.participant_id)} name={nameOf(e.participant_id)} colorKey={teamOf(e.participant_id)} size="sm" decorative />
            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-foreground" style={{ background: teamColor(teamOf(e.participant_id) ?? teamA.id) }} aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium">{nameOf(e.participant_id)}</span>
            {showLast && e.last > 0 && <span className="tabular font-mono text-xs text-success">+{e.last}</span>}
            <span className="tabular w-16 text-right font-mono font-semibold">{e.points.toLocaleString()}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default LiveTriviaHost;
