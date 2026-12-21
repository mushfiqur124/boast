// Full-screen Dawg of the Year show. The host clicks (or presses →/space) through:
// title, intro slides, each category (question, then the winner), the race so far with the
// top three hidden, 3rd and 2nd, a 3-2-1 drumroll, the Dawg of the Year, and final standings.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Crown, FileDown, Maximize2, Volume2, VolumeX, X } from 'lucide-react';
import { AvatarRig, type Expression, type Pose } from '@/components/avatar/AvatarRig';
import { Avatar } from '@/components/avatar/Avatar';
import { initialsOf, parseTraits, teamColor } from '@/components/avatar/traits';
import { BUILD_METRICS, RIG, type PartName } from '@/components/avatar/rigSpec';
import { AnswerShape } from '@/components/trivia/AnswerShape';
import { fireConfetti } from '@/components/trivia/podiumFx';
import confetti from 'canvas-confetti';
import { music, setSoundOn, sfx, useSoundOn } from '@/lib/sound';
import { ordinal } from '@/lib/activityFormat';
import { KdMark } from '@/components/KdMark';
import type { AwardKind, CategoryResult, DawgPerson, DawgResult, IntroSlide, PictureStyle, Standing } from '@/lib/dawgAwards';
import { computeHighlights, resultsHash, type HighlightsAi } from '@/lib/dawgHighlights';
import { fadeOut } from '@/lib/dawgMusic';
import { exportSlidesPdf } from '@/lib/dawgPdf';
import '@/dawg.css';

type Slide =
  | { kind: 'title' }
  | { kind: 'intro'; slide: IntroSlide }
  | { kind: 'section'; awardKind: AwardKind; count: number }
  | { kind: 'ask'; cat: CategoryResult; n: number }
  | { kind: 'reveal'; cat: CategoryResult; n: number }
  | { kind: 'hl-intro'; count: number }
  | { kind: 'hl'; title: string; stat: string; body: string; people: DawgPerson[]; n: number }
  | { kind: 'race' }
  | { kind: 'place'; standing: Standing[]; place: number }
  | { kind: 'drumroll' }
  | { kind: 'champion' }
  | { kind: 'final' };

const TONES = ['red', 'blue', 'yellow', 'green'] as const;

const LookContext = createContext<PictureStyle>('both');
const LOOKS: PictureStyle[] = ['avatars', 'photos', 'both'];
const LOOK_LABEL: Record<PictureStyle, string> = { avatars: 'Avatars', photos: 'Photos', both: 'Avatars with photos' };

const colourOf = (p: DawgPerson) => teamColor(p.teamId ?? p.id);

