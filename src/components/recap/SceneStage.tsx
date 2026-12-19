// Renders a scene's world (backdrop SVG, actors, front SVG) scaled to fit its parent, plus
// impact words, and plays the scene's timeline on a Director.
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { AvatarRig, type AvatarRigHandle } from '@/components/avatar/AvatarRig';
import type { Expression, PartName } from '@/components/avatar/rigSpec';
import { initialsOf } from '@/components/avatar/traits';
import { BurstSvg, INK } from './art';
import { Director } from './director';
import { DEFAULT_FOCUS, WORLD, createPlayCtx, type ActorHandle, type ActorSpec, type ImpactSpec, type SceneDef } from './sceneKit';
import type { RecapScript } from './types';

export interface SceneStageHandle {
  /** Jump to the last frame (no confetti) and report done. */
  skip: () => void;
  /** Preview only: pause and jump to a scene time. */
  seek: (t: number) => void;
  /** Scene length in virtual ms (0 before it is built). */
  duration: () => number;
}

interface SceneStageProps {
  scene: SceneDef;
  script: RecapScript;
  /** Space kept free at the top for name plates (px). */
  insetTop?: number;
  /** Space kept free at the bottom (px). */
  insetBottom?: number;
  /** Show the last frame immediately (prefers-reduced-motion). */
  still?: boolean;
  /** Preview: build the timeline but do not run the clock. */
  paused?: boolean;
  /** Replay counter: each replay picks fresh seeded variations (camera, gags, celebration). */
  variation?: number;
  onDone?: () => void;
}

const RIG_ASPECT = 200 / 360;

const Actor = memo(function Actor({
  spec,
  expression,
  onReady,
}: {
  spec: ActorSpec;
  expression: Expression;
  onReady: (key: string, handle: ActorHandle | null) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const rig = useRef<AvatarRigHandle>(null);
  const [targets, setTargets] = useState<Partial<Record<PartName, SVGGElement>> | null>(spec.props?.length ? null : {});

  useLayoutEffect(() => {
    if (!spec.props?.length || !rig.current) return;
    const parts = rig.current.getParts();
    setTargets(parts);
  }, [spec.props]);

  useEffect(() => {
    if (!targets || !wrap.current || !inner.current || !rig.current) return;
    onReady(spec.key, { spec, el: wrap.current, inner: inner.current, rig: rig.current });
    return () => onReady(spec.key, null);
  }, [targets, spec, onReady]);

  const w = spec.h * RIG_ASPECT;
  const style: CSSProperties = {
    position: 'absolute',
    left: spec.x - w / 2,
    top: spec.floor - spec.h,
    width: w,
    height: spec.h,
    zIndex: spec.z ?? 1,
    transformOrigin: '50% 100%',
    opacity: spec.hidden ? 0 : undefined,
  };
  return (
    <div ref={wrap} style={style} data-actor={spec.key}>
      <div ref={inner} style={{ position: 'absolute', inset: 0, transformOrigin: '50% 100%' }}>
        <AvatarRig ref={rig} traits={spec.actor.traits} standIn={spec.actor.hasAvatar ? null : spec.actor.color} standInLabel={spec.actor.hasAvatar ? null : initialsOf(spec.actor.name)} expression={expression} pose={spec.pose ?? 'stand'} facing={spec.facing} style={{ width: '100%', height: '100%' }} />
      </div>
      {targets && spec.props?.map((p, i) => (targets[p.part] ? <PropPortal key={i} target={targets[p.part]!} node={p.node} /> : null))}
      {spec.tag && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: spec.tagAbove ? '-4%' : '100%',
            transform: spec.tagAbove ? 'translate(-50%, -100%)' : 'translate(-50%, 6px)',
            whiteSpace: 'nowrap',
            fontWeight: 900,
            fontSize: Math.max(13, spec.h * 0.075),
            padding: '2px 8px',
            borderRadius: 6,
            background: spec.actor.color,
            color: 'hsl(var(--paper))',
            border: `2.5px solid ${INK}`,
            boxShadow: `0 3px 0 ${INK}`,
          }}
        >
          {spec.actor.name}
        </div>
      )}
    </div>
  );
});

function PropPortal({ target, node }: { target: SVGGElement; node: React.ReactNode }) {
  return createPortal(node, target);
}

/**
 * An impact word, popped in and out by the director (opacity + scale on the outer anchor).
 * Long words shrink to fit the stage width and slide in from the edges, so stamps like
 * "ARM WRESTLE" or "MARCUS FOUND A CHAIR" are never clipped on a phone.
 */
