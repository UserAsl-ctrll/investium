import unitsJson from '../../config/units.json';
import rules from '../../config/rules.json';
import map from '../../config/map.json';
import type {
  CapturePoint, DifficultyName, Order, Projectile, Setup, SimEvent, SupportKind, Team, TeamState, Unit, UnitSpec, UnitType,
} from './types';
import { moveUnits } from './movement';
import { stepCombat } from './combat';
import { stepEconomy } from './economy';
import { stepGoal } from './goals';
import { TRACKS, upgraded } from './upgrades';
import { updateVision } from './vision';
import { offshore } from './terrain';
import { Commander, Raiders } from './ai';

export const SPECS = unitsJson as unknown as Record<UnitType, UnitSpec>;
export const RULES = rules;
/** Half size of the elliptical sea, the same in every battle. */
export const MAP = { radiusX: map.radiusX, radiusZ: map.radiusZ };
export const SKIRMISH: Setup = {
  theatre: map.theatre as unknown as Setup['theatre'], goal: { kind: 'sector', seconds: rules.sectorHoldToWin },
  waves: [], hunt: 400, credits: rules.startCredits, enemyIncome: 1, upgrades: {},
};
export const BUILDABLE: UnitType[] = ['patrol', 'frigate', 'destroyer', 'submarine', 'railgun', 'carrier', 'tender'];

