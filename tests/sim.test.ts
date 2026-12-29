import { describe, expect, it } from 'vitest';
import { RULES, SPECS, World } from '../src/sim/world';
import { orderGroup, slots } from '../src/sim/formation';
import type { Team } from '../src/sim/types';

const run = (w: World, seconds: number) => { for (let i = 0; i < seconds / RULES.tick && w.winner === -1; i++) w.step(); };
const only = (w: World, keep: (t: string, team: Team) => boolean) => {
  for (const u of [...w.units.values()]) if (!keep(u.type, u.team)) w.units.delete(u.id);
};

describe('simulation', () => {
  it('is deterministic for a given seed', () => {
    const snap = (seed: number) => {
      const w = new World('officer', seed, [0, 1]);
      run(w, 90);
      return JSON.stringify([...w.units.values()].map((u) => [u.id, u.x, u.z, u.hp]));
    };
    expect(snap(3)).toBe(snap(3));
    expect(snap(3)).not.toBe(snap(4));
  });

  it('moves a group in formation without leaving hulls overlapped', () => {
    const w = new World('officer', 1, []);
    only(w, (_, team) => team === 0);
    const fleet = [...w.units.values()].filter((u) => u.type !== 'base');
    orderGroup(w, fleet, 'move', 100, 100, 'diamond');
    run(w, 90);
    for (const a of fleet) {
      expect(a.order.kind).toBe('idle');
      for (const b of fleet) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(18);
    }
  });

  it('gives every ship a distinct slot in each formation', () => {
    for (const f of ['wedge', 'box', 'diamond', 'echelon'] as const)
      expect(new Set(slots(f, 17).map((s) => s.map((v) => v.toFixed(3)).join())).size).toBe(17);
  });

  it('captures a resource point and raises income', () => {
    const w = new World('officer', 1, []);
    const p = w.points[0];
    w.spawn('patrol', 0, p.x, p.z, 0);
    run(w, RULES.captureTime + 1);
    expect(p.owner).toBe(0);
    expect(w.teams[0].income).toBe(RULES.baseIncome + RULES.pointIncome);
  });

  it('wins by holding the sector', () => {
    const w = new World('officer', 1, []);
    w.spawn('patrol', 0, 0, 0, 0);
    run(w, RULES.sectorHoldToWin + RULES.captureTime + 2);
    expect(w.winner).toBe(0);
  });

  it('charges for ships, refunds cancellations and enforces the fleet cap', () => {
    const w = new World('officer', 1, []);
    expect(w.build(0, 'carrier')).toBe('credits');
    expect(w.build(0, 'patrol')).toBe('ok');
    w.cancelBuild(0, 0);
    expect(w.teams[0].credits).toBe(RULES.startCredits);
    w.teams[0].credits = 1e6;
    while (w.build(0, 'destroyer') === 'ok') { /* fill the fleet */ }
    expect(w.fleetUsed(0)).toBeLessThanOrEqual(RULES.fleetCap);
    expect(w.build(0, 'destroyer')).toBe('cap');
  });

  it('point defence blunts a missile salvo', () => {
    const damageTaken = (screens: number) => {
      const w = new World('officer', 5, []);
      only(w, () => false);
      w.spawn('destroyer', 0, 0, 0, 0);
      const t = w.spawn('railgun', 1, 230, 0, 0);
      for (let i = 0; i < screens; i++) w.spawn('patrol', 1, 260, 20 + i * 25, 0);
      t.cooldown[0] = 999;
      run(w, 8);
      return SPECS.railgun.hp - t.hp;
    };
    expect(damageTaken(3)).toBeLessThan(damageTaken(0));
  });

  it('finishes AI against AI battles in a playable time', () => {
    const wins = [0, 0];
    for (let seed = 1; seed <= 6; seed++) {
      const w = new World('officer', seed, [0, 1]);
      run(w, 45 * 60);
      expect(w.winner).not.toBe(-1);
      wins[w.winner]++;
      console.log(`seed ${seed}: team ${w.winner} wins at ${(w.time / 60).toFixed(1)} min, losses ${w.teams.map((t) => t.lost)}`);
    }
  }, 120_000);
});
