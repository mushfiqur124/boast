// The Dawg Olympics finale: anime quick-draw duels (1v1), then the full team battle.
//
//   <FinalBattlePlayer script={finalBattleScript(...)} onClose={...} />
//
// Each duel: a split-screen face-off with both names, an eye close-up, "DRAW", an impact
// frame, a frozen beat with their backs turned... then the loser drops. Skip jumps to the
// battle; Esc closes everything.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AvatarRig, type Expression, type Pose } from '@/components/avatar/AvatarRig';
import { initialsOf } from '@/components/avatar/traits';
import { music, sfx } from '@/lib/sound';
import { cannedCaption } from './captions';
import { RecapPlayer } from './RecapPlayer';
import type { RecapActor, RecapScript } from './types';
import { lockScroll } from '@/lib/scrollLock';

const INK = '#1b1117';
const DUEL_MS = 4200;
/** Phase start times within one duel. */
const AT = { faceoff: 0, standoff: 1250, eyes: 1700, draw: 2350, freeze: 2550, drop: 3250 } as const;
type Phase = keyof typeof AT;

const CSS = `
.fbp { position: fixed; inset: 0; z-index: 85; overflow: hidden; background: #0b0710; color: #fff; font-family: Montserrat, Geist, system-ui, sans-serif; user-select: none; }
.fbp-lines { position: absolute; inset: -20%; background: repeating-conic-gradient(from 0deg at 50% 50%, #ffffff 0deg 1.2deg, transparent 1.2deg 9deg); opacity: .12; animation: fbp-spin 6s linear infinite; }
@keyframes fbp-spin { to { transform: rotate(360deg); } }
.fbp-panel { position: absolute; inset: 0; display: flex; align-items: center; overflow: hidden; }
.fbp-panel[data-side="h"] { clip-path: polygon(0 0, 100% 0, 100% 38%, 0 62%); animation: fbp-in-l .35s cubic-bezier(.2,.9,.3,1) both; }
.fbp-panel[data-side="v"] { clip-path: polygon(0 66%, 100% 42%, 100% 100%, 0 100%); justify-content: flex-end; animation: fbp-in-r .35s .12s cubic-bezier(.2,.9,.3,1) both; }
.fbp-panel::before { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(100deg, rgba(255,255,255,.16) 0 3px, transparent 3px 26px); animation: fbp-slide .5s linear infinite; }
@keyframes fbp-slide { to { background-position: 120px 0; } }
@keyframes fbp-in-l { from { transform: translateX(-100%); } to { transform: none; } }
@keyframes fbp-in-r { from { transform: translateX(100%); } to { transform: none; } }
.fbp-bust { position: relative; height: 62vh; aspect-ratio: 1; flex: none; }
.fbp-panel[data-side="h"] .fbp-bust { margin-left: 4vw; transform: translateY(-14vh); }
.fbp-panel[data-side="v"] .fbp-bust { margin-right: 4vw; transform: translateY(16vh); }
.fbp-name { position: relative; font-size: clamp(2.25rem, min(8vw, 13vh), 7rem); font-weight: 900; font-style: italic; letter-spacing: -.03em; line-height: .9; text-shadow: 6px 6px 0 ${INK}; -webkit-text-stroke: 3px ${INK}; }
.fbp-panel[data-side="h"] .fbp-name { margin-left: 3vw; transform: translateY(-27vh) rotate(-6deg); animation: fbp-name .45s .2s cubic-bezier(.3,1.6,.5,1) both; }
.fbp-panel[data-side="v"] .fbp-name { margin-right: 3vw; transform: translateY(27vh) rotate(-6deg); animation: fbp-name .45s .35s cubic-bezier(.3,1.6,.5,1) both; text-align: right; }
.fbp-team { display: block; font-size: .28em; font-style: normal; letter-spacing: 0; -webkit-text-stroke: 0; text-shadow: 3px 3px 0 ${INK}; }
@keyframes fbp-name { from { opacity: 0; scale: 2.2; } to { opacity: 1; scale: 1; } }
.fbp-vs { position: absolute; left: 50%; top: 50%; translate: -50% -50%; rotate: -14deg; font-size: clamp(4rem, 14vw, 12rem); font-weight: 900; font-style: italic; color: #ffd23f; -webkit-text-stroke: 4px ${INK}; text-shadow: 8px 8px 0 ${INK}; animation: fbp-vs .5s .5s cubic-bezier(.3,1.8,.5,1) both; z-index: 3; }
@keyframes fbp-vs { from { opacity: 0; scale: 4; } to { opacity: 1; scale: 1; } }
.fbp-slash { position: absolute; left: -10%; right: -10%; top: 50%; height: 1.2vh; background: #fff; rotate: -12deg; box-shadow: 0 0 0 4px ${INK}; z-index: 2; animation: fbp-cut .3s .45s ease-out both; transform-origin: left; }
@keyframes fbp-cut { from { scale: 0 1; } to { scale: 1 1; } }
.fbp-kicker { position: absolute; left: 50%; top: 5vh; translate: -50% 0; font-weight: 900; font-size: clamp(1rem, 2.6vw, 1.8rem); padding: .3em 1em; background: #e21b3c; border: 3px solid ${INK}; box-shadow: 0 5px 0 ${INK}; border-radius: .6rem; z-index: 4; white-space: nowrap; }

.fbp-arena { position: absolute; inset: 0; background: linear-gradient(#2a1037 0 62%, #7a4a26 62% 100%); }
.fbp-wind { position: absolute; left: 0; right: 0; top: 30%; height: 40%; background: repeating-linear-gradient(0deg, transparent 0 22px, rgba(255,255,255,.22) 22px 24px); animation: fbp-wind .35s linear infinite; }
@keyframes fbp-wind { from { background-position: 0 0; } to { background-position: -300px 0; } }
.fbp-fig { position: absolute; bottom: 24vh; height: 54vh; aspect-ratio: 200 / 360; transition: left .14s cubic-bezier(.6,0,.4,1), transform .14s; }
.fbp-fig[data-side="h"] { left: 12%; }
.fbp-fig[data-side="v"] { left: 76%; transform: scaleX(-1); }
[data-phase="freeze"] .fbp-fig[data-side="h"], [data-phase="drop"] .fbp-fig[data-side="h"] { left: 70%; transform: none; }
[data-phase="freeze"] .fbp-fig[data-side="v"], [data-phase="drop"] .fbp-fig[data-side="v"] { left: 18%; transform: scaleX(-1); }
[data-phase="drop"] .fbp-fig[data-side="v"] .fbp-rig { animation: fbp-fall .5s cubic-bezier(.5,0,.75,0) forwards; }
@keyframes fbp-fall { to { transform: rotate(-88deg) translateY(10%); } }
.fbp-rig { position: absolute; inset: 0; transform-origin: 50% 100%; }
.fbp-gun { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.fbp-tag { position: absolute; left: 50%; top: 100%; translate: -50% 8px; font-weight: 900; font-size: clamp(1rem, 2.4vw, 1.6rem); padding: .1em .6em; border: 3px solid ${INK}; border-radius: .5rem; box-shadow: 0 4px 0 ${INK}; white-space: nowrap; }
.fbp-fig[data-side="v"] .fbp-tag { transform: scaleX(-1); }
.fbp-dash { position: absolute; left: 0; right: 0; bottom: 42vh; height: 1.6vh; background: #fff; box-shadow: 0 0 0 4px ${INK}; animation: fbp-cut .18s ease-out both; }

.fbp-eyes { position: absolute; inset: 0; display: grid; grid-template-rows: 1fr 1fr; gap: 1vh; background: ${INK}; }
.fbp-eye { position: relative; overflow: hidden; border-block: 4px solid #fff; }
.fbp-eye > div { position: absolute; left: 50%; top: 50%; width: 120vh; aspect-ratio: 1; translate: -50% -42%; }
.fbp-eye:nth-child(1) { animation: fbp-in-l .2s ease-out both; }
.fbp-eye:nth-child(2) { animation: fbp-in-r .2s .15s ease-out both; }

.fbp-impact { position: absolute; inset: 0; background: #fff; z-index: 5; }
.fbp-impact .fbp-fig .fbp-rig { filter: brightness(0); }
.fbp-draw { position: absolute; left: 50%; top: 22vh; translate: -50% 0; font-size: clamp(4rem, 16vw, 14rem); font-weight: 900; font-style: italic; color: #e21b3c; -webkit-text-stroke: 4px ${INK}; z-index: 6; animation: fbp-vs .25s cubic-bezier(.3,1.8,.5,1) both; }
.fbp-dots { position: absolute; left: 50%; top: 16vh; translate: -50% 0; font-size: clamp(3rem, 8vw, 6rem); font-weight: 900; letter-spacing: .2em; text-shadow: 4px 4px 0 ${INK}; }
.fbp-splat { position: absolute; left: 14%; bottom: 22vh; width: 22vh; height: 12vh; background: #d0021b; border: 3px solid ${INK}; border-radius: 48% 52% 44% 56% / 60% 40% 60% 40%; animation: fbp-splat .5s .3s cubic-bezier(.2,.9,.3,1.3) both; }
@keyframes fbp-splat { from { scale: 0; } to { scale: 1; } }
.fbp-win { position: absolute; left: 50%; top: 14vh; translate: -50% 0; font-size: clamp(2rem, 7vw, 5.5rem); font-weight: 900; font-style: italic; color: #ffd23f; -webkit-text-stroke: 3px ${INK}; text-shadow: 6px 6px 0 ${INK}; white-space: nowrap; animation: fbp-name .4s .35s cubic-bezier(.3,1.6,.5,1) both; }
.fbp-shake { animation: fbp-shake .45s cubic-bezier(.36,.07,.19,.97) both; }
@keyframes fbp-shake { 10%, 90% { translate: -6px 0; } 20%, 80% { translate: 10px 4px; } 30%, 50%, 70% { translate: -14px -4px; } 40%, 60% { translate: 14px 2px; } }

.fbp-bar { position: absolute; right: 12px; top: max(10px, env(safe-area-inset-top)); display: flex; gap: 6px; z-index: 10; }
.fbp-btn { height: 36px; padding: 0 14px; border-radius: 999px; border: 2.5px solid ${INK}; background: #fff; color: ${INK}; font-weight: 900; font-size: 14px; box-shadow: 0 3px 0 ${INK}; cursor: pointer; }
.fbp-btn:focus-visible { outline: 3px solid #ffd23f; outline-offset: 2px; }
.fbp-btn:active { translate: 0 2px; box-shadow: 0 1px 0 ${INK}; }
@media (prefers-reduced-motion: reduce) { .fbp *, .fbp *::before { animation: none !important; transition: none !important; } }
`;

