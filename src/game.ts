import type { DifficultyName, FormationName, Setup, SupportKind, Team, Unit, UnitType } from './sim/types';
import { World } from './sim/world';
import { orderGroup } from './sim/formation';
import { dist } from './sim/geometry';
import type { Mission } from './campaign';

export const PLAYER: Team = 0;
export type Pending = 'move' | 'attack' | 'patrol' | SupportKind | null;
export const SUPPORT: SupportKind[] = ['strike', 'sweep', 'repair'];
const isSupport = (p: Pending): p is SupportKind => SUPPORT.includes(p as SupportKind);

/** One battle from the player's side: selection, squads and the orders that come out of them. */
export class Game {
  world: World;
  selection = new Set<number>();
  squads: number[][] = Array.from({ length: 9 }, () => []);
  formation: FormationName = 'wedge';
  pending: Pending = null;
  /** Ground pings shown when an order is given. */
  pings: { x: number; z: number; age: number; hostile: boolean }[] = [];
  onOrder: (hostile: boolean) => void = () => {};
  onRefused: (why: string) => void = () => {};
  /** Orders given so far. */
  orders = 0;

  constructor(readonly difficulty: DifficultyName, seed = Date.now() & 0xffff, setup?: Setup, readonly mission?: Mission) {
    this.world = new World(difficulty, seed, [1], setup);
    const own = this.own().filter((u) => u.type !== 'base');
    const armed = (u: Unit) => u.spec.weapons.length > 0;
    const near = own.filter((u) => armed(u) && u.z > -200);
    this.squads[0] = near.map((u) => u.id);
    this.squads[1] = own.filter((u) => armed(u) && u.z <= -200).map((u) => u.id);
    this.squads[2] = own.filter((u) => !armed(u)).map((u) => u.id);
  }

  own(): Unit[] { return [...this.world.units.values()].filter((u) => u.team === PLAYER); }
  selected(): Unit[] {
    const out: Unit[] = [];
    for (const id of this.selection) { const u = this.world.units.get(id); if (u) out.push(u); else this.selection.delete(id); }
    return out;
  }
  visible = (u: Unit): boolean => u.team === PLAYER || u.seen || this.world.winner !== -1;

  select(units: Unit[], add = false): void {
    if (!add) this.selection.clear();
    for (const u of units) if (u.team === PLAYER) this.selection.add(u.id);
    this.pending = null;
  }

  selectBase(): void { const b = this.world.base(PLAYER); if (b) this.select([b]); }
  selectFleet(): void { this.select(this.own().filter((u) => u.spec.weapons.length && u.type !== 'base')); }

  recall(i: number): Unit[] {
    this.squads[i] = this.squads[i].filter((id) => this.world.units.has(id));
    const units = this.squads[i].map((id) => this.world.units.get(id)!);
    if (units.length) this.select(units);
    return units;
  }
  assign(i: number): void { this.squads[i] = this.selected().filter((u) => u.type !== 'base').map((u) => u.id); }

  private ping(x: number, z: number, hostile: boolean): void {
    this.orders++;
    this.pings.push({ x, z, age: 0, hostile });
    this.onOrder(hostile);
  }

  /** Context order: attack what is under the cursor, or sail there. */
  orderAt(x: number, z: number, target: Unit | null, append = false, force: Pending = null): void {
    if (isSupport(force)) {
      this.pending = null;
      const r = this.world.callSupport(PLAYER, force, x, z);
      if (r === 'ok') this.ping(x, z, force === 'strike');
      else this.onRefused(r === 'credits' ? 'Not enough credits' : 'Not ready yet');
      return;
    }
    const units = this.selected();
    const ships = units.filter((u) => u.type !== 'base');
    this.pending = null;
    if (!ships.length) {
      if (units.length) { this.world.teams[PLAYER].rallyX = x; this.world.teams[PLAYER].rallyZ = z; this.ping(x, z, false); }
      return;
    }
    if (target && target.team !== PLAYER && force !== 'move' && force !== 'patrol') {
      for (const u of ships) {
        if (u.spec.weapons.length) this.world.give(u, { kind: 'attack', target: target.id }, append);
        else this.world.give(u, { kind: 'move', x: (u.x + target.x) / 2, z: (u.z + target.z) / 2 }, append);
      }
      this.ping(target.x, target.z, true);
      return;
    }
    const kind = force === 'attack' ? 'attackMove' : force === 'patrol' ? 'patrol' : 'move';
    orderGroup(this.world, ships, kind, x, z, this.formation, append);
    this.ping(x, z, kind === 'attackMove');
  }

  halt(kind: 'idle' | 'hold'): void { for (const u of this.selected()) this.world.give(u, { kind }); }

  /** Changing formation re-forms the selection where it is heading. */
  setFormation(f: FormationName): void {
    this.formation = f;
    const ships = this.selected().filter((u) => u.type !== 'base');
    if (ships.length < 2) return;
    const goals = ships.map((u) => ('x' in u.order ? u.order : u));
    const x = goals.reduce((s, g) => s + g.x, 0) / goals.length, z = goals.reduce((s, g) => s + g.z, 0) / goals.length;
    const attacking = ships.some((u) => u.order.kind === 'attackMove');
    orderGroup(this.world, ships, attacking ? 'attackMove' : 'move', x, z, f);
  }

  build(type: UnitType): string {
    const r = this.world.build(PLAYER, type);
    return r === 'credits' ? 'Not enough credits' : r === 'cap' ? 'Fleet limit reached' : '';
  }

  /** The next useful capture, shown as the secondary objective. */
  nextPoint(): { name: string; x: number; z: number } | null {
    const own = this.own().filter((u) => u.type !== 'base');
    if (!own.length) return null;
    const cx = own.reduce((s, u) => s + u.x, 0) / own.length, cz = own.reduce((s, u) => s + u.z, 0) / own.length;
    return this.world.points.filter((p) => p.owner !== PLAYER).sort((a, b) => dist(a.x, a.z, cx, cz) - dist(b.x, b.z, cx, cz))[0] ?? null;
  }
}
