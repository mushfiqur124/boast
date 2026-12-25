// Dawg of the Year: turns Google Form responses (as a sheet) into award winners and an overall
// Dawg of the Year. Pure functions so the setup page and the show agree.
//
// Awards come from an imported list (Award, Category, New, Last Year Winner), defaulting to
// src/data/dotyAwards.ts. Each form question (sheet column) is matched to an award by name;
// questions that match none become positive awards of their own.
//
// The sheet: one row per voter, one column per question, each cell a person's name (checkbox
// questions give "A, B"). Timestamp, email and "your name" columns are skipped, and so are
// free-text columns. Who voted for whom is never used beyond the counts.
//
// Scoring: place points by award kind (settings.points), defaults below. Ties share the place
// (two firsts both get first-place points; nobody is second). Overall ties break on positive
// awards won, then total votes; still tied means co-winners.

import { DEFAULT_AWARDS } from '@/data/dotyAwards';
import type { HighlightsAi } from './dawgHighlights';

export interface DawgPerson {
  id: string;
  name: string;
  avatar?: unknown;
  teamId: string | null;
  teamName: string | null;
  /** Added just for Dawg of the Year (not on a team). */
  guest: boolean;
  /** Photo URL. */
  photo?: string | null;
}

export interface DawgGuest {
  id: string;
  name: string;
  avatar?: unknown;
}

export type AwardKind = 'positive' | 'negative' | 'prediction';

export interface Award {
  id: string;
  name: string;
  kind: AwardKind;
  isNew: boolean;
  /** Last year's winner as written ("Ash / Arjun" for co-winners), or ''. */
  lastYear: string;
}

export interface CategorySetting {
  /** In the show at all (default true). */
  include?: boolean;
  kind?: AwardKind;
  title?: string;
}

export interface IntroSlide {
  id: string;
  title: string;
  body: string;
}

/** Points for 1st, 2nd and 3rd place, per award kind. */
export type PointsConfig = Record<AwardKind, [number, number, number]>;

export const DEFAULT_POINTS: PointsConfig = {
  positive: [10, 5, 0],
  negative: [-5, 0, 0],
  prediction: [0, 0, 0],
};

/** What the show draws for people: avatars, their photos, or the avatar showing off a photo. */
export type PictureStyle = 'avatars' | 'photos' | 'both';

export interface DawgSettings {
  /** The award list; the default list when unset. */
  awards?: Award[];
  points?: Partial<PointsConfig>;
  /** Keyed by award id. */
  categories?: Record<string, CategorySetting>;
  guests?: DawgGuest[];
  /** normaliseName(vote text) -> person id, or IGNORE. */
  aliases?: Record<string, string>;
  slides?: IntroSlide[];
  pictures?: PictureStyle;
  /** person id -> photo URL. */
  photos?: Record<string, string>;
  /** Show title, e.g. "Dawg of the Year 2026". */
  title?: string;
  /** What a first-place pick and a runner-up pick are worth when ranking an award. */
  picks?: { first: number; runner: number };
  /** Where the host's reveal song starts, in seconds. */
  musicStart?: number;
  /** Highlight slides before the top three (default true). */
  highlights?: boolean;
  highlightsAi?: HighlightsAi;
  /** Award id order for the show (ids not listed keep list order, after these). */
  order?: string[];
}

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export const defaultAwards = (): Award[] =>
  DEFAULT_AWARDS.map(([name, kind, isNew, lastYear]) => ({ id: slug(name), name, kind, isNew, lastYear }));

export const awardsOf = (settings: DawgSettings): Award[] => settings.awards ?? defaultAwards();

export const DEFAULT_PICKS = { first: 10, runner: 5 };
export function picksOf(settings: DawgSettings) {
  const p = settings.picks;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  return { first: ok(p?.first) ? p!.first : DEFAULT_PICKS.first, runner: ok(p?.runner) ? p!.runner : DEFAULT_PICKS.runner };
}

export function pointsOf(settings: DawgSettings): PointsConfig {
  const p = settings.points ?? {};
  const pick = (k: AwardKind): [number, number, number] => {
    const v = p[k];
    return Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n)) ? v : DEFAULT_POINTS[k];
  };
  return { positive: pick('positive'), negative: pick('negative'), prediction: pick('prediction') };
}

