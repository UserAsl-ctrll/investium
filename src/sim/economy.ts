import type { CapturePoint, SupportKind, Team } from './types';
import { RULES, type World } from './world';
import { clamp, dist } from './geometry';

function capture(world: World, p: CapturePoint, dt: number): void {
  const present = [false, false];
  for (const u of world.units.values())
    if (u.type !== 'base' && dist(u.x, u.z, p.x, p.z) < p.r) present[u.team] = true;
  p.contested = present[0] && present[1];
  if (p.contested || present[0] === present[1]) return;
  const team: Team = present[0] ? 0 : 1;
  const sign = team === 0 ? 1 : -1;
  p.control = clamp(p.control + (sign * dt) / RULES.captureTime, -1, 1);
  if (p.owner !== -1 && p.owner !== team && p.control * sign >= 0) p.owner = -1;
  if (p.control === sign && p.owner !== team) {
    p.owner = team;
    world.events.push({ kind: 'captured', name: p.name, team });
  }
}

export function stepEconomy(world: World, dt: number): void {
  for (const p of world.points) capture(world, p, dt);
  if (world.setup.goal.kind === 'sector') capture(world, world.sector, dt);
  world.scans = world.scans.filter((s) => (s.left -= dt) > 0);

  for (const team of [0, 1] as Team[]) {
    const state = world.teams[team];
    const held = world.points.filter((p) => p.owner === team).length;
    state.income = (RULES.baseIncome + held * RULES.pointIncome) * state.incomeFactor;
    state.credits += state.income * dt;

    for (const k in state.support) state.support[k as SupportKind] = Math.max(0, state.support[k as SupportKind] - dt);

    const item = state.queue[0];
    const base = world.base(team);
    if (!item || !base) continue;
    item.left -= dt;
    if (item.left > 0) continue;
    state.queue.shift();
    const out = Math.atan2(state.rallyZ - base.z, state.rallyX - base.x);
    const unit = world.spawn(item.type, team, base.x + Math.cos(out) * 118, base.z + Math.sin(out) * 118, out);
    world.give(unit, { kind: 'move', x: state.rallyX + (world.random() - 0.5) * 90, z: state.rallyZ + (world.random() - 0.5) * 90 });
    state.built++;
    world.events.push({ kind: 'built', unit: unit.id, team });
  }
}
