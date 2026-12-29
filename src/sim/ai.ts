import type { Team, Unit, UnitType } from './types';
import { SPECS, type World } from './world';
import { dist } from './geometry';
import { orderGroup } from './formation';

const WANTED: [UnitType, number][] = [['patrol', 3], ['destroyer', 4], ['railgun', 3], ['carrier', 1], ['tender', 1]];

/** Enemy commander: builds a balanced fleet, scouts for income, attacks in waves and falls back when beaten. */
export class Commander {
  private clock = 0;
  private wave = 0;
  private sinceWave = 0;
  private attacking = false;
  private waveStrength = 0;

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
    this.command(world, mine.filter((u) => !scouts.includes(u)));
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
    if (world.sector.owner !== this.team) return world.sector;
    const enemy = (1 - this.team) as Team;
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
