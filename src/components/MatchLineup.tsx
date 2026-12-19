import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, Crown, Pencil, Plus, RotateCcw, Swords, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { Json } from '@/integrations/supabase/types';
import { Avatar } from './avatar/Avatar';
import {
  matchReady, newMatchId, parseLineupText, sideTeam, tallyLineup,
  type LineupMatch, type Stage,
} from '@/lib/matchLineup';

export interface LineupParticipant { id: string; name: string; team_id: string; avatar?: Json | null }
interface LineupTeam { id: string; name: string }

interface Props {
  matches: LineupMatch[];
  onChange: (next: LineupMatch[]) => void;
  participants: LineupParticipant[];
  teams: LineupTeam[];
}

const STAGE_LABEL: Record<Stage, string> = { main: 'Matches', tiebreak: 'Tiebreak' };

export default function MatchLineup({ matches, onChange, participants, teams }: Props) {
  const [editing, setEditing] = useState<LineupMatch | null>(null);
  const [pasting, setPasting] = useState(false);
  const teamIds = teams.map(t => t.id);
  const tally = useMemo(() => tallyLineup(matches, participants, teamIds), [matches, participants, teamIds.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const person = (id: string) => participants.find(p => p.id === id);
  const teamName = (id: string | null) => teams.find(t => t.id === id)?.name ?? '';

  const update = (id: string, patch: Partial<LineupMatch>) =>
    onChange(matches.map(m => (m.id === id ? { ...m, ...patch } : m)));
  const remove = (id: string) => onChange(matches.filter(m => m.id !== id));
  const move = (id: string, dir: -1 | 1) => {
    const stage = matches.find(m => m.id === id)?.stage;
    const same = matches.filter(m => m.stage === stage);
    const i = same.findIndex(m => m.id === id);
    const j = i + dir;
    if (j < 0 || j >= same.length) return;
    const swapped = [...same];
    [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
    const other = matches.filter(m => m.stage !== stage);
    onChange(stage === 'main' ? [...swapped, ...other] : [...other, ...swapped]);
  };
  const saveEdit = (m: LineupMatch) => {
    const exists = matches.some(x => x.id === m.id);
    const next = exists ? matches.map(x => (x.id === m.id ? m : x)) : [...matches, m];
    // Keep main matches before tiebreak matches.
    onChange([...next.filter(x => x.stage === 'main'), ...next.filter(x => x.stage === 'tiebreak')]);
    setEditing(null);
  };

  const stages: Stage[] = ['main', ...(matches.some(m => m.stage === 'tiebreak') ? ['tiebreak' as const] : [])];
  const played = tally.mainPlayed + tally.tiebreakPlayed;
  const leftMain = tally.mainTotal - tally.mainPlayed;
  const status = (() => {
    if (!matches.length) return 'Paste your lineup or add matches. Tap the winning side as each match ends.';
    if (!played) return `${matches.length} ${matches.length === 1 ? 'match' : 'matches'} lined up. Tap the winning side as each one ends.`;
    if (leftMain > 0) return `${leftMain} ${leftMain === 1 ? 'match' : 'matches'} left.`;
    if (tally.mainTied && tally.tiebreakTotal > 0) {
      const left = tally.tiebreakTotal - tally.tiebreakPlayed;
      if (tally.leaders.length === 1 && tally.tiebreakCounts && left >= 0) return `${teamName(tally.leaders[0])} wins after the tiebreak${left ? ` (${left} tiebreak ${left === 1 ? 'match' : 'matches'} not played)` : ''}.`;
      return `Level after the main matches. Play the tiebreak${left ? ` (${left} left)` : ''}.`;
    }
    if (tally.leaders.length === 1) return `${teamName(tally.leaders[0])} wins with the most matches.`;
    return 'Level. Add a decider or save as a tie.';
  })();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="eyebrow flex items-center gap-1.5"><Swords className="h-3.5 w-3.5" />Head to head</div>
          <h3 className="text-lg font-semibold tracking-tight">Lineup</h3>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setPasting(true)}>
            <ClipboardPaste className="h-4 w-4" />Paste lineup
          </Button>
          <Button size="sm" onClick={() => setEditing({ id: newMatchId(), side1: [], side2: [], winner: null, stage: 'main' })}>
            <Plus className="h-4 w-4" />Match
          </Button>
        </div>
      </div>

      {/* Team match count: one win per match, singles or doubles. */}
      <div className="rounded-xl border border-border bg-card p-4" data-testid="lineup-scoreboard">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {teams.slice(0, 2).map((t, i) => (
            <div key={t.id} className={cn('min-w-0', i === 1 && 'order-3 text-right')}>
              <div className="truncate text-sm font-semibold text-foreground">{t.name}</div>
              <div className={cn('tabular font-mono text-3xl font-bold', tally.leaders.length === 1 && tally.leaders[0] === t.id ? 'text-primary' : 'text-foreground')}>
                {tally.teamWins[t.id] ?? 0}
              </div>
            </div>
          ))}
          <span className="order-2 font-mono text-xs font-semibold uppercase tracking-widest text-muted-foreground">wins</span>
        </div>
        {tally.mainTied && tally.tiebreakCounts && (
          <p className="mt-2 text-xs text-muted-foreground">
            Main {teams.slice(0, 2).map(t => tally.mainWins[t.id]).join('–')}, tiebreak {teams.slice(0, 2).map(t => tally.tiebreakWins[t.id]).join('–')}
          </p>
        )}
        <p className="mt-2 text-sm text-foreground" aria-live="polite">{status}</p>
      </div>

      {stages.map(stage => {
        const list = matches.filter(m => m.stage === stage);
        const idle = stage === 'tiebreak' && !(tally.mainTied && leftMain === 0);
        return (
          <section key={stage} className="space-y-2">
            {stage === 'tiebreak' && (
              <div className="flex items-baseline justify-between gap-2">
                <p className="eyebrow">{STAGE_LABEL.tiebreak}</p>
                <p className="text-xs text-muted-foreground">{idle ? 'Only played if the matches end level' : 'Counts now: the main matches are level'}</p>
              </div>
            )}
            {list.length === 0 && stage === 'main' && (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No matches yet.</p>
            )}
            <ol className={cn('space-y-2', idle && 'opacity-70')}>
              {list.map((m, i) => (
                <MatchCard
                  key={m.id}
                  index={i + 1}
                  match={m}
                  person={person}
                  teamOf={(side, choices) => teamName(sideTeam(side, participants, choices))}
                  onWinner={w => update(m.id, { winner: m.winner === w ? null : w })}
                  onPick={(side, id) => update(m.id, side === 1 ? { side1: id ? [id] : [], winner: null } : { side2: id ? [id] : [], winner: null })}
                  onEdit={() => setEditing(m)}
                  onRemove={() => remove(m.id)}
                  onUp={i > 0 ? () => move(m.id, -1) : undefined}
                  onDown={i < list.length - 1 ? () => move(m.id, 1) : undefined}
                />
              ))}
            </ol>
          </section>
        );
      })}

      {played > 0 && (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onChange(matches.map(m => ({ ...m, winner: null })))}>
          <RotateCcw className="h-4 w-4" />Clear all results
        </Button>
      )}

      {editing && (
        <MatchEditor
          match={editing}
          isNew={!matches.some(m => m.id === editing.id)}
          participants={participants}
          teams={teams}
          onCancel={() => setEditing(null)}
          onSave={saveEdit}
        />
      )}
      {pasting && (
        <PasteLineup
          participants={participants}
          hasExisting={matches.length > 0}
          onCancel={() => setPasting(false)}
          onApply={(parsed, mode) => {
            onChange(mode === 'replace' ? parsed : [...matches, ...parsed].sort((a, b) => (a.stage === b.stage ? 0 : a.stage === 'main' ? -1 : 1)));
            setPasting(false);
          }}
        />
      )}
    </div>
  );
}