/** Parse an award list CSV: Award (or Question), Category, New, Last Year Winner. */
export function parseAwardsCsv(text: string): Award[] {
  const [head = [], ...rows] = parseCsv(text);
  const h = head.map(x => x.trim().toLowerCase());
  const col = (re: RegExp) => h.findIndex(x => re.test(x));
  const iName = Math.max(0, col(/award|question|title|name/));
  const iKind = col(/categor|type|kind/);
  const iNew = col(/^new/);
  const iLast = col(/last/);
  const seen = new Set<string>();
  const out: Award[] = [];
  for (const r of rows) {
    const name = (r[iName] ?? '').trim();
    if (!name) continue;
    const k = (iKind >= 0 ? r[iKind] : '').toLowerCase();
    const kind: AwardKind = /neg/.test(k) ? 'negative' : /pred/.test(k) ? 'prediction' : 'positive';
    let last = (iLast >= 0 ? r[iLast] : '').trim();
    if (/^(n\/?a|none|-|—)$/i.test(last)) last = '';
    let id = slug(name) || newId();
    while (seen.has(id)) id += '-2';
    seen.add(id);
    out.push({ id, name, kind, isNew: iNew >= 0 && /^y/i.test((r[iNew] ?? '').trim()), lastYear: last });
  }
  return out;
}

/** "most rizz-ful dawg" -> "Most rizz-ful dawg". */
export const displayName = (name: string) => (name ? name[0].toUpperCase() + name.slice(1) : name);

export const IGNORE = '__ignore__';

export interface Responses {
  headers: string[];
  rows: string[][];
}

// ---------------------------------------------------------------------------
// CSV and sheet links
// ---------------------------------------------------------------------------

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      out.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    out.push(row);
  }
  return out.filter(r => r.some(c => c.trim() !== ''));
}

export function responsesFromCsv(text: string): Responses {
  const [head = [], ...rows] = parseCsv(text);
  const headers = head.map(h => h.trim());
  return { headers, rows: rows.map(r => headers.map((_, i) => (r[i] ?? '').trim())) };
}

