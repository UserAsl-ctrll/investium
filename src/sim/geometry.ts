export const TAU = Math.PI * 2;
export const dist = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** Shortest signed angle that turns `from` into `to`. */
export function angleDelta(from: number, to: number): number {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const turnToward = (from: number, to: number, max: number): number =>
  from + clamp(angleDelta(from, to), -max, max);
export const inside = (list: { x: number; z: number; r: number }[], x: number, z: number): boolean =>
  list.some((c) => dist(c.x, c.z, x, z) < c.r);
