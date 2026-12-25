// Scene registry: one SceneDef per SceneId.
import type { SceneDef } from '../sceneKit';
import type { SceneId } from '../types';
import { armWrestle } from './armwrestle';
import { battle } from './battle';
import { brawl } from './brawl';
import { chug } from './chug';
import { doubleKo } from './doubleko';
import { plank } from './plank';
import { race } from './race';
import { slapFight } from './slap';
import { teamWin } from './teamwin';
import { trivia } from './trivia';

export const SCENES: Record<SceneId, SceneDef> = {
  brawl,
  slap: slapFight,
  armwrestle: armWrestle,
  chug,
  race,
  plank,
  trivia,
  teamwin: teamWin,
  doubleko: doubleKo,
  battle,
};
