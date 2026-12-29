import type { FormationName, Order, Unit, UnitType } from './types';
import type { World } from './world';

/** Slots as [forward, side] in units of ship spacing; slot 0 is the lead. */
export function slots(shape: FormationName, n: number): [number, number][] {
  const out: [number, number][] = [];
  if (shape === 'wedge') {
    for (let i = 0; i < n; i++) {
      const rank = Math.ceil(i / 2);
      out.push([-rank, i % 2 ? rank : -rank]);
    }
  } else if (shape === 'box') {
    const cols = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) out.push([-Math.floor(i / cols) * 1.4, (i % cols) - (cols - 1) / 2]);
  } else if (shape === 'echelon') {
    for (let i = 0; i < n; i++) out.push([-i * 0.8, i * 0.8 - (n - 1) * 0.4]);
  } else {
    // Diamond: concentric rings around a protected centre.
    out.push([0, 0]);
    for (let ring = 1; out.length < n; ring++) {
      const count = Math.min(ring * 4, n - out.length);
      for (let i = 0; i < count; i++) {
        const t = (i / count) * 4;
        const k = t % 1;
        const [f, s] = t < 1 ? [1 - k, k] : t < 2 ? [-k, 1 - k] : t < 3 ? [k - 1, -k] : [k, k - 1];
        out.push([f * ring * 1.3, s * ring * 1.3]);
      }
    }
  }
  return out;
}

const VAN: Record<UnitType, number> = { patrol: 0, frigate: 1, destroyer: 1, submarine: 1, railgun: 2, carrier: 3, tender: 4, freighter: 4, base: 5 };

/** Sends a group to a point in formation, all at the pace of the slowest ship. */
export function orderGroup(
  world: World, units: Unit[], kind: 'move' | 'attackMove' | 'patrol',
  x: number, z: number, shape: FormationName, append = false,
): void {
  const ships = units.filter((u) => u.type !== 'base');
  if (!ships.length) return;
  const cx = ships.reduce((s, u) => s + u.x, 0) / ships.length;
  const cz = ships.reduce((s, u) => s + u.z, 0) / ships.length;
  const h = Math.atan2(z - cz, x - cx);
  // The diamond keeps the most valuable ship in the centre; the others lead with the van.
  const dir = shape === 'diamond' ? -1 : 1;
  ships.sort((a, b) => (VAN[a.type] - VAN[b.type]) * dir || a.id - b.id);
  const spacing = ships.length > 1 ? Math.max(48, ...ships.map((u) => u.spec.length * 0.62 + 22)) : 0;
  const layout = slots(shape, ships.length);
  const pace = Math.min(...ships.map((u) => u.spec.speed));
  ships.forEach((u, i) => {
    const [f, s] = layout[i];
    const tx = x + (Math.cos(h) * f - Math.sin(h) * s) * spacing;
    const tz = z + (Math.sin(h) * f + Math.cos(h) * s) * spacing;
    const order: Order = kind === 'patrol'
      ? { kind, x: tx, z: tz, bx: u.x, bz: u.z, pace }
      : { kind, x: tx, z: tz, pace };
    world.give(u, order, append);
  });
}
