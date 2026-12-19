// The card shown at the end of a recap: who won, the numbers, and KD's caption.
import { Avatar } from '@/components/avatar/Avatar';
import { INK } from './art';
import type { RecapResultLine, RecapScript } from './types';

const TONE: Record<RecapResultLine['tone'], { bg: string; fg: string }> = {
  win: { bg: '#26890c', fg: '#ffffff' },
  lose: { bg: '#e21b3c', fg: '#ffffff' },
  mid: { bg: '#ecebf0', fg: INK },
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
  // Long lists get tighter rows so the card still fits a short phone screen.
  const dense = script.lines.length > 5;
  return (
    <div
      className={animate ? 'rcp-card-in' : undefined}
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 460,
        // Never taller than the space below the header: the body scrolls, the buttons stay put.
        maxHeight: 'min(100%, 680px)',
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        color: INK,
        border: `3px solid ${INK}`,
        borderRadius: 18,
        boxShadow: `6px 7px 0 ${INK}`,
        padding: '16px 0 14px',
        fontFamily: 'Montserrat, Geist, system-ui, sans-serif',
      }}
    >
      <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '2px 18px 0' }}>
      <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#6b6778' }}>{script.activityName}</p>
      <h2 style={{ marginTop: 2, fontSize: 'clamp(24px, 6.4vw, 34px)', lineHeight: 1.02, fontWeight: 900, letterSpacing: '-0.02em', textTransform: 'uppercase' }}>{headline}</h2>
      {(script.scoreLine || script.margin) && (
        <p style={{ marginTop: 4, fontSize: 15, fontWeight: 700, color: '#4a4658', fontVariantNumeric: 'tabular-nums' }}>
          {script.scoreLine ? <span style={{ fontSize: 22, fontWeight: 900, color: INK, marginRight: 8 }}>{script.scoreLine}</span> : null}
          {/* One number line: the score when there is one, else the margin (never both side by side). */}
          {script.scoreLine ? null : script.margin}
        </p>
      )}

      {/* KD first: on a phone a long results list must not push the caption below the fold. */}
      <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <span aria-hidden style={{ flex: 'none', width: 40, height: 40, borderRadius: 12, background: INK, color: '#ffd23f', display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 15, letterSpacing: '0.02em' }}>KD</span>
        <div style={{ position: 'relative', flex: 1, background: '#ffd23f', border: `2.5px solid ${INK}`, borderRadius: 14, padding: '9px 12px', boxShadow: `3px 3px 0 ${INK}` }}>
          <p style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.3 }} aria-live="polite">
            <span className="sr-only">KD says: </span>
            {caption}
          </p>
          {captionPending && <p style={{ marginTop: 4, fontSize: 11, fontWeight: 700, color: '#5b4a00' }}>KD is typing something worse...</p>}
        </div>
      </div>

      {script.lines.length > 0 && (
        <ol style={{ marginTop: 12, display: 'grid', gap: dense ? 4 : 6 }}>
          {script.lines.slice(0, 8).map((l, i) => {
            if (l.more) {
              return (
                <li key={`more-${i}`} style={{ textAlign: 'center', fontSize: 13, fontWeight: 800, color: '#6b6778', border: `2.5px dashed #b9b6c4`, borderRadius: 12, padding: '3px 10px' }}>
                  {l.label}
                </li>
              );
            }
            const a = avatarFor(l.label);
            const tone = TONE[l.tone];
            return (
              <li key={`${l.label}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 10, border: `2.5px solid ${INK}`, borderRadius: 12, padding: dense ? '3px 10px 3px 4px' : '6px 10px 6px 6px', background: l.tone === 'win' ? '#fff6d6' : '#ffffff' }}>
                <Avatar traits={a?.hasAvatar ? a.traits : null} name={l.label} color={l.color ?? a?.color} size={dense ? 28 : 34} decorative />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: 'block', fontWeight: 800, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.label}</span>
                  {l.sub && <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#6b6778' }}>{l.sub}</span>}
                </span>
                <span style={{ fontWeight: 900, fontSize: 14, padding: '3px 9px', borderRadius: 999, background: tone.bg, color: tone.fg, border: `2px solid ${INK}`, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{l.value}</span>
              </li>
            );
          })}
        </ol>
      )}

      {script.teamLines.length > 0 && (
        <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {script.teamLines.slice(0, 6).map((t, i) => (
            <span key={`${t.label}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, border: `2.5px solid ${INK}`, background: t.tone === 'win' ? '#ffd23f' : '#ffffff', fontWeight: 800, fontSize: 13 }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 999, background: t.color ?? '#999', border: `2px solid ${INK}` }} />
              {t.label}
              <span style={{ fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{t.value}</span>
            </span>
          ))}
        </div>
      )}

      </div>

      <div style={{ flex: 'none', marginTop: 14, display: 'flex', gap: 8, padding: '0 18px' }}>
        {onReplay && (
          <button type="button" onClick={onReplay} style={btn(false)}>
            Replay
          </button>
        )}
        <button type="button" onClick={onClose} style={btn(true)} autoFocus>
          Done
        </button>
      </div>
    </div>
  );
}

const btn = (primary: boolean): React.CSSProperties => ({
  flex: 1,
  height: 46,
  borderRadius: 12,
  border: `3px solid ${INK}`,
  boxShadow: `3px 4px 0 ${INK}`,
  background: primary ? '#7b3fe4' : '#ffffff',
  color: primary ? '#ffffff' : INK,
  fontWeight: 900,
  fontSize: 15,
  letterSpacing: '0.02em',
  textTransform: 'uppercase',
  cursor: 'pointer',
});
