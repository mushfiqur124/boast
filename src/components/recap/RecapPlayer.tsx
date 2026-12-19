// Full-screen recap: name plates, the animated scene, then the result card with KD's caption.
// Skippable (button, tap, Space/Enter), Escape closes, and prefers-reduced-motion goes
// straight to the final frame and the card.
//
//   <RecapPlayer script={script} caption={recap.caption} live onClose={...} />
//   <RecapRowPlayer recap={row} live onClose={...} />   // straight from a recaps row
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { pulsePartyBackground } from '@/components/theme/themeConfig';
import { X } from 'lucide-react';
import { SoundToggle } from '@/components/SoundToggle';
import { music, sfx } from '@/lib/sound';
import { Avatar } from '@/components/avatar/Avatar';
import { cn } from '@/lib/utils';
import { parseRecapScript } from './buildRecap';
import { cannedCaption } from './captions';
import { ResultCard } from './ResultCard';
import { SceneStage, type SceneStageHandle } from './SceneStage';
import { SCENES } from './scenes';
import type { RecapActor, RecapScript } from './types';

const INK = 'hsl(var(--surface-ink))';
const PAPER = 'hsl(var(--paper))';

/** Header buttons: solid comic pills with an ink drop edge, pressed down on tap. */
const pill =
  'inline-flex h-9 min-w-9 items-center justify-center rounded-full border-[2.5px] border-[hsl(var(--surface-ink))] px-3.5 text-sm font-black shadow-[0_3px_0_hsl(var(--surface-ink))] transition-[transform,box-shadow] duration-75 active:translate-y-[2px] active:shadow-[0_1px_0_hsl(var(--surface-ink))] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[hsl(var(--ring))] motion-reduce:transition-none motion-reduce:active:translate-y-0';
const pillTone = {
  paper: 'bg-[hsl(var(--paper))] text-[hsl(var(--surface-ink))]',
  ink: 'bg-[hsl(var(--surface-ink))] text-[hsl(var(--paper))]',
  purple: 'bg-[hsl(var(--surface-purple))] text-[hsl(var(--paper))]',
};

export interface RecapPlayerProps {
  script: RecapScript;
  /** KD's caption (recaps.caption). Null shows a canned line until it arrives. */
  caption?: string | null;
  /** True when it just happened (shows LIVE). */
  live?: boolean;
  /** Show the card immediately (no animation). */
  startAtResult?: boolean;
  onClose: () => void;
}

