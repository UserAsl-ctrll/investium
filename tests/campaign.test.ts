import { describe, expect, it } from 'vitest';
import es from '../config/es.json';
import { MISSIONS, missionSetup, starsFor } from '../src/campaign';
import { RULES, SPECS, World } from '../src/sim/world';
import { blocked, elevation, offshore } from '../src/sim/terrain';
import { TRACKS } from '../src/sim/upgrades';
import { MAX_AREAS } from '../src/render/glsl/shared';

const empty = (goal: (typeof MISSIONS)[number]['goal']) => {
  const w = new World('officer', 1, [], { ...missionSetup(MISSIONS[0], {}), goal, theatre: { ...missionSetup(MISSIONS[1], {}).theatre } });
  return w;
};

describe('campaign', () => {
  it.each(MISSIONS.map((m) => [m.id, m] as const))('%s ends, and fits what the renderer can draw', (_, m) => {
    const setup = missionSetup(m, { hull: 1, guns: 1 });
    expect(setup.theatre.shoals.length).toBeLessThanOrEqual(MAX_AREAS);
    expect(setup.theatre.islands.length).toBeLessThanOrEqual(MAX_AREAS);
    // Nothing may start, arrive or be captured on land.
    const spots = [...setup.theatre.fleets.flatMap((f) => f.units), ...setup.waves.flatMap((v) => v.units)].map(([type, x, z]) => [x, z, SPECS[type].beam]);
    for (const p of setup.theatre.points) spots.push([p.x, p.z, p.r]);
    if (m.goal.kind === 'escort') spots.push([m.goal.x, m.goal.z, m.goal.r]);
    for (const [x, z, gap] of spots) expect(offshore(setup.theatre.islands, x, z, gap)).toEqual({ x, z });
    expect(setup.theatre.fog.length).toBeLessThanOrEqual(MAX_AREAS);
    const w = new World('officer', 2, [0, 1], setup);
    while (w.winner === -1 && w.time < 25 * 60) w.step();
    expect(w.winner).not.toBe(-1);
  }, 60_000);

  it('loses the escort when too few supply ships are left', () => {
    const w = new World('officer', 1, [], missionSetup(MISSIONS[2], {}));
    const cargo = [...w.units.values()].filter((u) => u.type === 'freighter');
    w.damage(cargo[0], 1e6); w.step();
    expect(w.winner).toBe(-1);
    w.damage(cargo[1], 1e6); w.step();
    expect(w.winner).toBe(1);
  });

  it('gives stars for winning, speed and care', () => {
    const m = MISSIONS[1];
    expect(starsFor(m, m.par + 1, m.losses + 1)).toBe(1);
    expect(starsFor(m, m.par, m.losses)).toBe(3);
  });

  it('applies upgrades to the player only', () => {
    const w = new World('officer', 1, [], missionSetup(MISSIONS[1], { hull: 2 }));
    const hp = (team: number) => [...w.units.values()].find((u) => u.team === team && u.type === 'destroyer')!.hp;
    expect(hp(0)).toBe(Math.round(SPECS.destroyer.hp * (1 + 2 * TRACKS.hull.step)));
    expect(hp(1)).toBe(SPECS.destroyer.hp);
  });
});

describe('support and veterans', () => {
  it('charges and cools down, reveals, repairs and strikes', () => {
    const w = empty({ kind: 'raze' });
    w.teams[0].credits = 1000;
    const foe = w.spawn('destroyer', 1, 0, 0, 0), own = w.spawn('destroyer', 0, 0, 600, 0);
    own.hp = 100;
    expect(w.callSupport(0, 'sweep', 0, 0)).toBe('ok');
    expect(w.callSupport(0, 'sweep', 0, 0)).toBe('wait');
    for (let i = 0; i < 6; i++) w.step();
    expect(foe.seen).toBe(true);
    w.callSupport(0, 'repair', 0, 600);
    expect(own.hp).toBeGreaterThan(400);
    w.callSupport(0, 'strike', 0, 0);
    expect(w.teams[0].credits).toBeLessThan(1000 - RULES.support.strike.cost - RULES.support.sweep.cost);
    for (let i = 0; i < 240; i++) w.step();
    expect(foe.hp).toBeLessThan(foe.spec.hp);
  });

  it('promotes ships that sink enemies', () => {
    const w = empty({ kind: 'raze' });
    const a = w.spawn('destroyer', 0, 0, 0, 0);
    for (let i = 0; i < 3; i++) w.damage(w.spawn('patrol', 1, 50, 0, 0), 1e6, a.id);
    expect(World.rank(a)).toBe(2);
  });
});

