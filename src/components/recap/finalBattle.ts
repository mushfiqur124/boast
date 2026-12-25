// Scripts built straight from a competition's teams: the final battle at the end of the
// Dawg Olympics, and a showcase of every cutscene with the real people in it.
import { parseTraits, STAND_IN_TRAITS, teamColor } from '../avatar/traits';
import { buildBattleScript } from './scenes/battle';
import type { RecapActor, RecapScript, SceneId } from './types';

export interface BattleTeam {
  id: string;
  name: string;
  total_score: number;
  participants: { id: string; name: string; avatar?: unknown }[];
}

const actorFrom = (p: BattleTeam['participants'][number], t: BattleTeam): RecapActor => {
  const parsed = parseTraits(p.avatar);
  return { id: p.id, name: p.name.trim() || 'Someone', teamId: t.id, teamName: t.name, color: teamColor(t.id), traits: parsed ?? STAND_IN_TRAITS, hasAvatar: !!parsed };
};

/** People with avatars first, so the fighters up front look like themselves. */
const byAvatar = (list: RecapActor[]) => [...list].sort((a, b) => Number(b.hasAvatar) - Number(a.hasAvatar));

/** Take turns between teams so every losing team gets a fighter up front. */
function interleave(groups: RecapActor[][]) {
  const out: RecapActor[] = [];
  for (let i = 0; groups.some(g => i < g.length); i++) for (const g of groups) if (i < g.length) out.push(g[i]);
  return out;
}

/** The champions (best score first in `teams`) against everyone else. */
export function finalBattleScript(teams: BattleTeam[], competitionName: string): RecapScript | null {
  const ranked = [...teams].sort((a, b) => b.total_score - a.total_score);
  const [winner, ...others] = ranked;
  if (!winner || !others.length) return null;
  const heroes = byAvatar(winner.participants.map(p => actorFrom(p, winner))).slice(0, 9);
  const victims = interleave(others.map(t => byAvatar(t.participants.map(p => actorFrom(p, t))))).slice(0, 9);
  return buildBattleScript({
    competitionName,
    winner: { id: winner.id, name: winner.name, score: winner.total_score },
    others: others.map(t => ({ id: t.id, name: t.name, score: t.total_score })),
    heroes,
    victims,
  });
}

/** Any cutscene, played by the competition's own people: the top team beats the next. */
export function showcaseScript(teams: BattleTeam[], scene: SceneId, competitionName: string): RecapScript | null {
  const base = finalBattleScript(teams, competitionName);
  if (!base || scene === 'battle') return base;
  const ranked = [...teams].sort((a, b) => b.total_score - a.total_score);
  const heroes = base.heroes.slice(0, 4);
  const victims = base.victims.slice(0, 4);
  const team = scene === 'chug' || scene === 'trivia' || scene === 'teamwin' || scene === 'doubleko';
  const field = interleave([heroes, victims]).slice(0, 6);
  const name = { brawl: 'Pool', slap: 'Ping Pong', armwrestle: 'Arm Wrestling', chug: 'Flip Cup', race: '100m Sprint', plank: 'Plank', trivia: 'Pub Trivia', teamwin: 'Scavenger Hunt', doubleko: 'Dodgeball', battle: 'Final Battle' }[scene];
  const w = team ? ranked[0].name : heroes[0].name;
  const l = team ? ranked[1].name : victims[0].name;
  return {
    ...base,
    scene,
    activityName: name,
    mode: team ? 'team' : 'individual',
    tie: scene === 'doubleko',
    heroes,
    victims,
    field: scene === 'race' || scene === 'plank' ? field : [],
    winnerLabel: w,
    loserLabel: l,
    winnerSub: team ? null : heroes[0].teamName,
    loserSub: team ? null : victims[0].teamName,
    lines: (scene === 'race' || scene === 'plank' ? field : [heroes[0], victims[0]]).map((a, i, all) => ({ label: a.name, sub: a.teamName, value: `${i + 1}${['st', 'nd', 'rd'][i] ?? 'th'}`, tone: i === 0 ? 'win' : i === all.length - 1 ? 'lose' : 'mid' })),
    facts: { scene, activity: name, format: 'score', mode: team ? 'team' : 'individual', tie: scene === 'doubleko', winner: w, loser: l },
  };
}