/** Room a ship leaves between its course and the shore. */
export const shoreGap = (u: Unit): number => u.spec.length * 0.4 + 10;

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
  commanders: (Commander | Raiders)[] = [];
  /** Areas lit by a radar sweep. */
  scans: { team: Team; x: number; z: number; r: number; left: number }[] = [];
  /** Supply ships that reached their destination. */
  arrived = 0;
  nextWave = 0;
  readonly specs: [Record<UnitType, UnitSpec>, Record<UnitType, UnitSpec>];
  private nextId = 1;
  private seed: number;

  constructor(difficulty: DifficultyName, seed = 7, aiTeams: Team[] = [1], readonly setup: Setup = SKIRMISH) {
    this.seed = seed;
    const map = setup.theatre;
    this.specs = [upgraded(SPECS, setup.upgrades), SPECS];
    this.points = map.points.map((p) => ({ ...p, owner: -1, control: 0, contested: false }));
    this.sector = { ...map.sector, owner: -1, control: 0, contested: false };
    this.teams = [this.newTeam(0, 1 + (setup.upgrades.logistics ?? 0) * TRACKS.logistics.step), this.newTeam(1, rules.difficulty[difficulty].income * setup.enemyIncome)];
    map.fleets.forEach((fleet, i) => {
      const team = i as Team;
      const heading = team === 0 ? Math.PI - 0.32 : -0.32;
      if (fleet.base) this.spawn('base', team, fleet.base[0], fleet.base[1], team === 0 ? 0 : Math.PI);
      for (const [type, x, z] of fleet.units) this.spawn(type, team, x, z, heading);
    });
    this.commanders = aiTeams.map((t) => (map.fleets[t].base ? new Commander(t) : new Raiders(t, t === 1 ? setup.hunt : Infinity)));
    const goal = setup.goal;
    if (goal.kind === 'escort') for (const u of this.units.values()) if (u.type === 'freighter') u.order = { kind: 'move', x: goal.x, z: goal.z + (u.z - goal.z) * 0.6 };
    updateVision(this);
  }

  private newTeam(team: Team, incomeFactor: number): TeamState {
    const [bx, bz] = this.setup.theatre.fleets[team].base ?? [team ? -700 : 700, 0];
    const nextNumber = {} as Record<UnitType, number>;
    for (const t in SPECS) nextNumber[t as UnitType] = SPECS[t as UnitType].firstNumber;
    return {
      credits: team === 0 ? this.setup.credits : rules.startCredits * this.setup.enemyIncome, income: 0, incomeFactor, queue: [], sectorTime: 0,
      rallyX: bx - Math.sign(bx) * 190, rallyZ: bz * 0.5, nextNumber, built: 0, lost: 0, support: { strike: 0, sweep: 0, repair: 0 },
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
    const spec = this.specs[team][type];
    const state = this.teams[team];
    const unit: Unit = {
      id: this.newId(), team, type, spec, number: state.nextNumber[type]++ % 100,
      x, z, h, px: x, pz: z, ph: h, speed: 0, hp: spec.hp, order: { kind: 'idle' }, queue: [],
      cooldown: spec.weapons.map((w) => w.reload * 0.3), pdCooldown: 0, target: 0, aim: h,
      seen: false, revealed: 0, drones: type === 'carrier' ? spec.weapons[0].salvo : 0, droneTimers: [], kills: 0,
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
    if ('x' in order) order = { ...order, ...offshore(this.setup.theatre.islands, order.x, order.z, shoreGap(unit) + 4) };
    if (append && unit.order.kind !== 'idle' && unit.order.kind !== 'hold') { unit.queue.push(order); return; }
    unit.queue.length = 0;
    unit.order = order;
  }

  build(team: Team, type: UnitType): 'ok' | 'credits' | 'cap' {
    if (!this.base(team)) return 'cap';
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

  /** Calls in support at a point: a missile strike, a radar sweep or an emergency repair. */
  callSupport(team: Team, type: SupportKind, x: number, z: number): 'ok' | 'credits' | 'wait' {
    const state = this.teams[team], { strike, sweep, repair } = rules.support, cost = rules.support[type].cost;
    if (state.support[type] > 0) return 'wait';
    if (state.credits < cost) return 'credits';
    state.credits -= cost;
    state.support[type] = rules.support[type].cooldown;
    if (type === 'sweep') this.scans.push({ team, x, z, r: sweep.radius, left: sweep.duration });
    if (type === 'repair') for (const u of this.units.values())
      if (u.team === team && u.type !== 'base' && Math.hypot(u.x - x, u.z - z) < repair.radius) u.hp = Math.min(u.spec.hp, u.hp + u.spec.hp * repair.heal);
    if (type === 'strike') for (let i = 0; i < strike.salvo; i++) {
      const side = team === 0 ? 1 : -1, a = this.random() * 6.283, r = Math.sqrt(this.random()) * strike.radius * 0.7;
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, sx = tx + side * 460, sz = tz + (this.random() - 0.5) * 240;
      this.projectiles.push({
        id: this.newId(), team, kind: 'missile', x: sx, z: sz, px: sx, pz: sz, sx, sz, tx, tz, h: Math.atan2(tz - sz, tx - sx),
        target: 0, owner: 0, damage: strike.damage, speed: 150, age: 0, flight: 3, hp: 1, returning: false, delay: 0.6 + i * 0.25, splash: 30,
      });
    }
    this.events.push({ kind: 'support', type, team, x, z });
    return 'ok';
  }

  /** Veteran grade, 0 to 3, earned by sinking ships. */
  static rank(u: Unit): number { return rules.vetKills.filter((k) => u.kills >= k).length; }

  damage(unit: Unit, amount: number, by = 0): void {
    if (unit.hp <= 0) return;
    unit.hp -= amount;
    this.events.push({ kind: 'underAttack', unit: unit.id });
    if (unit.hp > 0) return;
    this.units.delete(unit.id);
    this.teams[unit.team].lost++;
    this.events.push({ kind: 'death', unit });
    const killer = this.units.get(by);
    if (killer) {
      const before = World.rank(killer);
      killer.kills++;
      if (World.rank(killer) > before) {
        killer.hp = Math.min(killer.spec.hp, killer.hp + killer.spec.hp * 0.25);
        this.events.push({ kind: 'promoted', unit: killer.id });
      }
    }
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
    if (this.winner === -1) { stepEconomy(this, dt); stepGoal(this, dt); }
  }

  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}
