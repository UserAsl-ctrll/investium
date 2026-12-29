import list from '../config/campaign.json';
import type { Setup, Theatre, Upgrades } from './sim/types';
import type { Sky } from './render/atmosphere';
import { SKIRMISH } from './sim/world';

export interface Mission extends Pick<Setup, 'goal'> {
  id: string; name: string; brief: string; sky: Sky;
  /** Second star: win within `par` seconds. Third star: lose no more than `losses` ships. */
  par: number; losses: number;
  credits: number; enemyIncome?: number; hunt?: number; waves?: Setup['waves']; theatre: Partial<Theatre>;
}
export const MISSIONS = list as unknown as Mission[];

/** What the mission leaves out comes from the skirmish battlefield. */
export const missionSetup = (m: Mission, upgrades: Upgrades): Setup => ({
  ...SKIRMISH, goal: m.goal, credits: m.credits, upgrades,
  enemyIncome: m.enemyIncome ?? SKIRMISH.enemyIncome, hunt: m.hunt ?? SKIRMISH.hunt, waves: m.waves ?? [],
  theatre: { ...SKIRMISH.theatre, ...m.theatre },
});

export const starsFor = (m: Mission, time: number, lost: number): number =>
  1 + (time <= m.par || m.goal.kind === 'survive' ? 1 : 0) + (lost <= m.losses ? 1 : 0);
