// Dev-only preview of every recap scene. Served by the Vite dev server at
// /src/components/recap/demo/recap-demo.html (not part of the production build).
//   ?scene=brawl          autoplay a scene
//   ?scene=brawl&t=3500   freeze a scene at a time (for screenshots); window.__recapSeek(t)
//   ?theme=party          Party theme on <html>
//   &reduced=1            pretend prefers-reduced-motion (shows the result card)
//   &phone=1              render the page inside a 390x844 phone frame
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/index.css';
import { RecapPlayer } from '../RecapPlayer';
import { SceneStage, type SceneStageHandle } from '../SceneStage';
import { SCENES } from '../scenes';
import { SCENE_IDS, type SceneId } from '../captionFacts';
import { cannedCaption } from '../captions';
import { SAMPLES, sampleScript } from './sampleData';

declare global {
  interface Window {
    __recapSeek?: (t: number) => void;
    __recapDuration?: () => number;
  }
}

const params = new URLSearchParams(location.search);

function Frozen({ id, t }: { id: SceneId; t: number }) {
  const ref = useRef<SceneStageHandle>(null);
  const [script] = useState(() => sampleScript(id));
  useEffect(() => {
    let stop = false;
    const tryIt = () => {
      if (stop) return;
      if (ref.current && ref.current.duration() > 0) {
        ref.current.seek(t);
        window.__recapSeek = v => ref.current?.seek(v);
        window.__recapDuration = () => ref.current?.duration() ?? 0;
      } else setTimeout(tryIt, 50);
    };
    tryIt();
    return () => {
      stop = true;
    };
  }, [t]);
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <SceneStage ref={ref} scene={SCENES[id]} script={script} insetTop={84} insetBottom={40} paused />
    </div>
  );
}

function PhoneFrame() {
  const inner = new URLSearchParams(location.search);
  inner.delete('phone');
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#111' }}>
      <iframe title="phone" src={`${location.pathname}?${inner.toString()}`} width={390} height={844} style={{ border: '10px solid #000', borderRadius: 36, background: '#fff', transform: 'scale(0.8)' }} />
    </div>
  );
}

function Demo() {
  const initial = params.get('scene');
  const [scene, setScene] = useState<SceneId | null>(initial && (SCENE_IDS as readonly string[]).includes(initial) ? (initial as SceneId) : null);
  const [theme, setTheme] = useState(params.get('theme') === 'party' ? 'party' : 'classic');
  const [startAtResult, setStartAtResult] = useState(params.get('reduced') === '1');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const t = params.get('t');
  if (params.get('phone') === '1') return <PhoneFrame />;
  if (scene && t !== null) return <Frozen id={scene} t={Number(t)} />;

  const script = scene ? sampleScript(scene) : null;
  return (
    <div style={{ minHeight: '100vh', padding: 24 }} className="bg-background text-foreground">
      <div className="surface mx-auto max-w-xl p-5">
        <p className="eyebrow">Dev preview</p>
        <h1 className="mt-1 text-2xl font-bold">Recap scenes</h1>
        <div className="mt-3 flex gap-2 text-sm">
          <button type="button" className="rounded-lg border px-3 py-1.5" onClick={() => setTheme(theme === 'party' ? 'classic' : 'party')}>
            Theme: {theme}
          </button>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={startAtResult} onChange={e => setStartAtResult(e.target.checked)} /> Result only
          </label>
        </div>
        <ul className="mt-4 grid gap-2">
          {SAMPLES.map(s => (
            <li key={s.id}>
              <button type="button" className="w-full rounded-lg bg-primary px-4 py-3 text-left font-semibold text-primary-foreground" onClick={() => setScene(s.id)}>
                {s.id} <span className="font-normal opacity-80">· {s.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {script && <RecapPlayer key={scene} script={script} caption={cannedCaption(script, 1)} live startAtResult={startAtResult} onClose={() => setScene(null)} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