/** Direct CSV URL for a Sheets link (CORS-friendly gviz endpoint), used when /api isn't served. */
export function directCsvUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.hostname !== 'docs.google.com') return null;
  const gid = u.searchParams.get('gid') ?? /[#&]gid=(\d+)/.exec(u.hash)?.[1] ?? null;
  const id = /^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(u.pathname)?.[1];
  if (!id || id === 'e') return null;
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${gid && /^\d+$/.test(gid) ? `&gid=${gid}` : ''}`;
}

export const isSheetsLink = (raw: string) => /^https:\/\/docs\.google\.com\/spreadsheets\/d\//.test(raw.trim());

/** Fetch a sheet's responses: through /api/sheet, falling back to Google directly. */
export async function fetchResponses(sheetUrl: string): Promise<Responses> {
  let apiError: string | null = null;
  try {
    const res = await fetch(`/api/sheet?url=${encodeURIComponent(sheetUrl)}`);
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && type.includes('text/csv')) return responsesFromCsv(await res.text());
    if (type.includes('application/json')) apiError = ((await res.json()) as { error?: string }).error ?? null;
  } catch {
    // fall through to the direct fetch
  }
  if (apiError) throw new Error(apiError);
  const direct = directCsvUrl(sheetUrl);
  if (!direct) throw new Error('That is not a Google Sheets link.');
  const res = await fetch(direct);
  const text = await res.text();
  if (!res.ok || /^\s*<!DOCTYPE html/i.test(text)) {
    throw new Error('Google would not share that sheet. In the sheet, click Share and set General access to "Anyone with the link".');
  }
  return responsesFromCsv(text);
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

export const normaliseName = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

const firstToken = (s: string) => normaliseName(s).split(' ')[0] ?? '';

/** Split a cell into the names it votes for (checkbox answers are comma separated). */
export function splitVotes(cell: string): string[] {
  return cell
    .split(/\s*[,;]\s*/)
    .map(s => s.trim())
    .filter(Boolean);
}

export type Resolver = (raw: string) => string | null | typeof IGNORE;

/**
 * Real names on the voting form that differ from the app name. Key: the name as written
 * (normalised); value: the app name it means. "Ashwin" is Bob, not Ash: without this the
 * prefix rule below would hand Ashwin's votes to Ash.
 */
export const BUILTIN_NAME_ALIASES: Record<string, string> = {
  ashwin: 'bob',
};

export function makeResolver(people: DawgPerson[], aliases: Record<string, string> = {}): Resolver {
  const byFull = new Map<string, string[]>();
  const byFirst = new Map<string, string[]>();
  const add = (m: Map<string, string[]>, k: string, id: string) => {
    if (!k) return;
    const list = m.get(k) ?? [];
    if (!list.includes(id)) list.push(id);
    m.set(k, list);
  };
  for (const p of people) {
    add(byFull, normaliseName(p.name), p.id);
    add(byFull, normaliseName(p.name).replace(/ /g, ''), p.id);
    add(byFirst, firstToken(p.name), p.id);
  }
  const ids = new Set(people.map(p => p.id));
  return raw => {
    const n = normaliseName(raw);
    if (!n) return IGNORE;
    const alias = aliases[n];
    if (alias === IGNORE) return IGNORE;
    if (alias && ids.has(alias)) return alias;
    const builtin = BUILTIN_NAME_ALIASES[n];
    if (builtin) {
      const hit = byFull.get(builtin) ?? byFirst.get(builtin);
      if (hit?.length === 1) return hit[0];
    }
    const full = byFull.get(n) ?? byFull.get(n.replace(/ /g, ''));
    if (full?.length === 1) return full[0];
    const first = byFirst.get(firstToken(n));
    if (first?.length === 1) return first[0];
    // "Mush" for "Mushfiqur", "Kaus" for "Kaustav": a unique prefix of 3+ letters either way.
    const f = firstToken(n);
    if (f.length >= 3) {
      const hits = people.filter(p => {
        const pf = firstToken(p.name);
        return pf.length >= 3 && (pf.startsWith(f) || f.startsWith(pf));
      });
      if (hits.length === 1) return hits[0].id;
    }
    return null;
  };
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

export type ColumnKind = 'vote' | 'meta' | 'text';

const META_HEADER = /^(timestamp|time stamp|email( address)?|e-mail|score)$|\b(your|ur) (name|full name)\b|^who are you|^name$|^first name$/i;

export function classifyColumns(r: Responses, resolve: Resolver): ColumnKind[] {
  return r.headers.map((h, i) => {
    if (!h || META_HEADER.test(h.trim())) return 'meta';
    const cells = r.rows.map(row => row[i]).filter(Boolean);
    if (!cells.length) return 'vote';
    const known = cells.filter(c => splitVotes(c).every(v => resolve(v) !== null)).length;
    if (known / cells.length >= 0.5) return 'vote';
    // Hardly anyone named and everyone wrote the same thing: a written answer, not a vote.
    if (known / cells.length < 0.25 && new Set(cells.map(c => c.toLowerCase())).size === 1 && cells.length > 2) return 'text';
    const avg = cells.reduce((n, c) => n + c.length, 0) / cells.length;
    const wordy = cells.filter(c => c.split(/\s+/).length > 4).length / cells.length;
    return avg > 28 || wordy > 0.4 ? 'text' : 'vote';
  });
}

/** "Who is the funniest dawg?" -> "Funniest dawg". */
export function cleanTitle(header: string): string {
  let t = header.trim().replace(/\s*\[.*\]\s*$/, '');
  t = t.replace(/\?+$/, '').trim();
  t = t.replace(/^(who|whos|who's)\s+(is|was|has|had|would|will|be|got|gets|does)?\s*(the\s+)?/i, '');
  t = t.replace(/^which\s+(dawg|person|one)\s+(is|has|would|will)?\s*(the\s+)?/i, '');
  t = t.trim();
  if (!t) return header.trim();
  return t[0].toUpperCase() + t.slice(1);
}

// ---------------------------------------------------------------------------
// Tally and scoring
// ---------------------------------------------------------------------------

export interface RankedVote {
  person: DawgPerson;
  /** Weighted vote score: first-place picks x first weight + runner-up picks x runner weight. */
  votes: number;
  firsts: number;
  runners: number;
  /** Competition rank: ties share it, the next rank skips (1, 1, 3). */
  rank: number;
  points: number;
}

export interface CategoryResult {
  id: string;
  /** The sheet column it was matched to, or null when the form has no such question. */
  header: string | null;
  title: string;
  kind: AwardKind;
  isNew: boolean;
  include: boolean;
  /** Last year's winner(s), matched to people where possible. */
  lastYear: { label: string; people: DawgPerson[] };
  /** Someone who won last year won again. */
  defended: boolean;
  totalVotes: number;
  ranking: RankedVote[];
  winners: DawgPerson[];
}

export interface Standing {
  person: DawgPerson;
  points: number;
  wins: number;
  votes: number;
  rank: number;
}

export interface UnresolvedName {
  key: string;
  label: string;
  count: number;
  categories: string[];
}

export interface DawgResult {
  /** Awards in the show: included, with a column in the sheet. */
  categories: CategoryResult[];
  /** Every award plus unmatched questions, in show order (for the setup page). */
  allCategories: CategoryResult[];
  skippedColumns: string[];
  standings: Standing[];
  champions: DawgPerson[];
  voters: number;
  unresolved: UnresolvedName[];
}

function rankBy<T>(items: T[], score: (t: T) => number[]): Array<T & { rank: number }> {
  const sorted = [...items].sort((a, b) => {
    const sa = score(a);
    const sb = score(b);
    for (let i = 0; i < sa.length; i++) if (sb[i] !== sa[i]) return sb[i] - sa[i];
    return 0;
  });
  let rank = 0;
  return sorted.map((t, i) => {
    if (i === 0 || score(sorted[i - 1]).join() !== score(t).join()) rank = i + 1;
    return { ...t, rank };
  });
}

// ---------------------------------------------------------------------------
// Reading the sheet into per-award picks
// ---------------------------------------------------------------------------

type Role = 'first' | 'runner';

/** "most rizz-ful dawg [First Place]" -> { base: "most rizz-ful dawg", role: "first" }. */
export function splitRole(header: string): { base: string; role: Role | null } {
  const m = /^(.*?)\s*(?:\[|\(|-|–|:)?\s*(first(?:\s*(?:place|pick|choice))?|1st(?:\s*place)?|winner|runner[-\s]?up|2nd(?:\s*place)?|second(?:\s*(?:place|pick|choice))?)\s*[\])]?\s*$/i.exec(header.trim());
  if (!m || !m[1].trim()) return { base: header.trim(), role: null };
  return { base: m[1].trim(), role: /^(first|1st|winner)/i.test(m[2]) ? 'first' : 'runner' };
}

/** One award's raw picks as written in the sheet. */
interface Entry {
  name: string;
  first: string[];
  runner: string[];
  kind?: AwardKind;
  isNew?: boolean;
  lastYear?: string;
}

/** Sheets laid out one row per award (Award, Category, New, Last Year Winner, Voter 1 - First Place, ...). */
export function isAwardRows(r: Responses): boolean {
  return /award|question/i.test(r.headers[0] ?? '') && r.headers.some(h => splitRole(h).role !== null && /voter|vote|ballot|#/i.test(h));
}

function entriesFromAwardRows(r: Responses): { entries: Entry[]; voters: number } {
  const h = r.headers.map(x => x.trim().toLowerCase());
  const iKind = h.findIndex(x => /categor|type|kind/.test(x));
  const iNew = h.findIndex(x => /^new/.test(x));
  const iLast = h.findIndex(x => /last/.test(x));
  // Pick columns only: never the award's own details (a "Last Year Winner" column isn't a vote).
  const details = new Set([0, iKind, iNew, iLast]);
  const roles = r.headers.map((x, i) => (details.has(i) ? null : splitRole(x).role));
  const voterOf = r.headers.map(x => normaliseName(splitRole(x).base));
  const voters = new Set<string>();
  const entries = r.rows
    .filter(row => (row[0] ?? '').trim())
    .map(row => {
      const e: Entry = { name: row[0].trim(), first: [], runner: [] };
      row.forEach((cell, i) => {
        const role = roles[i];
        if (!role || !cell.trim()) return;
        voters.add(voterOf[i]);
        e[role].push(...splitVotes(cell));
      });
      if (iKind > 0 && row[iKind]?.trim()) {
        const k = row[iKind].toLowerCase();
        e.kind = /neg/.test(k) ? 'negative' : /pred/.test(k) ? 'prediction' : 'positive';
      }
      if (iNew > 0 && row[iNew]?.trim()) e.isNew = /^y/i.test(row[iNew].trim());
      if (iLast > 0) {
        const l = (row[iLast] ?? '').trim();
        e.lastYear = /^(n\/?a|none|-|—)$/i.test(l) ? '' : l;
      }
      return e;
    });
  return { entries, voters: voters.size };
}

function entriesFromForm(r: Responses, kinds: ColumnKind[]): Entry[] {
  // Questions, grouped so a grid's "[First Place]" and "[Runner Up]" rows become one award.
  const groups = new Map<string, Entry & { cols: Array<[number, Role]> }>();
  r.headers.forEach((h, i) => {
    if (kinds[i] !== 'vote') return;
    const { base, role } = splitRole(h);
    const key = normaliseName(base) || `col${i}`;
    const g = groups.get(key) ?? { name: role ? base : h, first: [], runner: [], cols: [] };
    g.cols.push([i, role ?? 'first']);
    groups.set(key, g);
  });
  return [...groups.values()].map(g => {
    for (const row of r.rows) for (const [i, role] of g.cols) g[role].push(...splitVotes(row[i] ?? ''));
    return { name: g.name, first: g.first, runner: g.runner };
  });
}

/** Match entries to awards by name: exact first, then one name containing the other (longest wins). */
function matchEntries(entries: Entry[], awards: Award[]): Map<number, string> {
  const out = new Map<number, string>();
  const used = new Set<string>();
  const norm = awards.map(a => ({ a, n: normaliseName(a.name) }));
  const en = entries.map(e => normaliseName(e.name));
  en.forEach((n, i) => {
    const hit = norm.find(x => x.n === n && !used.has(x.a.id));
    if (hit) {
      out.set(i, hit.a.id);
      used.add(hit.a.id);
    }
  });
  en.forEach((n, i) => {
    if (out.has(i)) return;
    const hits = norm.filter(x => !used.has(x.a.id) && x.n.length >= 5 && (n.includes(x.n) || (n.length >= 8 && x.n.includes(n))));
    hits.sort((p, q) => q.n.length - p.n.length);
    if (hits[0]) {
      out.set(i, hits[0].a.id);
      used.add(hits[0].a.id);
    }
  });
  return out;
}

export function computeResult(r: Responses | null, people: DawgPerson[], settings: DawgSettings): DawgResult {
  const baseAwards = awardsOf(settings);
  const points = pointsOf(settings);
  const picks = picksOf(settings);
  const resolve = makeResolver(people, settings.aliases);
  const byId = new Map(people.map(p => [p.id, p]));
  const unresolved = new Map<string, UnresolvedName>();
  const hasSheet = !!r && r.headers.length > 0 && r.rows.length > 0;

  let entries: Entry[] = [];
  let voters = 0;
  const skipped: string[] = [];
  if (hasSheet && isAwardRows(r!)) {
    ({ entries, voters } = entriesFromAwardRows(r!));
  } else if (hasSheet) {
    const kinds = classifyColumns(r!, resolve);
    r!.headers.forEach((h, i) => kinds[i] === 'text' && skipped.push(h));
    entries = entriesFromForm(r!, kinds);
    voters = r!.rows.length;
  }

  // Awards: the list, with the sheet's own details winning; sheet awards not on the list are added.
  const matched = matchEntries(entries, baseAwards);
  const entryOf = new Map<string, Entry>();
  const awards: Award[] = baseAwards.map(a => ({ ...a }));
  entries.forEach((e, i) => {
    let id = matched.get(i);
    if (!id) {
      id = `sheet:${slug(e.name) || i}`;
      awards.push({ id, name: cleanTitle(e.name), kind: 'positive', isNew: false, lastYear: '' });
    }
    const a = awards.find(x => x.id === id)!;
    if (e.kind) a.kind = e.kind;
    if (e.isNew !== undefined) a.isNew = e.isNew;
    if (e.lastYear !== undefined) a.lastYear = e.lastYear;
    entryOf.set(id, e);
  });

  const lastYearOf = (label: string) => ({
    label,
    people: label
      .split(/\s*(?:\/|&|,|\band\b)\s*/i)
      .map(x => x.trim())
      .filter(Boolean)
      .map(name => {
        const id = resolve(name);
        return (id && id !== IGNORE && byId.get(id)) || { id: `ly:${slug(name)}`, name, teamId: null, teamName: null, guest: true };
      }),
  });

  const all: CategoryResult[] = awards.map(a => {
    const cs = settings.categories?.[a.id];
    const kind = cs?.kind ?? a.kind;
    const e = entryOf.get(a.id);
    const tally = new Map<string, { firsts: number; runners: number }>();
    let total = 0;
    const count = (raw: string[], role: 'firsts' | 'runners') => {
      for (const v of raw) {
        const id = resolve(v);
        if (id === IGNORE) continue;
        if (id === null) {
          const key = normaliseName(v);
          const u = unresolved.get(key) ?? { key, label: v, count: 0, categories: [] };
          u.count++;
          if (!u.categories.includes(a.name)) u.categories.push(a.name);
          unresolved.set(key, u);
          continue;
        }
        const t = tally.get(id) ?? { firsts: 0, runners: 0 };
        t[role]++;
        tally.set(id, t);
        total++;
      }
    };
    if (e) {
      count(e.first, 'firsts');
      count(e.runner, 'runners');
    }
    const ranking = rankBy(
      [...tally.entries()]
        .filter(([id]) => byId.has(id))
        .map(([id, t]) => ({ person: byId.get(id)!, firsts: t.firsts, runners: t.runners, votes: t.firsts * picks.first + t.runners * picks.runner })),
      x => [x.votes, x.firsts],
    ).map(x => ({ ...x, points: points[kind][x.rank - 1] ?? 0 }));
    const winners = ranking.filter(x => x.rank === 1 && x.votes > 0).map(x => x.person);
    const lastYear = lastYearOf(a.lastYear);
    const lastIds = new Set(lastYear.people.map(p => p.id));
    return {
      id: a.id,
      header: e ? e.name : null,
      title: cs?.title?.trim() || displayName(a.name),
      kind,
      isNew: a.isNew,
      include: cs?.include !== false,
      lastYear,
      defended: winners.some(w => lastIds.has(w.id)),
      totalVotes: total,
      ranking,
      winners,
    };
  });

  // Show order: settings.order first, then the list's order.
  const order = settings.order ?? [];
  const base = new Map(all.map((c, i) => [c.id, i]));
  const pos = (id: string) => {
    const i = order.indexOf(id);
    return i === -1 ? order.length + (base.get(id) ?? 0) : i;
  };
  all.sort((a, b) => pos(a.id) - pos(b.id));

  // An award is in the show when the sheet has it and somebody voted.
  const categories = all.filter(c => c.include && c.header !== null && c.totalVotes > 0);
  const totals = new Map<string, { points: number; wins: number; votes: number }>();
  for (const p of people) totals.set(p.id, { points: 0, wins: 0, votes: 0 });
  for (const c of categories) {
    for (const x of c.ranking) {
      const t = totals.get(x.person.id)!;
      t.points += x.points;
      if (c.kind === 'positive') t.votes += x.firsts + x.runners;
    }
    if (c.kind === 'positive') for (const w of c.winners) totals.get(w.id)!.wins++;
  }
  const standings = rankBy(
    people.map(p => ({ person: p, ...totals.get(p.id)! })),
    s => [s.points, s.wins, s.votes],
  ).filter(s => s.points !== 0 || s.votes > 0 || s.wins > 0);
  const champions = standings.length && standings[0].points > 0 ? standings.filter(s => s.rank === 1).map(s => s.person) : [];

  return {
    categories,
    allCategories: all,
    skippedColumns: skipped,
    standings,
    champions,
    voters,
    unresolved: [...unresolved.values()].sort((a, b) => b.count - a.count),
  };
}

export const newId = () => `g_${Math.random().toString(36).slice(2, 10)}`;
