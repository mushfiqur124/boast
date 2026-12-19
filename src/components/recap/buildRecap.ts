// Turn an activity's saved results into a RecapScript: which scene plays, who plays which
// role, the result card lines and the facts KD captions. Pure: no React, no Supabase.
//
//   const script = buildRecapScript({ activity, teams, participants, scores, matches });
//   if (script) supabase.from('recaps').insert({ competition_id, activity_id, kind: script.scene, payload: script });
import { hashString, normalizeTraits, parseTraits, STAND_IN_TRAITS, teamColor, teamColorMap } from '../avatar/traits';
import { isSceneId, parseCaptionFacts, type CaptionFacts, type SceneId } from './captionFacts';
import type { RecapActor, RecapResultLine, RecapScript } from './types';

export interface RecapSource {
  activity: {
    id: string;
    name: string;
    format?: string | null;
    type?: string | null;
    unit?: string | null;
    /** Trivia only: team values are game points (live phone trivia) rather than correct answers. */
    triviaPoints?: boolean;
  };
  teams: { id: string; name: string; captain?: string | null }[];
  participants: { id: string; name: string; team_id: string | null; avatar?: unknown }[];
  scores: {
    team_id: string | null;
    participant_id: string | null;
    value: number | null;
    individual_score: number | null;
    points_earned: number;
    score_type: string;
  }[];
  /** Head-to-head; player1b/player2b are doubles partners. winner_id is the winning side's lead. */
  matches?: { player1_id: string; player2_id: string; winner_id: string; player1b_id?: string | null; player2b_id?: string | null }[];
}

