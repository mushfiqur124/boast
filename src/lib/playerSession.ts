// Player logins for the player site (/p/<CODE>) and live trivia (/play/<CODE>).
// Each participant has a short personal code (shown to the host in Settings). Entering it
// once on a phone creates a session token that stays on the device. Codes and tokens
// never come out of plain table selects: everything goes through RPCs.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { deviceId } from '@/components/trivia/liveTrivia';

export interface StoredPlayerSession {
  token: string;
  participantId: string;
}

/** Who is signed in on this device, as the server sees it. */
export interface PlayerIdentity {
  participantId: string;
  name: string;
  teamId: string;
  teamName: string;
  competitionId: string;
  competitionCode: string;
  avatar: Json | null;
}

// ---------- Codes ----------

/** Characters used in login codes: no 0/O or 1/I/L, so they read aloud and type cleanly. */
export const LOGIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LOGIN_CODE_LENGTH = 6;

/** Uppercase and strip everything but letters and digits ("kx4-29q" -> "KX429Q"). */
export function normalizeLoginCode(input: string) {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** A stored code shown as ABC-DEF. Partial input is formatted as far as it goes. */
export function formatLoginCode(code: string) {
  const c = normalizeLoginCode(code).slice(0, LOGIN_CODE_LENGTH);
  return c.length > 3 ? `${c.slice(0, 3)}-${c.slice(3)}` : c;
}

/** True when the input could be a login code (right length, only allowed characters). */
export function isLoginCodeShaped(input: string) {
  const c = normalizeLoginCode(input);
  return c.length === LOGIN_CODE_LENGTH && [...c].every(ch => LOGIN_CODE_ALPHABET.includes(ch));
}

// ---------- URLs ----------

export const playerSiteUrl = (competitionCode: string) => `${window.location.origin}/p/${competitionCode.toUpperCase()}`;

/** Link (and QR target) that signs the player straight in on the phone that opens it. */
export const playerLoginUrl = (competitionCode: string, loginCode: string) =>
  `${playerSiteUrl(competitionCode)}?login=${normalizeLoginCode(loginCode)}`;

// ---------- Device storage ----------

/**
 * Per-tab test identity: a tab opened with ?device=name (see deviceId()) also gets its own
 * player session, so one laptop can be signed in as several players. Normal phones share one.
 */
function tabIdentity(): string {
  try {
    const override = new URLSearchParams(window.location.search).get('device');
    if (override) sessionStorage.setItem('boast:device', override);
    return sessionStorage.getItem('boast:device') ?? '';
  } catch {
    return '';
  }
}

const storageKey = (competitionCode: string) => {
  const tab = tabIdentity();
  return `boast:player:${competitionCode.toUpperCase()}${tab ? `:${tab}` : ''}`;
};

export function readStoredSession(competitionCode: string): StoredPlayerSession | null {
  try {
    const raw = localStorage.getItem(storageKey(competitionCode));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<StoredPlayerSession>;
    return typeof v.token === 'string' && typeof v.participantId === 'string' ? { token: v.token, participantId: v.participantId } : null;
  } catch {
    return null;
  }
}

function writeStoredSession(competitionCode: string, session: StoredPlayerSession | null) {
  try {
    if (session) localStorage.setItem(storageKey(competitionCode), JSON.stringify(session));
    else localStorage.removeItem(storageKey(competitionCode));
  } catch {
    // Storage blocked (private mode): the player signs in again next visit.
  }
  window.dispatchEvent(new CustomEvent(SESSION_EVENT, { detail: competitionCode.toUpperCase() }));
}

const SESSION_EVENT = 'boast:player-session';

// ---------- RPCs ----------

/** Thrown by loginPlayer after too many wrong codes for this competition in a short time. */
export class TooManyAttemptsError extends Error {
  constructor() {
    super('Too many wrong codes. Wait a few minutes and try again.');
    this.name = 'TooManyAttemptsError';
  }
}

/**
 * Sign in with a personal code. Returns the new session (also stored on this device), or
 * null when the code is wrong. Throws TooManyAttemptsError when the server is throttling
 * guesses, and the raw error on network/server errors.
 */
export async function loginPlayer(competitionCode: string, loginCode: string): Promise<StoredPlayerSession | null> {
  const { data, error } = await supabase.rpc('player_login', {
    p_competition_code: competitionCode.toUpperCase(),
    p_login_code: normalizeLoginCode(loginCode),
    p_device: deviceId(),
  });
  if (error) {
    if (error.code === 'P0429' || /too_many_attempts/.test(error.message ?? '')) throw new TooManyAttemptsError();
    throw error;
  }
  const row = data?.[0];
  if (!row) return null;
  const session = { token: row.token, participantId: row.participant_id };
  writeStoredSession(competitionCode, session);
  return session;
}

/**
 * Who a token belongs to. Null means the session is gone (code reset, player removed).
 * Throws on network/server errors, so a flaky connection never signs anyone out.
 */
export async function fetchPlayerIdentity(token: string): Promise<PlayerIdentity | null> {
  const { data, error } = await supabase.rpc('player_session', { p_token: token });
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  return {
    participantId: row.participant_id,
    name: row.name,
    teamId: row.team_id,
    teamName: row.team_name,
    competitionId: row.competition_id,
    competitionCode: row.competition_code,
    avatar: row.avatar,
  };
}

/** Sign this device out of a competition. The server session is dropped best-effort. */
export async function logoutPlayer(competitionCode: string) {
  const stored = readStoredSession(competitionCode);
  writeStoredSession(competitionCode, null);
  if (stored) {
    const { error } = await supabase.rpc('player_logout', { p_token: stored.token });
    if (error) console.error('Error signing out:', error);
  }
}

/** Forget the device's session without calling the server (it is already invalid). */
export function forgetStoredSession(competitionCode: string) {
  writeStoredSession(competitionCode, null);
}

/**
 * Save the signed-in player's avatar traits. Returns false when the session is no longer
 * valid (the caller should send them back to the login screen). Throws on other errors.
 */
export async function savePlayerAvatar(token: string, avatar: Json | null): Promise<boolean> {
  const { data, error } = await supabase.rpc('player_save_avatar', { p_token: token, p_avatar: avatar });
  if (error) throw error;
  return data === true;
}

/** Take this player's seat in a live trivia session on this device. */
export async function claimTriviaSeat(token: string, sessionId: string) {
  const { data, error } = await supabase.rpc('player_claim_trivia', {
    p_token: token,
    p_session: sessionId,
    p_device: deviceId(),
  });
  if (error) throw error;
  return data as 'ok' | 'signed_out' | 'invalid' | string;
}

// ---------- Hook ----------

export type PlayerSessionStatus = 'loading' | 'signed_out' | 'signed_in';

export interface PlayerSessionState {
  status: PlayerSessionStatus;
  token: string | null;
  identity: PlayerIdentity | null;
  /** Set when the session check failed for a reason other than being signed out. */
  offline: boolean;
  /**
   * True when this device had a session that the server no longer accepts (the host reset
   * the code, the player was removed, or it expired), so the login screen can say why.
   */
  endedRemotely: boolean;
  login: (loginCode: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

/** Realtime topic admin_reset_player_code broadcasts "signed_out" on (no secrets in it). */
export const playerSessionTopic = (participantId: string) => `player-session:${participantId}`;

/**
 * The player signed in on this device for a competition. Re-checks the token on mount,
 * when the tab comes back, the moment the host resets this player's code (a Realtime
 * broadcast from admin_reset_player_code), and every 15 s as a fallback.
 * Keeps showing the last known identity while offline.
 */
export function usePlayerSession(competitionCode: string | undefined): PlayerSessionState {
  const code = competitionCode?.toUpperCase() ?? '';
  const [token, setToken] = useState<string | null>(() => (code ? readStoredSession(code)?.token ?? null : null));
  const [identity, setIdentity] = useState<PlayerIdentity | null>(null);
  const [status, setStatus] = useState<PlayerSessionStatus>(() => (token ? 'loading' : 'signed_out'));
  const [offline, setOffline] = useState(false);
  const [endedRemotely, setEndedRemotely] = useState(false);

  const check = useCallback(async () => {
    if (!code) return;
    const stored = readStoredSession(code);
    setToken(stored?.token ?? null);
    if (!stored) {
      setIdentity(null);
      setStatus('signed_out');
      return;
    }
    try {
      const who = await fetchPlayerIdentity(stored.token);
      setOffline(false);
      // A token from another competition (shouldn't happen, keys are per code) counts as signed out.
      if (!who || who.competitionCode.toUpperCase() !== code) {
        setEndedRemotely(true);
        forgetStoredSession(code);
        setIdentity(null);
        setToken(null);
        setStatus('signed_out');
        return;
      }
      setIdentity(who);
      setEndedRemotely(false);
      setStatus('signed_in');
    } catch (error) {
      console.error('Error checking player session:', error);
      setOffline(true);
      // Keep whatever we showed before; if nothing yet, stay on loading until the next try.
      setStatus(s => (s === 'signed_in' ? s : 'loading'));
    }
  }, [code]);

  useEffect(() => {
    check();
    const onVisible = () => document.visibilityState === 'visible' && check();
    const onChange = (e: Event) => (e as CustomEvent<string>).detail === code && check();
    const onStorage = (e: StorageEvent) => e.key === storageKey(code) && check();
    // Fallback for when the reset broadcast is missed (socket down): a visible tab re-checks
    // every 15 s; hidden tabs skip the poll and re-check the moment they become visible.
    const id = window.setInterval(() => document.visibilityState === 'visible' && check(), 15_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(SESSION_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(SESSION_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [check, code]);

  // "Reset code" on the admin page broadcasts to this player's topic: re-check right away.
  // The broadcast only triggers a check; player_session() decides whether we are signed out.
  const participantId = identity?.participantId ?? null;
  useEffect(() => {
    if (!participantId) return;
    let joined = false;
    const channel = supabase
      .channel(playerSessionTopic(participantId), { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'signed_out' }, () => {
        check();
      })
      .subscribe(state => {
        if (state !== 'SUBSCRIBED') return;
        // Rejoined after a dropped connection: a reset sent meanwhile was missed, so check now.
        if (joined) check();
        joined = true;
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [participantId, check]);

  // Retry sooner while the first check is failing.
  useEffect(() => {
    if (!offline || status !== 'loading') return;
    const id = window.setTimeout(check, 4000);
    return () => window.clearTimeout(id);
  }, [offline, status, check]);

  const login = useCallback(
    async (loginCode: string) => {
      const session = await loginPlayer(code, loginCode);
      if (!session) return false;
      await check();
      return true;
    },
    [code, check],
  );

  const logout = useCallback(async () => {
    setEndedRemotely(false);
    await logoutPlayer(code);
  }, [code]);

  return { status, token, identity, offline, endedRemotely, login, logout, refresh: check };
}
