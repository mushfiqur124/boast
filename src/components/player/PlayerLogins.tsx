// Settings > Player logins: every participant's personal code and QR for the player site.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Eye, EyeOff, Loader2, QrCode as QrIcon, RefreshCw, RotateCcw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { formatLoginCode, playerLoginUrl, playerSiteUrl } from '@/lib/playerSession';
import { QrCode } from './QrCode';
import { PlayerAvatarSlot } from './slots';

interface LoginRow {
  participant_id: string;
  name: string;
  team_id: string;
  team_name: string;
  code: string;
  sessions: number;
  last_seen_at: string | null;
}

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast({ title: 'Copied', description: what });
  } catch {
    toast({ title: 'Could not copy', description: text });
  }
}

export default function PlayerLogins({ competitionId }: { competitionId: string }) {
  const [competitionCode, setCompetitionCode] = useState<string | null>(null);
  const [rows, setRows] = useState<LoginRow[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showCodes, setShowCodes] = useState(false);
  const [qrIndex, setQrIndex] = useState<number | null>(null);
  const [resetting, setResetting] = useState<LoginRow | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  // admin_player_logins doesn't return avatars; read them from participants (public).
  const [avatars, setAvatars] = useState<Map<string, Json | null>>(new Map());

  const load = useCallback(async () => {
    setRefreshing(true);
    const [{ data: comp }, { data, error: rpcError }] = await Promise.all([
      supabase.from('competitions').select('code').eq('id', competitionId).maybeSingle(),
      supabase.rpc('admin_player_logins', { p_competition_id: competitionId }),
    ]);
    setRefreshing(false);
    if (comp) setCompetitionCode(comp.code);
    if (rpcError) {
      console.error('Error loading player logins:', rpcError);
      setError(true);
      return;
    }
    setError(false);
    setRows(data ?? []);
    const ids = (data ?? []).map(r => r.participant_id);
    if (ids.length) {
      const { data: parts } = await supabase.from('participants').select('id, avatar').in('id', ids);
      if (parts) setAvatars(new Map(parts.map(p => [p.id, p.avatar])));
    }
  }, [competitionId]);

  useEffect(() => {
    load();
    // Keep the signed-in counts fresh while the host watches people log in.
    const id = window.setInterval(load, 20_000);
    return () => window.clearInterval(id);
  }, [load]);

  const teams = useMemo(() => {
    const out: { id: string; name: string; players: { row: LoginRow; index: number }[] }[] = [];
    (rows ?? []).forEach((row, index) => {
      let team = out.find(t => t.id === row.team_id);
      if (!team) {
        team = { id: row.team_id, name: row.team_name, players: [] };
        out.push(team);
      }
      team.players.push({ row, index });
    });
    return out;
  }, [rows]);

  const signedIn = (rows ?? []).filter(r => r.sessions > 0).length;
  const qrRow = qrIndex !== null ? rows?.[qrIndex] ?? null : null;

  const reset = async () => {
    if (!resetting) return;
    setResetBusy(true);
    const { data, error: rpcError } = await supabase.rpc('admin_reset_player_code', { p_participant_id: resetting.participant_id });
    setResetBusy(false);
    if (rpcError || !data) {
      console.error('Error resetting code:', rpcError);
      toast({ title: 'Error', description: 'Could not reset the code', variant: 'destructive' });
      return;
    }
    toast({ title: `New code for ${resetting.name}`, description: `${formatLoginCode(data)}. Their old phone is signed out.` });
    setRows(rs => rs?.map(r => (r.participant_id === resetting.participant_id ? { ...r, code: data, sessions: 0, last_seen_at: null } : r)) ?? rs);
    setResetting(null);
  };

  const siteUrl = competitionCode ? playerSiteUrl(competitionCode) : '';

  return (
    <section className="space-y-4" data-testid="player-logins">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Players</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">Player logins</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Everyone gets their own code. They scan their QR (or open the player site and type the code) once, and their
            phone stays signed in for live scores, their card and trivia. Resetting a code signs out whoever was using it.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setShowCodes(s => !s)} data-testid="toggle-codes">
            {showCodes ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {showCodes ? 'Hide codes' : 'Show codes'}
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={load} aria-label="Refresh" disabled={refreshing}>
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {siteUrl && (
        <div className="surface flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="eyebrow">Player site</p>
            <p className="truncate font-mono text-sm">{siteUrl}</p>
          </div>
          <div className="flex items-center gap-3">
            {rows && rows.length > 0 && (
              <span className="tabular text-xs text-muted-foreground">
                {signedIn} of {rows.length} signed in
              </span>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => copy(siteUrl, 'Player site link')}>
              <Copy className="h-4 w-4" /> Copy
            </Button>
          </div>
        </div>
      )}

      {error && !rows ? (
        <div className="surface flex items-center justify-between gap-3 px-4 py-4">
          <p className="text-sm text-muted-foreground">Could not load player logins.</p>
          <Button type="button" size="sm" onClick={load}>Try again</Button>
        </div>
      ) : !rows ? (
        <div className="surface flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : rows.length === 0 ? (
        <div className="surface px-4 py-8 text-center text-sm text-muted-foreground">Add players in the Draft tab and their codes show up here.</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {teams.map(team => (
            <div key={team.id} className="surface overflow-hidden">
              <div className="border-b border-border px-4 py-2.5">
                <p className="truncate text-sm font-semibold tracking-tight">{team.name}</p>
              </div>
              <ul className="divide-y divide-border">
                {team.players.map(({ row, index }) => (
                  <li key={row.participant_id} className="flex items-center gap-3 px-4 py-2.5" data-testid="player-login-row">
                    <PlayerAvatarSlot name={row.name} teamId={row.team_id} avatar={avatars.get(row.participant_id) ?? null} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{row.name}</p>
                      <p className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
                        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', row.sessions > 0 ? 'bg-success' : 'bg-muted-foreground')} />
                        {row.sessions > 0 ? `Signed in${row.sessions > 1 ? ` (${row.sessions})` : ''}` : 'Not yet'}
                      </p>
                    </div>
                    <span
                      data-testid="player-code"
                      className={cn('tabular shrink-0 font-mono text-sm font-semibold tracking-wider', !showCodes && 'text-muted-foreground')}
                    >
                      {showCodes ? formatLoginCode(row.code) : '•••-•••'}
                    </span>
                    <div className="flex shrink-0 items-center">
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`QR code for ${row.name}`} onClick={() => setQrIndex(index)}>
                        <QrIcon className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Copy login link for ${row.name}`}
                        disabled={!competitionCode}
                        onClick={() => competitionCode && copy(playerLoginUrl(competitionCode, row.code), `Login link for ${row.name}`)}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`Reset code for ${row.name}`} onClick={() => setResetting(row)}>
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* One player's QR, big enough to scan off a TV. Arrows walk through everyone. */}
      <Dialog open={!!qrRow} onOpenChange={o => !o && setQrIndex(null)}>
        <DialogContent
          className="max-w-sm"
          onKeyDown={e => {
            if (!rows || qrIndex === null) return;
            if (e.key === 'ArrowRight') setQrIndex((qrIndex + 1) % rows.length);
            if (e.key === 'ArrowLeft') setQrIndex((qrIndex - 1 + rows.length) % rows.length);
          }}
        >
          {qrRow && competitionCode && rows && qrIndex !== null && (
            <>
              <DialogHeader>
                <DialogTitle className="text-center text-2xl">{qrRow.name}</DialogTitle>
                <DialogDescription className="text-center">{qrRow.team_name}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col items-center gap-4">
                <QrCode value={playerLoginUrl(competitionCode, qrRow.code)} size={240} label={`Login QR for ${qrRow.name}`} className="border border-border" />
                <p data-testid="qr-code-text" className="tabular font-mono text-3xl font-bold tracking-[0.2em]">{formatLoginCode(qrRow.code)}</p>
                <p className="text-center text-xs text-muted-foreground">
                  Scan with the phone camera, or open <span className="font-mono text-foreground">{siteUrl.replace(/^https?:\/\//, '')}</span> and enter the code.
                </p>
                {rows.length > 1 && (
                  <div className="flex w-full items-center justify-between">
                    <Button type="button" variant="outline" size="sm" onClick={() => setQrIndex((qrIndex - 1 + rows.length) % rows.length)}>
                      <ChevronLeft className="h-4 w-4" /> Prev
                    </Button>
                    <span className="tabular text-xs text-muted-foreground">{qrIndex + 1} / {rows.length}</span>
                    <Button type="button" variant="outline" size="sm" onClick={() => setQrIndex((qrIndex + 1) % rows.length)}>
                      Next <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!resetting} onOpenChange={o => !o && !resetBusy && setResetting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset {resetting?.name}'s code?</AlertDialogTitle>
            <AlertDialogDescription>
              They get a new code and every phone signed in as {resetting?.name} is signed out. Use this if someone else got hold of their code.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => {
                e.preventDefault();
                reset();
              }}
              disabled={resetBusy}
            >
              {resetBusy && <Loader2 className="h-4 w-4 animate-spin" />} Reset code
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
