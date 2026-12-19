// Dawg of the Year highlights: patterns pulled from the results (vote counts only, never who
// voted for whom), shown before the top three are revealed. The stats are computed here so
// they're always right; KD (api/dawg-highlights) only writes captions and spots extra trends.
import type { CategoryResult, DawgPerson, DawgResult } from './dawgAwards';

export interface Highlight {
  id: string;
  title: string;
  /** The big stat line, e.g. "64% of the vote". */
  stat: string;
  /** Default caption when KD hasn't written one. */
  body: string;
  people: DawgPerson[];
}

/** KD's take, stored in settings.highlightsAi. */
export interface HighlightsAi {
  /** Fingerprint of the results it was written for. */
  hash: string;
  captions: Record<string, string>;
  trends: Array<{ title: string; body: string; people: string[] }>;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const names = (people: DawgPerson[]) =>
  people.length <= 1 ? (people[0]?.name ?? '') : `${people.slice(0, -1).map(p => p.name).join(', ')} and ${people[people.length - 1].name}`;

function share(c: CategoryResult) {
  const top = c.ranking[0]?.votes ?? 0;
  return c.totalVotes ? top / c.totalVotes : 0;
}

export function computeHighlights(result: DawgResult): Highlight[] {
  const cats = result.categories.filter(c => c.totalVotes > 0 && c.winners.length > 0);
  if (cats.length < 2) return [];
  const out: Highlight[] = [];

  // Totals per person across every award.
  const totals = new Map<string, { person: DawgPerson; votes: number; neg: number; awards: number; posWins: number; negWins: number }>();
  for (const c of cats) {
    for (const x of c.ranking) {
      const t = totals.get(x.person.id) ?? { person: x.person, votes: 0, neg: 0, awards: 0, posWins: 0, negWins: 0 };
      t.votes += x.firsts + x.runners;
      t.awards += 1;
      if (c.kind === 'negative') t.neg += x.firsts + x.runners;
      totals.set(x.person.id, t);
    }
    for (const w of c.winners) {
      const t = totals.get(w.id)!;
      if (c.kind === 'positive') t.posWins++;
      if (c.kind === 'negative') t.negWins++;
    }
  }
  const all = [...totals.values()];

  // 1. Most talked about: most votes overall.
  const most = [...all].sort((a, b) => b.votes - a.votes)[0];
  if (most && most.votes > 0) {
    out.push({
      id: 'most-votes',
      title: 'Most talked about dawg',
      stat: `${most.votes} votes`,
      body: `${most.person.name} got votes in ${most.awards} different awards. Everyone had something to say.`,
      people: [most.person],
    });
  }

  // 2. Biggest landslide: highest share for a single winner.
  const solo = cats.filter(c => c.winners.length === 1 && c.totalVotes >= 3);
  const land = [...solo].sort((a, b) => share(b) - share(a))[0];
  if (land && share(land) >= 0.4) {
    out.push({
      id: 'landslide',
      title: 'Biggest landslide',
      stat: `${pct(share(land))} of the vote`,
      body: `${land.winners[0].name} ran away with ${land.title}. It wasn't close.`,
      people: land.winners,
    });
  }

  // 3. Closest race: a tie for first, or a one-vote margin, with the most votes cast.
  const close = cats
    .map(c => ({ c, margin: c.winners.length > 1 ? 0 : (c.ranking[0]?.votes ?? 0) - (c.ranking[1]?.votes ?? 0) }))
    .filter(x => x.margin <= 1 && x.c.ranking.length > 1)
    .sort((a, b) => a.margin - b.margin || b.c.totalVotes - a.c.totalVotes)[0];
  if (close) {
    const pair = close.margin === 0 ? close.c.winners : close.c.ranking.slice(0, 2).map(x => x.person);
    out.push({
      id: 'closest',
      title: 'Closest race',
      stat: close.margin === 0 ? 'Dead heat' : 'One vote in it',
      body: `${close.c.title}: ${names(pair)} ${close.margin === 0 ? 'had to share it' : 'were split by a single vote'}.`,
      people: pair,
    });
  }

  // 4. Roast magnet: most votes in the negative awards.
  const roast = [...all].filter(t => t.neg > 0).sort((a, b) => b.neg - a.neg)[0];
  if (roast && roast.neg >= 3) {
    out.push({
      id: 'roast-magnet',
      title: 'Roast magnet',
      stat: `${roast.neg} roast votes`,
      body: `Nobody collected more votes in the roasts than ${roast.person.name}.`,
      people: [roast.person],
    });
  }

  // 5. Title defenders.
  const defended = cats.filter(c => c.defended);
  if (defended.length) {
    const count = new Map<string, { person: DawgPerson; n: number }>();
    for (const c of defended) {
      const last = new Set(c.lastYear.people.map(p => p.id));
      for (const w of c.winners) if (last.has(w.id)) count.set(w.id, { person: w, n: (count.get(w.id)?.n ?? 0) + 1 });
    }
    const top = [...count.values()].sort((a, b) => b.n - a.n).slice(0, 4);
    out.push({
      id: 'defenders',
      title: 'Still got it',
      stat: `${defended.length} ${defended.length === 1 ? 'title' : 'titles'} defended`,
      body: top.map(t => `${t.person.name} kept ${t.n}`).join('. ') + '.',
      people: top.map(t => t.person),
    });
  }

  // 6. New blood: titles that changed hands.
  const changed = cats.filter(c => !c.isNew && c.lastYear.people.length > 0 && !c.defended);
  if (changed.length >= 2) {
    const dethroned = new Map<string, { person: DawgPerson; n: number }>();
    for (const c of changed) for (const p of c.lastYear.people) dethroned.set(p.id, { person: p, n: (dethroned.get(p.id)?.n ?? 0) + 1 });
    const top = [...dethroned.values()].sort((a, b) => b.n - a.n)[0];
    out.push({
      id: 'changed-hands',
      title: 'Changing of the guard',
      stat: `${changed.length} titles changed hands`,
      body: top ? `${top.person.name} lost ${top.n} ${top.n === 1 ? 'title' : 'titles'} from last year.` : 'New year, new winners.',
      people: top ? [top.person] : [],
    });
  }

  // 7. Both sides: won a positive and a negative award.
  const both = all.filter(t => t.posWins > 0 && t.negWins > 0).sort((a, b) => b.posWins + b.negWins - (a.posWins + a.negWins)).slice(0, 3);
  if (both.length) {
    out.push({
      id: 'both-sides',
      title: 'Hero and villain',
      stat: `${both.length === 1 ? 'Won' : 'Each won'} both kinds`,
      body: `${names(both.map(b => b.person))} picked up a good award and a roast.`,
      people: both.map(b => b.person),
    });
  }

  return out;
}

/** Compact, vote-count-only facts for KD. */
export function highlightFacts(result: DawgResult, highlights: Highlight[]) {
  return {
    awards: result.categories
      .filter(c => c.totalVotes > 0)
      .map(c => ({
        award: c.title,
        kind: c.kind,
        isNew: c.isNew,
        lastYear: c.lastYear.label || null,
        winners: c.winners.map(w => w.name),
        top3: c.ranking.filter(x => x.rank <= 3).map(x => ({ name: x.person.name, votes: x.votes })),
        totalVotes: c.totalVotes,
      })),
    highlights: highlights.map(h => ({ id: h.id, title: h.title, stat: h.stat, people: h.people.map(p => p.name), fact: h.body })),
  };
}

/** Fingerprint of the results, so stale KD captions can be spotted. */
export function resultsHash(result: DawgResult): string {
  const s = result.categories.map(c => `${c.id}:${c.ranking.map(x => `${x.person.id}=${x.votes}`).join(',')}`).join('|');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}