function Figure({ person, pose = 'stand', expression = 'happy', size, crown, className, style }: {
  person: DawgPerson;
  pose?: Pose;
  expression?: Expression;
  size?: number;
  crown?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const look = useContext(LookContext);
  const traits = parseTraits(person.avatar);
  if (person.photo && look === 'photos') {
    return (
      <div className={`dawg-fig dawg-fig--photo ${className ?? ''}`} style={style}>
        {crown && <Crown className="dawg-fig-crown" aria-hidden />}
        <img src={person.photo} alt={person.name} draggable={false} />
      </div>
    );
  }
  if (person.photo && look === 'both') {
    // The avatar shows off a polaroid of the real person: pointing at it, or holding it up.
    const showOff: Pose = pose === 'slump' || pose === 'facepalm' || pose === 'shrug' ? pose : 'point';
    return (
      <div className={`dawg-fig dawg-fig--both ${className ?? ''}`} style={style}>
        {crown && <Crown className="dawg-fig-crown" aria-hidden />}
        <div className="dawg-both-rig">
          <AvatarRig
            traits={traits}
            standIn={traits ? null : colourOf(person)}
            standInLabel={traits ? null : initialsOf(person.name)}
            pose={showOff}
            expression={expression}
            style={{ width: '100%', height: '100%' }}
            title={person.name}
          />
        </div>
        <div className="dawg-polaroid" aria-hidden>
          <img src={person.photo} alt="" draggable={false} />
        </div>
      </div>
    );
  }
  return (
    <div className={`dawg-fig ${className ?? ''}`} style={style}>
      {crown && <Crown className="dawg-fig-crown" aria-hidden />}
      <AvatarRig
        traits={traits}
        standIn={traits ? null : colourOf(person)}
        standInLabel={traits ? null : initialsOf(person.name)}
        pose={pose}
        expression={expression}
        size={size}
        style={size ? undefined : { width: '100%', height: '100%' }}
        title={person.name}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Winner stances: the defending champ raises the belt, a new champ stands over last
// year's winner, a first-ever winner plants a flag. Avatars only; photos keep the card.
// ---------------------------------------------------------------------------

/** Where a hand ends up for a pose, in rig units (shoulder + upper arm + forearm + fist). */
function fistOf(person: DawgPerson, upper: number, lower: number): [number, number] {
  const m = BUILD_METRICS[parseTraits(person.avatar)?.build ?? 'regular'];
  const sx = 100 + m.shoulder - m.arm / 2 + 1;
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = rad(upper);
  const b = rad(upper + lower);
  const ex = sx - 46 * Math.sin(a);
  const ey = RIG.shoulderY + 46 * Math.cos(a);
  return [ex - 48 * Math.sin(b), ey + 48 * Math.cos(b)];
}

function Rig({ person, pose, expression }: { person: DawgPerson; pose: Pose; expression: Expression }) {
  const traits = parseTraits(person.avatar);
  return (
    <AvatarRig
      traits={traits}
      standIn={traits ? null : colourOf(person)}
      standInLabel={traits ? null : initialsOf(person.name)}
      pose={pose}
      expression={expression}
      style={{ width: '100%', height: '100%' }}
      title={person.name}
    />
  );
}

const RAISE: Partial<Record<PartName, number>> = { 'arm-r-upper': -150, 'arm-r-lower': -10 };

/** Defending champ: the title belt held high. */
function BeltFigure({ person, className, style }: { person: DawgPerson; className?: string; style?: CSSProperties }) {
  const [x, y] = fistOf(person, RAISE['arm-r-upper']!, RAISE['arm-r-lower']!);
  return (
    <div className={`dawg-fig dawg-stance ${className ?? ''}`} style={style}>
      <Rig person={person} pose="raise" expression="smug" />
      <svg className="dawg-prop dawg-belt" viewBox="0 0 200 360" aria-hidden>
        <g transform={`translate(${x} ${y}) scale(1.45)`}>
          <path d="M-7 -4 C -12 30, -10 70, -4 110 L 6 110 C 2 70, 2 30, 7 -4 Z" className="dawg-belt-strap" />
          <ellipse cx="-1" cy="52" rx="27" ry="23" className="dawg-belt-plate" />
          <ellipse cx="-1" cy="52" rx="19" ry="16" className="dawg-belt-inner" />
          <path d="M-1 40 L 3 48 L 12 49 L 5 55 L 7 64 L -1 59 L -9 64 L -7 55 L -14 49 L -5 48 Z" className="dawg-belt-star" />
          <rect x="-8" y="16" width="13" height="11" rx="2" className="dawg-belt-plate" />
          <rect x="-7" y="80" width="12" height="11" rx="2" className="dawg-belt-plate" />
          <ellipse cx="-12" cy="44" rx="5" ry="3" className="dawg-belt-glint" />
        </g>
      </svg>
    </div>
  );
}

/** First winner of a new award: plants the flag. */
function FlagFigure({ person, className, style }: { person: DawgPerson; className?: string; style?: CSSProperties }) {
  const [x, y] = fistOf(person, RAISE['arm-r-upper']!, RAISE['arm-r-lower']!);
  return (
    <div className={`dawg-fig dawg-stance ${className ?? ''}`} style={style}>
      <Rig person={person} pose="raise" expression="happy" />
      <svg className="dawg-prop dawg-flag" viewBox="0 0 200 360" aria-hidden>
        <line x1={x} y1={y - 70} x2={x} y2={352} className="dawg-flag-pole" />
        <circle cx={x} cy={y - 72} r="5" className="dawg-flag-knob" />
        <g className="dawg-flag-cloth" style={{ transformOrigin: `${x}px ${y - 66}px` }}>
          <path d={`M${x} ${y - 66} L ${x - 78} ${y - 52} L ${x - 66} ${y - 36} L ${x - 80} ${y - 18} L ${x} ${y - 24} Z`} />
          <text x={x - 34} y={y - 36} textAnchor="middle" className="dawg-flag-text">1st</text>
        </g>
      </svg>
    </div>
  );
}

/** A new champ stands over last year's winner, foot on them. Stage is 340 x 360 rig units. */
function StompScene({ winner, loser, className }: { winner: DawgPerson; loser: DawgPerson; className?: string }) {
  return (
    <div className={`dawg-stomp ${className ?? ''}`} aria-label={`${winner.name} takes it from ${loser.name}`}>
      <div className="dawg-stomp-loser">
        <Rig person={loser} pose="stand" expression="ko" />
      </div>
      <div className="dawg-stomp-winner">
        <Rig person={winner} pose="stomp" expression="smug" />
      </div>
      <span className="dawg-stomp-tag">Dethroned {loser.name}</span>
    </div>
  );
}

const joinNames = (people: DawgPerson[]) =>
  people.length <= 1 ? (people[0]?.name ?? '') : `${people.slice(0, -1).map(p => p.name).join(', ')} and ${people[people.length - 1].name}`;

const votesLabel = (n: number) => `${n} vote${n === 1 ? '' : 's'}`;
/** "3 firsts, 1 runner-up" when runner-up picks exist, else "3 votes". */
const pickLabel = (x: { votes: number; firsts: number; runners: number }, ranked: boolean) =>
  !ranked
    ? votesLabel(x.firsts)
    : [x.firsts && `${x.firsts} first${x.firsts === 1 ? '' : 's'}`, x.runners && `${x.runners} runner-up`].filter(Boolean).join(', ');
type Stance = { kind: 'stomp'; loser: DawgPerson } | { kind: 'each'; of: (p: DawgPerson) => 'belt' | 'flag' | 'plain' };
/** How the winners pose on a reveal. Roasts keep the facepalm. */
function revealStance(cat: CategoryResult, look: PictureStyle): Stance {
  if (cat.kind !== 'positive') return { kind: 'each', of: () => 'plain' };
  const last = new Set(cat.lastYear.people.map(p => p.id));
  const real = (p: DawgPerson) => !p.id.startsWith('ly:');
  const showsPhoto = (p: DawgPerson) => look === 'photos' && !!p.photo;
  const w = cat.winners;
  const dethroned = cat.lastYear.people.filter(p => real(p) && !w.some(x => x.id === p.id));
  if (w.length === 1 && !cat.defended && dethroned.length && !showsPhoto(w[0]) && !showsPhoto(dethroned[0])) return { kind: 'stomp', loser: dethroned[0] };
  const firstEver = cat.isNew || !cat.lastYear.label.trim();
  return { kind: 'each', of: p => (last.has(p.id) ? 'belt' : firstEver ? 'flag' : 'plain') };
}

const pointsLabel = (n: number) => `${n} point${Math.abs(n) === 1 ? '' : 's'}`;

export function DawgShow({ result, title, slides: intro, people, onExit, look: initialLook = 'both', onLookChange, highlights = true, highlightsAi, revealTrack }: {
  result: DawgResult;
  title: string;
  slides: IntroSlide[];
  people: DawgPerson[];
  onExit: () => void;
  look?: PictureStyle;
  onLookChange?: (look: PictureStyle) => void;
  highlights?: boolean;
  highlightsAi?: HighlightsAi | null;
  /** The host's own song for the Dawg of the Year reveal (object URL), from `start` seconds. */
  revealTrack?: { url: string; start: number } | null;
}) {
  const [look, setLook] = useState<PictureStyle>(initialLook);
  const cycleLook = useCallback(() => {
    setLook(l => {
      const next = LOOKS[(LOOKS.indexOf(l) + 1) % LOOKS.length];
      onLookChange?.(next);
      return next;
    });
  }, [onLookChange]);
  const soundOn = useSoundOn();
  const rootRef = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [jumping, setJumping] = useState(false);
  const [jumpTo, setJumpTo] = useState('');
  const [count, setCount] = useState(3);
  // PDF export: steps through the slides quietly, every reveal already finished.
  const [exporting, setExporting] = useState<{ done: number; total: number } | null>(null);
  const exportingRef = useRef(false);
  const cancelExport = useRef(false);
  const [exportError, setExportError] = useState(false);

  const slides = useMemo<Slide[]>(() => {
    const s: Slide[] = [{ kind: 'title' }];
    for (const slide of intro) if (slide.title.trim() || slide.body.trim()) s.push({ kind: 'intro', slide });
    result.categories.forEach((cat, n) => {
      // A title card whenever the show moves on to the roasts or the predictions.
      if (n === 0 ? cat.kind !== 'positive' : result.categories[n - 1].kind !== cat.kind) {
        s.push({ kind: 'section', awardKind: cat.kind, count: result.categories.filter(c => c.kind === cat.kind).length });
      }
      s.push({ kind: 'ask', cat, n });
      s.push({ kind: 'reveal', cat, n });
    });
    if (highlights) {
      const ai = highlightsAi && highlightsAi.hash === resultsHash(result) ? highlightsAi : null;
      const byName = new Map(people.map(p => [p.name, p]));
      const hl = [
        ...computeHighlights(result).map(h => ({ title: h.title, stat: h.stat, body: ai?.captions[h.id] || h.body, people: h.people })),
        ...(ai?.trends ?? []).map(t => ({ title: t.title, stat: '', body: t.body, people: t.people.map(n => byName.get(n)).filter((p): p is DawgPerson => !!p) })),
      ];
      if (hl.length) {
        s.push({ kind: 'hl-intro', count: hl.length });
        hl.forEach((h, n) => s.push({ kind: 'hl', ...h, n }));
      }
    }
    if (result.champions.length) {
      const rest = result.standings.filter(x => x.rank > 1);
      // No full leaderboard in the show: only the top three are ever named.
      for (const place of [3, 2]) {
        const at = rest.filter(x => x.rank === place);
        if (at.length) s.push({ kind: 'place', standing: at, place });
      }
      s.push({ kind: 'drumroll' }, { kind: 'champion' }, { kind: 'final' });
    }
    return s;
  }, [intro, result, highlights, highlightsAi, people]);

  const slide = slides[Math.min(i, slides.length - 1)];
  // The champion reveal plays out on its own; the first click skips to its end, the next moves on.
  const [champDone, setChampDone] = useState(false);
  const [champSkip, setChampSkip] = useState(0);
  const onChampion = slide.kind === 'champion';
  useEffect(() => {
    if (onChampion) {
      setChampDone(false);
      setChampSkip(0);
    }
  }, [onChampion]);
  // 3rd and 2nd place: a silhouette and clues first; the reveal comes on its own or on a click.
  const onPlace = slide.kind === 'place';
  const [placeOpen, setPlaceOpen] = useState(false);
  useEffect(() => setPlaceOpen(false), [i]);
  const next = useCallback(() => {
    if (onPlace && !placeOpen) {
      setPlaceOpen(true);
      return;
    }
    if (onChampion && !champDone) {
      setChampSkip(k => k + 1);
      return;
    }
    setI(n => Math.min(n + 1, slides.length - 1));
  }, [slides.length, onChampion, champDone, onPlace, placeOpen]);
  const prev = useCallback(() => setI(n => Math.max(n - 1, 0)), []);

  // Keyboard: → space enter next, ← back, Esc out, F full screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (exportingRef.current) {
        if (e.key === 'Escape') cancelExport.current = true;
        e.preventDefault();
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setJumpTo(String(i + 1));
        setJumping(true);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {
        e.preventDefault();
        prev();
      } else if (e.key === 'Escape' && !document.fullscreenElement) onExit();
      else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
      else if (e.key === 'p' || e.key === 'P') cycleLook();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onExit, cycleLook, i]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  // Music and effects per slide, only when moving forward (stepping back stays quiet).
  const lastIndex = useRef(-1);
  useEffect(() => {
    const forward = i > lastIndex.current;
    lastIndex.current = i;
    if (!forward || exportingRef.current) return;
    switch (slide.kind) {
      case 'title':
        music.play('lobby');
        break;
      case 'hl-intro':
        music.play('recap');
        sfx('sting');
        break;
      case 'hl':
        sfx('whoosh');
        sfx('pop', 0.3);
        break;
      case 'section':
        music.play('lobby');
        sfx('crash');
        break;
      case 'ask':
        music.play('question');
        sfx('whoosh');
        break;
      case 'reveal':
        music.stop(0.2);
        sfx('sting');
        sfx('cheer', 0.25);
        if (slide.cat.kind !== 'negative') window.setTimeout(() => fireConfetti(false), 450);
        if (slide.cat.defended) sfx('fanfare', 0.6);
        if (slide.cat.kind === 'positive' && !slide.cat.defended && slide.cat.winners.length === 1 && slide.cat.lastYear.people.some(p => !p.id.startsWith('ly:'))) {
          window.setTimeout(() => sfx('thud'), 700);
          window.setTimeout(() => sfx('ko', 0.7), 760);
        }
        break;
      case 'race':
        music.play('recap');
        sfx('pop');
        break;
      case 'place':
        music.stop(0.3);
        sfx('drumroll');
        break;
      case 'drumroll':
        music.stop(0.3);
        break;
      case 'final':
        if (!revealTrack) music.play('lobby');
        break;
    }
  }, [slide, i]);

  // The drumroll counts itself down and moves on to the champion.
  useEffect(() => {
    if (slide.kind !== 'drumroll' || exportingRef.current) return;
    setCount(3);
    sfx('drumroll');
    const t = [
      window.setTimeout(() => { setCount(2); sfx('tickUrgent'); }, 1100),
      window.setTimeout(() => { setCount(1); sfx('tickUrgent'); }, 2200),
      window.setTimeout(() => setI(n => n + 1), 3400),
    ];
    sfx('tickUrgent');
    return () => t.forEach(clearTimeout);
  }, [slide]);

  useEffect(() => () => music.stop(0.3), []);

  // The host's reveal song: starts on the Dawg of the Year, plays through the final standings.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const inReveal = (slide.kind === 'champion' || slide.kind === 'final') && !exporting;
  useEffect(() => {
    if (!revealTrack) return;
    const a = audioRef.current ?? new Audio(revealTrack.url);
    audioRef.current = a;
    if (inReveal && soundOn) {
      if (a.paused) {
        music.stop(0.2);
        a.currentTime = Math.max(0, revealTrack.start);
        a.volume = 1;
        void a.play().catch(() => undefined);
      }
    } else if (!a.paused) fadeOut(a);
  }, [inReveal, soundOn, revealTrack]);
  useEffect(() => () => audioRef.current?.pause(), []);

  const onStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (exportingRef.current) return;
    if ((e.target as HTMLElement).closest('button, input, form')) return;
    const x = e.clientX / window.innerWidth;
    if (x < 0.25) prev();
    else next();
  };

  // Every slide except the question cards (each reveal repeats the award name) and the
  // countdown, which only makes sense live.
  const pdfIndices = useMemo(() => slides.flatMap((s, k) => (s.kind === 'ask' || s.kind === 'drumroll' ? [] : [k])), [slides]);
  const exportPdf = async () => {
    if (exportingRef.current || !rootRef.current) return;
    const back = i;
    exportingRef.current = true;
    cancelExport.current = false;
    music.stop(0.2);
    audioRef.current?.pause();
    setExportError(false);
    setExporting({ done: 0, total: pdfIndices.length });
    try {
      await exportSlidesPdf({
        root: rootRef.current,
        indices: pdfIndices,
        goTo: k => new Promise<void>(resolve => {
          setI(k);
          window.setTimeout(resolve, 60);
        }),
        onProgress: (done, total) => setExporting({ done, total }),
        cancelled: () => cancelExport.current,
        filename: `${title.replace(/[^\w\s-]+/g, '').trim() || 'Dawg of the Year'}.pdf`,
        skip: node => node.classList?.contains('dawg-controls') || node.classList?.contains('dawg-export-card'),
      });
    } catch (e) {
      console.error('PDF export failed', e);
      setExportError(true);
    } finally {
      exportingRef.current = false;
      setExporting(null);
      setI(back);
    }
  };

  return (
    <LookContext.Provider value={look}>
    <div ref={rootRef} className="dawg-show" data-kind={slide.kind} data-exporting={exporting ? '' : undefined} onClick={onStageClick} role="presentation">
      <div className="dawg-bg-shapes" aria-hidden>
        {[0, 1, 2, 3].map(k => <AnswerShape key={k} index={k} className="dawg-bg-shape" />)}
      </div>

      <div className="dawg-stage" key={i}>
        {slide.kind === 'title' && (
          <div className="dawg-slide dawg-title">
            <div className="dawg-title-crowns" aria-hidden>
              {[0, 1, 2, 3].map(k => <AnswerShape key={k} index={k} className="dawg-title-shape" />)}
            </div>
            <h1 className="dawg-h1">{title}</h1>
            <p className="dawg-sub">{result.voters} dawgs voted. {result.categories.length} categories. One Dawg of the Year.</p>
            <ul className="dawg-lineup" aria-label="Everyone in the running">
              {people.map((p, k) => (
                <li key={p.id} style={{ '--d': `${k * 70}ms` } as CSSProperties}>
                  <Figure person={p} pose={k % 3 === 0 ? 'cheer' : k % 3 === 1 ? 'hips' : 'point'} expression="happy" />
                  <span>{p.name}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {slide.kind === 'intro' && (
          <div className="dawg-slide dawg-intro">
            <h2 className="dawg-h2">{slide.slide.title}</h2>
            {slide.slide.body.trim() && (
              <div className="dawg-intro-body">
                {slide.slide.body.split('\n').filter(l => l.trim()).map((l, k) => (
                  <p key={k} style={{ '--d': `${200 + k * 160}ms` } as CSSProperties}>{l.replace(/^[-•*]\s*/, '')}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {slide.kind === 'ask' && (
          <div className="dawg-slide dawg-ask" data-tone={TONES[slide.n % 4]}>
            <span className="dawg-count">Award {slide.n + 1} of {result.categories.length}</span>
            <AnswerShape index={slide.n % 4} className="dawg-ask-shape" />
            <h2 className="dawg-h1 dawg-ask-title">{slide.cat.title}</h2>
            <LastYear cat={slide.cat} />
          </div>
        )}

        {slide.kind === 'section' && (
          <div className="dawg-slide dawg-section" data-award-kind={slide.awardKind}>
            <div className="dawg-title-crowns" aria-hidden>
              {[0, 1, 2, 3].map(k => <AnswerShape key={k} index={k} className="dawg-title-shape" />)}
            </div>
            <h2 className="dawg-h1">{SECTION_TITLE[slide.awardKind]}</h2>
            <p className="dawg-sub">{slide.count} {slide.count === 1 ? 'award' : 'awards'}. {SECTION_SUB[slide.awardKind]}</p>
          </div>
        )}

        {slide.kind === 'reveal' && <Reveal cat={slide.cat} n={slide.n} />}

        {slide.kind === 'hl-intro' && (
          <div className="dawg-slide dawg-section">
            <KdMark className="dawg-hl-kd" />
            <h2 className="dawg-h1">The highlights</h2>
            <p className="dawg-sub">{slide.count} things KD noticed before the top three.</p>
          </div>
        )}

        {slide.kind === 'hl' && (
          <div className="dawg-slide dawg-hl" data-tone={TONES[(slide.n + 1) % 4]}>
            <span className="dawg-count">Highlight {slide.n + 1}</span>
            <h2 className="dawg-h2">{slide.title}</h2>
            {slide.people.length > 0 && (
              <div className="dawg-hl-figs" style={{ '--n': slide.people.length } as CSSProperties}>
                {slide.people.map((p, k) => (
                  <Figure key={p.id} person={p} pose={(['point', 'cheer', 'hips', 'flex'] as Pose[])[(slide.n + k) % 4]} expression={k % 2 ? 'smug' : 'happy'} className="dawg-hl-fig" style={{ '--d': `${200 + k * 140}ms` } as CSSProperties} />
                ))}
              </div>
            )}
            {slide.stat && <p className="dawg-hl-stat">{slide.stat}</p>}
            <p className="dawg-hl-body">{slide.body}</p>
          </div>
        )}

        {slide.kind === 'race' && (
          <div className="dawg-slide dawg-race">
            <h2 className="dawg-h2">The race for Dawg of the Year</h2>
            <p className="dawg-sub">The top three stay hidden.</p>
            <RaceBars standings={result.standings} hideTop={3} />
          </div>
        )}

        {slide.kind === 'place' && (
          <PlaceScene key={i} place={slide.place} standing={slide.standing} open={placeOpen || !!exporting} quiet={!!exporting} onOpen={() => setPlaceOpen(true)} />
        )}

        {slide.kind === 'drumroll' && (
          <div className="dawg-slide dawg-drumroll" aria-live="polite">
            <p className="dawg-h2">And the Dawg of the Year is</p>
            <div key={count} data-count={count} className="reveal-count animate-count-pop dawg-reveal-count">
              <AnswerShape index={3 - count} className="reveal-count-shape" />
              <span className="reveal-count-num tabular">{count}</span>
            </div>
          </div>
        )}

        {slide.kind === 'champion' && (
          <ChampionScene key={exporting ? 'pdf' : 'live'} result={result} people={people} skip={champSkip} instant={!!exporting} onDone={() => setChampDone(true)} ownMusic={!!revealTrack && soundOn} />
        )}

        {slide.kind === 'final' && (
          <div className="dawg-slide dawg-final">
            <h2 className="dawg-h2">Your top three</h2>
            <RaceBars standings={result.standings.filter(x => x.rank <= 3)} />
            <p className="dawg-sub">Thanks for voting, dawgs.</p>
          </div>
        )}
      </div>

      <div className="dawg-controls" onClick={e => e.stopPropagation()}>
        <button type="button" onClick={onExit} aria-label="Exit show" className="dawg-ctl"><X /></button>
        <button type="button" onClick={() => setSoundOn(!soundOn)} aria-label={soundOn ? 'Mute' : 'Sound on'} className="dawg-ctl">
          {soundOn ? <Volume2 /> : <VolumeX />}
        </button>
        <button type="button" onClick={toggleFullscreen} aria-label="Full screen" className="dawg-ctl"><Maximize2 /></button>
        <button type="button" onClick={cycleLook} className="dawg-ctl dawg-ctl--text" title="Switch pictures (P)">{LOOK_LABEL[look]}</button>
        <button type="button" onClick={() => void exportPdf()} className="dawg-ctl dawg-ctl--text" title="Download every slide as a PDF" disabled={!!exporting}>
          <FileDown aria-hidden /> PDF
        </button>
        {jumping ? (
          <form
            className="dawg-progress dawg-jump"
            onSubmit={e => {
              e.preventDefault();
              const n = Math.round(Number(jumpTo));
              if (n >= 1 && n <= slides.length) setI(n - 1);
              setJumping(false);
            }}
          >
            <input
              autoFocus
              type="number"
              min={1}
              max={slides.length}
              value={jumpTo}
              onChange={e => setJumpTo(e.target.value)}
              onBlur={() => setJumping(false)}
              onKeyDown={e => e.key === 'Escape' && setJumping(false)}
              className="dawg-jump-input tabular"
              aria-label={`Go to slide, 1 to ${slides.length}`}
            />
            <span className="tabular">/ {slides.length}</span>
          </form>
        ) : (
          <button type="button" className="dawg-progress dawg-progress-btn tabular" onClick={() => { setJumpTo(String(i + 1)); setJumping(true); }} aria-label={`Slide ${i + 1} of ${slides.length}. Go to another slide`} title="Go to slide (G)">
            {i + 1} / {slides.length}
          </button>
        )}
        <button type="button" onClick={prev} aria-label="Previous slide" className="dawg-ctl" disabled={i === 0}><ChevronLeft /></button>
        <button type="button" onClick={next} aria-label="Next slide" className="dawg-ctl" disabled={i === slides.length - 1}><ChevronRight /></button>
      </div>
      {exportError && !exporting && (
        <div className="dawg-export-card" role="alert" onClick={e => e.stopPropagation()}>
          <p className="dawg-export-title">Couldn't make the PDF</p>
          <p>Try again, or try Chrome if this browser keeps failing.</p>
          <button type="button" className="dawg-ctl dawg-ctl--text" onClick={() => setExportError(false)}>Close</button>
        </div>
      )}
      {exporting && (
        <div className="dawg-export-card" role="status" onClick={e => e.stopPropagation()}>
          <p className="dawg-export-title">Making your PDF</p>
          <p className="tabular">Slide {exporting.done} of {exporting.total}</p>
          <div className="dawg-export-track"><div className="dawg-export-fill" style={{ width: `${(exporting.done / Math.max(1, exporting.total)) * 100}%` }} /></div>
          <button type="button" className="dawg-ctl dawg-ctl--text" onClick={() => { cancelExport.current = true; }}>Cancel</button>
        </div>
      )}
    </div>
    </LookContext.Provider>
  );
}

function Face({ person, size }: { person: DawgPerson; size: number }) {
  const look = useContext(LookContext);
  if (person.photo && look !== 'avatars') return <img src={person.photo} alt="" className="dawg-face" style={{ width: size, height: size }} draggable={false} />;
  return <Avatar traits={person.avatar} name={person.name} colorKey={person.teamId ?? person.id} size={size} decorative />;
}

const SECTION_TITLE: Record<AwardKind, string> = { positive: 'The awards', negative: 'The roasts', prediction: 'Predictions' };
const SECTION_SUB: Record<AwardKind, string> = {
  positive: 'Winning one is worth points.',
  negative: 'Winning one of these costs you.',
  prediction: 'Just for bragging rights.',
};

/** Last year's winner, shown before the new one is revealed. */
function LastYear({ cat }: { cat: CategoryResult }) {
  if (cat.isNew) return <span className="dawg-last dawg-last--new">New award this year</span>;
  if (!cat.lastYear.people.length) return <span className="dawg-last">No winner last year</span>;
  return (
    <div className="dawg-last">
      <div className="dawg-last-figs" style={{ '--n': cat.lastYear.people.length } as CSSProperties}>
        {cat.lastYear.people.map((p, k) => (
          <Figure key={p.id} person={p} pose="hips" expression="smug" className="dawg-last-fig" style={{ '--d': `${400 + k * 150}ms` } as CSSProperties} />
        ))}
      </div>
      <span className="dawg-last-label">Last year: <strong>{joinNames(cat.lastYear.people)}</strong></span>
    </div>
  );
}

function Reveal({ cat, n }: { cat: CategoryResult; n: number }) {
  // Only the top three and each person's vote count; never who voted for whom.
  const top = cat.ranking.filter(x => x.rank <= 3).slice(0, 4);
  const bad = cat.kind === 'negative';
  const pts = cat.ranking[0]?.points ?? 0;
  const look = useContext(LookContext);
  const stance = revealStance(cat, look);
  const stanceOf = (p: DawgPerson) => (look === 'photos' && p.photo ? 'plain' : stance.kind === 'each' ? stance.of(p) : 'plain');
  return (
    <div className="dawg-slide dawg-reveal" data-tone={TONES[n % 4]} data-many={cat.winners.length > 1 || undefined}>
      <h2 className="dawg-reveal-cat">{cat.title}</h2>
      {cat.winners.length ? (
        <>
          <div className="dawg-reveal-figs" style={{ '--n': stance.kind === 'stomp' ? 2 : cat.winners.length } as CSSProperties}>
            {stance.kind === 'stomp' ? (
              <StompScene winner={cat.winners[0]} loser={stance.loser} className="dawg-reveal-stomp" />
            ) : cat.winners.map((p, k) => stanceOf(p) === 'belt' ? (
              <BeltFigure key={p.id} person={p} className="dawg-reveal-fig" style={{ '--d': `${k * 160}ms` } as CSSProperties} />
            ) : stanceOf(p) === 'flag' ? (
              <FlagFigure key={p.id} person={p} className="dawg-reveal-fig" style={{ '--d': `${k * 160}ms` } as CSSProperties} />
            ) : (
              <Figure
                key={p.id}
                person={p}
                pose={bad ? 'facepalm' : (['cheer', 'flex', 'point'] as Pose[])[(n + k) % 3]}
                expression={bad ? 'shocked' : 'happy'}
                className="dawg-reveal-fig"
                style={{ '--d': `${k * 160}ms` } as CSSProperties}
              />
            ))}
          </div>
          <p className="dawg-reveal-name">{joinNames(cat.winners)}</p>
          <div className="dawg-reveal-chips">
            {cat.isNew && <span className="dawg-new-tag">New this year</span>}
            {cat.defended && <span className="dawg-defended">{cat.winners.length > 1 ? 'Title defended' : 'Defended the title'}</span>}
            {pts !== 0 && <span className="dawg-points" data-neg={pts < 0 || undefined}>{pts > 0 ? '+' : '−'}{Math.abs(pts)} points</span>}
          </div>
          <div className="dawg-reveal-detail">
            <ol className="dawg-top3" aria-label="Top three">
              {top.map((x, k) => (
                <li key={x.person.id} className="dawg-top3-row" data-rank={x.rank} style={{ '--d': `${600 + k * 140}ms` } as CSSProperties}>
                  <span className="dawg-top3-rank tabular">{ordinal(x.rank)}</span>
                  <Face person={x.person} size={44} />
                  <span className="dawg-bar-name">{x.person.name}</span>
                  <span className="dawg-top3-votes tabular">{pickLabel(x, top.some(y => y.runners > 0))}</span>
                </li>
              ))}
            </ol>
            <VotePie cat={cat} />
          </div>
        </>
      ) : (
        <p className="dawg-sub">No votes in this one.</p>
      )}
    </div>
  );
}

const SLICES = 8;

/** Share of the vote per person as a pie, with a legend of names and counts. */
function VotePie({ cat }: { cat: CategoryResult }) {
  const total = cat.ranking.reduce((t, x) => t + x.votes, 0);
  if (!total) return null;
  // Past seven people, the rest share one "Everyone else" slice.
  const main = cat.ranking.slice(0, SLICES - 1);
  const rest = cat.ranking.slice(SLICES - 1).reduce((t, x) => t + x.votes, 0);
  const parts = [...main.map(x => ({ key: x.person.id, label: x.person.name, votes: x.votes })), ...(rest ? [{ key: 'rest', label: 'Everyone else', votes: rest }] : [])];
  const R = 50;
  let a0 = -Math.PI / 2;
  const paths = parts.map((p, k) => {
    const frac = p.votes / total;
    const a1 = a0 + frac * Math.PI * 2;
    const d =
      frac >= 0.9999
        ? `M ${R} 0 A ${R} ${R} 0 1 1 ${R - 0.01} 0 Z`
        : `M ${R} ${R} L ${R + R * Math.cos(a0)} ${R + R * Math.sin(a0)} A ${R} ${R} 0 ${frac > 0.5 ? 1 : 0} 1 ${R + R * Math.cos(a1)} ${R + R * Math.sin(a1)} Z`;
    a0 = a1;
    return <path key={p.key} d={d} className="dawg-pie-slice" data-slice={k % SLICES} style={{ '--d': `${700 + k * 90}ms` } as CSSProperties} />;
  });
  return (
    <figure className="dawg-pie">
      <svg viewBox="-2 -2 104 104" className="dawg-pie-svg" role="img" aria-label={`Vote share: ${parts.map(p => `${p.label} ${p.votes}`).join(', ')}`}>
        {paths}
      </svg>
      <figcaption>
        <ul className="dawg-pie-legend">
          {parts.map((p, k) => (
            <li key={p.key} style={{ '--d': `${800 + k * 70}ms` } as CSSProperties}>
              <span className="dawg-pie-dot" data-slice={k % SLICES} aria-hidden />
              <span className="dawg-pie-name">{p.label}</span>
              <span className="tabular">{p.votes}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

function RaceBars({ standings, hideTop = 0 }: { standings: Standing[]; hideTop?: number }) {
  const shown = standings.filter(s => s.rank > hideTop).slice(0, 10);
  const max = Math.max(1, ...standings.map(s => s.points));
  // Bottom of the table first so the bars build towards the top.
  return (
    <ol className="dawg-bars dawg-bars--race">
      {hideTop > 0 &&
        Array.from({ length: Math.min(hideTop, standings.filter(s => s.rank <= hideTop).length) }, (_, k) => (
          <li key={`h${k}`} className="dawg-bar" data-hidden style={{ '--w': '100%', '--d': '0ms' } as CSSProperties}>
            <span className="dawg-bar-rank tabular">{ordinal(k + 1)}</span>
            <span className="dawg-bar-mystery" aria-hidden>?</span>
            <span className="dawg-bar-name">Hidden</span>
            <span className="dawg-bar-track"><span className="dawg-bar-fill" /></span>
            <span className="dawg-bar-value">?</span>
          </li>
        ))}
      {shown.map((s, k) => (
        <li
          key={s.person.id}
          className="dawg-bar"
          data-first={s.rank === 1 || undefined}
          style={{ '--w': `${Math.max(0, s.points / max) * 100}%`, '--d': `${(shown.length - k) * 110}ms` } as CSSProperties}
        >
          <span className="dawg-bar-rank tabular">{ordinal(s.rank)}</span>
          <Face person={s.person} size={36} />
          <span className="dawg-bar-name">{s.person.name}</span>
          <span className="dawg-bar-track"><span className="dawg-bar-fill" /></span>
          <span className="dawg-bar-value tabular">{s.points}</span>
        </li>
      ))}
    </ol>
  );
}

/** Award chips under the champion; the rest fold into "and N more" so the slide fits. */
const MAX_WON = 5;
function WonList({ result, people }: { result: DawgResult; people: DawgPerson[] }) {
  const ids = new Set(people.map(p => p.id));
  const won = result.categories.filter(c => c.kind === 'positive' && c.winners.some(w => ids.has(w.id)));
  if (!won.length) return null;
  return (
    <ul className="dawg-won">
      {won.slice(0, MAX_WON).map((c, k) => (
        <li key={c.id} className="chip" style={{ '--d': `${1200 + k * 120}ms` } as CSSProperties}>{c.title}</li>
      ))}
      {won.length > MAX_WON && (
        <li className="chip" style={{ '--d': `${1200 + MAX_WON * 120}ms` } as CSSProperties}>and {won.length - MAX_WON} more</li>
      )}
    </ul>
  );
}

/** 3rd or 2nd place: who could it be? Clues land one by one under a shaking silhouette. */
function PlaceScene({ place, standing, open, onOpen, quiet = false }: { place: number; standing: Standing[]; open: boolean; onOpen: () => void; quiet?: boolean }) {
  const [clues, setClues] = useState(0);
  const first = standing[0];
  const tie = standing.length > 1;
  const clueText = [
    tie ? `${standing.length} dawgs tied here` : `${pointsLabel(first.points)}`,
    `${first.wins} ${first.wins === 1 ? 'award' : 'awards'} won`,
  ];
  useEffect(() => {
    if (open) return;
    const t = [
      window.setTimeout(() => { setClues(1); sfx('tick'); }, 900),
      window.setTimeout(() => { setClues(2); sfx('tickUrgent'); }, 1900),
      window.setTimeout(onOpen, 3200),
    ];
    return () => t.forEach(window.clearTimeout);
  }, [open, onOpen]);
  useEffect(() => {
    if (!open || quiet) return;
    sfx('crash');
    sfx('cheer', 0.4);
    music.play('recap');
    fireConfetti(false);
  }, [open, quiet]);
  return (
    <div className="dawg-slide dawg-place" data-place={place} data-open={open || undefined}>
      <span className="dawg-place-badge">{open ? `${ordinal(place)} place` : `In ${ordinal(place)} place…`}</span>
      <div className="dawg-place-figs" style={{ '--n': standing.length } as CSSProperties}>
        {standing.map((s, k) => (
          <Figure key={s.person.id} person={s.person} pose={open ? (place === 2 ? 'flex' : 'cheer') : 'stand'} expression={place === 2 ? 'smug' : 'happy'} className="dawg-place-fig" style={{ '--d': `${k * 150}ms` } as CSSProperties} />
        ))}
      </div>
      {open ? (
        <>
          <h2 className="dawg-h1 dawg-place-name">{joinNames(standing.map(s => s.person))}</h2>
          <p className="dawg-sub">{pointsLabel(first.points)}, {first.wins} {first.wins === 1 ? 'award' : 'awards'} won</p>
        </>
      ) : (
        <ul className="dawg-place-clues" aria-live="polite">
          {clueText.slice(0, clues).map(c => <li key={c} className="chip">{c}</li>)}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The Dawg of the Year reveal
// ---------------------------------------------------------------------------

/** When each beat starts, in ms from the slide opening. */
const BEATS = { lit: 2300, named: 3000, crowd: 3900, stats: 4800, done: 5600 } as const;
type Beat = keyof typeof BEATS;

function starBursts(): () => void {
  let alive = true;
  const colours = ['#e21b3c', '#1368ce', '#ffa602', '#26890c', '#ffffff', '#ffd23f'];
  const base = { colors: colours, disableForReducedMotion: true, zIndex: 100 };
  // Side cannons for three seconds...
  const end = Date.now() + 3200;
  const frame = () => {
    if (!alive) return;
    confetti({ ...base, particleCount: 4, angle: 60, spread: 60, startVelocity: 70, origin: { x: 0, y: 0.8 } });
    confetti({ ...base, particleCount: 4, angle: 120, spread: 60, startVelocity: 70, origin: { x: 1, y: 0.8 } });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
  // ...and star fireworks popping across the sky.
  const pops = [0, 450, 900, 1400, 1900, 2500, 3200].map((t, k) =>
    window.setTimeout(() => {
      if (!alive) return;
      confetti({ ...base, particleCount: 70, spread: 360, startVelocity: 32, ticks: 120, gravity: 0.7, scalar: 1.2, shapes: ['star'], origin: { x: 0.15 + ((k * 0.37) % 0.7), y: 0.15 + ((k * 0.23) % 0.35) } });
      sfx('pop');
    }, t),
  );
  return () => {
    alive = false;
    pops.forEach(clearTimeout);
  };
}

function ChampionScene({ result, people, skip, onDone, ownMusic, instant = false }: { result: DawgResult; people: DawgPerson[]; skip: number; onDone: () => void; ownMusic: boolean; instant?: boolean }) {
  const champs = result.champions;
  const top = result.standings.filter(s => s.rank === 1)[0];
  const [beat, setBeat] = useState<Beat | 'dark'>(instant ? 'done' : 'dark');
  const reached = (b: Beat) => beat !== 'dark' && BEATS[beat] >= BEATS[b];

  useEffect(() => {
    if (instant) return;
    if (!ownMusic) sfx('drumroll');
    const timers = (Object.keys(BEATS) as Beat[]).map(b => window.setTimeout(() => setBeat(b), BEATS[b]));
    return () => timers.forEach(clearTimeout);
  }, []);

  // A click mid-reveal jumps to the end.
  useEffect(() => {
    if (skip > 0) setBeat('done');
  }, [skip]);

  useEffect(() => {
    if (instant) return;
    if (beat === 'lit') {
      sfx('crash');
      sfx('fanfare', 0.05);
      sfx('cheer', 0.4);
      if (!ownMusic) music.play('recap');
      return starBursts();
    }
    if (beat === 'named') sfx('punch');
    if (beat === 'crowd') {
      sfx('crowd');
      sfx('cheer', 0.3);
    }
    if (beat === 'stats') sfx('boing');
    if (beat === 'done') onDone();
  }, [beat, onDone, ownMusic, instant]);

  const name = joinNames(champs);

  return (
    <div
      className="dawg-epic"
      data-lit={reached('lit') || undefined}
      data-named={reached('named') || undefined}
      data-crowd={reached('crowd') || undefined}
      data-stats={reached('stats') || undefined}
      data-skipped={skip > 0 || instant || undefined}
    >
      <div className="dawg-epic-dark" aria-hidden />
      <div className="dawg-epic-beam dawg-epic-beam--l" aria-hidden />
      <div className="dawg-epic-beam dawg-epic-beam--r" aria-hidden />
      <div className="dawg-rays" aria-hidden />
      <div className="dawg-epic-flash" aria-hidden />


      <div className="dawg-slide dawg-epic-main">
      <span className="dawg-champion-kicker"><Crown aria-hidden /> {champs.length > 1 ? 'Co-Dawgs of the Year' : 'Dawg of the Year'}</span>

      <div className="dawg-epic-hero">
        <div className="dawg-epic-orbit" aria-hidden>
          {[0, 1, 2, 3].map(k => <span key={k} className="dawg-epic-orbiter" style={{ '--k': k } as CSSProperties}><AnswerShape index={k} /></span>)}
        </div>
        <div className="dawg-champion-figs" style={{ '--n': champs.length } as CSSProperties}>
          {champs.map((p, k) => (
            <div key={p.id} className="dawg-epic-hop" style={{ '--d': `${k * 120}ms` } as CSSProperties}>
              <Figure person={p} pose="cheer" expression="happy" className="dawg-champion-fig" />
              <Crown className="dawg-epic-crown" aria-hidden />
            </div>
          ))}
        </div>
      </div>

      <h1 className="dawg-champion-name dawg-epic-name" aria-label={name}>
        {[...name].map((ch, k) => (
          <span key={k} aria-hidden style={{ '--k': k } as CSSProperties}>{ch === ' ' ? '\u00a0' : ch}</span>
        ))}
      </h1>

      <div className="dawg-champion-stats dawg-epic-stats">
        <div className="stat-tile" data-tone="yellow">
          <span className="stat-tile-value tabular">{top?.points ?? 0}</span>
          <span className="stat-tile-label">points</span>
        </div>
        <div className="stat-tile" data-tone="white">
          <span className="stat-tile-value tabular">{top?.wins ?? 0}</span>
          <span className="stat-tile-label">{top?.wins === 1 ? 'award won' : 'awards won'}</span>
        </div>
        <div className="stat-tile" data-tone="white">
          <span className="stat-tile-value tabular">{top?.votes ?? 0}</span>
          <span className="stat-tile-label">votes</span>
        </div>
      </div>
      <div className="dawg-epic-won"><WonList result={result} people={champs} /></div>
      </div>
    </div>
  );
}