const FONT_ID = 'boast-party-font';
function ensureDisplayFont() {
  if (typeof document === 'undefined' || document.getElementById(FONT_ID)) return;
  const link = document.createElement('link');
  link.id = FONT_ID;
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@500..900&display=swap';
  document.head.appendChild(link);
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

const CSS = `
@keyframes rcp-plate-l { from { transform: translateX(-120%) skewX(-8deg); } 70% { transform: translateX(6%) skewX(-8deg); } to { transform: translateX(0) skewX(-8deg); } }
@keyframes rcp-plate-r { from { transform: translateX(120%) skewX(-8deg); } 70% { transform: translateX(-6%) skewX(-8deg); } to { transform: translateX(0) skewX(-8deg); } }
@keyframes rcp-vs { 0%, 40% { transform: scale(0) rotate(-30deg); } 75% { transform: scale(1.3) rotate(8deg); } to { transform: scale(1) rotate(-6deg); } }
@keyframes rcp-card { from { transform: translateY(40px) scale(.94); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes rcp-live { 50% { opacity: .35; } }
.rcp-plate-l { animation: rcp-plate-l .5s cubic-bezier(.2,.8,.2,1) both; }
.rcp-plate-r { animation: rcp-plate-r .5s .12s cubic-bezier(.2,.8,.2,1) both; }
.rcp-vs { animation: rcp-vs .7s .15s cubic-bezier(.2,.8,.2,1) both; }
.rcp-card-in { animation: rcp-card .38s cubic-bezier(.3,1.4,.5,1) both; }
.rcp-live { animation: rcp-live 1.2s steps(2) infinite; }
/* Save toasts would sit on top of the recap (and its Done button) for seconds. */
body.rcp-open [data-toast-viewport], body.rcp-open [data-sonner-toaster] { display: none !important; }
@media (prefers-reduced-motion: reduce) { .rcp-plate-l, .rcp-plate-r, .rcp-vs, .rcp-card-in, .rcp-live { animation: none; } }
`;

function Plate({ side, label, sub, actors }: { side: 'l' | 'r'; label: string; sub: string | null; actors: RecapActor[] }) {
  const lead = actors[0];
  return (
    <div
      className={side === 'l' ? 'rcp-plate-l' : 'rcp-plate-r'}
      style={{
        display: 'flex',
        flexDirection: side === 'l' ? 'row' : 'row-reverse',
        alignItems: 'center',
        gap: 8,
        minWidth: 0,
        maxWidth: '44%',
        padding: '6px 12px',
        // The lead's team colour is data; purple only when there is nobody to show.
        background: lead?.color ?? 'hsl(var(--surface-purple))',
        color: PAPER,
        border: `3px solid ${INK}`,
        borderRadius: 12,
        boxShadow: `0 4px 0 ${INK}`,
      }}
    >
      {lead && <Avatar traits={lead.hasAvatar ? lead.traits : null} name={lead.name} color={lead.color} size={36} decorative style={{ flex: 'none', background: PAPER }} />}
      <div style={{ minWidth: 0, textAlign: side === 'l' ? 'left' : 'right', transform: 'skewX(8deg)' }}>
        <div style={{ fontWeight: 900, fontSize: 'clamp(12px, 3.4vw, 22px)', lineHeight: 1.05, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflowWrap: 'anywhere', textShadow: `2px 2px 0 ${INK}` }}>{label}</div>
        {sub && <div style={{ fontWeight: 700, fontSize: 'clamp(11px, 2.8vw, 14px)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</div>}
      </div>
    </div>
  );
}

export function RecapPlayer({ script, caption, live = false, startAtResult = false, onClose }: RecapPlayerProps) {
  const reduced = usePrefersReducedMotion();
  const scene = SCENES[script.scene] ?? SCENES.teamwin;
  const stage = useRef<SceneStageHandle>(null);
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(startAtResult);
  // The card waits a beat after the scene ends so the punchline pose lands first, and can be
  // tucked away to look at the final frame.
  const [cardOpen, setCardOpen] = useState(startAtResult);
  const cardTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (cardTimer.current) window.clearTimeout(cardTimer.current);
  }, []);
  const fallback = useMemo(() => cannedCaption(script), [script]);
  const text = caption?.trim() || fallback;

  useEffect(ensureDisplayFont, []);
  // Slapstick shuffle under the scene, a whoosh as the plates slide in; the card lands with a sting.
  useEffect(() => {
    if (startAtResult) return;
    sfx('whoosh');
    music.play('recap');
    return () => music.stopIf('recap');
  }, [run, startAtResult]);
  useEffect(() => {
    if (!cardOpen || startAtResult) return;
    music.stopIf('recap');
    sfx('sting');
  }, [cardOpen, startAtResult]);
  useEffect(() => {
    // Keep the page behind from scrolling.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('rcp-open');
    return () => {
      document.body.style.overflow = prev;
      document.body.classList.remove('rcp-open');
    };
  }, []);

  // Skipping goes straight to the result card (one tap), not to the scene's last frame.
  const skipped = useRef(false);
  const onDone = useCallback(() => {
    setDone(true);
    pulsePartyBackground();
    if (cardTimer.current) window.clearTimeout(cardTimer.current);
    if (reduced || startAtResult || skipped.current) setCardOpen(true);
    else cardTimer.current = window.setTimeout(() => setCardOpen(true), 800);
  }, [reduced, startAtResult]);
  const skip = useCallback(() => {
    skipped.current = true;
    stage.current?.skip();
  }, []);
  const replay = useCallback(() => {
    skipped.current = false;
    if (cardTimer.current) window.clearTimeout(cardTimer.current);
    setDone(false);
    setCardOpen(false);
    setRun(r => r + 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (!done && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        skip();
      } else if (done && !cardOpen && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setCardOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, cardOpen, onClose, skip]);

  const heroSide = { label: script.winnerLabel, sub: script.winnerSub ?? (script.mode === 'team' ? null : script.heroes[0]?.teamName ?? null), actors: script.heroes };
  const victimSide = { label: script.loserLabel, sub: script.loserSub ?? (script.mode === 'team' ? null : script.victims[0]?.teamName ?? null), actors: script.victims };
  const still = reduced || startAtResult;

  return createPortal(
    <div
      role="dialog"
      aria-modal
      aria-label={`Recap: ${script.activityName}`}
      style={{ position: 'fixed', inset: 0, zIndex: 80, background: scene.backdrop.wall, color: PAPER, fontFamily: 'Montserrat, Geist, system-ui, sans-serif', userSelect: 'none', WebkitTapHighlightColor: 'transparent' }}
      onClick={!done ? skip : cardOpen ? undefined : () => setCardOpen(true)}
    >
      <style>{CSS}</style>
      <SceneStage key={run} ref={stage} scene={scene} script={script} variation={run} insetTop={104} insetBottom={done && cardOpen ? 0 : 40} still={still} onDone={onDone} />

      {/* Solid band behind the header: camera zooms push the set's signs up under the plates
          and the VS badge, so the stage never shows through there. */}
      <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 'calc(max(10px, env(safe-area-inset-top)) + 94px)', background: scene.backdrop.wall, borderBottom: `3px solid ${INK}`, zIndex: 65, pointerEvents: 'none' }} />

      {/* Top bar: plates and controls */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, padding: 'max(10px, env(safe-area-inset-top)) 12px 0', display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none', zIndex: 70 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {live && (
              <span className="rcp-live chip shrink-0" style={{ fontSize: 13, fontWeight: 900, background: 'hsl(var(--k-red))', color: PAPER, boxShadow: `0 2px 0 ${INK}` }}>
                Live
              </span>
            )}
            <span style={{ fontSize: 15, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textShadow: `1px 1px 0 ${INK}` }}>
              {script.activityName}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, pointerEvents: 'auto' }}>
            {!done && (
              <button type="button" onClick={e => { e.stopPropagation(); skip(); }} className={cn(pill, pillTone.paper)} autoFocus>
                Skip
              </button>
            )}
            {done && (
              <button type="button" onClick={e => { e.stopPropagation(); setCardOpen(o => !o); }} className={cn(pill, pillTone.paper)} aria-pressed={!cardOpen}>
                {cardOpen ? 'Scene' : 'Result'}
              </button>
            )}
            <SoundToggle className="border-[2.5px] border-[hsl(var(--surface-ink))] shadow-[0_3px_0_hsl(var(--surface-ink))]" />
            <button type="button" aria-label="Close recap" onClick={e => { e.stopPropagation(); onClose(); }} className={cn(pill, pillTone.ink, 'px-0')}>
              <X className="h-5 w-5" strokeWidth={3} aria-hidden />
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <Plate side="l" {...heroSide} />
          <span className="rcp-vs vs-badge shrink-0" style={{ border: `2.5px solid ${INK}` }}>VS</span>
          <Plate side="r" {...victimSide} />
        </div>
      </div>

      {(!done || !cardOpen) && (
        <p style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(10px, env(safe-area-inset-bottom))', textAlign: 'center', fontSize: 15, fontWeight: 800, color: PAPER, textShadow: `1px 1px 0 ${INK}`, pointerEvents: 'none', zIndex: 50 }}>
          {done ? 'Tap for the result' : 'Tap to skip'}
        </p>
      )}

      {done && cardOpen && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 'calc(max(10px, env(safe-area-inset-top)) + 100px) 12px max(14px, env(safe-area-inset-bottom))', zIndex: 60 }}>
          <ResultCard script={script} caption={text} onReplay={replay} onClose={onClose} animate={!reduced} />
        </div>
      )}
    </div>,
    document.body,
  );
}


/** A recaps row (payload = RecapScript). Falls back to a plain caption card if the payload is unusable. */
export function RecapRowPlayer({ recap, live = false, onClose }: { recap: { payload: unknown; caption: string | null }; live?: boolean; onClose: () => void }) {
  const script = useMemo(() => parseRecapScript(recap.payload), [recap.payload]);
  if (!script) {
    return createPortal(
      <div role="dialog" aria-modal style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'grid', placeItems: 'center', padding: 24, background: 'hsl(var(--edge-ink))' }}>
        <div style={{ maxWidth: 380, width: '100%', background: PAPER, color: INK, border: `3px solid ${INK}`, borderRadius: 18, boxShadow: `0 8px 0 ${INK}`, padding: 20, textAlign: 'center', fontFamily: 'Montserrat, Geist, system-ui, sans-serif' }}>
          <p style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.3 }}>{recap.caption ?? 'That one is in the books.'}</p>
          <button type="button" onClick={onClose} className={cn(pill, pillTone.purple, 'mt-4 h-12 w-full text-base')} autoFocus>
            Done
          </button>
        </div>
      </div>,
      document.body,
    );
  }
  return <RecapPlayer script={script} caption={recap.caption} live={live} onClose={onClose} />;
}
