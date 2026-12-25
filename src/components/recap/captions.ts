// KD's recap captions: the API call (/api/recap-caption) with a canned local line per scene
// as the fallback, so a recap always has something savage to say.
import type { SceneId } from './captionFacts';
import type { RecapScript } from './types';

// {W} winner, {L} loser, {A} activity, {M} margin (or "easily").
const LINES: Record<SceneId, string[]> = {
  battle: [
    '{W} brought swords. {L} brought pool noodles. KD saw this coming from space.',
    'The arena is quiet now. {L} is in several puddles. {W} is unbothered.',
    "{L} swung first and missed everything. {W} didn't miss once.",
    'History will remember {W}. Medical records will remember {L}.',
  ],
  brawl: [
    '{L} brought fists to a chair fight. KD has notes, and the notes say "lol".',
    '{W} turned {A} into a bar fight and {L} into furniture. Clean up on aisle {L}.',
    "{L} got folded like a patio chair. {W} didn't even spill a drink.",
    'KD has seen better defence from a wet paper bag. Sit down, {L}. Permanently.',
  ],
  slap: [
    "{L} started a slap fight with {W}. That's on you, champ.",
    '{W} slapped the confidence right out of {L}. {M}, and it showed.',
    "{L}'s cheeks filed a complaint. KD rejected it.",
    'Every slap {L} threw came back with interest. {W} runs a tight bank.',
  ],
  armwrestle: [
    "{L}'s arm folded like a cheap lawn chair. KD heard the snap from here.",
    '{W} pinned {L} so fast the table never felt a thing. {L} felt all of it.',
    "{L} trained arms for this? Damn, KD wants a refund on whatever gym that was.",
    'That was less an arm wrestle and more {W} adjusting {L}\'s elbow for free.',
  ],
  chug: [
    "{L} wore more beer than they drank. {W} crushed it, then crushed a can on their own head. Respect.",
    '{W} chugs like a drain. {L} chugs like a leaky faucet with stage fright.',
    "{L} is face-down on the bar and it's not even late. Brutal.",
    'KD has seen toddlers handle a sippy cup better than {L} handled {A}.',
  ],
  race: [
    '{W} took the tape and the bragging rights. {L} took a faceful of dirt.',
    "{L} ran like they were getting paid by the hour. {W} didn't wait.",
    'Last place, {L}. KD checked twice. Still last.',
    "{W} won, then made sure everyone saw. Classy? No. Earned? Unfortunately, yes.",
  ],
  plank: [
    "{L} hit the mat face-first and stayed there. {W} didn't even break a sweat. Okay, a little.",
    '{W} held on while {L} folded like wet cardboard. Core of steel, {L} has a core of soup.',
    "Last one down: {W}. First one down: {L}, by a mile. KD timed it. It was embarrassing.",
    "{L}'s abs filed for early retirement. {W} is still up there, smugging at everyone.",
  ],
  trivia: [
    "{L}'s brain buffered so long it caught fire. {W} took it {M}.",
    '{W} smashed the buzzer. {L} smashed their own dignity. {M}.',
    'KD could hear {L} thinking. It sounded like a dial-up modem dying.',
    "{L} knew the answer. Somewhere. Deep down. Too deep, apparently.",
  ],
  teamwin: [
    '{W} are spraying drinks, {L} are sitting in the rain. KD loves a happy ending.',
    '{W} take {A}. {L} take the walk of shame, {M}.',
    "{L} brought a team. {W} brought a beating. Pretty simple, really.",
    'Somebody play {L} the sad trombone. Oh wait, KD already did.',
  ],
  doubleko: [
    '{W} and {L} knocked each other out. KD calls that a draw and a disgrace.',
    "A tie in {A}. Both sides lost, technically. Mostly the viewers.",
    "Nobody won. Everybody's horizontal. Peak entertainment, honestly.",
    "{W} vs {L}: dead even. Equally impressive, equally embarrassing.",
  ],
};

/** "Hammers'" / "Alex's". */
export const possessive = (name: string) => (/s$/i.test(name.trim()) ? `${name}'` : `${name}'s`);

/**
 * Who the line talks about. Individual recaps star two players, even when a head-to-head
 * headlines the teams (winnerLabel "Big Dawgs", hero "Marcus"): the line roasts the people on
 * screen. Team recaps (and team scenes) talk about the teams.
 */
function names(script: RecapScript) {
  if (script.mode !== 'individual') return { w: script.winnerLabel, l: script.loserLabel };
  return { w: script.heroes[0]?.name || script.winnerLabel, l: script.victims[0]?.name || script.loserLabel };
}

function fill(template: string, script: RecapScript) {
  const { w, l } = names(script);
  return template
    .split("{W}'s").join(possessive(w))
    .split("{L}'s").join(possessive(l))
    .split('{W}').join(w)
    .split('{L}').join(l)
    .split('{A}').join(script.activityName)
    .split('{M}').join(script.margin ?? 'easily');
}

/** A local KD line for the scene, stable per recap. */
export function cannedCaption(script: RecapScript, offset = 0): string {
  const lines = LINES[script.scene] ?? LINES.teamwin;
  // Lines that need a margin only when there is one.
  const usable = script.margin ? lines : lines.filter(l => !l.includes('{M}'));
  const pick = usable[(script.seed + offset) % usable.length] ?? lines[0];
  return fill(pick, script);
}

export interface RecapCaptionResult {
  caption: string;
  source: 'ai' | 'canned';
}

/**
 * Ask KD for a caption. Never throws: falls back to the canned line when the API fails,
 * times out (default 15 s) or is aborted.
 */
export async function requestRecapCaption(
  script: RecapScript,
  options: { competitionId?: string | null; signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<RecapCaptionResult> {
  const fallback: RecapCaptionResult = { caption: cannedCaption(script), source: 'canned' };
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  options.signal?.addEventListener('abort', onAbort);
  const timer = window.setTimeout(() => ctrl.abort(), options.timeoutMs ?? 15_000);
  try {
    const res = await fetch('/api/recap-caption', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ facts: script.facts, ...(options.competitionId ? { competitionId: options.competitionId } : {}) }),
      signal: ctrl.signal,
    });
    if (!res.ok) return fallback;
    const body = (await res.json()) as { caption?: unknown };
    return typeof body.caption === 'string' && body.caption.trim() ? { caption: body.caption.trim(), source: 'ai' } : fallback;
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}