/** Name of the stand-in loser when nobody else took part. */
const STAND_IN_LOSER = 'The Field';

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const num = (n: number) => (!Number.isFinite(n) ? '0' : Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''));
/** A finite number, or null (numeric columns can hold NaN and Infinity). */
const fin = (v: unknown): number | null => {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// ---------------------------------------------------------------------------
// Scene choice
// ---------------------------------------------------------------------------

// Checked in order; the first match wins. Word boundaries keep names like "Gossip Girl",
// "Drum circle" or "Whole hog" from matching drink/golf words. Specific matches come first:
// "Beer pong" is a drink, "Bar Fight Pool" is a fight, "Mario Kart" and "Golf game" are
// races, and the bare "game"/"bar" catch-alls sit at the end of their lists.
const KEYWORDS: [SceneId, RegExp][] = [
  ['trivia', /\b(trivia|quiz\w*|jeopardy|kahoot|family feud|name that|guess\w*)\b/],
  ['armwrestle', /\b(arm ?wrestl\w*|wrist ?wrestl\w*|hand ?wrestl\w*|grip)\b/],
  ['chug', /\b(beers?|flip ?cups?|chug\w*|shots?|kegs?|boat ?race|drink\w*|kings|quarters|sips?|wine|tequila|pints?|steins?|funnel|shotguns?|seltzers?|cider|whiske?y|vodka|rum|beer ?pong|slap ?cup)\b/],
  ['brawl', /\b(fight\w*|brawl\w*|box\w*|sumo|pool|billiards?|snooker|darts?|joust\w*|pillow|dodge ?ball|fenc\w*|tug|chess|poker|cards?|smash|tekken|street fighter|ufc|wrestl\w*)\b/],
  // Endurance holds collapse one by one rather than race.
  ['plank', /\b(plank\w*|wall ?sits?|dead ?hangs?|hang(s|ing)?|hold ?outs?|endurance|l.?sits?)\b/],
  ['race', /\b(races?|racing|run|running|sprint\w*|relay|swim\w*|dash|obstacle|bikes?|cycl\w*|kart\w*|marathon|push.?ups?|burpees?|sack|hurdles?|jump\w*|climb\w*|row\w*|ski\w*|skat\w*|golf|bowl\w*|throw\w*|toss\w*|shoot\w*|frisbee|disc|hot dogs?|eating)\b/],
  ['slap', /\b(slap\w*|ping ?pong|table tennis|tennis|badminton|squash|pickleball|rock.?paper\w*|rps|thumb\w*|volley\w*|spikeball|cornhole|bean ?bags?|paddle\w*|hot hands|staring)\b/],
  ['brawl', /\b(mario|fifa|madden|smash bros|games?)\b/],
  ['chug', /\bbar\b/],
];

/** Pick the scene from the activity's name first, then its format. */
export function chooseScene(name: string, format: string, mode: 'team' | 'individual', tie: boolean, seed: number): SceneId {
  if (tie) return 'doubleko';
  const n = name.toLowerCase();
  if (format === 'trivia') return 'trivia';
  for (const [scene, re] of KEYWORDS) {
    if (re.test(n)) {
      // Racing scenes need a field of individuals; team events fall back to the team scene.
      if ((scene === 'race' || scene === 'plank') && mode === 'team') return 'teamwin';
      return scene;
    }
  }
  // Generic head-to-heads rotate through the duel scenes so a night of them doesn't repeat.
  if (format === 'matches') return (['brawl', 'slap', 'armwrestle'] as const)[seed % 3];
  if (format === 'rounds') return seed % 2 === 0 ? 'slap' : 'brawl';
  if (format === 'placement') return 'race';
  return 'teamwin';
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

interface TeamResult {
  id: string;
  name: string;
  points: number;
  value: number | null;
}

interface IndivResult {
  id: string;
  score: number;
  /** Raw value: place (placement) or losses (matches). */
  value: number | null;
}

/** Recap script for an activity, or null when it has no results to show. */
export function buildRecapScript(src: RecapSource): RecapScript | null {
  const format = (src.activity.format || 'score').toLowerCase();
  const seed = hashString(src.activity.id || src.activity.name) % 1000;
  // Blank team names would leave the card and KD's caption with nobody to talk about.
  const teamsById = new Map(src.teams.map((t, i) => [t.id, { ...t, name: t.name?.trim() || `Team ${i + 1}` }]));
  const people = new Map(src.participants.map(p => [p.id, p]));
  // The same team colours every other screen uses for this competition.
  const colors = teamColorMap(src.teams.map(t => t.id));
  const colorOf = (teamId: string | null, fallback: string) => (teamId && colors.get(teamId)) || teamColor(fallback);

  // Team results: every team with a team score row. Teams without one did not take part, so
  // they are left out (a team that never played must not be the loser, or the winner).
  const teamMap = new Map<string, TeamResult>();
  for (const s of src.scores) {
    if (s.score_type !== 'team' || !s.team_id) continue;
    const team = teamsById.get(s.team_id);
    if (!team) continue;
    const cur = teamMap.get(team.id) ?? { id: team.id, name: team.name, points: 0, value: null };
    cur.points += fin(s.points_earned) ?? 0;
    const v = fin(s.value);
    if (v != null) cur.value = (cur.value ?? 0) + v;
    teamMap.set(team.id, cur);
  }
  const indiv: IndivResult[] = src.scores
    .filter(s => s.score_type === 'individual' && s.participant_id && people.has(s.participant_id))
    .map(s => ({ id: s.participant_id as string, score: fin(s.individual_score) ?? 0, value: fin(s.value) }));

  const mode: 'team' | 'individual' = src.activity.type === 'team' || indiv.length === 0 ? 'team' : 'individual';
  const teams = [...teamMap.values()].sort((a, b) => b.points - a.points || (b.value ?? 0) - (a.value ?? 0));
  if (mode === 'team' && teams.length === 0) return null;
  if (mode === 'individual' && indiv.length === 0) return null;

  // Individuals ranked best first. Placement keeps the raw place order.
  if (format === 'placement') indiv.sort((a, b) => (a.value ?? 99) - (b.value ?? 99) || b.score - a.score);
  else indiv.sort((a, b) => b.score - a.score);

  const actorOf = (id: string): RecapActor => {
    const p = people.get(id);
    const name = p?.name?.trim() || 'Someone';
    const teamId = p?.team_id ?? null;
    const parsed = parseTraits(p?.avatar);
    return {
      id,
      name,
      teamId,
      teamName: teamId ? teamsById.get(teamId)?.name ?? null : null,
      color: colorOf(teamId, name),
      // No avatar: a generic stand-in body (the rig draws it as a grey dummy in team colours).
      traits: parsed ?? STAND_IN_TRAITS,
      hasAvatar: !!parsed,
    };
  };
  const members = (teamId: string) => {
    const team = teamsById.get(teamId);
    const list = src.participants.filter(p => p.team_id === teamId);
    // People who made an avatar lead the team in head-to-head scenes (so the stars look
    // like themselves), captain first among them.
    const captain = team?.captain?.trim().toLowerCase();
    const rank = (p: (typeof list)[number]) => (parseTraits(p.avatar) ? 2 : 0) + Number(p.name.trim().toLowerCase() === captain);
    list.sort((a, b) => rank(b) - rank(a));
    return list.map(p => actorOf(p.id));
  };

  // Tie: top two teams level (team mode), or top two individuals level (individual mode).
  const teamTie = teams.length >= 2 && teams[0].points === teams[1].points && (teams[0].value ?? 0) === (teams[1].value ?? 0);
  const indivTie = indiv.length >= 2 && indiv[0].score === indiv[1].score && (format !== 'placement' || indiv[0].value === indiv[1].value);
  // Head-to-head is decided by team match wins, so a level team result is the tie (not two players level).
  const tie = mode === 'team' || (format === 'matches' && teams.length >= 2) ? teamTie : indivTie;

  const scene = chooseScene(src.activity.name, format, mode, tie, seed);
  const crowdSize = mode === 'team' ? 3 : 2;

  let heroes: RecapActor[] = [];
  let victims: RecapActor[] = [];
  let field: RecapActor[] = [];
  let winnerLabel = '';
  let winnerSub: string | null = null;
  let loserLabel = '';
  let loserSub: string | null = null;
  let scoreLine: string | null = null;
  let margin: string | null = null;

  const lastTeam = teams[teams.length - 1];
  const wTeam = teams[0];
  const lTeam = tie ? teams[1] : teams.length > 1 ? lastTeam : undefined;

  if (mode === 'team' || scene === 'teamwin') {
    // Team-vs-team: winning team against the last-placed team.
    if (wTeam) heroes = members(wTeam.id);
    if (lTeam) victims = members(lTeam.id);
    if (mode === 'individual' && (!heroes.length || !victims.length)) {
      heroes = [actorOf(indiv[0].id)];
      victims = indiv.length > 1 ? [actorOf(indiv[indiv.length - 1].id)] : [];
    }
    heroes = heroes.slice(0, scene === 'teamwin' ? 4 : 1 + crowdSize);
    victims = victims.slice(0, scene === 'teamwin' ? 4 : 1 + crowdSize);
    winnerLabel = wTeam?.name ?? heroes[0]?.name ?? 'Winners';
    loserLabel = lTeam?.name ?? victims[0]?.name ?? STAND_IN_LOSER;
    // Win/lose team events store value 1 for the winner and 0 for everyone else: that is not a
    // score worth showing, so those get the points margin instead.
    const winFlags = format !== 'trivia' && teams.every(t => t.value == null || t.value === 0 || t.value === 1);
    if (wTeam && lTeam) {
      if (!winFlags && wTeam.value != null && lTeam.value != null && (format === 'trivia' || wTeam.value !== wTeam.points)) {
        scoreLine = `${num(wTeam.value)} – ${num(lTeam.value)}`;
        margin = tie ? `level at ${num(wTeam.value)}` : `${num(wTeam.value)} to ${num(lTeam.value)}`;
      } else if (!tie && !winFlags && wTeam.points !== lTeam.points) {
        // (Win/lose events: the points gap is just the award, not a margin worth bragging about.)
        margin = `by ${num(wTeam.points - lTeam.points)} pts`;
      }
    }
  } else if (scene === 'race' || scene === 'plank') {
    // The scene has room for five: the top four and whoever came last.
    const order = indiv.length > 5 ? [...indiv.slice(0, 4), indiv[indiv.length - 1]] : indiv;
    field = order.map(r => actorOf(r.id));
    heroes = [field[0]];
    victims = field.length > 1 ? [field[field.length - 1]] : [];
    winnerLabel = field[0].name;
    winnerSub = field[0].teamName;
    const last = field[field.length - 1];
    loserLabel = field.length > 1 ? last.name : STAND_IN_LOSER;
    loserSub = field.length > 1 ? last.teamName : null;
    if (format === 'placement') margin = field.length > 1 ? scene === 'plank' ? `${indiv.length} planked, ${loserLabel} dropped first` : `${indiv.length} ran, ${loserLabel} last` : null;
    // Winner against the last-placed player (the loser the scene and card show), never 2nd.
    else if (indiv.length > 1) margin = `${num(indiv[0].score)} to ${num(indiv[indiv.length - 1].score)}`;
  } else {
    // 1v1 lead roles from individual results.
    let heroId = indiv[0].id;
    let victimId: string | null = null;
    // Sides of each match (doubles partners included): everyone on the winning side wins.
    const sides = (src.matches ?? []).map(m => {
      const s1 = [m.player1_id, m.player1b_id].filter(Boolean) as string[];
      const s2 = [m.player2_id, m.player2b_id].filter(Boolean) as string[];
      const won = m.winner_id === m.player1_id ? s1 : s2;
      return { won, lost: won === s1 ? s2 : s1 };
    });
    if (format === 'matches' && sides.length) {
      const wins = new Map<string, number>();
      const losses = new Map<string, number>();
      for (const m of sides) {
        m.won.forEach(id => wins.set(id, (wins.get(id) ?? 0) + 1));
        m.lost.forEach(id => losses.set(id, (losses.get(id) ?? 0) + 1));
      }
      // The hero is the winning team's best player; their victim is on another team.
      const winTeamId = !tie ? wTeam?.id : undefined;
      const ranked = [...wins.entries()].sort((a, b) => b[1] - a[1] || (losses.get(a[0]) ?? 0) - (losses.get(b[0]) ?? 0));
      heroId = (ranked.find(([id]) => !winTeamId || people.get(id)?.team_id === winTeamId) ?? ranked[0])?.[0] ?? heroId;
      const heroTeamId = people.get(heroId)?.team_id;
      // Their victim: whoever they beat with the most losses overall; tie-break the latest match.
      const beaten = sides.filter(m => m.won.includes(heroId)).flatMap(m => m.lost).filter(id => people.get(id)?.team_id !== heroTeamId);
      victimId = [...beaten].reverse().sort((a, b) => (losses.get(b) ?? 0) - (losses.get(a) ?? 0))[0] ?? null;
      const w = wins.get(heroId) ?? 0;
      const l = losses.get(heroId) ?? 0;
      margin = `${w}W-${l}L`;
      if (wTeam && lTeam && wTeam.value != null && lTeam.value != null) {
        // Team match count is the headline (e.g. 8 – 7).
        scoreLine = `${num(wTeam.value)} – ${num(lTeam.value)}`;
      } else if (victimId) {
        const vs = (a: string, b: string) => sides.filter(m => m.won.includes(a) && m.lost.includes(b)).length;
        const h2hW = vs(heroId, victimId);
        const h2hL = vs(victimId, heroId);
        // Head-to-head line, unless it just repeats the overall record (e.g. 1 – 0 and 1W-0L).
        if (h2hW !== w || h2hL !== l) scoreLine = `${h2hW} – ${h2hL}`;
      }
    }
    if (!victimId) {
      const heroTeam = people.get(heroId)?.team_id;
      const pool = indiv.filter(r => r.id !== heroId);
      // A tie for first is a double KO between the two players level at the top. Otherwise
      // the victim is the lowest-ranked player on another team.
      const other = tie && indiv[0].id === heroId
        ? indiv[1]
        : [...pool].reverse().find(r => people.get(r.id)?.team_id !== heroTeam) ?? pool[pool.length - 1];
      victimId = other?.id ?? null;
      if (other && format !== 'matches') {
        const h = indiv.find(r => r.id === heroId);
        if (format === 'placement') margin = `${ordinal(h?.value ?? 1)} vs ${ordinal(other.value ?? indiv.length)}`;
        else if (h) {
          scoreLine = `${num(h.score)} – ${num(other.score)}`;
          margin = `${num(h.score)} to ${num(other.score)}`;
        }
      }
    }
    const hero = actorOf(heroId);
    const victim = victimId ? actorOf(victimId) : null;
    // Teammates cheer behind each lead. Nobody stands on both sides: when the two leads are
    // on the same team, neither shows up in the other's crowd.
    const leadIds = new Set([hero.id, victim?.id]);
    const crowd = (lead: RecapActor) =>
      lead.teamId
        ? src.participants.filter(p => p.team_id === lead.teamId && !leadIds.has(p.id)).slice(0, crowdSize).map(p => actorOf(p.id))
        : [];
    heroes = [hero, ...crowd(hero)];
    const heroIds = new Set(heroes.map(a => a.id));
    victims = victim ? [victim, ...crowd(victim).filter(a => !heroIds.has(a.id))] : [];
    winnerLabel = hero.name;
    winnerSub = hero.teamName;
    loserLabel = victim?.name ?? STAND_IN_LOSER;
    loserSub = victim?.teamName ?? null;
    // Head-to-head between teams: the team takes the headline, its best player the subline.
    if (format === 'matches' && !tie && wTeam && lTeam && teams.length >= 2) {
      winnerLabel = wTeam.name;
      winnerSub = `${hero.name} ${margin ?? ''}`.trim();
      loserLabel = lTeam.name;
      loserSub = victim ? victim.name : null;
    }
  }

  // A winning team with nobody on its roster still won: it gets a stand-in, like the losers.
  if (!heroes.length && wTeam) {
    heroes = [{ id: `team-${wTeam.id}`, name: wTeam.name, teamId: wTeam.id, teamName: wTeam.name, color: colorOf(wTeam.id, wTeam.id), traits: STAND_IN_TRAITS, hasAvatar: false }];
  }
  if (!heroes.length) return null;
  // Every scene needs someone to lose. A solo result gets a stand-in.
  if (!victims.length) {
    victims = lTeam
      ? [{ id: `team-${lTeam.id}`, name: lTeam.name, teamId: lTeam.id, teamName: lTeam.name, color: colorOf(lTeam.id, lTeam.id), traits: STAND_IN_TRAITS, hasAvatar: false }]
      : [{ id: 'nobody', name: STAND_IN_LOSER, teamId: null, teamName: null, color: '#6b6b76', traits: STAND_IN_TRAITS, hasAvatar: false }];
    // The card, the scene and KD's caption all name the same loser.
    loserLabel = lTeam ? loserLabel || lTeam.name : STAND_IN_LOSER;
  }

  // Result lines.
  const lineValue = (r: IndivResult) => {
    if (format === 'placement') return ordinal(r.value ?? 0);
    if (format === 'matches') return `${num(r.score)}W-${num(r.value ?? 0)}L`;
    if (format === 'rounds') return `${num(r.score)} ${r.score === 1 ? 'win' : 'wins'}`;
    return `${num(r.score)}${src.activity.unit ? ` ${src.activity.unit}` : ''}`;
  };
  // Everyone, up to 7 rows. Bigger fields show the top 5, a "+N more" row and last place, so
  // the card never drops someone silently.
  const MAX_LINES = 7;
  const shown = indiv.length > MAX_LINES ? [...indiv.slice(0, MAX_LINES - 2), indiv[indiv.length - 1]] : indiv;
  const tieIsTeamLevel = mode === 'team' || (format === 'matches' && teams.length >= 2);
  const levelWithTop = (r: IndivResult) => r.score === indiv[0].score && (format !== 'placement' || r.value === indiv[0].value);
  const indivLines: RecapResultLine[] = shown.map((r, i, arr) => {
    const a = actorOf(r.id);
    return {
      label: a.name,
      sub: a.teamName,
      value: lineValue(r),
      // A tie has no individual winner: everyone level with the top shares first, and in a
      // team-level tie (team head-to-heads) nobody gets the winner or loser colour at all.
      tone: tie && (tieIsTeamLevel || levelWithTop(r)) ? 'mid' : i === 0 ? 'win' : i === arr.length - 1 && arr.length > 1 ? 'lose' : 'mid',
      color: a.color,
    };
  });
  if (indiv.length > MAX_LINES) {
    const hidden = indiv.length - shown.length;
    indivLines.splice(MAX_LINES - 2, 0, { label: `+${hidden} more`, sub: null, value: '', tone: 'mid', color: null, more: true });
  }
  // Trivia team values are either correct answers (host-read trivia) or game points (live
  // phone trivia scores hundreds per question). Callers say which; big values mean points.
  const triviaPoints = src.activity.triviaPoints ?? teams.some(t => (t.value ?? 0) > 100);
  const teamLines: RecapResultLine[] = teams.map((t, i) => ({
    label: t.name,
    value:
      format === 'trivia' && t.value != null
        ? triviaPoints
          ? `${num(t.value)} game pts`
          : `${num(t.value)} correct`
        : `${t.points >= 0 ? '+' : ''}${num(t.points)} pts`,
    points: t.points,
    tone: tie && t.points === teams[0].points ? 'mid' : i === 0 ? 'win' : i === teams.length - 1 && teams.length > 1 ? 'lose' : 'mid',
    color: colorOf(t.id, t.id),
  }));

  const details: string[] = [];
  for (const l of indivLines.filter(l => !l.more).slice(0, 5)) details.push(`${l.label}${l.sub ? ` (${l.sub})` : ''}: ${l.value}`);
  for (const t of teamLines.slice(0, 4)) details.push(`Team ${t.label}: ${t.value}`);

  const facts: CaptionFacts = {
    scene,
    activity: src.activity.name,
    format,
    mode: mode === 'team' || scene === 'teamwin' ? 'team' : 'individual',
    tie,
    winner: winnerLabel,
    loser: loserLabel,
    ...(winnerSub ? { winnerTeam: winnerSub } : {}),
    ...(loserSub ? { loserTeam: loserSub } : {}),
    ...(margin ? { margin } : {}),
    ...(details.length ? { details: details.slice(0, 8) } : {}),
  };

  return {
    v: 1,
    scene,
    seed,
    activityId: src.activity.id || null,
    activityName: src.activity.name,
    format,
    mode: facts.mode,
    tie,
    heroes,
    victims,
    field,
    winnerLabel,
    winnerSub,
    loserLabel,
    loserSub,
    scoreLine,
    margin,
    lines: indivLines,
    teamLines,
    facts,
  };
}

// ---------------------------------------------------------------------------
// Reading stored scripts (recaps.payload)
// ---------------------------------------------------------------------------

const s = (v: unknown, fallback = '') => (typeof v === 'string' ? v.slice(0, 120) : fallback);
const sn = (v: unknown) => (typeof v === 'string' ? v.slice(0, 120) : null);

function parseActor(raw: unknown): RecapActor | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = s(r.name).trim();
  if (!name) return null;
  const traits = normalizeTraits(r.traits);
  return {
    id: s(r.id, name),
    name,
    teamId: sn(r.teamId),
    teamName: sn(r.teamName),
    color: typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : teamColor(sn(r.teamId) ?? name),
    traits: traits ?? STAND_IN_TRAITS,
    hasAvatar: !!traits && r.hasAvatar !== false,
  };
}

function parseLines(raw: unknown): RecapResultLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 8).flatMap(l => {
    if (!l || typeof l !== 'object') return [];
    const r = l as Record<string, unknown>;
    const label = s(r.label);
    if (!label) return [];
    return [{
      label,
      ...(r.more === true ? { more: true } : {}),
      sub: sn(r.sub),
      value: s(r.value),
      points: typeof r.points === 'number' ? r.points : null,
      tone: r.tone === 'win' || r.tone === 'lose' ? r.tone : 'mid',
      color: typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : null,
    } satisfies RecapResultLine];
  });
}

