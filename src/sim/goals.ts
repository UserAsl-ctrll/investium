import type { Team } from './types';
import { RULES, type World } from './world';
import { dist } from './geometry';

/** Enemy reinforcements on a timer, and the test for victory or defeat. */
export function stepGoal(world: World, dt: number): void {
  const { goal, waves } = world.setup;
  const wave = waves[world.nextWave];
  if (wave && world.time >= wave.at) {
    world.nextWave++;
    for (const [type, x, z] of wave.units) world.spawn(type, 1, x, z, Math.atan2(-z, 700 - x));
    world.events.push({ kind: 'wave' });
  }

  const ships = [...world.units.values()];
  if (!world.base(0) && !ships.some((u) => u.team === 0 && u.spec.weapons.length)) { world.finish(1); return; }

  if (goal.kind === 'sector') {
    const owner = world.sector.owner;
    if (owner === -1 || world.sector.contested) return;
    world.teams[owner].sectorTime += dt;
    if (world.teams[owner].sectorTime >= goal.seconds) world.finish(owner as Team);
  } else if (goal.kind === 'sink') {
    if (world.nextWave >= waves.length && !ships.some((u) => u.team === 1)) world.finish(0);
  } else if (goal.kind === 'rigs') {
    if (world.points.filter((p) => p.owner === 0).length >= goal.need) world.finish(0);
  } else if (goal.kind === 'survive') {
    if (world.time >= goal.seconds) world.finish(0);
  } else if (goal.kind === 'escort') {
    let sailing = 0;
    for (const u of ships) {
      if (u.type !== 'freighter') continue;
      if (dist(u.x, u.z, goal.x, goal.z) > goal.r) { sailing++; continue; }
      world.arrived++;
      world.units.delete(u.id);
      world.events.push({ kind: 'arrived', unit: u.id });
    }
    if (world.arrived + sailing < goal.need) world.finish(1);
    else if (!sailing) world.finish(0);
  }
}

/** Sector time needed to win, for the progress bars. */
export const holdSeconds = (world: World): number => (world.setup.goal.kind === 'sector' ? world.setup.goal.seconds : RULES.sectorHoldToWin);