function Impact({ spec, unit, boxW, top, onFit }: { spec: ImpactSpec; unit: number; boxW: number; top: number | string; onFit: (id: string, rect: ImpactRect) => void }) {
  const nominal = spec.size * unit;
  const textRef = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<{ size: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || !boxW) return;
    let cancelled = false;
    const measure = () => {
      if (cancelled || !textRef.current) return;
      // Measured at the nominal size (fit is applied below), so this is the natural width.
      el.style.fontSize = `${nominal}px`;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const rad = (Math.abs(spec.rot ?? -6) * Math.PI) / 180;
      const rotW = w * Math.cos(rad) + h * Math.sin(rad);
      // Leave room for the pop overshoot (x1.06 pulse) and a small margin each side.
      const maxW = boxW * 0.8;
      const k = rotW > maxW ? maxW / rotW : 1;
      const size = nominal * k;
      const half = (rotW * k) / 2;
      const margin = boxW * 0.05;
      const cx = (spec.x / 100) * boxW;
      const left = half * 2 >= boxW - 2 * margin ? boxW / 2 : Math.min(boxW - margin - half, Math.max(margin + half, cx));
      el.style.fontSize = `${size}px`;
      setFit(prev => (prev && Math.abs(prev.size - size) < 0.5 && Math.abs(prev.left - left) < 0.5 ? prev : { size, left }));
      onFit(spec.id, { cx: left, w: rotW * k, h: h * k });
    };
    measure();
    // Montserrat may still be loading on first paint: measure again once it is in.
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [nominal, boxW, spec.id, spec.x, spec.rot, spec.text, onFit]);

  const size = fit?.size ?? nominal;
  return (
    <div
      data-impact={spec.id}
      style={{
        position: 'absolute',
        left: fit ? fit.left : `${spec.x}%`,
        top,
        opacity: 0,
        pointerEvents: 'none',
        zIndex: 30,
        // A 0x0 anchor so the director scales the word around its centre.
        width: 0,
        height: 0,
        transformOrigin: '0 0',
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, transform: `translate(-50%, -50%) rotate(${spec.rot ?? -6}deg)` }}>
        {spec.burst && <BurstSvg fill={spec.burst} />}
        <span
          ref={textRef}
          style={{
            position: 'relative',
            display: 'block',
            whiteSpace: 'nowrap',
            fontFamily: 'Montserrat, system-ui, sans-serif',
            fontWeight: 900,
            fontStyle: 'italic',
            fontSize: size,
            lineHeight: 0.95,
            letterSpacing: '-0.01em',
            textTransform: 'uppercase',
            color: spec.color,
            WebkitTextStroke: `${Math.max(2, size * 0.055)}px ${INK}`,
            paintOrder: 'stroke fill',
            textShadow: `${Math.max(2, size * 0.06)}px ${Math.max(2, size * 0.07)}px 0 ${INK}`,
          }}
        >
          {spec.text}
        </span>
      </div>
    </div>
  );
}

/**
 * World y of an impact word. Words without `wy` give `y` as a % of the screen as it was tuned
 * on a 1280x800 host screen (world fitted at scale ~1.03 under a 104 px header); this maps
 * that to the same spot of the set.
 */
function impactWorldY(spec: ImpactSpec) {
  return spec.wy ?? (spec.y * 8 - 104) / 1.025;
}

/** Where an impact word sits on screen once fitted (px), for overlap checks. */
export interface ImpactRect {
  cx: number;
  w: number;
  h: number;
}

