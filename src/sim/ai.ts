import type { Team, Unit, UnitType } from './types';
import { RULES, SPECS, type World } from './world';
import { dist } from './geometry';
import { orderGroup } from './formation';

const WANTED: [UnitType, number][] = [['patrol', 3], ['destroyer', 4], ['frigate', 1.5], ['railgun', 3], ['submarine', 1], ['carrier', 1], ['tender', 1]];

/** Enemy commander: builds a balanced fleet, scouts for income, attacks in waves and falls back when beaten. */
export class Commander {
  private clock = 0;
  private wave = 0;
  private sinceWave = 0;
  private attacking = false;
  private waveStrength = 0;
  /** Ships on their way home for repairs. */
  private hurt = new Set<number>();

  constructor(private team: Team) {}

  step(world: World, dt: number): void {
    this.clock -= dt;
    this.sinceWave += dt;
    if (this.clock > 0) return;
    this.clock = 1.5;

    const mine = [...world.units.values()].filter((u) => u.team === this.team && u.type !== 'base');
    this.produce(world, mine);
    const scouts = mine.filter((u) => u.type === 'patrol').slice(0, 2);
    this.expand(world, scouts);
    this.repair(world, mine);
    this.strike(world);
    this.command(world, mine.filter((u) => !scouts.includes(u) && !this.hurt.has(u.id)));
  }

  /** Badly damaged ships leave the line and come back once the motherbase has patched them up. */
  private repair(world: World, mine: Unit[]): void {
    const base = world.base(this.team);
    if (!base) return;
    for (const u of mine) {
      const k = u.hp / u.spec.hp;
      if (k > 0.85) this.hurt.delete(u.id);
      else if (k < 0.3 && !this.hurt.has(u.id)) {
        this.hurt.add(u.id);
        const a = u.id * 2.4;
        world.give(u, { kind: 'move', x: base.x + Math.cos(a) * 135, z: base.z + Math.sin(a) * 135 });
      }
    }
  }

  /** Spends spare credits on a missile strike against ships that bunch up. */
  private strike(world: World): void {
    const { cost, radius } = RULES.support.strike, state = world.teams[this.team];
    if (state.support.strike > 0 || state.credits < cost * 2) return;
    const seen = [...world.units.values()].filter((u) => u.team !== this.team && u.seen && u.type !== 'base' && u.speed < 6);
    for (const u of seen) {
      if (seen.filter((v) => dist(u.x, u.z, v.x, v.z) < radius * 1.3).length < 3) continue;
      world.callSupport(this.team, 'strike', u.x, u.z);
      return;
    }
  }

  private produce(world: World, mine: Unit[]): void {
    const state = world.teams[this.team];
    if (state.queue.length) return;
    let pick: UnitType = 'destroyer';
    let lowest = Infinity;
    for (const [type, weight] of WANTED) {
      const ratio = (mine.filter((u) => u.type === type).length + 0.5) / weight;
      if (ratio < lowest) { lowest = ratio; pick = type; }
    }
    if (state.credits >= SPECS[pick].cost) world.build(this.team, pick);
  }

  private expand(world: World, scouts: Unit[]): void {
    const base = world.base(this.team);
    if (!base) return;
    const open = world.points
      .filter((p) => p.owner !== this.team)
      .sort((a, b) => dist(a.x, a.z, base.x, base.z) - dist(b.x, b.z, base.x, base.z));
    scouts.forEach((s, i) => {
      const goal = open[i % Math.max(1, open.length)];
      if (goal && s.order.kind === 'idle' && dist(s.x, s.z, goal.x, goal.z) > goal.r * 0.6)
        world.give(s, { kind: 'attackMove', x: goal.x, z: goal.z });
    });
  }

  private command(world: World, group: Unit[]): void {
    const base = world.base(this.team);
    if (!base || !group.length) return;
    const strength = group.reduce((s, u) => s + u.spec.fleet * (u.hp / u.spec.hp), 0);

    const intruder = [...world.units.values()].find(
      (u) => u.team !== this.team && u.seen && dist(u.x, u.z, base.x, base.z) < 360);
    if (intruder) { this.send(world, group, intruder.x, intruder.z); return; }

    if (this.attacking && strength < this.waveStrength * 0.4) {
      this.attacking = false;
      this.sinceWave = 0;
      orderGroup(world, group, 'move', world.teams[this.team].rallyX, world.teams[this.team].rallyZ, 'box');
      return;
    }
    if (!this.attacking) {
      const enough = strength >= 20 + this.wave * 5;
      if ((enough && this.sinceWave > 25) || this.sinceWave > 100) {
        this.attacking = true;
        this.wave++;
        this.sinceWave = 0;
        this.waveStrength = strength;
      } else return;
    }
    const goal = this.objective(world, strength);
    this.send(world, group, goal.x, goal.z);
  }

  private objective(world: World, strength: number): { x: number; z: number } {
    const enemy = (1 - this.team) as Team, kind = world.setup.goal.kind;
    if (kind === 'rigs' || kind === 'raze') {
      const lost = world.points.filter((p) => p.owner === enemy);
      const near = lost.sort((a, b) => dist(a.x, a.z, 0, 0) - dist(b.x, b.z, 0, 0))[0];
      return near ?? world.base(enemy) ?? world.sector;
    }
    if (world.sector.owner !== this.team) return world.sector;
    const enemyBase = world.base(enemy);
    if (enemyBase && strength > world.fleetUsed(enemy) * 1.3) return enemyBase;
    return world.sector;
  }

  private send(world: World, group: Unit[], x: number, z: number): void {
    const stale = group.filter((u) => {
      const o = u.order;
      if (o.kind === 'attackMove') return dist(o.x, o.z, x, z) > 260;
      return dist(u.x, u.z, x, z) > 200;
    });
    if (stale.length) orderGroup(world, stale, 'attackMove', x, z, 'wedge');
  }
}

/** Enemies with no motherbase: each ship goes for the closest prey within reach, supply ships first. */
export class Raiders {
  private clock = 1;
  constructor(private team: Team, private reach: number) {}

  step(world: World, dt: number): void {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 2;
    const prey = [...world.units.values()].filter((u) => u.team !== this.team);
    for (const u of world.units.values()) {
      if (u.team !== this.team || !u.spec.weapons.length) continue;
      const cost = (t: Unit) => dist(u.x, u.z, t.x, t.z) * (t.type === 'freighter' ? 0.6 : 1);
      const t = prey.filter((p) => dist(u.x, u.z, p.x, p.z) < this.reach).sort((a, b) => cost(a) - cost(b))[0];
      if (!t || (u.order.kind === 'attackMove' && dist(u.order.x, u.order.z, t.x, t.z) < 120)) continue;
      world.give(u, { kind: 'attackMove', x: t.x, z: t.z });
    }
  }
}
