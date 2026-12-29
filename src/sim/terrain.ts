import type { Area, Theatre } from './types';
import { clamp, dist } from './geometry';

const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

function hash(x: number, z: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Value noise, 0..1, with three octaves. */
export function noise(x: number, z: number): number {
  let sum = 0;
  for (let o = 0, amp = 0.57; o < 3; o++, amp *= 0.5, x = x * 2.03 + 17, z = z * 2.03 - 9) {
    const ix = Math.floor(x), iz = Math.floor(z), u = smooth(0, 1, x - ix), v = smooth(0, 1, z - iz);
    sum += amp * mix(mix(hash(ix, iz), hash(ix + 1, iz), u), mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
  }
  return sum;
}

/**
 * Height of the ground in metres, sea level at 0. The one description of the terrain: the renderer bakes it for
 * the water, the coastline and the island meshes, while the rules use the plain circles below.
 */
export function elevation({ shoals, islands }: Pick<Theatre, 'shoals' | 'islands'>, x: number, z: number): number {
  const rough = noise(x / 74, z / 74) - 0.5;
  let y = -62 + (noise(x / 380 + 7, z / 380) - 0.5) * 34;
  for (const s of shoals) {
    const rise = smooth(1.2, 0.2, dist(x, z, s.x, s.z) / s.r + rough * 1.1);
    // Reef heads and sand channels.
    if (rise > 0) y = Math.max(y, mix(y, -9 + (noise(x / 26, z / 26) - 0.5) * 11, rise));
  }
  for (const i of islands) {
    const d = dist(x, z, i.x, i.z) / i.r;
    if (d > 2.6) continue;
    y = Math.max(y, mix(y, -4 + rough * 5, smooth(2.3, 0.95, d + rough * 0.5)));
    const inland = 1 - (d + rough * 0.55 + (noise(x / 21 + 5, z / 21) - 0.5) * 0.34) / 0.95;
    if (inland <= 0) continue;
    // Ridges: folded noise gives crests and gullies instead of a dome.
    const ridge = 1 - Math.abs(noise(x / 44 + 3, z / 44) - 0.5) * 3.4, crag = noise(x / 13, z / 13) - 0.5;
    const hill = smooth(0.14, 0.75, inland) * i.r * (0.24 + 0.3 * ridge) + smooth(0.2, 0.5, inland) * crag * 9;
    y = Math.max(y, -4 + smooth(0, 0.28, inland) * 7.5 + 33 * (1 - Math.exp(-Math.max(0, hill) / 33)));
  }
  return y;
}

/** Closest point to x, z that keeps `margin` metres off every island. */
export function offshore(islands: Area[], x: number, z: number, margin: number): { x: number; z: number } {
  for (const c of islands) {
    const R = c.r + margin, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 0.01;
    if (d < R) { x = c.x + (dx / d) * R; z = c.z + (dz / d) * R; }
  }
  return { x, z };
}

/** True when high ground stands between two points. */
export function blocked(islands: Area[], ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1;
  return islands.some((c) => {
    const t = clamp(((c.x - ax) * dx + (c.z - az) * dz) / l, 0, 1);
    return dist(ax + dx * t, az + dz * t, c.x, c.z) < c.r * 0.72;
  });
}

/** Unit heading from x, z to a goal that rounds the first island in the way along its tangent. */
export function course(islands: Area[], x: number, z: number, gx: number, gz: number, margin: number): [number, number] {
  const d = dist(x, z, gx, gz) || 0.01, ux = (gx - x) / d, uz = (gz - z) / d;
  let first = Infinity, out: [number, number] = [ux, uz];
  for (const c of islands) {
    const R = c.r + margin, ox = c.x - x, oz = c.z - z, od = Math.hypot(ox, oz) || 0.01;
    const along = ox * ux + oz * uz, off = ox * uz - oz * ux;
    if (along <= 0 || along >= first || Math.abs(off) >= R || d < along - Math.sqrt(R * R - off * off)) continue;
    first = along;
    const side = off >= 0 ? 1 : -1, cx = ox / od, cz = oz / od;
    // Inside the margin, slide along the shore while easing outward.
    const a = od > R ? Math.asin(R / od) : Math.PI / 2 + Math.min(0.6, ((R - od) / margin) * 0.9);
    out = [cx * Math.cos(a) - cz * side * Math.sin(a), cz * Math.cos(a) + cx * side * Math.sin(a)];
  }
  return out;
}
