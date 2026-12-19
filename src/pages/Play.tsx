// Player view for live trivia: open the shared link, pick your name, answer on your phone.
// Players signed in to the player site (/p/<CODE>) skip the picker: their seat is claimed
// automatically with their session. PlayerHome also embeds this page (onHome).
import { SoundToggle } from '@/components/SoundToggle';
import { sfx } from '@/lib/sound';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Crown, Loader2, X } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { claimTriviaSeat, usePlayerSession } from '@/lib/playerSession';
import type { Json } from '@/integrations/supabase/types';
import { Avatar } from '@/components/avatar/Avatar';
import { registerTeamColors } from '@/components/avatar/traits';
import { LiveRecapListener } from '@/components/recap/LiveRecapListener';
import { AnswerShape } from '@/components/trivia/AnswerShape';
import { PODIUM_TIMING, fireConfetti } from '@/components/trivia/podiumFx';
import { ThemeBackdrop } from '@/components/theme/theme';
import { isThemeId, pulsePartyBackground, useApplyTheme, DEFAULT_THEME } from '@/components/theme/themeConfig';
import {
  ANSWER_STYLES, deviceId, measureClockOffset, msLeft, parseLeaderboard, parseQuestion, rankOf, teamTotals,
  type PlayerRow, type SessionRow,
} from '@/components/trivia/liveTrivia';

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

const seatKey = (sessionId: string) => `boast:play:${deviceId()}:${sessionId}`;
/** Who this device last played as in a competition, to rejoin the next game automatically. */
const lastKey = (competitionId: string) => `boast:play:last:${deviceId()}:${competitionId}`;
const readLast = (competitionId: string) => {
  try {
    return localStorage.getItem(lastKey(competitionId));
  } catch {
    return null;
  }
};
const writeLast = (competitionId: string, participantId: string | null) => {
  try {
    if (participantId) localStorage.setItem(lastKey(competitionId), participantId);
    else localStorage.removeItem(lastKey(competitionId));
  } catch {
    // Not critical: the player just picks their name again.
  }
};
const readSeat = (sessionId: string) => {
  try {
    return localStorage.getItem(seatKey(sessionId));
  } catch {
    return null;
  }
};
const writeSeat = (sessionId: string, participantId: string | null) => {
  try {
    if (participantId) localStorage.setItem(seatKey(sessionId), participantId);
    else localStorage.removeItem(seatKey(sessionId));
  } catch {
    // Storage blocked: the player picks their name again after a reload.
  }
};

