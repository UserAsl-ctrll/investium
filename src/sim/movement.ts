import type { Unit } from './types';
import { direct } from './combat';
import { MAP, RULES, shoreGap, type World } from './world';
import { angleDelta, clamp, dist, inside, turnToward } from './geometry';
import { blocked, course, offshore } from './terrain';

/** Where the unit wants to go this tick, or null to stop. */
function destination(world: World, u: Unit): { x: number; z: number; pace: number } | null {
  const o = u.order;
  if (o.kind === 'idle' || o.kind === 'hold') return null;
  const reach = u.spec.weapons[0]?.range ?? 0, { islands } = world.setup.theatre;
  const clear = (t: Unit) => !direct(u.spec.weapons[0]) || !blocked(islands, u.x, u.z, t.x, t.z);

  if (o.kind === 'attack') {
    const t = world.units.get(o.target);
    if (!t || !t.seen) { u.order = u.queue.shift() ?? { kind: 'idle' }; return null; }
    if (dist(u.x, u.z, t.x, t.z) < reach * 0.85 && clear(t)) return null;
    return { x: t.x, z: t.z, pace: u.spec.speed };
  }
  // On attack-move and patrol, stop to fight whatever the main weapon can reach.
  if (o.kind !== 'move' && u.target) {
    const t = world.units.get(u.target);
    if (t && dist(u.x, u.z, t.x, t.z) < reach * 0.9 && clear(t)) return null;
  }
  if (dist(u.x, u.z, o.x, o.z) < 14 + u.spec.length * 0.12) {
    if (o.kind === 'patrol') u.order = { ...o, x: o.bx, z: o.bz, bx: o.x, bz: o.z };
    else u.order = u.queue.shift() ?? { kind: 'idle' };
    return null;
  }
  return { x: o.x, z: o.z, pace: Math.min(o.pace ?? u.spec.speed, u.spec.speed) };
}

export function moveUnits(world: World, dt: number): void {
  const units = [...world.units.values()], { islands } = world.setup.theatre;
  for (const u of units) {
    u.px = u.x; u.pz = u.z; u.ph = u.h;
    if (u.type === 'base') continue;

    const goal = destination(world, u);
    let wantSpeed = 0;
    let wantHeading = u.h;
    if (goal) {
      const d = dist(u.x, u.z, goal.x, goal.z);
      let [dx, dz] = course(islands, u.x, u.z, goal.x, goal.z, shoreGap(u));
      // Steer around neighbours before hulls get close.
      for (const v of units) {
        if (v === u) continue;
        const gap = (u.spec.length + v.spec.length) * 0.5 + 16;
        const ox = u.x - v.x, oz = u.z - v.z;
        const od = Math.hypot(ox, oz);
        if (od > gap || od < 0.01) continue;
        const push = (1 - od / gap) * (v.type === 'base' ? 3 : 1.3);
        const side = Math.sign(dx * oz - dz * ox) || 1;
        dx += (ox / od) * push * 0.6 - dz * side * push * 0.7;
        dz += (oz / od) * push * 0.6 + dx * side * push * 0.7;
      }
      wantHeading = Math.atan2(dz, dx);
      const off = Math.abs(angleDelta(u.h, wantHeading));
      const braking = Math.sqrt(2 * u.spec.accel * Math.max(0, d - 6));
      wantSpeed = Math.min(goal.pace, braking) * clamp(1.25 - off * 0.7, 0.25, 1);
    } else if (u.target && u.spec.weapons[0]?.arc < 180) {
      // Fixed-arc guns bring the bow to bear.
      const t = world.units.get(u.target);
      if (t) {
        const bearing = Math.atan2(t.z - u.z, t.x - u.x);
        if (Math.abs(angleDelta(u.h, bearing)) > (u.spec.weapons[0].arc * Math.PI) / 180 * 0.7) wantHeading = bearing;
      }
    }

    if (u.spec.deepDraft && inside(world.setup.theatre.shoals, u.x, u.z)) wantSpeed *= RULES.shoalSlowdown;
    const rate = wantSpeed > u.speed ? u.spec.accel : u.spec.accel * 1.4;
    u.speed += clamp(wantSpeed - u.speed, -rate * dt, rate * dt);
    // Rudders bite harder with way on.
    const grip = 0.45 + 0.55 * clamp(u.speed / (u.spec.speed * 0.5), 0, 1);
    u.h = turnToward(u.h, wantHeading, u.spec.turn * grip * dt);
    u.x += Math.cos(u.h) * u.speed * dt;
    u.z += Math.sin(u.h) * u.speed * dt;
  }

  // Resolve overlaps so hulls never intersect.
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i], b = units[j];
      const min = a.type === 'base' || b.type === 'base'
        ? 82 + Math.min(a.spec.length, b.spec.length) * 0.4
        : (a.spec.length + b.spec.length) * 0.32;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d >= min) continue;
      const push = Math.min((min - d) * 0.5, 14 * dt);
      const wa = a.type === 'base' ? 0 : b.type === 'base' ? 2 : 1;
      const wb = b.type === 'base' ? 0 : a.type === 'base' ? 2 : 1;
      a.x -= (dx / d) * push * wa; a.z -= (dz / d) * push * wa;
      b.x += (dx / d) * push * wb; b.z += (dz / d) * push * wb;
    }
  }
  for (const u of units) {
    if (u.type !== 'base') Object.assign(u, offshore(islands, u.x, u.z, u.spec.beam));
    const k = Math.hypot(u.x / MAP.radiusX, u.z / MAP.radiusZ);
    if (k > 0.97) { u.x *= 0.97 / k; u.z *= 0.97 / k; }
  }
}