describe('Spanish', () => {
  it('covers every text the game shows', () => {
    const source = Object.values(import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true })) as string[];
    // Every literal inside t(...), including both sides of a condition.
    const used = source.flatMap((f) => [...f.matchAll(/\bt\(((?:[^()`]|\([^()]*\))*)\)/g)])
      .flatMap((m) => [...m[1].matchAll(/'([^']{2,})'/g)].map((q) => q[1])).filter((k) => /^[A-Z{]/.test(k));
    expect(used.length).toBeGreaterThan(60);
    const config = [...Object.values(SPECS).flatMap((s) => [s.name, s.role]), ...MISSIONS.flatMap((m) => [m.name, m.brief]), ...Object.values(TRACKS).flatMap((k) => [k.name, k.effect])];
    expect([...new Set([...used, ...config])].filter((k) => !(k in es))).toEqual([]);
  });
});

describe('islands and new classes', () => {
  const sea = () => { const w = empty({ kind: 'raze' }); for (const u of [...w.units.values()]) if (u.type !== 'base') w.units.delete(u.id); return w; };

  it('rounds an island instead of running aground, from any side', () => {
    const w = sea(), isle = w.setup.theatre.islands[0];
    const ships = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = i * 1.05, u = w.spawn(i % 2 ? 'destroyer' : 'patrol', 0, isle.x + Math.cos(a) * 230, isle.z + Math.sin(a) * 230, a);
      w.give(u, { kind: 'move', x: isle.x - Math.cos(a) * 230, z: isle.z - Math.sin(a) * 230 });
      return u;
    });
    for (let t = 0; t < 60 * 30; t++) {
      w.step();
      for (const u of ships) expect(Math.hypot(u.x - isle.x, u.z - isle.z)).toBeGreaterThan(isle.r);
    }
    for (const u of ships) expect(u.order.kind).toBe('idle');
  });

  it('puts land where the rules say, and open sea elsewhere', () => {
    const { theatre } = missionSetup(MISSIONS[4], {});
    for (const i of theatre.islands) expect(elevation(theatre, i.x, i.z)).toBeGreaterThan(6);
    for (const p of [theatre.sector, ...theatre.points]) expect(elevation(theatre, p.x, p.z)).toBeLessThan(-3);
    for (const i of theatre.islands) for (let a = 0; a < 6.28; a += 0.1)
      expect(elevation(theatre, i.x + Math.cos(a) * (i.r + 14), i.z + Math.sin(a) * (i.r + 14))).toBeLessThan(0);
  });

  it('gives cover: no sight and no railgun through high ground', () => {
    const w = sea(), i = w.setup.theatre.islands[0];
    const gun = w.spawn('railgun', 0, i.x + 110, i.z, Math.PI), foe = w.spawn('patrol', 1, i.x - 110, i.z, 0);
    expect(blocked(w.setup.theatre.islands, gun.x, gun.z, foe.x, foe.z)).toBe(true);
    foe.revealed = 99;
    for (let t = 0; t < 10 * 30; t++) w.step();
    expect(foe.hp).toBe(foe.spec.hp);
  });

  it('hides the submarine until it fires, and point defence cannot stop torpedoes', () => {
    const w = sea(), sub = w.spawn('submarine', 0, 0, 0, 0), foe = w.spawn('frigate', 1, 190, 0, Math.PI);
    w.give(sub, { kind: 'hold' }); foe.spec = { ...foe.spec, weapons: [] };
    foe.revealed = 99;
    sub.cooldown[0] = 5;
    for (let t = 0; t < 30; t++) w.step();
    expect(sub.seen).toBe(false);
    for (let t = 0; t < 14 * 30; t++) w.step();
    expect(foe.hp).toBeLessThan(foe.spec.hp - 200);
  });

  it('shoots down more missiles with a frigate alongside', () => {
    const losses = [false, true].map((escort) => {
      const w = sea(), target = w.spawn('carrier', 1, 0, 300, 0);
      target.spec = { ...target.spec, weapons: [], pd: undefined };
      if (escort) { const f = w.spawn('frigate', 1, 40, 340, 0); f.spec = { ...f.spec, weapons: [] }; }
      w.spawn('destroyer', 0, 240, 300, Math.PI);
      for (let t = 0; t < 40 * 30; t++) w.step();
      return target.spec.hp - target.hp;
    });
    expect(losses[1]).toBeLessThan(losses[0] * 0.75);
  });
});