const PlayGame = ({ onHome }: { onHome?: () => void }) => {
  const { code } = useParams();
  const device = useMemo(() => deviceId(), []);
  // Signed in on the player site: this phone plays as that participant, no picker.
  const playerSession = usePlayerSession(code);
  const signedInId = playerSession.status === 'signed_in' ? playerSession.identity?.participantId ?? null : null;
  const playerToken = signedInId ? playerSession.token : null;
  const signedInRef = useRef<string | null>(null);
  signedInRef.current = signedInId;
  const [joining, setJoining] = useState(false);
  const [loading, setLoading] = useState(true);
  const [competition, setCompetition] = useState<{ id: string; name: string; theme: string } | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [myChoice, setMyChoice] = useState<{ index: number; qid: string; choice: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [claimTaken, setClaimTaken] = useState<Participant | null>(null);
  const [picking, setPicking] = useState(false);
  const [clockOffset, setClockOffset] = useState(0);
  const [, setTick] = useState(0);
  const sessionRef = useRef<SessionRow | null>(null);
  sessionRef.current = session;
  const autoJoinTried = useRef(new Set<string>());
  useApplyTheme(isThemeId(competition?.theme) ? competition.theme : DEFAULT_THEME);

  // ---------- Load competition ----------
  useEffect(() => {
    if (!code) return;
    (async () => {
      const { data: comp } = await supabase.from('competitions').select('id, name, theme').eq('code', code.toUpperCase()).maybeSingle();
      if (!comp) {
        setLoading(false);
        return;
      }
      const [{ data: teamRows }, offset] = await Promise.all([
        supabase.from('teams').select('id, name').eq('competition_id', comp.id).order('created_at'),
        measureClockOffset(),
      ]);
      const ids = (teamRows ?? []).map(t => t.id);
      const { data: parts } = ids.length
        ? await supabase.from('participants').select('id, name, team_id, avatar').in('team_id', ids).order('name')
        : { data: [] as Participant[] };
      setCompetition(comp);
      registerTeamColors((teamRows ?? []).map(t => t.id));
      setTeams(teamRows ?? []);
      setParticipants(parts ?? []);
      setClockOffset(offset);
      setLoading(false);
    })();
  }, [code]);

  // ---------- Follow the latest session ----------
  const fetchSession = useCallback(async () => {
    if (!competition) return;
    const { data } = await supabase
      .from('trivia_sessions')
      .select('*')
      .eq('competition_id', competition.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setSession(prev => (prev && data && prev.id === data.id && prev.updated_at === data.updated_at ? prev : data));
  }, [competition]);

  useEffect(() => {
    if (!competition) return;
    fetchSession();
    const channel = supabase
      .channel(`trivia-play-${competition.id}-${device}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trivia_sessions', filter: `competition_id=eq.${competition.id}` }, payload => {
        if (payload.eventType === 'DELETE') {
          fetchSession();
          return;
        }
        const row = payload.new as SessionRow;
        setSession(prev => {
          // A newer session replaces the one we follow; older ones are ignored.
          if (!prev || prev.id === row.id || new Date(row.created_at) >= new Date(prev.created_at)) return row;
          return prev;
        });
      })
      .subscribe(state => {
        if (state === 'SUBSCRIBED') fetchSession();
      });
    // Safety net: phones sleep and drop sockets; a cheap poll catches up.
    const poll = window.setInterval(fetchSession, 3000);
    const onVisible = () => document.visibilityState === 'visible' && fetchSession();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [competition, device, fetchSession]);

  // ---------- Players in this session, and who I am ----------
  const sessionId = session?.id;
  const competitionId = competition?.id;
  const fetchPlayers = useCallback(async () => {
    if (!sessionId || !competitionId) return;
    const { data } = await supabase.from('trivia_players').select('*').eq('session_id', sessionId);
    if (!data) return;
    setPlayers(data);
    const seat = readSeat(sessionId);
    const mine = data.find(p => p.device_id === device);
    if (mine) {
      setMe(mine.participant_id);
      return;
    }
    setMe(null);
    if (seat) {
      // Someone else took over this seat on another phone.
      writeSeat(sessionId, null);
      if (signedInRef.current) {
        setNotice("You're playing on another phone right now.");
        return;
      }
      writeLast(competitionId, null);
      setNotice('You were signed in on another phone. Pick your name to play here instead.');
      return;
    }
    // Signed-in players are seated by their session (below), not by the last-played guess.
    if (signedInRef.current) return;
    // A new game: rejoin as whoever this phone played as last time, if that seat is free.
    const last = readLast(competitionId);
    if (last && !autoJoinTried.current.has(sessionId) && !data.some(p => p.participant_id === last)) {
      autoJoinTried.current.add(sessionId);
      const { data: result } = await supabase.rpc('trivia_claim_player', {
        p_session: sessionId, p_participant: last, p_device: device, p_force: false,
      });
      if (result === 'ok') {
        writeSeat(sessionId, last);
        setMe(last);
      }
    }
  }, [sessionId, competitionId, device]);

  useEffect(() => {
    if (!sessionId) {
      setPlayers([]);
      setMe(null);
      return;
    }
    fetchPlayers();
    const channel = supabase
      .channel(`trivia-play-players-${sessionId}-${device}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trivia_players', filter: `session_id=eq.${sessionId}` }, () => fetchPlayers())
      .subscribe();
    const poll = window.setInterval(fetchPlayers, 5000);
    return () => {
      window.clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [sessionId, device, fetchPlayers]);

  // ---------- Signed-in players: take my own seat ----------
  const sessionStatus = session?.status;
  const claimAsSignedIn = useCallback(async () => {
    if (!sessionId || !competitionId || !playerToken || !signedInId) return;
    setJoining(true);
    try {
      const result = await claimTriviaSeat(playerToken, sessionId);
      if (result === 'ok') {
        writeSeat(sessionId, signedInId);
        writeLast(competitionId, signedInId);
        setMe(signedInId);
        setNotice('');
        fetchPlayers();
      } else if (result === 'signed_out') {
        playerSession.refresh();
      } else {
        setNotice('Could not join this game. Ask the host to check your team.');
      }
    } catch (error) {
      console.error('Error joining trivia:', error);
      setNotice('Could not join. Check your connection and try again.');
    } finally {
      setJoining(false);
    }
    // playerSession.refresh is stable per competition code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, competitionId, playerToken, signedInId, fetchPlayers]);

  // Once per game: a later takeover from another phone is respected (no ping-pong).
  const seatedFor = useRef(new Set<string>());
  useEffect(() => {
    if (!sessionId || !signedInId || !playerToken || sessionStatus === 'finished') return;
    const key = `${sessionId}:${signedInId}`;
    if (seatedFor.current.has(key)) return;
    seatedFor.current.add(key);
    claimAsSignedIn();
  }, [sessionId, signedInId, playerToken, sessionStatus, claimAsSignedIn]);

  // My answer for the live question survives a reload.
  const index = session?.question_index ?? -1;
  const qid = parseQuestion(session?.question ?? null)?.id ?? '';
  useEffect(() => {
    if (!sessionId || !me || index < 0 || !qid) return;
    let cancelled = false;
    supabase
      .from('trivia_answers')
      .select('choice')
      .eq('session_id', sessionId)
      .eq('question_index', index)
      .eq('participant_id', me)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setMyChoice(prev => (data ? { index, qid, choice: data.choice } : prev?.index === index && prev.qid === qid ? prev : null));
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, me, index, qid]);

  useEffect(() => {
    setNotice('');
  }, [index, qid, session?.status]);
  useEffect(() => {
    if (session?.status === 'reveal' || session?.status === 'finished') pulsePartyBackground();
  }, [session?.status, index]);
  // A ding or a buzzer when the answer is shown (phones are muted unless the player opts in).
  useEffect(() => {
    if (session?.status !== 'reveal') return;
    const mine = myChoice?.index === index && myChoice.qid === qid ? myChoice.choice : null;
    if (mine === null) return;
    sfx(mine === session.correct ? 'correct' : 'wrong');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per reveal
  }, [session?.status, index, qid]);

  // Finale: a phone that watched the game end gets a drumroll, then its place.
  const prevStatus = useRef<string | undefined>(undefined);
  const [finale, setFinale] = useState<'static' | 'drumroll' | 'reveal'>('static');
  useEffect(() => {
    const st = session?.status;
    if (st === 'finished' && prevStatus.current && prevStatus.current !== 'finished') {
      setFinale(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'static' : 'drumroll');
    } else if (st !== 'finished') setFinale('static');
    prevStatus.current = st;
  }, [session?.status]);
  useEffect(() => {
    if (finale !== 'reveal' || !session) return;
    const board = parseLeaderboard(session.leaderboard);
    const rank = rankOf(board, me);
    if (rank >= 1 && rank <= 3) fireConfetti(rank === 1);
    // Only when the reveal starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finale]);
  useEffect(() => {
    if (finale !== 'drumroll') return;
    const id = window.setTimeout(() => setFinale('reveal'), PODIUM_TIMING.first);
    return () => window.clearTimeout(id);
  }, [finale]);
  useEffect(() => {
    setMyChoice(null);
  }, [sessionId]);

  // Countdown tick.
  useEffect(() => {
    if (session?.status !== 'question') return;
    const id = window.setInterval(() => setTick(t => t + 1), 200);
    return () => window.clearInterval(id);
  }, [session?.status]);

  // ---------- Actions ----------
  const claim = async (p: Participant, force = false) => {
    if (!session) return;
    setPicking(true);
    try {
      const { data, error } = await supabase.rpc('trivia_claim_player', {
        p_session: session.id,
        p_participant: p.id,
        p_device: device,
        p_force: force,
      });
      if (error) throw error;
      if (data === 'taken') {
        setClaimTaken(p);
        return;
      }
      if (data !== 'ok') throw new Error(String(data));
      writeSeat(session.id, p.id);
      if (competition) writeLast(competition.id, p.id);
      setMe(p.id);
      setNotice('');
      setClaimTaken(null);
      fetchPlayers();
    } catch (error) {
      console.error('Error joining trivia:', error);
      setNotice('Could not join. Check your connection and try again.');
    } finally {
      setPicking(false);
    }
  };

  const leave = async () => {
    if (!session || !me) return;
    await supabase.from('trivia_players').delete().eq('session_id', session.id).eq('participant_id', me).eq('device_id', device);
    writeSeat(session.id, null);
    if (competition) writeLast(competition.id, null);
    setMe(null);
    fetchPlayers();
  };

  const answer = async (choice: number) => {
    const s = sessionRef.current;
    const q = parseQuestion(s?.question ?? null);
    if (!s || !q || !me || s.status !== 'question' || submitting) return;
    if (myChoice?.index === s.question_index && myChoice.qid === q.id) return;
    setSubmitting(true);
    setMyChoice({ index: s.question_index, qid: q.id, choice });
    try {
      const { data, error } = await supabase.rpc('trivia_submit_answer', {
        p_session: s.id,
        p_participant: me,
        p_device: device,
        p_index: s.question_index,
        p_question: q.id,
        p_choice: choice,
      });
      if (error) throw error;
      if (data === 'ok' || data === 'already') return;
      setMyChoice(null);
      if (data === 'late') setNotice("Time's up. That one didn't count.");
      else if (data === 'not_joined') {
        setNotice(signedInRef.current ? "You're playing on another phone right now." : 'Someone else joined as you on another phone. Pick your name again.');
        fetchPlayers();
      } else setNotice('That question is closed.');
    } catch (error) {
      console.error('Error submitting answer:', error);
      setMyChoice(null);
      setNotice('Answer did not send. Tap again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- Render ----------
  if (loading || playerSession.status === 'loading') {
    return (
      <Screen>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </Screen>
    );
  }
  if (!competition) {
    return (
      <Screen>
        <h1 className="text-2xl font-semibold tracking-tight">No competition with code {code}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Check the link you were sent.</p>
      </Screen>
    );
  }
  if (!session) {
    return (
      <Screen title={competition.name} onHome={onHome}>
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Waiting for the host</h1>
        <p className="mt-2 text-sm text-muted-foreground">Trivia hasn't started yet. Keep this page open and it will appear here.</p>
      </Screen>
    );
  }

  const meP = participants.find(p => p.id === me);
  const myTeam = teams.find(t => t.id === meP?.team_id);
  const board = parseLeaderboard(session.leaderboard);
  const myEntry = board.find(e => e.participant_id === me);
  const myRank = rankOf(board, me);
  const takenBy = new Map(players.map(p => [p.participant_id, p.device_id]));

  // ---------- Pick your name ----------
  if (!meP) {
    if (session.status === 'finished') {
      return (
        <Screen title={competition.name} onHome={onHome}>
          <h1 className="text-2xl font-semibold tracking-tight">This game is over</h1>
          <p className="mt-2 text-sm text-muted-foreground">Wait here for the host to start the next one.</p>
        </Screen>
      );
    }
    if (signedInId && playerSession.identity) {
      // Signed in: no picker. Either we're taking the seat, or another phone has it.
      return (
        <Screen title={competition.name} onHome={onHome}>
          {joining || !notice ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <h1 className="mt-4 text-2xl font-semibold tracking-tight">Joining as {playerSession.identity.name}</h1>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">{notice}</h1>
              <p className="mt-2 text-sm text-muted-foreground">Move the game to this phone? The other one stops playing.</p>
              <button
                type="button"
                data-testid="play-here"
                onClick={claimAsSignedIn}
                className="mt-6 rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground"
              >
                Play on this phone
              </button>
            </>
          )}
        </Screen>
      );
    }
    return (
      <div className="min-h-[100dvh] page-bg">
        <ThemeBackdrop />
        <div className="mx-auto w-full max-w-md px-5 py-8">
          <p className="label">{competition.name}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Who are you?</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tap your name to join the trivia.{' '}
            <Link to={`/p/${code}`} className="font-medium text-foreground underline underline-offset-2">Got a player code? Sign in</Link>
          </p>
          {notice && <p className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{notice}</p>}
          <div className="mt-6 space-y-6">
            {teams.map(team => (
              <section key={team.id} className="space-y-2">
                <h2 className="text-sm font-semibold tracking-tight text-muted-foreground">{team.name}</h2>
                <div className="grid grid-cols-2 gap-2">
                  {participants.filter(p => p.team_id === team.id).map(p => {
                    const taken = takenBy.has(p.id) && takenBy.get(p.id) !== device;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        data-testid="pick-player"
                        disabled={picking}
                        onClick={() => claim(p)}
                        className={cn(
                          'flex min-h-[3.25rem] items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-base font-medium transition-colors active:scale-[0.98]',
                          taken ? 'border-border bg-surface-2 text-muted-foreground' : 'border-border bg-card hover:border-primary/40 hover:bg-primary/5',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Avatar traits={p.avatar} name={p.name} colorKey={p.team_id} size="sm" decorative />
                          <span className="truncate">{p.name}</span>
                        </span>
                        {taken && <span className="shrink-0 text-xs font-semibold">Joined</span>}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
        <AlertDialog open={!!claimTaken} onOpenChange={o => !o && setClaimTaken(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{claimTaken?.name} already joined</AlertDialogTitle>
              <AlertDialogDescription>
                Someone is playing as {claimTaken?.name} on another phone. If that's you on a new phone, take over and the other phone is signed out.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Pick someone else</AlertDialogCancel>
              <AlertDialogAction onClick={() => claimTaken && claim(claimTaken, true)}>That's me</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  const header = (
    <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
      <Avatar traits={meP.avatar} name={meP.name} colorKey={meP.team_id} size="md" decorative />
      <div className="min-w-0 flex-1">
        <p data-testid="me-name" className="truncate text-sm font-semibold tracking-tight">{meP.name}</p>
        <p className="truncate text-xs text-muted-foreground">{myTeam?.name}</p>
      </div>
      <div className="flex items-center gap-3">
        <SoundToggle />
        {onHome && (
          <button type="button" onClick={onHome} className="text-xs font-medium text-muted-foreground hover:text-foreground" data-testid="play-home">
            Scoreboard
          </button>
        )}
        <span data-testid="my-points" className="tabular rounded-full bg-secondary px-3 py-1 font-mono text-sm font-semibold">
          {(myEntry?.points ?? 0).toLocaleString()}
        </span>
        {session.status === 'lobby' && !signedInId && (
          <button type="button" onClick={leave} className="text-xs font-medium text-muted-foreground hover:text-foreground">
            Not you?
          </button>
        )}
      </div>
    </header>
  );

  const question = parseQuestion(session.question);

  // ---------- Lobby ----------
  if (session.status === 'lobby' || !question) {
    return (
      <PlayerFrame header={header}>
        <div data-testid="play-lobby" className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="relative">
            <Avatar traits={meP.avatar} name={meP.name} colorKey={meP.team_id} size="2xl" decorative />
            <span className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-background bg-success text-white">
              <Check className="h-5 w-5" />
            </span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">You're in</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Playing for <span className="font-medium text-foreground">{myTeam?.name}</span>. The first question shows up here when the host starts.
          </p>
          <p className="tabular mt-6 font-mono text-xs text-muted-foreground">{players.length} joined</p>
        </div>
      </PlayerFrame>
    );
  }

  // ---------- Finished ----------
  if (session.status === 'finished') {
    const totals = teamTotals(board, id => participants.find(p => p.id === id)?.team_id);
    const [a, b] = teams;
    const ta = a ? totals[a.id] ?? 0 : 0;
    const tb = b ? totals[b.id] ?? 0 : 0;
    const winner = ta > tb ? a : tb > ta ? b : null;
    const place = myRank || board.length + 1;
    const medal =
      place === 1 && (myEntry?.points ?? 0) > 0 ? { block: 'bg-[#ffb81c] text-[#3b2600] shadow-[0_6px_0_#a36b00]', title: 'You won!' }
      : place === 2 ? { block: 'bg-[#c9cbe0] text-[#24263a] shadow-[0_6px_0_#7d8099]', title: '2nd place!' }
      : place === 3 ? { block: 'bg-[#e0915a] text-[#3a1b06] shadow-[0_6px_0_#9a5527]', title: '3rd place!' }
      : { block: 'bg-card text-foreground', title: place <= 5 && (myEntry?.points ?? 0) > 0 ? 'Top 5!' : 'Good game' };

    if (finale === 'drumroll') {
      return (
        <PlayerFrame header={header}>
          <div data-testid="play-drumroll" className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-lg font-semibold text-muted-foreground">Final results</p>
            <h1 className="animate-drumroll text-3xl font-extrabold tracking-tight">Drumroll...</h1>
            <p className="text-sm text-muted-foreground">Eyes on the big screen.</p>
          </div>
        </PlayerFrame>
      );
    }
    const animate = finale === 'reveal';
    return (
      <PlayerFrame header={header}>
        <div data-testid="play-finished" className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-8 text-center">
          <div className={cn('flex flex-col items-center gap-3', animate && 'animate-podium-pop')}>
            <div className="relative">
              <Avatar traits={meP.avatar} name={meP.name} colorKey={meP.team_id} size="2xl" expression={place <= 3 && (myEntry?.points ?? 0) > 0 ? 'happy' : 'sad'} decorative />
              <span className={cn('absolute -bottom-2 -right-3 flex h-12 min-w-[3rem] items-center justify-center rounded-xl px-2', medal.block)}>
                <span className="font-mono text-xl font-black">#{place}</span>
              </span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">{medal.title}</h1>
            <div className="grid w-full max-w-sm grid-cols-3 gap-2">
              <div className="stat-tile" data-tone="yellow"><span className="stat-tile-value tabular">{(myEntry?.points ?? 0).toLocaleString()}</span><span className="stat-tile-label">points</span></div>
              <div className="stat-tile" data-tone="green"><span className="stat-tile-value tabular">{myEntry?.correct ?? 0}</span><span className="stat-tile-label">correct</span></div>
              <div className="stat-tile" data-tone="blue"><span className="stat-tile-value tabular">{place}<span className="stat-tile-suffix">/{Math.max(board.length, 1)}</span></span><span className="stat-tile-label">place</span></div>
            </div>
          </div>
          <div className={cn('w-full max-w-sm space-y-3', animate && 'animate-rise-in-late')}>
            <p className="flex items-center justify-center gap-2 text-lg font-bold tracking-tight">
              {winner ? (<><Crown className="h-5 w-5 text-gold" /> {winner.name} win</>) : "Teams tied"}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[{ t: a, n: ta }, { t: b, n: tb }].map(({ t, n }) => t && (
                <div key={t.id} className={cn('rounded-xl border bg-card p-4', winner?.id === t.id ? 'border-primary' : 'border-border')}>
                  <p className="truncate text-sm font-semibold">{t.name}</p>
                  <p className="tabular mt-1 font-mono text-2xl font-semibold">{n.toLocaleString()}</p>
                  <p className="text-[11px] text-muted-foreground">avg points</p>
                </div>
              ))}
            </div>
          </div>
          {onHome && (
            <button
              type="button"
              onClick={onHome}
              data-testid="play-back-home"
              className="rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground"
            >
              Back to the scoreboard
            </button>
          )}
        </div>
      </PlayerFrame>
    );
  }

  const answeredThis = myChoice?.index === index && myChoice.qid === qid ? myChoice.choice : null;

  // ---------- Reveal ----------
  if (session.status === 'reveal') {
    const correct = session.correct;
    const right = answeredThis !== null && answeredThis === correct;
    return (
      <PlayerFrame header={header}>
        <div
          data-testid="play-reveal"
          data-result={answeredThis === null ? 'none' : right ? 'correct' : 'wrong'}
          className={cn(
            'flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-white',
            answeredThis === null ? 'bg-[hsl(var(--surface-ink-2))]' : right ? 'bg-[hsl(var(--k-green))]' : 'bg-[hsl(var(--k-red))]',
          )}
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20">
            {right ? <Check className="h-9 w-9" /> : <X className="h-9 w-9" />}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{answeredThis === null ? 'No answer' : right ? 'Correct' : 'Wrong'}</h1>
          {right && <p className="tabular rounded-full bg-black/20 px-4 py-1.5 font-mono text-lg font-semibold">+{myEntry?.last ?? 0}</p>}
          {correct !== null && !right && (
            <p className="text-sm text-white/90">
              The answer was <span className="font-semibold">{question.choices[correct]}</span>
            </p>
          )}
          {myRank > 0 && <p className="text-sm text-white/90">You're #{myRank} of {board.length}</p>}
        </div>
      </PlayerFrame>
    );
  }

  // ---------- Question ----------
  const left = msLeft(session, clockOffset);
  const seconds = Math.ceil(left / 1000);
  return (
    <PlayerFrame header={header}>
      <div className="flex flex-1 flex-col gap-4 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="tabular font-mono text-xs text-muted-foreground">
              Question {index + 1} of {session.total_questions}
            </p>
            <h1 data-testid="play-question" className="mt-1 text-balance text-xl font-semibold leading-snug tracking-tight">{question.question}</h1>
          </div>
          <span
            data-testid="play-timer"
            className={cn(
              'tabular flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-4 font-mono text-lg font-semibold',
              seconds <= 5 ? 'border-destructive text-destructive' : 'border-primary',
            )}
          >
            {seconds}
          </span>
        </div>
        {notice && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{notice}</p>}
        {answeredThis !== null ? (
          <div data-testid="play-locked" className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className={cn('flex h-20 w-20 items-center justify-center rounded-2xl', ANSWER_STYLES[answeredThis].bg)}>
              <AnswerShape index={answeredThis} className="h-10 w-10" />
            </div>
            <h2 className="text-2xl font-semibold tracking-tight">Locked in</h2>
            <p className="text-sm text-muted-foreground">{question.choices[answeredThis]}</p>
            <p className="text-xs text-muted-foreground">Waiting for everyone else...</p>
          </div>
        ) : left <= 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <h2 className="text-2xl font-semibold tracking-tight">Time's up</h2>
            <p className="text-sm text-muted-foreground">Hang tight for the answer.</p>
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-2 gap-3">
            {question.choices.map((choice, i) => (
              <button
                key={`${question.id}-${i}`}
                type="button"
                data-testid="play-choice"
                onClick={() => answer(i)}
                disabled={submitting}
                className={cn(
                  'flex min-h-[7rem] flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center text-white shadow-sm transition-transform active:scale-[0.97]',
                  ANSWER_STYLES[i].bg,
                )}
              >
                <AnswerShape index={i} className="h-8 w-8" />
                <span className="text-balance text-base font-semibold leading-tight">{choice}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </PlayerFrame>
  );
};

/** /play/<CODE>: the trivia game, plus recaps popping up live when the host saves results
 *  (PlayerHome embeds the game with onHome and shows recaps itself). */
const Play = ({ onHome }: { onHome?: () => void } = {}) => {
  const { code } = useParams();
  return (
    <>
      <PlayGame onHome={onHome} />
      {!onHome && code && <LiveRecapListener competitionCode={code} />}
    </>
  );
};

function Screen({ title, children, onHome }: { title?: string; children: React.ReactNode; onHome?: () => void }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center page-bg px-6 text-center">
      <ThemeBackdrop />
      {onHome && (
        <button
          type="button"
          onClick={onHome}
          data-testid="play-home"
          className="absolute left-4 top-4 flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Scoreboard
        </button>
      )}
      {title && <p className="label mb-6">{title}</p>}
      {children}
    </div>
  );
}

function PlayerFrame({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col page-bg">
      <ThemeBackdrop />
      {header}
      {children}
    </div>
  );
}

export default Play;
