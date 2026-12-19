// The card shown at the end of a recap: who won, the numbers, and KD's caption.
// It sits on the scene art, so it keeps the same white comic panel in both themes.
import type { CSSProperties } from 'react';
import { Crown } from 'lucide-react';
import { Avatar } from '@/components/avatar/Avatar';
import { KdMark } from '@/components/KdMark';
import { cn } from '@/lib/utils';
import type { RecapResultLine, RecapScript } from './types';

const INK = 'hsl(var(--surface-ink))';

/** Record pill colours: green for the winners, red for the losers, a quiet lavender between. */
const TONE: Record<RecapResultLine['tone'], CSSProperties> = {
  win: { background: 'hsl(var(--k-green))', color: 'hsl(var(--paper))' },
  lose: { background: 'hsl(var(--k-red))', color: 'hsl(var(--paper))' },
  mid: { background: 'hsl(var(--edge-soft))', color: INK },
};

/** A chunky comic button: ink outline, hard drop edge, pressed down on tap. */
const recapButton =
  'inline-flex h-12 items-center justify-center rounded-xl border-[3px] border-[hsl(var(--surface-ink))] px-4 text-base font-black shadow-[0_4px_0_hsl(var(--surface-ink))] transition-[transform,box-shadow] duration-75 active:translate-y-[3px] active:shadow-[0_1px_0_hsl(var(--surface-ink))] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:active:translate-y-0';
const recapButtonTone = {
  primary: 'bg-[hsl(var(--surface-purple))] text-[hsl(var(--paper))]',
  plain: 'bg-[hsl(var(--paper))] text-[hsl(var(--surface-ink))]',
};

interface ResultCardProps {
  script: RecapScript;
  caption: string;
  /** True while the AI caption is still on its way (shows a typing hint). */
  captionPending?: boolean;
  onReplay?: () => void;
  onClose: () => void;
  animate?: boolean;
}