/** Read a stored recap payload. Returns null when it is not a usable script. */
export function parseRecapScript(raw: unknown): RecapScript | null {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const r = value as Record<string, unknown>;
  if (r.v !== 1 || !isSceneId(r.scene)) return null;
  const actors = (v: unknown) => (Array.isArray(v) ? v.slice(0, 6).map(parseActor).filter((a): a is RecapActor => !!a) : []);
  const heroes = actors(r.heroes);
  const victims = actors(r.victims);
  if (!heroes.length || !victims.length) return null;
  const activityName = s(r.activityName, 'Recap');
  const format = s(r.format, 'score');
  const mode = r.mode === 'individual' ? 'individual' : 'team';
  const tie = r.tie === true;
  const winnerLabel = s(r.winnerLabel, heroes[0].name);
  const loserLabel = s(r.loserLabel, victims[0].name);
  const margin = sn(r.margin);
  // Stored facts are untrusted (anyone can insert a recap): validate them like the caption
  // endpoint does, and rebuild minimal facts from the parsed script when they are unusable.
  const stored = r.facts && typeof r.facts === 'object' && !Array.isArray(r.facts) ? parseCaptionFacts({ ...(r.facts as object), scene: r.scene }) : null;
  const rebuilt = parseCaptionFacts({ scene: r.scene, activity: activityName, format, mode, tie, winner: winnerLabel, loser: loserLabel, ...(margin ? { margin } : {}) });
  const facts: CaptionFacts =
    stored && typeof stored !== 'string'
      ? stored
      : typeof rebuilt !== 'string'
        ? rebuilt
        : { scene: r.scene, activity: activityName.trim() || 'Recap', format, mode, tie, winner: heroes[0].name, loser: victims[0].name };
  return {
    v: 1,
    scene: r.scene,
    seed: typeof r.seed === 'number' && Number.isFinite(r.seed) ? Math.abs(Math.floor(r.seed)) % 1000 : 0,
    activityId: sn(r.activityId),
    activityName,
    format,
    mode,
    tie,
    heroes,
    victims,
    field: actors(r.field),
    winnerLabel,
    winnerSub: sn(r.winnerSub),
    loserLabel,
    loserSub: sn(r.loserSub),
    scoreLine: sn(r.scoreLine),
    margin,
    lines: parseLines(r.lines),
    teamLines: parseLines(r.teamLines),
    facts,
  };
}