function MatchCard({
  index, match, person, teamOf, onWinner, onPick, onEdit, onRemove, onUp, onDown,
}: {
  index: number;
  match: LineupMatch;
  person: (id: string) => LineupParticipant | undefined;
  teamOf: (side: string[], choices?: string[]) => string;
  onWinner: (w: 1 | 2) => void;
  onPick: (side: 1 | 2, id: string | null) => void;
  onEdit: () => void;
  onRemove: () => void;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const ready = matchReady(match);
  const doubles = match.side1.length === 2 || match.side2.length === 2;
  const side = (n: 1 | 2) => {
    const ids = n === 1 ? match.side1 : match.side2;
    const choices = n === 1 ? match.side1Choices : match.side2Choices;
    const won = match.winner === n;
    const lost = match.winner !== null && match.winner !== n;
    if (!ids.length && choices) {
      return (
        <div className="rounded-lg border border-dashed border-border p-2">
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">Who's playing for {teamOf([], choices)}?</p>
          <div className="flex flex-wrap gap-1.5">
            {choices.map(id => (
              <button
                key={id}
                type="button"
                onClick={() => onPick(n, id)}
                className="rounded-full border border-border bg-card px-3 py-1 text-sm font-medium text-foreground hover:border-primary"
              >
                {person(id)?.name ?? '?'}
              </button>
            ))}
          </div>
        </div>
      );
    }
    return (
      <button
        type="button"
        disabled={!ready}
        aria-pressed={won}
        aria-label={`${ids.map(id => person(id)?.name).join(' and ')} won`}
        onClick={() => onWinner(n)}
        className={cn(
          'flex w-full min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors active:scale-[0.98]',
          won ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary/60',
          lost && 'opacity-60',
        )}
      >
        <span className="flex shrink-0 -space-x-2">
          {ids.map(id => {
            const p = person(id);
            return <Avatar key={id} traits={p?.avatar} name={p?.name ?? '?'} colorKey={p?.team_id} size="sm" decorative />;
          })}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{ids.map(id => person(id)?.name ?? '?').join(' & ')}</span>
          <span className={cn('block truncate text-[11px]', won ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
            {teamOf(ids)}
            {choices && (
              <>
                {' · '}
                <span
                  role="button"
                  tabIndex={0}
                  className="underline"
                  onClick={e => { e.stopPropagation(); onPick(n, null); }}
                  onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); onPick(n, null); } }}
                >
                  swap
                </span>
              </>
            )}
          </span>
        </span>
        {won && <Crown className="h-4 w-4 shrink-0" />}
      </button>
    );
  };

  return (
    <li className="rounded-xl border border-border bg-card p-2.5" data-testid="lineup-match">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">
          <span className="tabular font-mono">#{index}</span> · {doubles ? 'Doubles' : 'Singles'}
          {match.winner && <span className="ml-1.5 text-primary">· Done</span>}
        </span>
        <span className="flex items-center">
          <IconButton label="Move up" onClick={onUp}><ArrowUp className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Move down" onClick={onDown}><ArrowDown className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Edit match" onClick={onEdit}><Pencil className="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Remove match" onClick={onRemove} danger><Trash2 className="h-3.5 w-3.5" /></IconButton>
        </span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {side(1)}
        <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">vs</span>
        {side(2)}
      </div>
    </li>
  );
}

