// Full-screen Dawg of the Year show. The host clicks (or presses →/space) through:
// title, intro slides, each category (question, then the winner), the race so far with the
// top three hidden, 3rd and 2nd, a 3-2-1 drumroll, the Dawg of the Year, and final standings.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Crown, Maximize2, Volume2, VolumeX, X } from 'lucide-react';
import { AvatarRig, type Expression, type Pose } from '@/components/avatar/AvatarRig';
import { Avatar } from '@/components/avatar/Avatar';
import { initialsOf, parseTraits, teamColor } from '@/components/avatar/traits';
import { AnswerShape } from '@/components/trivia/AnswerShape';
import { fireConfetti } from '@/components/trivia/podiumFx';
import { music, setSoundOn, sfx, useSoundOn } from '@/lib/sound';
import { ordinal } from '@/lib/activityFormat';
import type { CategoryResult, DawgPerson, DawgResult, IntroSlide, PictureStyle, Standing } from '@/lib/dawgAwards';
import '@/dawg.css';

type Slide =
  | { kind: 'title' }
  | { kind: 'intro'; slide: IntroSlide }
  | { kind: 'ask'; cat: CategoryResult; n: number }
  | { kind: 'reveal'; cat: CategoryResult; n: number }
  | { kind: 'race' }
  | { kind: 'place'; standing: Standing[]; place: number }
  | { kind: 'drumroll' }
  | { kind: 'champion' }
  | { kind: 'final' };

const TONES = ['red', 'blue', 'yellow', 'green'] as const;

const LookContext = createContext<PictureStyle>('photos');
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

const joinNames = (people: DawgPerson[]) =>
  people.length <= 1 ? (people[0]?.name ?? '') : `${people.slice(0, -1).map(p => p.name).join(', ')} and ${people[people.length - 1].name}`;

const votesLabel = (n: number) => `${n} vote${n === 1 ? '' : 's'}`;
const pointsLabel = (n: number) => `${n} point${Math.abs(n) === 1 ? '' : 's'}`;

