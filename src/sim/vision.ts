import { RULES, type World } from './world';
import { dist, inside } from './geometry';

export const POINT_SENSOR = 220;

/** Marks each unit as seen or not by the opposing team. */
export function updateVision(world: World): void {
  const units = [...world.units.values()];
  for (const t of units) {
    if (t.revealed > 0) { t.seen = true; continue; }
    if (world.scans.some((s) => s.team !== t.team && dist(s.x, s.z, t.x, t.z) < s.r)) { t.seen = true; continue; }
    const signature = inside(world.setup.theatre.fog, t.x, t.z) ? RULES.fogSignature : 1;
    t.seen = units.some((s) => s.team !== t.team && dist(s.x, s.z, t.x, t.z) < s.spec.sensor * signature)
      || world.points.some((p) => p.owner !== -1 && p.owner !== t.team && dist(p.x, p.z, t.x, t.z) < POINT_SENSOR * signature);
  }
}