function Rig({ a, pose, expression, crop = 'full' }: { a: RecapActor; pose: Pose; expression: Expression; crop?: 'full' | 'bust' | 'head' }) {
  return (
    <AvatarRig
      traits={a.traits}
      standIn={a.hasAvatar ? null : a.color}
      standInLabel={a.hasAvatar ? null : initialsOf(a.name)}
      pose={pose}
      expression={expression}
      crop={crop}
      style={{ width: '100%', height: '100%' }}
    />
  );
}

/** Pistol in the pointing hand (rig units, facing right). */
function Pistol({ smoke }: { smoke: boolean }) {
  return (
    <svg className="fbp-gun" viewBox="0 0 200 360" aria-hidden>
      <g stroke={INK} strokeWidth={3} strokeLinejoin="round">
        <rect x={204} y={126} width={42} height={13} rx={3} fill="#2f3138" />
        <rect x={208} y={134} width={13} height={24} rx={3} fill="#4a4d57" />
      </g>
      {smoke && <circle cx={256} cy={124} r={9} fill="#d9d4cf" stroke={INK} strokeWidth={2} />}
    </svg>
  );
}

function Duel({ hero, victim, n, total }: { hero: RecapActor; victim: RecapActor; n: number; total: number }) {
  const [phase, setPhase] = useState<Phase>('faceoff');
  const [impact, setImpact] = useState(false);
  useEffect(() => {
    sfx('whoosh');
    sfx('sting');
    const at = (ms: number, fn: () => void) => window.setTimeout(fn, ms);
    const t = [
      at(AT.standoff, () => { setPhase('standoff'); sfx('whoosh'); }),
      at(AT.eyes, () => { setPhase('eyes'); sfx('tick'); }),
      at(AT.eyes + 300, () => sfx('cock')),
      at(AT.draw, () => { setPhase('draw'); setImpact(true); sfx('gunshot'); }),
      at(AT.draw + 60, () => sfx('gunshot')),
      at(AT.draw + 140, () => setImpact(false)),
      at(AT.freeze, () => setPhase('freeze')),
      at(AT.drop, () => { setPhase('drop'); sfx('thud'); sfx('ko'); }),
    ];
    return () => t.forEach(window.clearTimeout);
  }, []);

  const label = total > 1 ? `Duel ${n + 1} of ${total}` : 'The duel';
  const fighters = (heroPose: Pose, victimPose: Pose, he: Expression, ve: Expression) => (
    <>
      <div className="fbp-fig" data-side="h">
        <div className="fbp-rig"><Rig a={hero} pose={heroPose} expression={he} />{heroPose === 'point' && <Pistol smoke={phase !== 'draw'} />}</div>
        <span className="fbp-tag" style={{ background: hero.color }}>{hero.name}</span>
      </div>
      <div className="fbp-fig" data-side="v">
        <div className="fbp-rig"><Rig a={victim} pose={victimPose} expression={ve} />{victimPose === 'point' && <Pistol smoke={false} />}</div>
        <span className="fbp-tag" style={{ background: victim.color }}>{victim.name}</span>
      </div>
    </>
  );

  return (
    <div className={`fbp-stage ${phase === 'draw' || phase === 'drop' ? 'fbp-shake' : ''}`} style={{ position: 'absolute', inset: 0 }} data-phase={phase}>
      {phase === 'faceoff' && (
        <>
          <div className="fbp-lines" aria-hidden />
          <div className="fbp-panel" data-side="h" style={{ background: hero.color }}>
            <div className="fbp-bust"><Rig a={hero} pose="fight" expression="determined" crop="bust" /></div>
            <div className="fbp-name">{hero.name}<span className="fbp-team">{hero.teamName}</span></div>
          </div>
          <div className="fbp-panel" data-side="v" style={{ background: victim.color }}>
            <div className="fbp-name">{victim.name}<span className="fbp-team">{victim.teamName}</span></div>
            <div className="fbp-bust" style={{ transform: 'translateY(16vh) scaleX(-1)' }}><Rig a={victim} pose="fight" expression="angry" crop="bust" /></div>
          </div>
          <div className="fbp-slash" aria-hidden />
          <div className="fbp-vs">VS</div>
          <span className="fbp-kicker">{label}</span>
        </>
      )}
      {phase === 'standoff' && (
        <div className="fbp-arena">
          <div className="fbp-wind" aria-hidden />
          {fighters('hips', 'hips', 'determined', 'angry')}
        </div>
      )}
      {phase === 'eyes' && (
        <div className="fbp-eyes">
          <div className="fbp-eye" style={{ background: hero.color }}><div><Rig a={hero} pose="stand" expression="determined" crop="head" /></div></div>
          <div className="fbp-eye" style={{ background: victim.color }}><div style={{ transform: 'scaleX(-1)' }}><Rig a={victim} pose="stand" expression="nervous" crop="head" /></div></div>
        </div>
      )}
      {(phase === 'draw' || phase === 'freeze' || phase === 'drop') && (
        <div className={impact ? 'fbp-arena fbp-impact' : 'fbp-arena'}>
          {phase === 'draw' && <div className="fbp-dash" aria-hidden />}
          {phase === 'drop' && <div className="fbp-splat" aria-hidden />}
          {phase === 'draw' ? fighters('point', 'point', 'determined', 'shocked') : fighters('hips', phase === 'drop' ? 'slump' : 'stand', 'smug', phase === 'drop' ? 'ko' : 'shocked')}
          {phase === 'draw' && <div className="fbp-draw">DRAW!</div>}
          {phase === 'freeze' && <div className="fbp-dots" aria-hidden>...</div>}
          {phase === 'drop' && <div className="fbp-win">{hero.name.split(' ')[0].toUpperCase()} WINS</div>}
        </div>
      )}
    </div>
  );
}

