// The player site: /p/<CODE>. Players sign in once with their personal code and get a
// read-only, phone-first view of the competition: live team totals, standings, recent
// results, their own card, live trivia (pops in when the host opens a game) and recaps.
// The host's admin page stays at /competition/<CODE>.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowRight, Crown, Film, Loader2, LogOut, Pencil, Play as PlayIcon, Trophy, WifiOff, Zap } from 'lucide-react';
import { AnswerShape } from '@/components/trivia/AnswerShape';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ThemeBackdrop } from '@/components/theme/theme';
import { isThemeId, useApplyTheme, type ThemeId, DEFAULT_THEME } from '@/components/theme/themeConfig';
import {
  AVATAR_EDITOR_READY, AvatarEditorSlot, PlayerAvatarSlot, RecapPlayerSlot, type RecapRow,
} from '@/components/player/slots';
import { formatLabel, ordinal } from '@/lib/activityFormat';
import { parseRecapScript } from '@/components/recap/buildRecap';
import { mergeRecapRow } from '@/lib/recapRow';
import {
  formatLoginCode, isLoginCodeShaped, normalizeLoginCode, TooManyAttemptsError, usePlayerSession, type PlayerIdentity,
} from '@/lib/playerSession';
import { registerTeamColors, teamColor } from '@/components/avatar/traits';
import { FinalCard } from '@/components/player/FinalCard';
import { PlayerProfileSheet } from '@/components/player/PlayerProfileSheet';
import { StatsSection } from '@/components/player/PlayerStats';
import { byWins, computePlayerStats, computeTeamStats, type PlayerStats } from '@/lib/playerStats';
import { fetchScoringRules, type ScoringRules } from '@/lib/teamScores';
import Play from './Play';

type Team = Pick<Tables<'teams'>, 'id' | 'name' | 'captain' | 'total_score' | 'created_at'>;
type Participant = Pick<Tables<'participants'>, 'id' | 'name' | 'team_id' | 'avatar'>;
type Activity = Pick<Tables<'activities'>, 'id' | 'name' | 'type' | 'format' | 'completed' | 'winner' | 'created_at' | 'unit' | 'individual_bonuses'>;
type Score = Pick<Tables<'scores'>, 'activity_id' | 'team_id' | 'participant_id' | 'points_earned' | 'score_type' | 'individual_score' | 'value' | 'created_at'>;
type Match = Pick<Tables<'matches'>, 'activity_id' | 'player1_id' | 'player2_id' | 'player1b_id' | 'player2b_id' | 'winner_id'>;
type Competition = Pick<Tables<'competitions'>, 'id' | 'name' | 'code' | 'theme' | 'status'>;
type TriviaSession = Pick<Tables<'trivia_sessions'>, 'id' | 'status' | 'updated_at' | 'created_at'>;

interface Board {
  teams: Team[];
  participants: Participant[];
  activities: Activity[];
  scores: Score[];
  matches: Match[];
  rules: ScoringRules | null;
}

/** A recap this recent pops up when the phone catches up on it (tab was asleep). */
const RECAP_FRESH_MS = 10 * 60 * 1000;

function recapTime(at: string): number {
  // Realtime may send timestamps without a zone; they are UTC.
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(at) ? at : `${at}Z`);
  return Number.isFinite(t) ? t : 0;
}
/** A lobby or question left open longer than this is treated as abandoned. */
const TRIVIA_STALE_MS = 6 * 60 * 60 * 1000;

const isLiveTrivia = (s: TriviaSession | null) =>
  !!s && s.status !== 'finished' && Date.now() - new Date(s.updated_at).getTime() < TRIVIA_STALE_MS;

/** Applies the theme; keyed by view so it re-applies after an embedded page unmounts. */
function ThemeApplier({ theme }: { theme: ThemeId }) {
  useApplyTheme(theme);
  return null;
}

// ---------- Derived standings ----------

interface RecentResult {
  activity: Activity;
  at: string;
  teamPoints: { teamId: string; points: number }[];
}

