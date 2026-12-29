import type { Projectile, Unit, WeaponSpec } from './types';
import { RULES, World } from './world';
import { angleDelta, dist, inside, turnToward } from './geometry';
import { blocked } from './terrain';

const RAD = Math.PI / 180;

/** Weapons that need a clear line. The rest climb over or steer around high ground. */
export const direct = (w?: WeaponSpec): boolean => w?.kind === 'gun' || w?.kind === 'rail' || w?.kind === 'torpedo';

function pickTarget(world: World, u: Unit, w: WeaponSpec): Unit | undefined {
  const { islands } = world.setup.theatre, clear = (t: Unit) => !direct(w) || !blocked(islands, u.x, u.z, t.x, t.z);
  if (u.order.kind === 'attack') {
    const t = world.units.get(u.order.target);
    if (t?.seen && dist(u.x, u.z, t.x, t.z) < w.range && clear(t)) return t;
  }
  let best: Unit | undefined;
  let bestScore = Infinity;
  for (const t of world.units.values()) {
    if (t.team === u.team || !t.seen) continue;
    const d = dist(u.x, u.z, t.x, t.z);
    if (d > w.range || !clear(t)) continue;
    let score = d;
    if (t.type === 'base') score += 200;
    if (w.kind === 'rail' && t.spec.hp < 500) score += 150;
    if (t.id === u.target) score -= 40;
    if (score < bestScore) { bestScore = score; best = t; }
  }
  return best;
}

const veteran = (u: Unit): number => 1 + World.rank(u) * RULES.vetDamage;

function launch(world: World, u: Unit, t: Unit, w: WeaponSpec, i: number): void {
  const d = dist(u.x, u.z, t.x, t.z);
  const kind = w.kind === 'gun' ? 'shell' : (w.kind as 'missile' | 'drone' | 'torpedo');
  const flight = d / w.speed;
  const spread = kind === 'shell' ? 5 : 0;
  world.projectiles.push({
    id: world.newId(), team: u.team, kind, x: u.x, z: u.z, px: u.x, pz: u.z,
    h: kind === 'shell' ? u.aim : u.h + (world.random() - 0.5) * 0.5,
    sx: u.x, sz: u.z,
    tx: t.x + Math.cos(t.h) * t.speed * flight + (world.random() - 0.5) * spread,
    tz: t.z + Math.sin(t.h) * t.speed * flight + (world.random() - 0.5) * spread,
    target: t.id, owner: u.id, damage: w.damage * veteran(u), splash: 0, speed: w.speed, age: 0, flight,
    hp: kind === 'drone' ? 2 : 1, returning: false,
    delay: i * (kind === 'shell' ? 0.12 : kind === 'missile' ? 0.22 : kind === 'torpedo' ? 0.7 : 0.4),
  });
}

function fireWeapons(world: World, u: Unit, dt: number): void {
  u.revealed = Math.max(0, u.revealed - dt);
  const weapons = u.spec.weapons;
  if (!weapons.length) return;

  const primary = pickTarget(world, u, weapons[0]);
  u.target = primary?.id ?? 0;
  const want = primary ? Math.atan2(primary.z - u.z, primary.x - u.x) : u.h;
  u.aim = turnToward(u.aim, want, 1.4 * dt);

  weapons.forEach((w, i) => {
    u.cooldown[i] = Math.max(0, u.cooldown[i] - dt);
    if (u.cooldown[i] > 0) return;
    const t = i === 0 ? primary : pickTarget(world, u, w);
    if (!t) return;
    const bearing = Math.atan2(t.z - u.z, t.x - u.x);
    if (w.arc < 180 && Math.abs(angleDelta(u.h, bearing)) > w.arc * RAD) return;
    if (i === 0 && (w.kind === 'rail' || w.kind === 'gun') && Math.abs(angleDelta(u.aim, bearing)) > 0.06) return;

    const count = w.kind === 'drone' ? Math.min(u.drones, w.salvo) : w.salvo;
    if (!count) return;
    u.cooldown[i] = w.reload * (0.92 + world.random() * 0.16);
    u.revealed = RULES.revealAfterFiring;
    u.seen = true;
    world.events.push({ kind: 'fire', weapon: w.kind, unit: u.id, x: u.x, z: u.z, aim: bearing, tx: t.x, tz: t.z });
    if (w.kind === 'rail') {
      world.events.push({ kind: 'impact', x: t.x, z: t.z, power: 3, hit: true });
      world.damage(t, w.damage * veteran(u), u.id);
      return;
    }
    if (w.kind === 'drone') u.drones -= count;
    for (let n = 0; n < count; n++) launch(world, u, t, w, n);
  });
}

function pointDefence(world: World, u: Unit, dt: number): void {
  const pd = u.spec.pd;
  if (!pd) return;
  u.pdCooldown = Math.max(0, u.pdCooldown - dt);
  if (u.pdCooldown > 0) return;
  let best: Projectile | undefined;
  let bestD = pd.range;
  for (const p of world.projectiles) {
    if (p.team === u.team || p.kind === 'shell' || p.kind === 'torpedo' || p.delay > 0 || p.hp <= 0) continue;
    const d = dist(u.x, u.z, p.x, p.z);
    if (d < bestD) { best = p; bestD = d; }
  }
  if (!best) return;
  u.pdCooldown = pd.reload;
  world.events.push({ kind: 'intercept', x: best.x, z: best.z, fx: u.x, fz: u.z, alt: altitude(best) });
  if (world.random() < pd.chance) best.hp--;
}