export function DawgShow({ result, title, slides: intro, people, onExit, look: initialLook = 'photos', onLookChange }: {
  result: DawgResult;
  title: string;
  slides: IntroSlide[];
  people: DawgPerson[];
  onExit: () => void;
  look?: PictureStyle;
  onLookChange?: (look: PictureStyle) => void;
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
  const [count, setCount] = useState(3);

  const slides = useMemo<Slide[]>(() => {
    const s: Slide[] = [{ kind: 'title' }];
    for (const slide of intro) if (slide.title.trim() || slide.body.trim()) s.push({ kind: 'intro', slide });
    result.categories.forEach((cat, n) => {
      s.push({ kind: 'ask', cat, n });
      s.push({ kind: 'reveal', cat, n });
    });
    if (result.champions.length) {
      const rest = result.standings.filter(x => x.rank > 1);
      if (result.standings.length > 4) s.push({ kind: 'race' });
      for (const place of [3, 2]) {
        const at = rest.filter(x => x.rank === place);
        if (at.length) s.push({ kind: 'place', standing: at, place });
      }
      s.push({ kind: 'drumroll' }, { kind: 'champion' }, { kind: 'final' });
    }
    return s;
  }, [intro, result]);

  const slide = slides[Math.min(i, slides.length - 1)];
  const next = useCallback(() => setI(n => Math.min(n + 1, slides.length - 1)), [slides.length]);
  const prev = useCallback(() => setI(n => Math.max(n - 1, 0)), []);

  // Keyboard: → space enter next, ← back, Esc out, F full screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
  }, [next, prev, onExit, cycleLook]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  // Music and effects per slide, only when moving forward (stepping back stays quiet).
  const lastIndex = useRef(-1);
  useEffect(() => {
    const forward = i > lastIndex.current;
    lastIndex.current = i;
    if (!forward) return;
    switch (slide.kind) {
      case 'title':
        music.play('lobby');
        break;
      case 'ask':
        music.play('question');
        sfx('whoosh');
        break;
      case 'reveal':
        music.stop(0.2);
        sfx('sting');
        sfx('cheer', 0.25);
        if (slide.cat.weight >= 0) window.setTimeout(() => fireConfetti(false), 450);
        break;
      case 'race':
      case 'place':
        music.play('recap');
        sfx('pop');
        break;
      case 'drumroll':
        music.stop(0.3);
        break;
      case 'champion':
        sfx('crash');
        sfx('fanfare', 0.1);
        sfx('cheer', 0.5);
        fireConfetti(true);
        window.setTimeout(() => fireConfetti(true), 1400);
        window.setTimeout(() => fireConfetti(true), 3000);
        break;
      case 'final':
        music.play('lobby');
        break;
    }
  }, [slide, i]);

  // The drumroll counts itself down and moves on to the champion.
  useEffect(() => {
    if (slide.kind !== 'drumroll') return;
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

  const onStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const x = e.clientX / window.innerWidth;
    if (x < 0.25) prev();
    else next();
  };

  const champs = result.champions;
  const champStanding = result.standings.filter(s => s.rank === 1);

  return (
    <LookContext.Provider value={look}>
    <div ref={rootRef} className="dawg-show" data-kind={slide.kind} onClick={onStageClick} role="presentation">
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
            <span className="dawg-count">Category {slide.n + 1} of {result.categories.length}</span>
            <AnswerShape index={slide.n % 4} className="dawg-ask-shape" />
            <h2 className="dawg-h1 dawg-ask-title">{slide.cat.title}</h2>
            <p className="dawg-sub">{votesLabel(slide.cat.totalVotes)} cast{weightNote(slide.cat.weight)}</p>
          </div>
        )}

        {slide.kind === 'reveal' && <Reveal cat={slide.cat} n={slide.n} />}

        {slide.kind === 'race' && (
          <div className="dawg-slide dawg-race">
            <h2 className="dawg-h2">The race for Dawg of the Year</h2>
            <p className="dawg-sub">The top three stay hidden.</p>
            <RaceBars standings={result.standings} hideTop={3} />
          </div>
        )}

        {slide.kind === 'place' && (
          <div className="dawg-slide dawg-place" data-place={slide.place}>
            <span className="dawg-place-badge">{ordinal(slide.place)} place</span>
            <div className="dawg-place-figs">
              {slide.standing.map((s, k) => (
                <Figure key={s.person.id} person={s.person} pose={slide.place === 2 ? 'flex' : 'shrug'} expression={slide.place === 2 ? 'smug' : 'happy'} className="dawg-place-fig" style={{ '--d': `${k * 150}ms` } as CSSProperties} />
              ))}
            </div>
            <h2 className="dawg-h1">{joinNames(slide.standing.map(s => s.person))}</h2>
            <p className="dawg-sub">{pointsLabel(slide.standing[0].points)}, {slide.standing[0].wins} {slide.standing[0].wins === 1 ? 'category' : 'categories'} won</p>
          </div>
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
          <div className="dawg-slide dawg-champion">
            <div className="dawg-rays" aria-hidden />
            <span className="dawg-champion-kicker"><Crown aria-hidden /> {champs.length > 1 ? 'Co-Dawgs of the Year' : 'Dawg of the Year'}</span>
            <div className="dawg-champion-figs">
              {champs.map((p, k) => (
                <Figure key={p.id} person={p} pose="cheer" expression="happy" crown className="dawg-champion-fig" style={{ '--d': `${300 + k * 200}ms` } as CSSProperties} />
              ))}
            </div>
            <h1 className="dawg-champion-name">{joinNames(champs)}</h1>
            <div className="dawg-champion-stats">
              <div className="stat-tile" data-tone="yellow">
                <span className="stat-tile-value tabular">{champStanding[0]?.points ?? 0}</span>
                <span className="stat-tile-label">points</span>
              </div>
              <div className="stat-tile" data-tone="white">
                <span className="stat-tile-value tabular">{champStanding[0]?.wins ?? 0}</span>
                <span className="stat-tile-label">{champStanding[0]?.wins === 1 ? 'category won' : 'categories won'}</span>
              </div>
              <div className="stat-tile" data-tone="white">
                <span className="stat-tile-value tabular">{champStanding[0]?.votes ?? 0}</span>
                <span className="stat-tile-label">votes</span>
              </div>
            </div>
            <WonList result={result} people={champs} />
          </div>
        )}

        {slide.kind === 'final' && (
          <div className="dawg-slide dawg-final">
            <h2 className="dawg-h2">Final standings</h2>
            <RaceBars standings={result.standings} />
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
        <span className="dawg-progress tabular" aria-live="polite">{i + 1} / {slides.length}</span>
        <button type="button" onClick={prev} aria-label="Previous slide" className="dawg-ctl" disabled={i === 0}><ChevronLeft /></button>
        <button type="button" onClick={next} aria-label="Next slide" className="dawg-ctl" disabled={i === slides.length - 1}><ChevronRight /></button>
      </div>
    </div>
    </LookContext.Provider>
  );
}

function Face({ person, size }: { person: DawgPerson; size: number }) {
  const look = useContext(LookContext);
  if (person.photo && look !== 'avatars') return <img src={person.photo} alt="" className="dawg-face" style={{ width: size, height: size }} draggable={false} />;
  return <Avatar traits={person.avatar} name={person.name} colorKey={person.teamId ?? person.id} size={size} decorative />;
}

function weightNote(w: number) {
  if (w === 0) return ". Just for bragging rights";
  if (w < 0) return ". Winning this one costs points";
  if (w > 1) return `. Worth ${w}x`;
  return '';
}

function Reveal({ cat, n }: { cat: CategoryResult; n: number }) {
  // Only the top three and each person's vote count; never who voted for whom.
  const top = cat.ranking.filter(x => x.rank <= 3).slice(0, 4);
  const bad = cat.weight < 0;
  return (
    <div className="dawg-slide dawg-reveal" data-tone={TONES[n % 4]}>
      <h2 className="dawg-reveal-cat">{cat.title}</h2>
      {cat.winners.length ? (
        <>
          <div className="dawg-reveal-figs">
            {cat.winners.map((p, k) => (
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
          <div className="dawg-reveal-detail">
            <ol className="dawg-top3" aria-label="Top three">
              {top.map((x, k) => (
                <li key={x.person.id} className="dawg-top3-row" data-rank={x.rank} style={{ '--d': `${600 + k * 140}ms` } as CSSProperties}>
                  <span className="dawg-top3-rank tabular">{ordinal(x.rank)}</span>
                  <Face person={x.person} size={44} />
                  <span className="dawg-bar-name">{x.person.name}</span>
                  <span className="dawg-top3-votes tabular">{votesLabel(x.votes)}</span>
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

function WonList({ result, people }: { result: DawgResult; people: DawgPerson[] }) {
  const ids = new Set(people.map(p => p.id));
  const won = result.categories.filter(c => c.weight > 0 && c.winners.some(w => ids.has(w.id)));
  if (!won.length) return null;
  return (
    <ul className="dawg-won">
      {won.map((c, k) => (
        <li key={c.header} className="chip" style={{ '--d': `${1200 + k * 120}ms` } as CSSProperties}>{c.title}</li>
      ))}
    </ul>
  );
}
