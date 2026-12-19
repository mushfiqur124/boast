// Sample results for the dev preview: one fake activity per scene, run through the real
// buildRecapScript so the builder is exercised too.
import { randomTraits } from '@/components/avatar/traits';
import { buildRecapScript, type RecapSource } from '../buildRecap';
import type { RecapScript, SceneId } from '../types';

const teams = [
  { id: 'team-dawgs', name: 'Big Dawgs', captain: 'Marcus' },
  { id: 'team-chaos', name: 'Team Chaos', captain: 'Priya' },
  { id: 'team-night', name: 'Night Shift', captain: 'Jules' },
];

const roster: [string, string, boolean][] = [
  ['Marcus', 'team-dawgs', true],
  ['Dev', 'team-dawgs', true],
  ['Tasha', 'team-dawgs', false],
  ['Leon', 'team-dawgs', true],
  ['Priya', 'team-chaos', true],
  ['Big Mike', 'team-chaos', true],
  ['Ana', 'team-chaos', false],
  ['Theo', 'team-chaos', true],
  ['Jules', 'team-night', true],
  ['Kenji', 'team-night', false],
];

const participants = roster.map(([name, team_id, has], i) => ({
  id: `p${i}`,
  name,
  team_id,
  avatar: has ? randomTraits(`${name}-saved`) : null,
}));
const pid = (name: string) => participants.find(p => p.name === name)!.id;
const team = (id: string) => participants.find(p => p.id === id)!.team_id;

function indiv(activity: RecapSource['activity'], rows: [string, number, number | null][], teamPoints: Record<string, number>, matches?: RecapSource['matches']): RecapSource {
  return {
    activity,
    teams,
    participants,
    matches,
    scores: [
      ...rows.map(([name, score, value]) => ({ team_id: team(pid(name)), participant_id: pid(name), value, individual_score: score, points_earned: 0, score_type: 'individual' })),
      ...Object.entries(teamPoints).map(([t, pts]) => ({ team_id: t, participant_id: null, value: pts, individual_score: null, points_earned: pts, score_type: 'team' })),
    ],
  };
}

function teamEvent(activity: RecapSource['activity'], rows: Record<string, [number, number | null]>): RecapSource {
  return {
    activity: { ...activity, type: 'team' },
    teams: teams.slice(0, 2),
    participants,
    scores: Object.entries(rows).map(([t, [pts, value]]) => ({ team_id: t, participant_id: null, value, individual_score: null, points_earned: pts, score_type: 'team' })),
  };
}

const m = (a: string, b: string, w: string) => ({ player1_id: pid(a), player2_id: pid(b), winner_id: pid(w) });

export const SAMPLES: { id: SceneId; label: string; source: RecapSource }[] = [
  {
    id: 'brawl',
    label: 'Pool (matches) -> brawl',
    source: indiv(
      { id: 'act-pool', name: 'Pool', format: 'matches', type: 'individual' },
      [['Marcus', 3, 0], ['Big Mike', 0, 2], ['Priya', 1, 1], ['Dev', 1, 1]],
      { 'team-dawgs': 10, 'team-chaos': 0 },
      [m('Marcus', 'Big Mike', 'Marcus'), m('Marcus', 'Priya', 'Marcus'), m('Dev', 'Big Mike', 'Dev'), m('Marcus', 'Theo', 'Marcus'), m('Priya', 'Dev', 'Priya')],
    ),
  },
  {
    id: 'slap',
    label: 'Ping Pong (matches) -> slap fight',
    source: indiv(
      { id: 'act-pingpong', name: 'Ping Pong', format: 'matches', type: 'individual' },
      [['Priya', 2, 0], ['Leon', 0, 2], ['Dev', 1, 1]],
      { 'team-chaos': 10, 'team-dawgs': 0 },
      [m('Priya', 'Leon', 'Priya'), m('Priya', 'Dev', 'Priya'), m('Dev', 'Leon', 'Dev')],
    ),
  },
  {
    id: 'armwrestle',
    label: 'Arm Wrestling -> arm wrestle',
    source: indiv(
      { id: 'act-arm', name: 'Arm Wrestling', format: 'matches', type: 'individual' },
      [['Big Mike', 2, 0], ['Dev', 0, 2]],
      { 'team-chaos': 10, 'team-dawgs': 0 },
      [m('Big Mike', 'Dev', 'Big Mike'), m('Dev', 'Big Mike', 'Big Mike')],
    ),
  },
  {
    id: 'chug',
    label: 'Flip Cup (team) -> chug-off',
    source: teamEvent({ id: 'act-flip', name: 'Flip Cup', format: 'score' }, { 'team-dawgs': [50, 1], 'team-chaos': [0, 0] }),
  },
  {
    id: 'race',
    label: '100m Sprint (placement) -> race',
    source: indiv(
      { id: 'act-sprint', name: '100m Sprint', format: 'placement', type: 'individual' },
      [['Theo', 6, 1], ['Marcus', 5, 2], ['Jules', 4, 3], ['Ana', 3, 4], ['Dev', 2, 5], ['Kenji', 1, 6]],
      { 'team-chaos': 9, 'team-dawgs': 7, 'team-night': 5 },
    ),
  },
  {
    id: 'plank',
    label: 'Plank (placement) -> plank-off',
    source: indiv(
      { id: 'act-plank', name: 'Plank', format: 'placement', type: 'individual' },
      [['Priya', 6, 1], ['Kenji', 5, 2], ['Marcus', 4, 3], ['Tasha', 3, 4], ['Dev', 2, 5], ['Leon', 1, 6]],
      { 'team-chaos': 9, 'team-dawgs': 7, 'team-night': 5 },
    ),
  },
  {
    id: 'trivia',
    label: 'Trivia (team) -> buzzer',
    source: teamEvent({ id: 'act-trivia', name: 'Pub Trivia', format: 'trivia' }, { 'team-chaos': [50, 7], 'team-dawgs': [0, 4] }),
  },
  {
    id: 'teamwin',
    label: 'Scavenger Hunt (team) -> team win',
    source: teamEvent({ id: 'act-relay', name: 'Scavenger Hunt', format: 'score' }, { 'team-dawgs': [50, null], 'team-chaos': [0, null] }),
  },
  {
    id: 'doubleko',
    label: 'Dodgeball tie -> double KO',
    source: teamEvent({ id: 'act-dodge', name: 'Dodgeball', format: 'score' }, { 'team-dawgs': [25, null], 'team-chaos': [25, null] }),
  },
];

export function sampleScript(id: SceneId): RecapScript {
  const s = SAMPLES.find(x => x.id === id) ?? SAMPLES[0];
  const script = buildRecapScript(s.source);
  if (!script) throw new Error(`sample ${id} built nothing`);
  // Force the scene so every scene can be previewed even if keywords change.
  return { ...script, scene: id, facts: { ...script.facts, scene: id } };
}