/** Height above water. Purely visual, but shared by every consumer. */
export function altitude(p: Projectile): number {
  if (p.kind === 'torpedo') return -0.8;
  if (p.kind === 'shell') {
    const k = Math.min(1, p.age / p.flight);
    return 7 + Math.sin(k * Math.PI) * dist(p.sx, p.sz, p.tx, p.tz) * 0.1 - k * 4;
  }
  const rise = Math.min(1, p.age / 1.1);
  const cruise = p.kind === 'missile' ? 38 : 34;
  const d = dist(p.x, p.z, p.tx, p.tz);
  const dive = p.kind === 'missile' ? Math.min(1, (d + 12) / 90) : Math.min(1, (d + 45) / 100);
  return 8 + (cruise - 8) * rise * (2 - rise) * dive;
}

function returnDrone(world: World, p: Projectile, alive: boolean): void {
  const home = world.units.get(p.owner);
  if (!home) return;
  if (alive) home.drones++;
  else home.droneTimers.push(RULES.droneRespawn);
}

function stepProjectile(world: World, p: Projectile, dt: number): boolean {
  p.px = p.x; p.pz = p.z;
  if (p.delay > 0) {
    p.delay -= dt;
    const o = world.units.get(p.owner);
    if (o) { p.x = p.px = p.sx = o.x; p.z = p.pz = p.sz = o.z; }
    return true;
  }
  if (p.hp <= 0) {
    world.events.push({ kind: 'impact', x: p.x, z: p.z, power: 0.6, hit: true });
    if (p.kind === 'drone') returnDrone(world, p, false);
    return false;
  }
  p.age += dt;
  const t = world.units.get(p.target);

  if (p.kind === 'shell') {
    const k = Math.min(1, p.age / p.flight);
    p.x = p.sx + (p.tx - p.sx) * k;
    p.z = p.sz + (p.tz - p.sz) * k;
    if (k < 1) return true;
    const hit = !!t && dist(p.x, p.z, t.x, t.z) < t.spec.length * 0.5 + 6;
    world.events.push({ kind: 'impact', x: p.x, z: p.z, power: 0.7, hit });
    if (hit && t) world.damage(t, p.damage, p.owner);
    return false;
  }

  if (p.returning) {
    const home = world.units.get(p.owner);
    if (!home) return false;
    p.tx = home.x; p.tz = home.z;
    if (dist(p.x, p.z, p.tx, p.tz) < 14) { returnDrone(world, p, true); return false; }
  } else if (t) { p.tx = t.x; p.tz = t.z; }

  const d = dist(p.x, p.z, p.tx, p.tz);
  const speed = p.speed * (0.35 + 0.65 * Math.min(1, p.age / 1.2));
  p.h = turnToward(p.h, Math.atan2(p.tz - p.z, p.tx - p.x), (d < 50 ? 5 : p.kind === 'torpedo' ? 1.1 : 2.4) * dt);
  p.x += Math.cos(p.h) * speed * dt;
  p.z += Math.sin(p.h) * speed * dt;
  if (!p.returning && d < speed * dt + 8) {
    if (p.splash) for (const v of [...world.units.values()]) { if (v.team !== p.team && dist(p.x, p.z, v.x, v.z) < p.splash + v.spec.length * 0.3) world.damage(v, p.damage); }
    if (t) world.damage(t, p.damage, p.owner);
    world.events.push({ kind: 'impact', x: p.x, z: p.z, power: p.kind === 'missile' ? 1.3 : p.kind === 'torpedo' ? 2 : 1, hit: !!t });
    if (p.kind !== 'drone') return false;
    p.returning = true;
  }
  if (p.kind === 'torpedo' && inside(world.setup.theatre.islands, p.x, p.z)) return false;
  return p.kind === 'drone' || p.age < 14;
}

function support(world: World, u: Unit, dt: number): void {
  if (u.droneTimers.length) {
    u.droneTimers = u.droneTimers.map((t) => t - dt).filter((t) => { if (t <= 0) u.drones++; return t > 0; });
  }
  const r = u.spec.repair;
  if (!r) return;
  for (const v of world.units.values()) {
    if (v.team === u.team && v !== u && v.type !== 'base' && v.hp < v.spec.hp && dist(u.x, u.z, v.x, v.z) < r.range)
      v.hp = Math.min(v.spec.hp, v.hp + r.rate * dt);
  }
}

export function stepCombat(world: World, dt: number): void {
  for (const u of [...world.units.values()]) {
    if (!world.units.has(u.id)) continue;
    fireWeapons(world, u, dt);
    pointDefence(world, u, dt);
    support(world, u, dt);
  }
  world.projectiles = world.projectiles.filter((p) => stepProjectile(world, p, dt));
}