export const SceneStage = forwardRef<SceneStageHandle, SceneStageProps>(function SceneStage(
  { scene, script: baseScript, insetTop = 0, insetBottom = 0, still = false, paused = false, variation = 0, onDone },
  ref,
) {
  // Scenes pick their variations from the seed; a replay nudges it so it does not repeat.
  const script = useMemo(() => (variation ? { ...baseScript, seed: (baseScript.seed + variation * 137) % 1000 } : baseScript), [baseScript, variation]);
  const host = useRef<HTMLDivElement>(null);
  const camRef = useRef<HTMLDivElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const director = useRef<Director | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finished = useRef(false);

  const specs = useMemo(() => scene.layout(script), [scene, script]);
  const impacts = useMemo<ImpactSpec[]>(
    () => [
      { id: '__title', text: scene.title(script), color: '#ffd23f', burst: null, x: scene.titleAt?.x ?? 50, y: scene.titleAt?.y ?? 38, ...(scene.titleAt?.wy != null ? { wy: scene.titleAt.wy } : {}), size: scene.titleAt?.size ?? 0.15, rot: -5 },
      ...scene.impacts(script),
    ],
    [scene, script],
  );
  const [exprs, setExprs] = useState<Record<string, Expression>>({});
  const actors = useRef(new Map<string, ActorHandle>());
  const [readyCount, setReadyCount] = useState(0);
  const [box, setBox] = useState({ w: 0, h: 0 });

  // Fitted on-screen boxes of impact words (filled by <Impact> layout effects).
  const impactRects = useRef(new Map<string, ImpactRect>());
  const geom = useRef({ top: 0, s: 1, minY: 0, maxY: 0 });
  // Every word sits on a spot of the set (world y), so it moves with the framing and stays by
  // the action on any screen shape, kept inside the free area (never under the header).
  const impactTop = (spec: ImpactSpec) => {
    const g = geom.current;
    const y = g.top + impactWorldY(spec) * g.s;
    return Math.min(g.maxY, Math.max(g.minY, y));
  };
  const onFit = useCallback((id: string, rect: ImpactRect) => impactRects.current.set(id, rect), []);

  const onReady = useCallback((key: string, handle: ActorHandle | null) => {
    if (handle) actors.current.set(key, handle);
    else actors.current.delete(key);
    setReadyCount(actors.current.size);
  }, []);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const allReady = readyCount === specs.length && box.w > 0;

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    doneRef.current?.();
  }, []);

  useEffect(() => {
    if (!allReady || !camRef.current || !shakeRef.current || !flashRef.current || !host.current) return;
    finished.current = false;
    const d = new Director();
    const c = createPlayCtx(d, script, specs, {
      stage: host.current,
      cam: camRef.current,
      shake: shakeRef.current,
      flash: flashRef.current,
      actors: actors.current,
      setExpression: (key, e) => setExprs(prev => (prev[key] === e ? prev : { ...prev, [key]: e })),
      impactBox: id => {
        const r = impactRects.current.get(id);
        const spec = impacts.find(i => i.id === id);
        if (!r || !spec || !host.current) return null;
        const cy = impactTop(spec);
        // A burst behind the word reaches well past the text (see BurstSvg insets).
        // Plus padding for rotation and the pop overshoot.
        const w = r.w * (spec.burst ? 1.56 : 1.2) + 24;
        const h = r.h * (spec.burst ? 1.76 : 1.3) + 24;
        return { x0: r.cx - w / 2, x1: r.cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
      },
    });
    c.impact('__title', 120, 1050);
    scene.play(c);
    // Impacts were queued: schedule them now, cutting short any word that would sit on top
    // of the next one (e.g. the title stamp under "GO!").
    c.flushImpacts();
    // A scene that marked its last beat ends there: loops scheduled past it are cut, not
    // waited out. Then hold the last frame a beat before the result card.
    const wrap = c.wrapAt();
    if (wrap != null) d.end = Math.min(d.end, wrap);
    d.end += 380;
    d.seek(0);
    director.current = d;
    if (still) {
      d.finish();
      finish();
      return () => d.dispose();
    }
    if (paused) return () => d.dispose();
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (d.advance(dt)) {
        window.clearTimeout(safety);
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Wall-clock safety net: if frames stall (a hidden tab gets no animation frames at all),
    // still land on the last frame so the result card shows. Slow-mo stretches at most ~3x.
    const safety = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      d.finish();
      finish();
    }, d.end * 3 + 3000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(safety);
      d.dispose();
    };
    // Built once per mount when every actor is ready; remount (key) to replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allReady]);

  useImperativeHandle(
    ref,
    () => ({
      skip: () => {
        director.current?.finish();
        finish();
      },
      seek: (t: number) => director.current?.seek(t, false),
      duration: () => director.current?.end ?? 0,
    }),
    [finish],
  );

  // Fit the scene's focus box (the action) to the space between the insets and centre it, so
  // the action is fully visible and as big as the screen allows on both phones and wide screens.
  const focus = typeof scene.focus === 'function' ? scene.focus(script) : (scene.focus ?? DEFAULT_FOCUS);
  const availH = Math.max(100, box.h - insetTop - insetBottom);
  const fw = focus.x1 - focus.x0;
  const fh = focus.y1 - focus.y0;
  const s = box.w ? Math.min(box.w / fw, availH / fh) : 1;
  const left = box.w / 2 - ((focus.x0 + focus.x1) / 2) * s;
  const top = insetTop + availH / 2 - ((focus.y0 + focus.y1) / 2) * s;
  const unit = Math.min(box.w, box.h);
  const { Back, Front } = scene;
  // Screen y (px) of an impact word: world-anchored when it has wy, else % of the stage.
  geom.current = { top, s, minY: insetTop + unit * 0.09, maxY: box.h - insetBottom - unit * 0.09 };

  return (
    <div ref={host} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: scene.backdrop.wall }}>
      <div style={{ position: 'absolute', left, top, width: WORLD.w, height: WORLD.h, transform: `scale(${s})`, transformOrigin: '0 0' }}>
        <div ref={camRef} style={{ position: 'absolute', inset: 0, transformOrigin: '50% 60%' }}>
          <div ref={shakeRef} style={{ position: 'absolute', inset: 0 }}>
            <svg viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} width={WORLD.w} height={WORLD.h} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
              <rect x={-2000} y={scene.backdrop.floorY} width={4720} height={2400} fill={scene.backdrop.floor} />
              {Back && <Back script={script} />}
            </svg>
            {specs.map(spec => (
              <Actor key={spec.key} spec={spec} expression={exprs[spec.key] ?? spec.expression ?? 'neutral'} onReady={onReady} />
            ))}
            {Front && (
              <svg viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} width={WORLD.w} height={WORLD.h} style={{ position: 'absolute', inset: 0, overflow: 'visible', zIndex: 20, pointerEvents: 'none' }} aria-hidden>
                <Front script={script} />
              </svg>
            )}
          </div>
        </div>
      </div>
      {impacts.map(i => (
        <Impact key={i.id} spec={i} unit={unit} boxW={box.w} top={impactTop(i)} onFit={onFit} />
      ))}
      <div ref={flashRef} style={{ position: 'absolute', inset: 0, opacity: 0, pointerEvents: 'none', zIndex: 40 }} />
    </div>
  );
});