function recentResults(board: Board): RecentResult[] {
  return board.activities
    .filter(a => a.completed)
    .map(activity => {
      const rows = board.scores.filter(s => s.activity_id === activity.id && s.score_type === 'team' && s.team_id);
      const at = rows.reduce((m, s) => (s.created_at > m ? s.created_at : m), activity.created_at);
      return { activity, at, teamPoints: rows.map(s => ({ teamId: s.team_id!, points: s.points_earned })) };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

// ---------- Page ----------

const PlayerHome = () => {
  const { code: rawCode } = useParams();
  const code = (rawCode ?? '').toUpperCase();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const player = usePlayerSession(code);

  const [competition, setCompetition] = useState<Competition | null>(null);
  const [compState, setCompState] = useState<'loading' | 'found' | 'missing' | 'error'>('loading');

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    supabase
      .from('competitions')
      .select('id, name, code, theme, status')
      .eq('code', code)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error('Error loading competition:', error);
          setCompState('error');
          return;
        }
        setCompetition(data);
        setCompState(data ? 'found' : 'missing');
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  // Theme changes in Settings reach open phones live (and on return, in case the socket slept).
  const competitionId = competition?.id;
  useEffect(() => {
    if (!competitionId) return;
    const refetch = () =>
      supabase
        .from('competitions')
        .select('id, name, code, theme, status')
        .eq('id', competitionId)
        .maybeSingle()
        .then(({ data }) => {
          if (data) setCompetition(c => (c && c.theme === data.theme && c.name === data.name && c.status === data.status ? c : data));
        });
    const channel = supabase
      .channel(`player-comp-${competitionId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'competitions', filter: `id=eq.${competitionId}` }, payload => {
        const row = payload.new as Partial<Competition>;
        // Theme and name changes, and the host ending the competition (final card).
        setCompetition(c => (c ? { ...c, theme: row.theme ?? c.theme, name: row.name ?? c.name, status: row.status ?? c.status } : c));
      })
      .subscribe();
    const onVisible = () => document.visibilityState === 'visible' && refetch();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [competitionId]);

  const theme: ThemeId = isThemeId(competition?.theme) ? competition.theme : DEFAULT_THEME;

  // ---------- QR / link sign-in: /p/CODE?login=ABCDEF ----------
  const urlLogin = searchParams.get('login');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const urlLoginTried = useRef(false);
  const { login } = player;

  const submitLogin = useCallback(
    async (loginCode: string) => {
      setLoggingIn(true);
      setLoginError('');
      try {
        const ok = await login(loginCode);
        if (!ok) setLoginError("That code doesn't match anyone here. Check it with the host.");
        return ok;
      } catch (error) {
        if (error instanceof TooManyAttemptsError) {
          setLoginError('Too many wrong codes on this competition. Wait a few minutes, then try again.');
          return false;
        }
        console.error('Error signing in:', error);
        setLoginError('Could not reach the server. Check your connection and try again.');
        return false;
      } finally {
        setLoggingIn(false);
      }
    },
    [login],
  );

  useEffect(() => {
    if (!urlLogin || urlLoginTried.current || compState !== 'found') return;
    urlLoginTried.current = true;
    // A scanned QR always signs in as its owner, even if this phone was someone else.
    submitLogin(urlLogin).finally(() => navigate(`/p/${code}`, { replace: true }));
  }, [urlLogin, compState, submitLogin, navigate, code]);

  // ---------- Render gates ----------
  if (compState === 'loading' || (urlLogin && loggingIn)) {
    return (
      <Centered>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground motion-reduce:animate-none" />
      </Centered>
    );
  }
  if (compState === 'missing' || compState === 'error' || !competition) {
    return (
      <Centered>
        <h1 className="text-3xl font-extrabold tracking-tight">
          {compState === 'error' ? "Can't reach the scoreboard" : `No competition with code ${code}`}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {compState === 'error' ? 'Check your connection and reload.' : 'Check the link the host sent you.'}
        </p>
      </Centered>
    );
  }

  if (player.status === 'loading') {
    return (
      <>
        <ThemeApplier theme={theme} />
        <Centered>
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground motion-reduce:animate-none" />
          {player.offline && <p className="mt-3 text-sm text-muted-foreground">Can't reach the server. Retrying…</p>}
        </Centered>
      </>
    );
  }

  if (player.status === 'signed_out' || !player.identity || !player.token) {
    return (
      <>
        <ThemeApplier theme={theme} />
        <LoginScreen
          competition={competition}
          busy={loggingIn}
          error={loginError}
          notice={player.endedRemotely ? "You've been signed out on this phone. The host may have reset your code: ask them for the new one." : ''}
          onSubmit={submitLogin}
        />
      </>
    );
  }

  return (
    <SignedInHome
      competition={competition}
      theme={theme}
      identity={player.identity}
      token={player.token}
      offline={player.offline}
      onLogout={player.logout}
      onRefreshIdentity={player.refresh}
    />
  );
};

// ---------- Login ----------

const SHAPE_FILL = {
  red: 'fill-[hsl(var(--k-red))]',
  blue: 'fill-[hsl(var(--k-blue))]',
  yellow: 'fill-[hsl(var(--k-yellow))]',
  green: 'fill-[hsl(var(--k-green))]',
} as const;

function LoginScreen({
  competition, busy, error, notice, onSubmit,
}: {
  competition: Competition;
  busy: boolean;
  error: string;
  /** Why the player is here again, e.g. their session was ended by a code reset. */
  notice?: string;
  onSubmit: (code: string) => Promise<boolean>;
}) {
  const [value, setValue] = useState('');
  const ready = isLoginCodeShaped(value);
  const lastAuto = useRef('');

  const submit = () => {
    if (!ready || busy) return;
    onSubmit(value);
  };

  // Typing the 6th character signs in straight away (once per distinct code).
  useEffect(() => {
    const norm = normalizeLoginCode(value);
    if (isLoginCodeShaped(norm) && lastAuto.current !== norm && !busy) {
      lastAuto.current = norm;
      onSubmit(norm);
    }
  }, [value, busy, onSubmit]);

  return (
    <div className="min-h-[100dvh] page-bg">
      <ThemeBackdrop />
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-sm flex-col justify-center px-5 py-10">
        <div className="mb-4 flex gap-2" aria-hidden>
          {(['red', 'blue', 'yellow', 'green'] as const).map((tone, i) => (
            <AnswerShape key={tone} index={i} className={cn('h-8 w-8', SHAPE_FILL[tone])} />
          ))}
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight">Prove it's you</h1>
        <p className="mt-3">
          <span className="chip">{competition.name}</span>
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Enter the code the host gave you. You only do this once on this phone.
        </p>
        {notice && !error && (
          <p role="status" data-testid="login-notice" className="mt-4 rounded-xl bg-primary p-3 text-sm font-semibold text-primary-foreground shadow-[0_4px_0_hsl(var(--edge-ink)/0.35)]">
            {notice}
          </p>
        )}
        <form
          className="surface mt-6 space-y-4 p-5"
          onSubmit={e => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor="player-code" className="label block">Your code</label>
          <Input
            id="player-code"
            data-testid="player-code-input"
            value={formatLoginCode(value)}
            onChange={e => setValue(normalizeLoginCode(e.target.value).slice(0, 6))}
            placeholder="KX4-P9M"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            autoCorrect="off"
            spellCheck={false}
            maxLength={7}
            autoFocus
            aria-invalid={!!error}
            className="h-14 text-center font-mono text-2xl font-semibold tracking-[0.3em] md:text-2xl"
          />
          {error && (
            <p role="alert" data-testid="login-error" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="h-14 w-full text-lg font-extrabold" disabled={!ready || busy} data-testid="player-login-submit">
            {busy ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /> : <ArrowRight className="h-5 w-5" />}
            Sign in
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          No code? The host finds it under Settings, Player logins. Or scan your QR.
        </p>
      </div>
    </div>
  );
}

// ---------- Signed in ----------

function SignedInHome({
  competition, theme, identity, token, offline, onLogout, onRefreshIdentity,
}: {
  competition: Competition;
  theme: ThemeId;
  identity: PlayerIdentity;
  token: string;
  offline: boolean;
  onLogout: () => Promise<void>;
  onRefreshIdentity: () => Promise<void>;
}) {
  const [board, setBoard] = useState<Board | null>(null);
  const [trivia, setTrivia] = useState<TriviaSession | null>(null);
  const [view, setView] = useState<'home' | 'trivia'>('home');
  const dismissedTrivia = useRef(new Set<string>());
  const poppedTrivia = useRef(new Set<string>());
  const [recaps, setRecaps] = useState<RecapRow[]>([]);
  const [openRecap, setOpenRecap] = useState<{ id: string; live: boolean } | null>(null);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [showAllResults, setShowAllResults] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const competitionId = competition.id;

  // ---------- Board data ----------
  const loadBoard = useCallback(async () => {
    const [{ data: teams, error: e1 }, { data: activities, error: e2 }] = await Promise.all([
      supabase.from('teams').select('id, name, captain, total_score, created_at').eq('competition_id', competitionId).order('created_at').order('id'),
      supabase.from('activities').select('id, name, type, format, completed, winner, created_at, unit, individual_bonuses').eq('competition_id', competitionId).order('created_at'),
    ]);
    if (e1 || e2) {
      console.error('Error loading scoreboard:', e1 ?? e2);
      return;
    }
    const teamIds = (teams ?? []).map(t => t.id);
    const activityIds = (activities ?? []).filter(a => a.completed).map(a => a.id);
    const [{ data: participants }, { data: scores }, { data: matches }, rules] = await Promise.all([
      teamIds.length
        ? supabase.from('participants').select('id, name, team_id, avatar').in('team_id', teamIds).order('name')
        : Promise.resolve({ data: [] as Participant[] }),
      activityIds.length
        ? supabase
            .from('scores')
            .select('activity_id, team_id, participant_id, points_earned, score_type, individual_score, value, created_at')
            .in('activity_id', activityIds)
        : Promise.resolve({ data: [] as Score[] }),
      activityIds.length
        ? supabase
            .from('matches')
            .select('activity_id, player1_id, player2_id, player1b_id, player2b_id, winner_id')
            .in('activity_id', activityIds)
        : Promise.resolve({ data: [] as Match[] }),
      // Bonus sizes for player points; the defaults when the host never changed them.
      fetchScoringRules(competitionId).catch(() => null),
    ]);
    registerTeamColors((teams ?? []).map(t => t.id));
    setBoard({
      teams: teams ?? [], activities: activities ?? [], participants: participants ?? [], scores: scores ?? [],
      matches: matches ?? [], rules,
    });
  }, [competitionId]);

  const fetchTrivia = useCallback(async () => {
    const { data } = await supabase
      .from('trivia_sessions')
      .select('id, status, updated_at, created_at')
      .eq('competition_id', competitionId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setTrivia(prev => (prev && data && prev.id === data.id && prev.status === data.status && prev.updated_at === data.updated_at ? prev : data));
  }, [competitionId]);

  // Newest recap this page has seen (null until the first load). A sleeping tab misses
  // realtime inserts, so every fetch (tab visible again, poll, resubscribe) compares against
  // it and pops up the latest one if it is new and recent: the phone never sits on a stale recap.
  // Times are compared as epoch ms: realtime and REST format created_at differently
  // (with and without a "+00:00" suffix), so string comparison is unreliable. Ids already
  // popped up never pop up again.
  const newestRecapAt = useRef<number | null>(null);
  const poppedRecaps = useRef(new Set<string>());
  const noteRecap = useCallback((row: RecapRow, popup: boolean) => {
    const prev = newestRecapAt.current;
    const at = recapTime(row.created_at);
    if (prev !== null && at <= prev) return;
    newestRecapAt.current = at;
    if (poppedRecaps.current.has(row.id)) return;
    if (popup && prev !== null && Date.now() - at < RECAP_FRESH_MS) {
      poppedRecaps.current.add(row.id);
      setOpenRecap({ id: row.id, live: true });
    }
  }, []);

  const fetchRecaps = useCallback(async () => {
    const { data, error } = await supabase
      .from('recaps')
      .select('*')
      .eq('competition_id', competitionId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) {
      console.error('Error loading recaps:', error);
      return;
    }
    setRecaps(data ?? []);
    if (data?.[0]) noteRecap(data[0], true);
    else if (newestRecapAt.current === null) newestRecapAt.current = 0;
  }, [competitionId, noteRecap]);

  // Realtime: team totals and activities change on every save; debounce bursts of writes.
  useEffect(() => {
    loadBoard();
    fetchTrivia();
    fetchRecaps();
    let timer: number | undefined;
    const reload = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(loadBoard, 400);
    };
    const channel = supabase
      .channel(`player-home-${competitionId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'teams', filter: `competition_id=eq.${competitionId}` }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities', filter: `competition_id=eq.${competitionId}` }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trivia_sessions', filter: `competition_id=eq.${competitionId}` }, () => fetchTrivia())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'recaps', filter: `competition_id=eq.${competitionId}` }, payload => {
        const row = payload.new as RecapRow;
        setRecaps(rs => [row, ...rs.filter(r => r.id !== row.id)].slice(0, 20));
        // A fresh recap pops up over whatever the player is looking at.
        const at = recapTime(row.created_at);
        if (newestRecapAt.current === null || at > newestRecapAt.current) newestRecapAt.current = at;
        if (poppedRecaps.current.has(row.id)) return;
        poppedRecaps.current.add(row.id);
        setOpenRecap({ id: row.id, live: true });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'recaps', filter: `competition_id=eq.${competitionId}` }, payload => {
        // Realtime UPDATEs omit unchanged TOASTed columns (the big payload jsonb), so merge
        // into the row we already have instead of replacing it.
        const row = payload.new as Partial<RecapRow> & { id: string };
        setRecaps(rs => rs.map(r => (r.id === row.id ? mergeRecapRow(r, row) : r)));
      })
      .subscribe(state => {
        if (state === 'SUBSCRIBED') {
          loadBoard();
          fetchTrivia();
          fetchRecaps();
        }
      });
    // Safety net: phones sleep and drop sockets.
    const poll = window.setInterval(() => {
      loadBoard();
      fetchTrivia();
      fetchRecaps();
    }, 30_000);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      loadBoard();
      fetchTrivia();
      fetchRecaps();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [competitionId, loadBoard, fetchTrivia, fetchRecaps]);

  // Trivia pops in by itself when the host opens a game (once per game; "Scoreboard" dismisses it).
  const liveTrivia = isLiveTrivia(trivia);
  useEffect(() => {
    if (liveTrivia && trivia && !dismissedTrivia.current.has(trivia.id)) {
      setView('trivia');
      // A new game beats an old recap: never leave the lobby hidden behind one (once per game,
      // so recaps that arrive mid-game still show).
      if (!poppedTrivia.current.has(trivia.id)) {
        poppedTrivia.current.add(trivia.id);
        setOpenRecap(null);
      }
    }
  }, [liveTrivia, trivia]);

  const leaveTrivia = useCallback(() => {
    if (trivia) dismissedTrivia.current.add(trivia.id);
    setView('home');
    window.scrollTo(0, 0);
  }, [trivia]);

  // ---------- Derived ----------
  const sortedTeams = useMemo(() => [...(board?.teams ?? [])].sort((a, b) => b.total_score - a.total_score), [board]);
  const colourOf = useMemo(() => {
    // Same colours as the admin screens and recaps (teamColorMap over all teams).
    const ids = new Set((board?.teams ?? []).map(t => t.id));
    return (id: string | null | undefined) => (id && ids.has(id) ? teamColor(id) : '#4b4f63');
  }, [board]);
  // Player portal stats: recomputed whenever the live board reloads.
  const statsById = useMemo(() => (board ? computePlayerStats(board) : new Map<string, PlayerStats>()), [board]);
  const stats = useMemo(() => [...statsById.values()].sort(byWins), [statsById]);
  const results = useMemo(() => (board ? recentResults(board) : []), [board]);
  const me = board?.participants.find(p => p.id === identity.participantId);
  const myStat = statsById.get(identity.participantId) ?? null;
  const myTeam = sortedTeams.find(t => t.id === (me?.team_id ?? identity.teamId));
  const myTeamStats = useMemo(
    () => (board && myTeam ? computeTeamStats(board, statsById, myTeam.id) : null),
    [board, statsById, myTeam],
  );
  const avatarOf = useCallback(
    (id: string) => {
      const row = board?.participants.find(p => p.id === id);
      return row ? row.avatar : id === identity.participantId ? identity.avatar : null;
    },
    [board, identity.participantId, identity.avatar],
  );
  const profile = profileId ? statsById.get(profileId) ?? null : null;
  const profileTeam = profile ? sortedTeams.find(t => t.id === profile.participant.team_id) ?? null : null;
  const myTeamRank = myTeam ? 1 + sortedTeams.filter(t => t.total_score > myTeam.total_score).length : 0;
  const leader = sortedTeams[0];
  const gap = myTeam && leader
    ? myTeam.id === leader.id
      ? myTeam.total_score - (sortedTeams[1]?.total_score ?? myTeam.total_score)
      : leader.total_score - myTeam.total_score
    : 0;
  const activityName = (id: string | null) => board?.activities.find(a => a.id === id)?.name ?? null;
  const recapOpen = openRecap ? recaps.find(r => r.id === openRecap.id) ?? null : null;
  // Lead winner of each recap, for the replay list.
  const recapHeroes = useMemo(() => new Map(recaps.map(r => [r.id, parseRecapScript(r.payload)?.heroes[0] ?? null])), [recaps]);
  const avatar = me ? me.avatar : identity.avatar;

  const recapLayer = recapOpen && (
    <RecapPlayerSlot recap={recapOpen} live={openRecap?.live ?? false} onClose={() => setOpenRecap(null)} />
  );

  // ---------- Trivia view: the existing player game, already signed in ----------
  if (view === 'trivia') {
    return (
      <>
        <ThemeApplier key="trivia" theme={theme} />
        <Play onHome={leaveTrivia} />
        {recapLayer}
      </>
    );
  }

  const ended = competition.status === 'ended';
  const completedCount = board?.activities.filter(a => a.completed).length ?? 0;
  const totalCount = board?.activities.length ?? 0;

  return (
    <div className="min-h-[100dvh] page-bg" data-testid="player-home">
      <ThemeApplier key="home" theme={theme} />
      <ThemeBackdrop />

      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 py-3">
          <PlayerAvatarSlot name={identity.name} teamId={identity.teamId} avatar={avatar} size={36} color={board ? colourOf(me?.team_id ?? identity.teamId) : undefined} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-extrabold tracking-tight" data-testid="player-name">{identity.name}</p>
            <p className="truncate text-xs text-muted-foreground">{competition.name}</p>
          </div>
          {offline && <WifiOff className="h-4 w-4 text-muted-foreground" aria-label="Offline" />}
          <Button type="button" variant="ghost" size="icon" aria-label="Sign out" onClick={() => setConfirmLogout(true)}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md space-y-5 px-4 pb-16 pt-4">
        {liveTrivia && (
          <button
            type="button"
            data-testid="trivia-live-banner"
            onClick={() => setView('trivia')}
            data-tone="yellow"
            className="answer-btn w-full"
          >
            <Zap className="h-6 w-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-lg font-extrabold leading-tight">Trivia is live</span>
              <span className="block truncate text-sm font-semibold">Tap to jump back in</span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0" />
          </button>
        )}

        {!board ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground motion-reduce:animate-none" />
          </div>
        ) : (
          <>
            {ended && (
              <FinalCard
                teams={sortedTeams}
                participants={board.participants}
                me={{ id: identity.participantId, name: identity.name, teamId: me?.team_id ?? identity.teamId, avatar }}
                colourOf={colourOf}
              />
            )}

            {/* Your card. The avatar slot is filled by the avatar rig. */}
            <section className="surface p-4" data-testid="your-card">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <PlayerAvatarSlot name={identity.name} teamId={me?.team_id ?? identity.teamId} avatar={avatar} size={72} color={colourOf(me?.team_id ?? identity.teamId)} />
                  {AVATAR_EDITOR_READY && (
                    <button
                      type="button"
                      onClick={() => setEditingAvatar(true)}
                      aria-label="Edit avatar"
                      className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_2px_0_hsl(var(--edge-ink)/0.35)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-3xl font-extrabold tracking-tight">{identity.name}</h1>
                  <p className="mt-1.5">
                    <span className="chip max-w-full">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colourOf(myTeam?.id) }} />
                      <span className="truncate">{myTeam?.name ?? identity.teamName}</span>
                      {myTeam && myTeam.captain === identity.name && <Crown className="h-3.5 w-3.5 shrink-0 text-gold" aria-label="Captain" />}
                    </span>
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <StatTile label="Team pts" value={myTeam?.total_score ?? 0} tone="blue" />
                <StatTile label="Your pts" value={myStat?.points ?? 0} tone="red" />
                <StatTile label="Wins" value={myStat?.wins ?? 0} tone="green" />
              </div>
              {myTeam && sortedTeams.length > 1 && (
                <p className="mt-4 text-base font-semibold" data-testid="team-position">
                  {gap === 0
                    ? myTeamRank === 1
                      ? ended ? 'Dead level at the finish.' : "Dead level at the top. Nobody's safe."
                      : `Level with ${leader?.name}.`
                    : myTeamRank === 1
                      ? ended
                        ? `${myTeam.name} won by ${gap}.`
                        : `${myTeam.name} lead by ${gap}. Don't get comfortable.`
                      : ended
                        ? `${myTeam.name} finished ${ordinal(myTeamRank)}, ${gap} behind ${leader?.name}.`
                        : `${myTeam.name} are ${ordinal(myTeamRank)}, ${gap} behind ${leader?.name}.`}
                </p>
              )}
              {AVATAR_EDITOR_READY && (
                <Button type="button" variant="outline" className="mt-4 w-full" onClick={() => setEditingAvatar(true)} data-testid="edit-avatar">
                  <Pencil className="h-4 w-4" /> {avatar ? 'Edit your avatar' : 'Make your avatar'}
                </Button>
              )}
            </section>

            {/* Team totals: scoreboard bars straight on the page, the leader in the loud colour */}
            <section className="space-y-3" data-testid="team-totals">
              <div className="flex items-center justify-between gap-3">
                <h2 className="section-title">{ended ? 'Final standings' : 'Team totals'}</h2>
                <span className="chip tabular">
                  {completedCount}/{totalCount} done
                </span>
              </div>
              {sortedTeams.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No teams yet.</p>
              ) : (
                <ol className="space-y-2.5">
                  {sortedTeams.map((team, i) => {
                    const rank = 1 + sortedTeams.filter(t => t.total_score > team.total_score).length;
                    const mine = team.id === myTeam?.id;
                    const leading = rank === 1 && i === 0 && team.total_score > 0;
                    return (
                      <li key={team.id} className="score-row" data-leader={leading || undefined} data-testid="team-total-row">
                        <span className="score-row-rank tabular">{rank}</span>
                        <div className="min-w-0 flex-1">
                          <h3 className="score-row-name">
                            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: colourOf(team.id) }} aria-hidden />
                            <span className="min-w-0 truncate">{team.name}</span>
                            {leading && <Crown className="score-row-crown" aria-label="Leading" />}
                          </h3>
                          {mine && (
                            <p className="score-row-players">Your team</p>
                          )}
                        </div>
                        <span className="score-row-score tabular">
                          {team.total_score}
                          <span className="score-row-unit">pts</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {/* Player portal stats: you, your team, anyone. Tapping a player opens their profile. */}
            <StatsSection
              me={myStat}
              team={myTeamStats}
              captain={myTeam?.captain}
              teams={sortedTeams}
              players={statsById}
              colourOf={colourOf}
              avatarOf={avatarOf}
              meId={identity.participantId}
              onOpen={setProfileId}
            />

            {/* Recent results */}
            <section className="surface p-4" data-testid="recent-results">
              <h2 className="section-title">What just happened</h2>
              {results.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Nothing's been played yet. Enjoy the peace.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {(showAllResults ? results : results.slice(0, 4)).map(r => {
                    const recap = recaps.find(x => x.activity_id === r.activity.id);
                    return (
                      <li key={r.activity.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-base font-bold">{r.activity.name}</p>
                            <p className="mt-1 flex flex-wrap gap-1.5">
                              <span className="chip">{formatLabel(r.activity.format)}</span>
                              <span className="text-xs font-medium text-muted-foreground">{formatDistanceToNowStrict(new Date(r.at), { addSuffix: true })}</span>
                            </p>
                          </div>
                          {recap && (
                            <Button type="button" size="sm" variant="outline" className="h-8 shrink-0" onClick={() => setOpenRecap({ id: recap.id, live: false })}>
                              <PlayIcon className="h-3.5 w-3.5" /> Recap
                            </Button>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {r.activity.winner && (
                            <span className="mr-1 flex items-center gap-1 text-sm font-bold">
                              <Trophy className="h-3.5 w-3.5 text-gold" /> {r.activity.winner}
                            </span>
                          )}
                          {r.teamPoints
                            .slice()
                            .sort((a, b) => b.points - a.points)
                            .map(tp => (
                              <span key={tp.teamId} className="chip tabular">
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: colourOf(tp.teamId) }} />
                                {board.teams.find(t => t.id === tp.teamId)?.name ?? 'Team'} {tp.points > 0 ? '+' : ''}{tp.points}
                              </span>
                            ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {results.length > 4 && (
                <Button type="button" variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setShowAllResults(s => !s)}>
                  {showAllResults ? 'Show fewer' : `Show all ${results.length}`}
                </Button>
              )}
            </section>

            {/* Player standings: the same scoreboard bars, wins as the big number */}
            <section className="space-y-3" data-testid="player-standings">
              <h2 className="section-title">Who's carrying</h2>
              {stats.every(s => s.played === 0) ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No individual events finished yet.</p>
              ) : (
                <ol className="space-y-2.5">
                  {stats.map(s => {
                    const place = 1 + stats.filter(o => o.wins > s.wins || (o.wins === s.wins && o.podiums > s.podiums)).length;
                    const mine = s.participant.id === identity.participantId;
                    return (
                      <li key={s.participant.id}>
                      <button
                        type="button"
                        onClick={() => setProfileId(s.participant.id)}
                        className="score-row w-full !gap-3 !px-4 text-left"
                        data-leader={(place === 1 && s.wins > 0) || undefined}
                        data-testid={mine ? 'my-standing' : undefined}
                      >
                        <span className="score-row-rank tabular !w-6 !text-2xl">{place}</span>
                        <PlayerAvatarSlot name={s.participant.name} teamId={s.participant.team_id} avatar={avatarOf(s.participant.id)} size={36} color={colourOf(s.participant.team_id)} />
                        <span className="min-w-0 flex-1">
                          <span className="score-row-name !text-lg">
                            <span className="min-w-0 truncate">{s.participant.name}</span>
                          </span>
                          <span className="score-row-players flex flex-wrap gap-x-3">
                            {mine && <span className="font-extrabold">You</span>}
                            <span className="tabular">{s.podiums} {s.podiums === 1 ? 'podium' : 'podiums'}</span>
                            <span className="tabular">{s.played} played</span>
                          </span>
                        </span>
                        <span className="score-row-score tabular">
                          {s.wins}
                          <span className="score-row-unit">{s.wins === 1 ? 'win' : 'wins'}</span>
                        </span>
                      </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {/* Recaps. Rows open in the recap player slot; new ones pop up on their own. */}
            <section className="surface p-4" data-testid="recaps">
              <h2 className="section-title">Replays</h2>
              {recaps.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Recaps show up here after each event.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {recaps.map(r => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setOpenRecap({ id: r.id, live: false })}
                        className="flex w-full items-center gap-3 py-2.5 text-left"
                        data-testid="recap-row"
                      >
                        {recapHeroes.get(r.id) ? (
                          <PlayerAvatarSlot
                            name={recapHeroes.get(r.id)!.name}
                            teamId={recapHeroes.get(r.id)!.teamId}
                            avatar={recapHeroes.get(r.id)!.hasAvatar ? (recapHeroes.get(r.id)!.traits as unknown as Json) : null}
                            color={colourOf(recapHeroes.get(r.id)!.teamId)}
                            size={36}
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <Film className="h-4 w-4" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-bold">{activityName(r.activity_id) ?? 'Recap'}</span>
                          <span className="block truncate text-xs text-muted-foreground">{r.caption ?? formatDistanceToNowStrict(new Date(r.created_at), { addSuffix: true })}</span>
                        </span>
                        <PlayIcon className="h-5 w-5 shrink-0 text-primary" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>

      {recapLayer}

      <PlayerProfileSheet
        stats={profile}
        team={profileTeam}
        teamRank={profileTeam ? 1 + sortedTeams.filter(t => t.total_score > profileTeam.total_score).length : 0}
        captain={!!profile && !!profileTeam && profileTeam.captain.trim().toLowerCase() === profile.participant.name.trim().toLowerCase()}
        avatar={profile ? avatarOf(profile.participant.id) : null}
        color={colourOf(profile?.participant.team_id)}
        self={profile?.participant.id === identity.participantId}
        onClose={() => setProfileId(null)}
      />

      <AvatarEditorSlot
        open={editingAvatar}
        onClose={() => setEditingAvatar(false)}
        token={token}
        identity={identity}
        onSaved={() => {
          setEditingAvatar(false);
          onRefreshIdentity();
          loadBoard();
        }}
        onSignedOut={() => {
          setEditingAvatar(false);
          onRefreshIdentity();
        }}
      />

      <AlertDialog open={confirmLogout} onOpenChange={setConfirmLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out?</AlertDialogTitle>
            <AlertDialogDescription>You'll need your code (or your QR) to get back in on this phone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction onClick={() => onLogout()} data-testid="confirm-logout">Sign out</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatTile({ label, value, tone }: { label: string; value: number; tone: 'red' | 'blue' | 'yellow' | 'green' }) {
  return (
    <div className="stat-tile" data-tone={tone}>
      <span className="stat-tile-value tabular !text-[1.875rem]">{value}</span>
      <span className="stat-tile-label">{label}</span>
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center page-bg px-6 text-center">
      <ThemeBackdrop />
      {children}
    </div>
  );
}

export default PlayerHome;
