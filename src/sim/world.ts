import unitsJson from '../../config/units.json';
import rules from '../../config/rules.json';
import map from '../../config/map.json';
import type {
  CapturePoint, DifficultyName, Order, Projectile, SimEvent, Team, TeamState, Unit, UnitSpec, UnitType,
} from './types';
import { moveUnits } from './movement';
import { stepCombat } from './combat';
import { stepEconomy } from './economy';
import { updateVision } from './vision';
import { Commander } from './ai';

export const SPECS = unitsJson as unknown as Record<UnitType, UnitSpec>;
export const RULES = rules;
export const MAP = map;
export const BUILDABLE: UnitType[] = ['patrol', 'destroyer', 'railgun', 'carrier', 'tender'];

/** Deterministic game state. Knows nothing about rendering, DOM or audio. */
export class World {
  time = 0;
  tickCount = 0;
  units = new Map<number, Unit>();
  projectiles: Projectile[] = [];
  points: CapturePoint[];
  sector: CapturePoint;
  teams: [TeamState, TeamState];
  events: SimEvent[] = [];
  winner: Team | -1 = -1;
  commanders: Commander[] = [];
  private nextId = 1;
  private seed: number;

  constructor(difficulty: DifficultyName, seed = 7, aiTeams: Team[] = [1]) {
    this.seed = seed;
    this.points = map.points.map((p) => ({ ...p, owner: -1, control: 0, contested: false }));
    this.sector = { ...map.sector, owner: -1, control: 0, contested: false };
    this.teams = [this.newTeam(0, 1), this.newTeam(1, rules.difficulty[difficulty].income)];
    map.fleets.forEach((fleet, i) => {
      const team = i as Team;
      const heading = team === 0 ? Math.PI - 0.32 : -0.32;
      this.spawn('base', team, fleet.base[0], fleet.base[1], team === 0 ? 0 : Math.PI);
      for (const [type, x, z] of fleet.units as [UnitType, number, number][]) this.spawn(type, team, x, z, heading);
    });
    this.commanders = aiTeams.map((t) => new Commander(t));
    updateVision(this);
  }

  private newTeam(team: Team, incomeFactor: number): TeamState {
    const [bx, bz] = map.fleets[team].base;
    const nextNumber = {} as Record<UnitType, number>;
    for (const t in SPECS) nextNumber[t as UnitType] = SPECS[t as UnitType].firstNumber;
    return {
      credits: rules.startCredits, income: 0, incomeFactor, queue: [], sectorTime: 0,
      rallyX: bx - Math.sign(bx) * 190, rallyZ: bz * 0.5, nextNumber, built: 0, lost: 0,
    };
  }

  /** Seeded random (mulberry32) so a battle can be replayed and tested. */
  random(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  newId(): number { return this.nextId++; }

  spawn(type: UnitType, team: Team, x: number, z: number, h: number): Unit {
    const spec = SPECS[type];
    const state = this.teams[team];
    const unit: Unit = {
      id: this.newId(), team, type, spec, number: state.nextNumber[type]++ % 100,
      x, z, h, px: x, pz: z, ph: h, speed: 0, hp: spec.hp, order: { kind: 'idle' }, queue: [],
      cooldown: spec.weapons.map((w) => w.reload * 0.3), pdCooldown: 0, target: 0, aim: h,
      seen: false, revealed: 0, drones: type === 'carrier' ? spec.weapons[0].salvo : 0, droneTimers: [],
    };
    this.units.set(unit.id, unit);
    return unit;
  }

  base(team: Team): Unit | undefined {
    for (const u of this.units.values()) if (u.team === team && u.type === 'base') return u;
    return undefined;
  }

  fleetUsed(team: Team): number {
    let sum = 0;
    for (const u of this.units.values()) if (u.team === team) sum += u.spec.fleet;
    for (const q of this.teams[team].queue) sum += SPECS[q.type].fleet;
    return sum;
  }

  give(unit: Unit, order: Order, append = false): void {
    if (unit.type === 'base') return;
    if (append && unit.order.kind !== 'idle' && unit.order.kind !== 'hold') { unit.queue.push(order); return; }
    unit.queue.length = 0;
    unit.order = order;
  }

  build(team: Team, type: UnitType): 'ok' | 'credits' | 'cap' {
    const state = this.teams[team];
    const spec = SPECS[type];
    if (state.credits < spec.cost) return 'credits';
    if (this.fleetUsed(team) + spec.fleet > rules.fleetCap) return 'cap';
    state.credits -= spec.cost;
    state.queue.push({ type, left: spec.buildTime, total: spec.buildTime });
    return 'ok';
  }

  cancelBuild(team: Team, index: number): void {
    const [item] = this.teams[team].queue.splice(index, 1);
    if (item) this.teams[team].credits += SPECS[item.type].cost;
  }

  damage(unit: Unit, amount: number): void {
    if (unit.hp <= 0) return;
    unit.hp -= amount;
    this.events.push({ kind: 'underAttack', unit: unit.id });
    if (unit.hp > 0) return;
    this.units.delete(unit.id);
    this.teams[unit.team].lost++;
    this.events.push({ kind: 'death', unit });
    if (unit.type === 'base') this.finish((1 - unit.team) as Team);
  }

  finish(winner: Team): void {
    if (this.winner !== -1) return;
    this.winner = winner;
    this.events.push({ kind: 'over', winner });
  }

  step(): void {
    const dt = rules.tick;
    this.time += dt;
    this.tickCount++;
    if (this.winner === -1) for (const c of this.commanders) c.step(this, dt);
    moveUnits(this, dt);
    if (this.tickCount % 6 === 0) updateVision(this);
    stepCombat(this, dt);
    if (this.winner === -1) stepEconomy(this, dt);
  }

  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}
