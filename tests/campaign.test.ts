import { describe, expect, it } from 'vitest';
import es from '../config/es.json';
import { MISSIONS, missionSetup, starsFor } from '../src/campaign';
import { RULES, SPECS, World } from '../src/sim/world';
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