export function ResultCard({ script, caption, captionPending, onReplay, onClose, animate = true }: ResultCardProps) {
  const avatarFor = (label: string) => [...script.heroes, ...script.victims, ...script.field].find(a => a.name === label);
  // Team names take "win" (head-to-head events headline the team even in individual mode).
  const teamWinner = script.mode === 'team' || script.teamLines.some(t => t.label === script.winnerLabel);
  const headline = script.tie ? 'Dead heat' : `${script.winnerLabel} ${teamWinner ? 'win' : 'wins'}`;
  // A tie decided at team level (team events, team head-to-heads) shows the level teams side by
  // side and no individual rows: a "winner" row with a crown would contradict "Dead heat".
  const teamLevel = script.tie && script.teamLines.length >= 2 && (script.mode === 'team' || script.format === 'matches');
  const tiedTeams = teamLevel ? levelTeams(script.teamLines) : [];
  // An individual tie keeps the rows, but everyone level at the top shares first (no crown).
  const lines = teamLevel ? [] : script.tie ? levelRows(script.lines) : script.lines;
  // Long lists get tighter rows so the card still fits a short phone screen.
  const dense = lines.length > 5;
  return (
    <div
      className={cn(
        'relative flex w-full max-w-[460px] flex-col rounded-[18px] border-[3px] border-[hsl(var(--surface-ink))] bg-[hsl(var(--paper))] pb-3.5 pt-4 text-[hsl(var(--surface-ink))] shadow-[0_8px_0_hsl(var(--surface-ink))]',
        animate && 'rcp-card-in',
      )}
      // Never taller than the space below the header: the body scrolls, the buttons stay put.
      style={{ maxHeight: 'min(100%, 680px)', fontFamily: 'Montserrat, Geist, system-ui, sans-serif' }}
    >
      <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-[18px] pt-0.5">
        <h2 className="text-[clamp(28px,7.4vw,40px)] font-black leading-none tracking-tight">{headline}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {/* One number line: the score when there is one, else the margin (never both side by side). */}
          {script.scoreLine ? (
            <span className="tabular text-[28px] font-black leading-none">{script.scoreLine}</span>
          ) : script.margin ? (
            <span className="chip tabular" style={{ ...TONE.mid, fontSize: 14 }}>{script.margin}</span>
          ) : script.tie ? (
            <span className="chip" style={{ ...TONE.mid, fontSize: 14 }}>Level</span>
          ) : null}
          <span className="chip" style={{ ...TONE.mid, fontSize: 14 }}>{script.activityName}</span>
        </div>

        {/* KD first: on a phone a long results list must not push the caption below the fold. */}
        <div className="mt-3 flex items-start gap-2.5">
          <KdMark className="mt-1 h-10 w-10" />
          <div className="chat-bubble flex-1 rounded-tl-md border-[2.5px] border-[hsl(var(--surface-ink))] bg-[hsl(var(--k-crown))] shadow-[0_3px_0_hsl(var(--surface-ink))]">
            <p className="text-[15px] font-extrabold leading-snug" aria-live="polite">
              <span className="sr-only">KD says: </span>
              {caption}
            </p>
            {captionPending && <p className="mt-1 text-xs font-bold text-[hsl(var(--surface-ink-2))]">KD is typing something worse…</p>}
          </div>
        </div>

        {tiedTeams.length >= 2 && (
          <div className="mt-3.5 flex items-stretch gap-2" aria-label={`Level: ${tiedTeams.map(t => t.label).join(' and ')}`}>
            {tiedTeams.slice(0, 2).map((t, i) => (
              <div key={`${t.label}-${i}`} className="contents">
                {i === 1 && (
                  <span aria-hidden className="self-center text-[28px] font-black leading-none">
                    =
                  </span>
                )}
                <div className="score-row min-w-0 flex-1 flex-col items-start" style={{ gap: 6, padding: '8px 10px', border: `2px solid ${INK}`, boxShadow: `0 3px 0 ${INK}` }}>
                  <span className="score-row-name flex items-center gap-1.5" style={{ fontSize: 17 }}>
                    {/* Team colour is data, not styling. */}
                    <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.color ?? 'hsl(var(--muted-foreground))', boxShadow: `0 0 0 2px ${INK}` }} />
                    <span className="truncate">{t.label}</span>
                  </span>
                  <span className="chip tabular whitespace-nowrap" style={{ ...TONE.mid, fontSize: 14, fontWeight: 900, padding: '3px 10px' }}>
                    {t.value}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {lines.length > 0 && (
          <ol className={cn('mt-3.5 grid', dense ? 'gap-2' : 'gap-2.5')}>
            {lines.slice(0, 8).map((l, i) => {
              if (l.more) {
                return (
                  <li key={`more-${i}`} className="py-0.5 text-center text-sm font-extrabold text-[hsl(var(--surface-ink-2))]">
                    {l.label}
                  </li>
                );
              }
              const a = avatarFor(l.label);
              const leader = l.tone === 'win';
              return (
                <li
                  key={`${l.label}-${i}`}
                  className="score-row"
                  data-leader={leader || undefined}
                  style={{ gap: 10, padding: dense ? '4px 10px 4px 6px' : '7px 10px 7px 7px', border: `2px solid ${INK}`, boxShadow: `0 3px 0 ${INK}` }}
                >
                  <Avatar traits={a?.hasAvatar ? a.traits : null} name={l.label} color={l.color ?? a?.color} size={dense ? 30 : 38} decorative />
                  <span className="min-w-0 flex-1">
                    <span className="score-row-name" style={{ fontSize: dense ? 16 : 18 }}>
                      <span className="truncate">{l.label}</span>
                      {leader && <Crown className="score-row-crown" aria-label="Winner" />}
                    </span>
                    {l.sub && <span className="score-row-players block truncate" style={{ fontSize: 13 }}>{l.sub}</span>}
                  </span>
                  <span className="chip tabular shrink-0 whitespace-nowrap" style={{ ...TONE[l.tone], fontSize: 15, fontWeight: 900, padding: '4px 11px' }}>
                    {l.value}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {script.teamLines.length > tiedTeams.length && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {script.teamLines.slice(tiedTeams.length ? 2 : 0, 6).map((t, i) => (
              <span
                key={`${t.label}-${i}`}
                className="chip"
                style={{ fontSize: 14, padding: '4px 11px', color: INK, background: t.tone === 'win' ? 'hsl(var(--k-crown))' : 'hsl(var(--edge-soft))' }}
              >
                {/* Team colour is data, not styling. */}
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: t.color ?? 'hsl(var(--muted-foreground))', boxShadow: `0 0 0 2px ${INK}` }} />
                {t.label}
                <span className="tabular font-black">{t.value}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3.5 flex flex-none gap-2 px-[18px]">
        {onReplay && (
          <button type="button" onClick={onReplay} className={cn(recapButton, recapButtonTone.plain, 'flex-1')}>
            Replay
          </button>
        )}
        <button type="button" onClick={onClose} className={cn(recapButton, recapButtonTone.primary, 'flex-1')} autoFocus>
          Done
        </button>
      </div>
    </div>
  );
}

/** The teams level at the top of a tie (stored payloads may predate `points`: then the top two). */
function levelTeams(teamLines: RecapResultLine[]): RecapResultLine[] {
  const top = teamLines[0];
  if (!top) return [];
  const level = top.points != null ? teamLines.filter(t => t.points === top.points) : teamLines.filter(t => t.value === top.value);
  return (level.length >= 2 ? level : teamLines.slice(0, 2)).map(t => ({ ...t, tone: 'mid' as const }));
}

/** Rows for an individual tie: everyone level with first loses the winner's crown and colour. */
function levelRows(lines: RecapResultLine[]): RecapResultLine[] {
  const top = lines.find(l => !l.more);
  if (!top) return lines;
  let level = true;
  return lines.map(l => {
    if (l.more) return l;
    level = level && l.value === top.value;
    return level ? { ...l, tone: 'mid' as const } : l;
  });
}
