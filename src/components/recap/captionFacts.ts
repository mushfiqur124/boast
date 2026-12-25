// Recap caption facts: the small, validated summary of a recap that KD captions.
//
// Pure TypeScript with no imports: api/recap-caption.ts imports this file at runtime, so it
// must not use path aliases, the DOM or React.

export const SCENE_IDS = ['brawl', 'slap', 'armwrestle', 'chug', 'race', 'plank', 'trivia', 'teamwin', 'doubleko', 'battle'] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export const isSceneId = (v: unknown): v is SceneId => typeof v === 'string' && (SCENE_IDS as readonly string[]).includes(v);

/** What happens in each scene, in words, so KD can riff on the visual. */
export const SCENE_BLURBS: Record<SceneId, string> = {
  brawl: 'a bar brawl: the winner smashes a chair over the loser, slow-mo knockout',
  slap: 'a slap fight that escalates until the loser gets slapped into a spin and drops',
  armwrestle: "an arm wrestle: the loser's arm folds like a cheap lawn chair with a cartoon snap",
  chug: 'a chug-off at the bar: the loser gets soaked and slumps on the bar, the winner crushes the can on their own head',
  race: 'a sweaty race: last place faceplants, the winner breaks the tape and taunts everyone',
  plank: 'a plank-off in a gym: everyone shakes and sweats, they collapse one by one (last place faceplants first), the winner holds on alone then pops up and flexes',
  trivia: "a game-show buzzer: the winner smashes the buzzer, the loser's head smokes and pops into question marks, winner moonwalks",
  teamwin: 'the winning team dogpiles and sprays drinks while the losing team sits in the rain to a sad trombone',
  doubleko: 'a tie: both sides knock each other out at the same time, double K.O.',
  battle: 'the final battle: the champion team charges everyone else in an arena with bats, swords and frying pans; cartoon blood splats, teeth fly, every loser ends up in a puddle',
};

export interface CaptionFacts {
  scene: SceneId;
  activity: string;
  /** score | placement | matches | trivia | rounds */
  format: string;
  mode: 'team' | 'individual';
  tie: boolean;
  /** Player name (individual) or team name (team mode). */
  winner: string;
  winnerTeam?: string;
  loser: string;
  loserTeam?: string;
  /** Short margin text, e.g. "7 to 4" or "3W-0L". */
  margin?: string;
  /** A few short result lines, e.g. "Sam: 1st place". */
  details?: string[];
}

const MAX = { activity: 80, name: 60, margin: 60, detail: 90, details: 8, format: 20 } as const;

// Control characters and angle brackets are stripped from every string.
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f<>]/g;

function str(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max).trim() : s;
}

/** Validate untrusted caption facts. Returns the cleaned facts, or an error message. */
export function parseCaptionFacts(raw: unknown): CaptionFacts | string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'facts must be an object';
  const r = raw as Record<string, unknown>;
  if (!isSceneId(r.scene)) return `facts.scene must be one of ${SCENE_IDS.join(', ')}`;
  const activity = str(r.activity, MAX.activity);
  if (!activity) return 'facts.activity is required';
  const winner = str(r.winner, MAX.name);
  const loser = str(r.loser, MAX.name);
  if (!winner || !loser) return 'facts.winner and facts.loser are required';
  const mode = r.mode === 'team' ? 'team' : r.mode === 'individual' ? 'individual' : null;
  if (!mode) return "facts.mode must be 'team' or 'individual'";
  const out: CaptionFacts = {
    scene: r.scene,
    activity,
    format: str(r.format, MAX.format) ?? 'score',
    mode,
    tie: r.tie === true,
    winner,
    loser,
  };
  const wt = str(r.winnerTeam, MAX.name);
  const lt = str(r.loserTeam, MAX.name);
  const margin = str(r.margin, MAX.margin);
  if (wt) out.winnerTeam = wt;
  if (lt) out.loserTeam = lt;
  if (margin) out.margin = margin;
  if (r.details !== undefined) {
    if (!Array.isArray(r.details)) return 'facts.details must be an array of strings';
    const details = r.details.slice(0, MAX.details).map(d => str(d, MAX.detail)).filter((d): d is string => !!d);
    if (details.length) out.details = details;
  }
  return out;
}

/**
 * Tidy a model caption: first non-empty line, no wrapping quotes, labels or hashtags, and at
 * most `max` characters (cut on a word). Returns null when nothing usable is left.
 */
export function cleanCaption(text: string, max = 140): string | null {
  const line = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .find(l => l.length > 0);
  if (!line) return null;
  let s = line
    .replace(/^(?:\*\*)?(?:KD|Caption)(?:\*\*)?\s*[:-]\s*/i, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/(^|\s)#\w+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip one layer of wrapping quotes.
  const q = /^["'\u201c\u2018](.*)["'\u201d\u2019]$/.exec(s);
  if (q) s = q[1].trim();
  if (!s) return null;
  if (s.length > max) {
    const cut = s.slice(0, max - 1);
    const sp = cut.lastIndexOf(' ');
    s = `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:-]+$/, '')}…`;
  }
  return s;
}