export function FinalBattlePlayer({ script, onClose, duels = 3 }: { script: RecapScript; onClose: () => void; duels?: number }) {
  const count = Math.min(duels, script.heroes.length, script.victims.length);
  const [step, setStep] = useState(0);
  const inBattle = step >= count;
  // The page behind stays put for the whole show, duels included.
  useEffect(() => lockScroll(), []);

  useEffect(() => {
    if (inBattle) return;
    music.stop(0.2);
    const t = window.setTimeout(() => setStep(s => s + 1), DUEL_MS);
    return () => window.clearTimeout(t);
  }, [step, inBattle]);

  const skip = useCallback(() => setStep(count), [count]);
  useEffect(() => {
    if (inBattle) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        skip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inBattle, onClose, skip]);

  // A short beat of black before the battle, so the key or tap that skipped the duels
  // doesn't also skip the battle.
  const [battleReady, setBattleReady] = useState(false);
  useEffect(() => {
    if (!inBattle) return;
    const t = window.setTimeout(() => setBattleReady(true), 350);
    return () => window.clearTimeout(t);
  }, [inBattle]);
  if (inBattle) return battleReady ? <RecapPlayer script={script} caption={cannedCaption(script)} onClose={onClose} /> : createPortal(<div style={{ position: 'fixed', inset: 0, zIndex: 85, background: INK }} />, document.body);
  return createPortal(
    <div className="fbp" role="dialog" aria-modal aria-label="Final battle: the duels" onClick={() => setStep(s => s + 1)}>
      <style>{CSS}</style>
      <Duel key={step} hero={script.heroes[step]} victim={script.victims[step]} n={step} total={count} />
      <div className="fbp-bar">
        <button type="button" className="fbp-btn" onClick={e => { e.stopPropagation(); skip(); }} autoFocus>Skip to the battle</button>
        <button type="button" className="fbp-btn" aria-label="Close" onClick={e => { e.stopPropagation(); onClose(); }}>✕</button>
      </div>
    </div>,
    document.body,
  );
}