function IconButton({ label, onClick, danger, children }: { label: string; onClick?: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      disabled={!onClick}
      onClick={onClick}
      className={cn('h-7 w-7 text-muted-foreground', danger && 'hover:text-destructive', !onClick && 'invisible')}
    >
      {children}
    </Button>
  );
}

function MatchEditor({
  match, isNew, participants, teams, onCancel, onSave,
}: {
  match: LineupMatch;
  isNew: boolean;
  participants: LineupParticipant[];
  teams: LineupTeam[];
  onCancel: () => void;
  onSave: (m: LineupMatch) => void;
}) {
  const [draft, setDraft] = useState<LineupMatch>(match);
  const taken = new Set([...draft.side1, ...draft.side2]);
  const toggle = (n: 1 | 2, id: string) => {
    const key = n === 1 ? 'side1' : 'side2';
    const cur = draft[key];
    const next = cur.includes(id) ? cur.filter(x => x !== id) : cur.length >= 2 ? [cur[1], id] : [...cur, id];
    // Editing the players by hand replaces any "one of" choice and the result.
    setDraft({ ...draft, [key]: next, [n === 1 ? 'side1Choices' : 'side2Choices']: undefined, winner: null });
  };
  const valid = draft.side1.length > 0 && draft.side2.length > 0;
  const mixed = (side: string[]) => new Set(side.map(id => participants.find(p => p.id === id)?.team_id)).size > 1;

  const picker = (n: 1 | 2) => {
    const mine = n === 1 ? draft.side1 : draft.side2;
    return (
      <div className="space-y-2">
        <p className="text-sm font-semibold text-foreground">Side {n === 1 ? 'A' : 'B'} <span className="font-normal text-muted-foreground">· pick 1 or 2</span></p>
        {teams.map(t => (
          <div key={t.id}>
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{t.name}</p>
            <div className="flex flex-wrap gap-1.5">
              {participants.filter(p => p.team_id === t.id).map(p => {
                const on = mine.includes(p.id);
                const elsewhere = !on && taken.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={elsewhere}
                    aria-pressed={on}
                    onClick={() => toggle(n, p.id)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-sm font-medium transition-colors',
                      on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-primary/60',
                      elsewhere && 'opacity-40',
                    )}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {mixed(mine) && <p className="text-xs text-destructive">These players are on different teams.</p>}
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={o => !o && onCancel()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Add a match' : 'Edit match'}</DialogTitle>
          <DialogDescription>Pick one player per side for singles, two for doubles.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          {picker(1)}
          {picker(2)}
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground">Stage</span>
            {(['main', 'tiebreak'] as const).map(s => (
              <button
                key={s}
                type="button"
                aria-pressed={draft.stage === s}
                onClick={() => setDraft({ ...draft, stage: s })}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm font-medium',
                  draft.stage === s ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground',
                )}
              >
                {s === 'main' ? 'Main' : 'Tiebreak only'}
              </button>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button disabled={!valid} onClick={() => onSave(draft)}>{isNew ? 'Add match' : 'Save match'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const PASTE_EXAMPLE = `1. Kaustav & Harshal vs Ahnaf & Amik
2. Ash vs Mush/Amik/Ahnaf

If tied:
Harshal vs Amik`;

function PasteLineup({
  participants, hasExisting, onCancel, onApply,
}: {
  participants: LineupParticipant[];
  hasExisting: boolean;
  onCancel: () => void;
  onApply: (matches: LineupMatch[], mode: 'replace' | 'append') => void;
}) {
  const [text, setText] = useState('');
  const parsed = useMemo(() => parseLineupText(text, participants), [text, participants]);
  const tb = parsed.matches.filter(m => m.stage === 'tiebreak').length;
  const doubles = parsed.matches.filter(m => m.side1.length === 2 || m.side2.length === 2).length;
  const picks = parsed.matches.filter(m => m.side1Choices || m.side2Choices).length;

  return (
    <Dialog open onOpenChange={o => !o && onCancel()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Paste a lineup</DialogTitle>
          <DialogDescription>
            One match per line. Use <b>&amp;</b> for doubles partners and <b>/</b> for "one of these plays". Lines after "if tied" or "tiebreak" only count when the main matches end level.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={PASTE_EXAMPLE}
          rows={10}
          className="font-mono text-sm"
          aria-label="Lineup text"
        />
        <div className="space-y-1 text-sm" aria-live="polite">
          {parsed.matches.length > 0 && (
            <p className="text-foreground">
              {parsed.matches.length} {parsed.matches.length === 1 ? 'match' : 'matches'}
              {doubles > 0 && ` · ${doubles} doubles`}
              {tb > 0 && ` · ${tb} tiebreak`}
              {picks > 0 && ` · ${picks} picked on the day`}
            </p>
          )}
          {parsed.unknown.length > 0 && (
            <p className="flex items-start gap-1.5 text-destructive">
              <X className="mt-0.5 h-4 w-4 shrink-0" />
              Not on any team: {parsed.unknown.join(', ')}. Fix the spelling or add them first.
            </p>
          )}
          {parsed.skipped.length > 0 && parsed.unknown.length === 0 && (
            <p className="text-destructive">Couldn't read: {parsed.skipped.slice(0, 3).join(' · ')}</p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          {hasExisting && (
            <Button variant="outline" disabled={!parsed.matches.length} onClick={() => onApply(parsed.matches, 'append')}>Add to lineup</Button>
          )}
          <Button disabled={!parsed.matches.length} onClick={() => onApply(parsed.matches, 'replace')}>
            {hasExisting ? 'Replace lineup' : 'Use lineup'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
