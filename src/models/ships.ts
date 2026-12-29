import * as THREE from 'three';
import { Kit, PAINT, type Decal, type Vec3 } from './kit';
import type { UnitType } from '../sim/types';

export interface Part { geometry: THREE.BufferGeometry; at: Vec3; motion: 'aim' | 'spin'; arc: number }
export interface Model {
  hull: THREE.BufferGeometry; parts: Part[]; decals: Decal[];
  /** Launch points in ship space, by weapon. */
  muzzle: { gun?: Vec3; rail?: Vec3; missile?: Vec3; drone?: Vec3 };
  height: number;
}

function gunTurret(accent: string, scale = 1): THREE.BufferGeometry {
  const k = new Kit(accent);
  k.cylinder([0, 0, 0], 1.5 * scale, 0.6 * scale, PAINT.dark, 1.5 * scale, 10);
  k.box([0, 0.5 * scale, 0], [3.4 * scale, 1.6 * scale, 2.4 * scale], PAINT.light, 0.3);
  k.tube([3 * scale, 1.4 * scale, 0], 0.22 * scale, 4.4 * scale, PAINT.dark, 6);
  return k.build();
}

function dish(w: number, h: number): THREE.BufferGeometry {
  const k = new Kit('');
  k.cylinder([0, 0, 0], 0.4, 1.4, PAINT.dark, 0.4, 6);
  k.box([0, 1, 0], [0.7, h, w], PAINT.light, 0.05, [0, 0, 0.22]);
  k.box([0.3, 1.2, 0], [0.4, h * 0.85, w * 0.9], PAINT.dark, 0.05, [0, 0, 0.22]);
  return k.build();
}

function lifeboat(k: Kit, x: number, y: number, z: number): void {
  k.box([x, y - 0.5, z], [6, 2.6, 0.5], PAINT.dark);
  k.box([x, y, z + Math.sign(z) * 0.5], [4.4, 0.9, 1.4], PAINT.orange, [-0.12, -0.1]);
  k.box([x - 0.6, y + 0.9, z + Math.sign(z) * 0.5], [1.8, 0.6, 1], PAINT.white, 0.2);
}

function patrol(accent: string): Model {
  const k = new Kit(accent, 11);
  k.loft([
    { x: -18, deck: 3.4, knuckle: 3.4, water: 3, y: 3.2 }, { x: 4, deck: 4, knuckle: 3.9, water: 3.2, y: 3.4 },
    { x: 13, deck: 2.6, knuckle: 1.9, water: 1.1, y: 4.1 }, { x: 18.5, deck: 0.5, knuckle: 0.3, water: 0.1, y: 4.7 },
  ], -1.5, PAINT.hull, PAINT.deck, 3);
  k.box([-1, 3.3, 0], [13, 2.6, 5.6], PAINT.block, 0.16).box([0, 5.9, 0], [7, 2, 4], PAINT.light, 0.2);
  k.box([2.7, 6.4, 0], [1.4, 0.7, 3.4], PAINT.glass);
  k.pad([-13, 3.1, 0], 3.1).radome([-3, 7.9, 0], 1.25, 0.8).mast([-0.4, 7.9, 1], 6, 0.22).mast([-5, 5.9, -1.4], 5, 0.18);
  k.greebles(-8, 9, -2.6, 2.6, 3.4, 12, 1).mark(5.5, 3.6, 0, 1, 6.4, accent).mark(-8.6, 3.2, 0, 0.8, 6.4, accent);
  k.sideNumbers(8.5, 2.4, 3.35, 1.9, 0.25).deckNumber(-13, 4.4, 0, 2.6);
  return {
    hull: k.build(), decals: k.decals, height: 13, muzzle: { gun: [14, 5.6, 0] },
    parts: [{ geometry: gunTurret(accent, 0.85), at: [9.6, 3.8, 0], motion: 'aim', arc: Math.PI },
      { geometry: dish(2.4, 0.8), at: [1, 7.9, 0], motion: 'spin', arc: 0 }],
  };
}

function railgun(accent: string): Model {
  const k = new Kit(accent, 23);
  k.loft([
    { x: -37, deck: 6.8, knuckle: 6.6, water: 5.4, y: 6.4 }, { x: -10, deck: 7.3, knuckle: 7, water: 5.8, y: 6.4 },
    { x: 11, deck: 7.1, knuckle: 6.5, water: 5, y: 6.2 }, { x: 26, deck: 5.6, knuckle: 4.4, water: 2.6, y: 6.6 },
    { x: 38, deck: 2.6, knuckle: 1.7, water: 0.4, y: 7.3 },
  ], -2, PAINT.hull, PAINT.deck, 5);
  // Raised aft deck with landing pads on outriggers.
  k.box([-28.5, 6.4, 0], [16.5, 1.9, 12.6], PAINT.hull, 0.03);
  for (const [x, z] of [[-33, -4], [-33, 4], [-25.8, -4.4], [-25.8, 4.4]]) k.pad([x, 8.2, z], 3.1);
  k.railing(-36.6, -6.3, -36.6, 6.3, 8.3).greebles(-30.5, -28.5, -5.4, 5.4, 8.3, 9, 1.1);
  // Citadel: battered walls, bridge wings, mushroom sensor decks and the great radome.
  k.box([-12, 6.3, 0], [18, 4.2, 12.4], PAINT.block, [0.08, 0.1]).box([-12.4, 10.5, 0], [13.5, 2.6, 9.6], PAINT.hull, [0.08, 0.12]);
  k.box([-12.6, 13.1, 0], [10.4, 0.6, 11.6], PAINT.light).box([-12.6, 13.7, 0], [8.4, 2.6, 6.8], PAINT.block, 0.12);
  k.box([-6.9, 11.4, 0], [0.8, 0.8, 7.6], PAINT.glass).box([-8.6, 14.6, 0], [0.6, 0.8, 5.4], PAINT.glass);
  k.box([-13, 16.3, 0], [5.4, 3.4, 4.6], PAINT.dark, 0.08).box([-13, 19.7, 0], [6.4, 0.6, 5.6], PAINT.block).box([-13, 20.3, 0], [3.6, 2, 3.6], PAINT.dark, 0.1);
  k.radome([-13, 21.8, 0], 3.1, 0.6);
  k.platform([-18.6, 10.5, -4.6], 2, 3.4).platform([-6.6, 13.1, 4.2], 1.7, 2.4).platform([-18.4, 10.5, 4.6], 1.8, 2.2);
  for (const [x, y, z] of [[-18.6, 14.9, -4.6], [-6.6, 16.2, 4.2], [-18.4, 13.7, 4.6], [-8, 13.6, -4.4]]) k.radome([x, y, z], 1.15, 0.4);
  k.mast([-35, 8.3, -1], 9, 0.4).mast([-21, 8.3, 0], 13, 0.4).mast([-16, 16.3, -2.6], 9, 0.25).mast([-3.8, 10.4, -4.6], 5, 0.2);
  for (const s of [1, -1]) {
    // Splinter walls that flank the gun and carry the number.
    k.box([-0.4, 6.2, s * 6], [7.5, 3.5, 0.9], PAINT.hull, [0.16, 0]);
    k.box([-12, 3.2, s * 7], [9, 2.2, 0.8], PAINT.hull, [0.05, 0]).box([18, 3.6, s * 6.1], [4.4, 1.7, 0.7], PAINT.dark);
    k.railing(3.6, s * 6.9, 25, s * 5.6, 6.3).railing(25, s * 5.6, 37, s * 2.8, 6.8);
    lifeboat(k, 6.5, 2.7, s * 6.7);
  }
  k.ports(-33, -20, 4.6, 6.86, 7).ports(12.5, 15.5, 4.5, 6.35, 2);
  // Gun ring, bow fittings and team bands.
  k.cylinder([4.5, 6.2, 0], 6, 0.55, PAINT.yellow, 6, 28).cylinder([4.5, 6.35, 0], 5.6, 0.55, PAINT.deckDark, 5.6, 28);
  k.greebles(27, 33, -3.2, 3.2, 6.9, 12, 0.9).greebles(12, 25, 3.6, 5, 6.4, 8, 0.8).greebles(12, 25, -5, -3.6, 6.4, 8, 0.8);
  k.radome([32.8, 7, 1.6], 0.85, 0.4).radome([15, 6.3, -5.4], 0.9, 0.5);
  k.box([35.4, 7.1, 0], [1.2, 0.8, 4.4], PAINT.dark).mark(28.6, 6.75, 0, 0.7, 8.6, accent).mark(-20.9, 6.45, 0, 0.7, 13.6, accent);
  k.sideNumbers(-19.5, 3.4, 7.15, 4.4, 0.06).sideNumbers(23.5, 4.8, 5.75, 2, 0.25).sideNumbers(-0.4, 8, 6.45, 2.5);

  // The weapon: breech house, twin-rail barrel half the ship long, chevron-banded capacitors at the muzzle.
  const g = new Kit(accent, 5);
  g.cylinder([0, 0, 0], 4.2, 1, PAINT.dark, 3.8, 18).box([-1.2, 0.9, 0], [8.4, 3, 5], PAINT.block, [0.14, 0.2]);
  g.box([-3.4, 2.2, 2.4], [2.6, 1.8, 1], PAINT.yellow, 0.1).box([-3.4, 2.2, -2.4], [2.6, 1.8, 1], PAINT.yellow, 0.1);
  g.box([-1, 3.9, 0], [4.4, 0.8, 2.2], PAINT.dark, 0.2).box([6.4, 1.7, 0], [9, 2.2, 2.9], PAINT.hull, [0, 0.14]);
  for (const s of [1, -1]) g.box([18.5, 2.1, s * 0.85], [24, 1.7, 0.6], PAINT.dark).tube([12, 1.7, s * 1.5], 0.24, 13, PAINT.light, 6);
  g.box([18.5, 1.7, 0], [24, 0.5, 1.9], PAINT.mast);
  for (let i = 0; i < 10; i++) for (const s of [1, -1])
    g.box([17.6 + i * 1.25, 1.75, s * 0.75], [0.62, 2.3, 1.7], i % 2 ? '#2a4a78' : PAINT.stripe, 0, [0, s * 0.55, 0]);
  g.box([30.6, 1.5, 0], [1.5, 2.8, 3.3], PAINT.light, 0.06).box([31.4, 2.2, 0], [0.3, 1.2, 0.9], PAINT.dark);
  return {
    hull: k.build(), decals: k.decals, height: 29, muzzle: { rail: [37, 9.8, 0] },
    parts: [{ geometry: g.build(), at: [4.5, 6.9, 0], motion: 'aim', arc: 0.62 },
      { geometry: dish(4.4, 1.6), at: [-17, 13.1, 0], motion: 'spin', arc: 0 }],
  };
}

function destroyer(accent: string): Model {
  const k = new Kit(accent, 37);
  k.loft([
    { x: -41, deck: 5.2, knuckle: 5, water: 4.2, y: 5.2 }, { x: -14, deck: 5.7, knuckle: 5.4, water: 4.5, y: 5.2 },
    { x: 14, deck: 5.5, knuckle: 5, water: 4, y: 5.2 }, { x: 30, deck: 4.2, knuckle: 3.1, water: 1.7, y: 5.6 },
    { x: 41, deck: 1.8, knuckle: 1, water: 0.3, y: 6.4 },
  ], -2, PAINT.hull, PAINT.deck, 5);
  // Aft: deck house with side-launched torpedo canisters and a stern block.
  k.box([-29, 5.2, 0], [19, 2.6, 6], PAINT.block, 0.05).box([-38.4, 5.2, 0], [4, 4.4, 7.6], PAINT.hull, 0.12).box([-38.4, 9.6, 0], [2.6, 1.6, 4.6], PAINT.dark, 0.15);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
    k.tube([-32.4 + i * 2.8, 6.5, s * 3.5], 1.14, 3.8, PAINT.light, 14, [0, Math.PI / 2, 0]);
    k.tube([-32.4 + i * 2.8, 6.5, s * 5.42], 1, 0.3, PAINT.red, 14, [0, Math.PI / 2, 0]);
  }
  k.greebles(-37, -20.5, -2.4, 2.4, 7.8, 22, 1.2);
  // Two tall masts, then the citadel with bridge wings and the phased array.
  k.mast([-17.4, 5.2, -2.8], 21, 0.6).mast([-11.2, 5.2, 2.8], 24, 0.6).mast([-37.6, 11.2, 2], 7, 0.25);
  k.box([-7, 5.2, 0], [15, 3, 8.8], PAINT.block, 0.1).box([-6, 8.2, 0], [10, 2.4, 6.6], PAINT.hull, 0.12);
  k.box([-6, 10.6, 0], [8.4, 0.5, 8.6], PAINT.light).box([-6.4, 11.1, 0], [5.4, 1.9, 4.4], PAINT.block, 0.14);
  k.box([-1.4, 8.8, 0], [0.8, 0.8, 5.6], PAINT.glass);
  k.platform([-13, 5.2, -3.6], 1.6, 3).platform([-3.4, 10.6, 3.6], 1.3, 1.4);
  for (const [x, y, z] of [[-13, 9.2, -3.6], [-3.4, 13, 3.6], [-3.6, 11, -3.4], [-19.6, 5.2, 4.4], [-22, 7.8, -2], [-36, 9.6, -3]]) k.radome([x, y, z], 1, 0.5);
  k.pad([-11.6, 8, 1.2], 2.2);
  // Angled missile racks: the class signature.
  for (const s of [1, -1]) for (let i = 0; i < 11; i++) {
    const x = 3 + i * 1.42;
    k.box([x, 5.2, s * 2.6], [1, 0.85, 4.4], i % 2 ? PAINT.light : '#79818a', 0, [s * 0.26, 0, 0]);
    k.box([x, 4.95, s * 4.82], [0.8, 0.75, 0.35], PAINT.red, 0, [s * 0.26, 0, 0]);
  }
  k.box([10, 5.2, 0], [17, 1.7, 0.9], PAINT.dark);
  // Foredeck: railed pads, the bow radome and a crane.
  k.pad([22.4, 5.3, 1.9], 2.2).pad([22.4, 5.3, -2.1], 2.2).pad([27.2, 5.5, 0], 2.1);
  k.radome([32.6, 5.9, 0], 2.1, 0.9).radome([36.6, 6.3, 1], 0.75, 0.4).radome([30, 5.7, 2.8], 0.65, 0.4);
  k.box([37, 6.2, -0.6], [2.2, 1.3, 1.6], PAINT.block, 0.1).greebles(19, 30, -3.6, 3.6, 5.5, 12, 0.8);
  k.cylinder([25, 5.4, 3], 0.3, 2.6, PAINT.yellow, 0.3, 6).box([26.6, 7.6, 3], [4, 0.3, 0.3], PAINT.yellow, 0, [0, 0.4, 0.2]);
  for (const s of [1, -1]) {
    lifeboat(k, -2.5, 2.3, s * 5.35);
    k.box([24, 3.1, s * 4.7], [5.4, 1.5, 0.7], PAINT.dark, 0, [0, s * -0.09, 0]);
    k.railing(-19, s * 5.5, -14.6, s * 5.6, 5.3).railing(19.4, s * 5, 30, s * 4.1, 5.4).railing(30, s * 4.1, 40.6, s * 1.9, 5.8);
  }
  k.ports(-37, -20, 3.9, 5.32, 8).ports(-16, -8, 3.9, 5.6, 4);
  k.mark(19.8, 5.35, 0, 0.6, 10, accent).mark(-15.6, 5.3, 0, 0.6, 11.2, accent);
  k.sideNumbers(9.5, 2.9, 5.3, 3.9, 0.1).sideNumbers(-38.4, 7.6, 3.75, 2, -0.1).sideNumbers(-9, 6.8, 4.3, 1.9, -0.12);
  k.deckNumber(-25, 7.85, 0, 3.4);
  return {
    hull: k.build(), decals: k.decals, height: 30, muzzle: { missile: [10, 7, 0], gun: [36, 7.6, 0] },
    parts: [{ geometry: dish(5, 4.6), at: [-6.4, 13, 0], motion: 'spin', arc: 0 }],
  };
}

function aircraft(): THREE.BufferGeometry {
  const k = new Kit('');
  k.box([0, 0.4, 0], [4.6, 0.7, 0.9], PAINT.light, [0.25, 0.3]).box([-0.5, 0.6, 0], [1.5, 0.18, 5.6], PAINT.block, [0.25, 0.05]);
  k.box([-2, 0.7, 0], [0.7, 0.9, 1.9], PAINT.dark, [0.3, 0.2]);
  return k.build();
}

function carrier(accent: string): Model {
  const k = new Kit(accent, 53);
  k.loft([
    { x: -52, deck: 9.5, knuckle: 9, water: 7.5, y: 9 }, { x: 10, deck: 10, knuckle: 9.4, water: 7.8, y: 9 },
    { x: 36, deck: 8.4, knuckle: 6.4, water: 3.8, y: 9 }, { x: 52, deck: 5, knuckle: 2, water: 0.4, y: 9 },
  ], -2.5, PAINT.hull, PAINT.dark, 7);
  // Overhanging flight deck.
  k.loft([
    { x: -54, deck: 9.6, knuckle: 9.2, water: 8.6, y: 12.6 }, { x: -44, deck: 12.8, knuckle: 12.4, water: 10.6, y: 12.6 },
    { x: 30, deck: 13, knuckle: 12.6, water: 10.6, y: 12.6 }, { x: 44, deck: 10.4, knuckle: 10, water: 7.6, y: 12.6 },
    { x: 55, deck: 9.6, knuckle: 9, water: 5.2, y: 12.6 },
  ], 8.8, PAINT.hull, PAINT.deck);
  // Hangar bays and sponsons on both flanks.
  for (const s of [1, -1]) {
    for (const x of [-24, -2, 20]) {
      k.box([x, 2, s * 9.5], [13, 5.6, 1.4], PAINT.dark, 0, [s * 0.12, 0, 0]);
      for (let i = 0; i < 4; i++) k.box([x - 4.8 + i * 3.2, 2, s * 9.9], [0.4, 5.6, 1.2], PAINT.block, 0, [s * 0.12, 0, 0]);
    }
    k.box([-37, 8.4, s * 13], [11, 2.4, 4], PAINT.block, 0.1).box([36, 8.6, s * 11.6], [8, 2, 4], PAINT.block, 0.1);
    k.greebles(-42, -33, s * 13 - 1.2, s * 13 + 1.2, 10.8, 6, 1.1).greebles(33, 39, s * 11.6 - 1, s * 11.6 + 1, 10.6, 5, 1);
    k.radome([-34, 10.8, s * 13.6], 1.1, 0.6).radome([38.5, 10.6, s * 12], 1.1, 0.6);
    for (let i = 0; i < 12; i++) k.box([-30 + i * 5, 11.4, s * 13.1], [1.6, 0.9, 1], i % 3 ? PAINT.dark : PAINT.light);
    k.mark(0, 12.6, s * 12.3, 74, 0.35, accent);
    // Catwalk gallery slung under the deck edge, with its rail.
    k.box([-4, 10.2, s * 13.6], [56, 0.4, 1.6], PAINT.deckDark).railing(-32, s * 14.3, 24, s * 14.3, 10.5);
    k.railing(-54, s * 9.6, -44, s * 12.8, 12.6);
  }
  k.ports(-48, -34, 6.4, 9.35, 6, 1.6, 0.7).ports(30, 35, 6.4, 8.4, 2, 1.6, 0.7);
  // Runway.
  for (const z of [-6.4, -2.6, 1.2, 5]) for (let i = 0; i < 17; i++) k.mark(-32 + i * 4, 12.6, z, 2, 0.22, PAINT.white);
  k.mark(53.6, 12.6, 0, 1.2, 18, PAINT.yellow).mark(-53, 12.6, 0, 1, 17.6, PAINT.yellow);
  k.mark(12, 12.6, -10.2, 10, 3.4, PAINT.deckDark).mark(-20, 12.6, -10.2, 10, 3.4, PAINT.deckDark);
  for (const x of [22, 25, 28]) k.cylinder([x, 12.6, -10], 1.05, 0.3, PAINT.red, 1.05, 12);
  for (const x of [-9, -6, -3]) k.cylinder([x, 12.6, -10.4], 0.9, 0.3, PAINT.red, 0.9, 12);
  // Island, starboard side.
  k.box([8, 12.6, 9.6], [16, 4, 6], PAINT.block, 0.06).box([7.4, 16.6, 9.6], [11, 3, 5.2], PAINT.hull, 0.06);
  k.box([12.8, 17.4, 9.6], [0.6, 1, 4.6], PAINT.glass).box([7.4, 19.6, 9.6], [11.6, 0.6, 7.4], PAINT.light).box([7, 20.2, 9.6], [8, 2.8, 4.8], PAINT.block, -0.05);
  k.box([11.2, 21.1, 9.6], [0.5, 0.9, 4.6], PAINT.glass).box([6, 23, 9.6], [4.6, 3.6, 3.4], PAINT.dark, 0.08);
  k.platform([12, 23, 7.4], 1.5, 1.2).platform([1, 16.6, 11.4], 1.6, 2);
  k.radome([12, 25.2, 7.4], 1, 0.3).radome([9.6, 23, 11], 0.9, 0.5).radome([1, 19.6, 11.4], 1, 0.3).radome([2.4, 20, 9.6], 1.2, 0.6);
  k.mast([3.4, 23, 10.6], 8, 0.3).mast([-0.6, 16.6, 9.6], 8, 0.25);
  k.pad([-9, 12.6, 9.6], 2.6);
  const plane = aircraft();
  for (let i = 0; i < 5; i++) {
    const g = plane.clone();
    g.rotateY(Math.PI / 2.6);
    g.translate(18 + i * 4.4, 12.6, 9.4);
    k.add(g, PAINT.light);
  }
  k.deckNumber(44, 12.6, 0, 9, [-1, 0, 0]).deckNumber(-44, 12.6, 0, 9, [-1, 0, 0]);
  k.sideNumbers(-46, 6.6, 9.45, 3.4, 0.08).sideNumbers(8, 14.6, 12.35, 2.6, -0.06);
  return {
    hull: k.build(), decals: k.decals, height: 34, muzzle: { drone: [52, 14, 0] },
    parts: [{ geometry: dish(6.4, 6.4), at: [6, 26.6, 9.6], motion: 'spin', arc: 0 }],
  };
}

function tender(accent: string): Model {
  const k = new Kit(accent, 71);
  k.loft([
    { x: -10, deck: 3.3, knuckle: 3.3, water: 2.9, y: 2.6 }, { x: 4, deck: 3.5, knuckle: 3.3, water: 2.8, y: 2.6 },
    { x: 10, deck: 1.5, knuckle: 1, water: 0.4, y: 3.4 },
  ], -1.2, PAINT.orange, PAINT.deck, 2);
  k.box([3, 2.6, 0], [4.6, 2.8, 4], PAINT.white, 0.14).box([4.8, 3.9, 0], [1, 0.8, 3.4], PAINT.glass);
  k.box([-7, 2.6, 0], [1.4, 1.6, 1.4], PAINT.yellow).box([-4.4, 4, 0], [7, 0.7, 0.7], PAINT.yellow, 0, [0, 0, 0.5]);
  k.box([-3.4, 2.6, 1.9], [3, 1.3, 1.6], PAINT.light).box([-3.4, 2.6, -1.9], [3, 1.3, 1.6], PAINT.red);
  k.mast([2, 5.4, 0], 4, 0.16).mark(7, 3.1, 0, 0.7, 4.4, accent);
  return { hull: k.build(), decals: k.decals, height: 10, muzzle: {}, parts: [] };
}

function freighter(accent: string): Model {
  const k = new Kit(accent, 83);
  k.loft([
    { x: -38, deck: 6.4, knuckle: 6.2, water: 5, y: 5 }, { x: 20, deck: 7, knuckle: 6.8, water: 5.6, y: 5 },
    { x: 31, deck: 4.6, knuckle: 3.6, water: 2, y: 5.8 }, { x: 38, deck: 1.2, knuckle: 0.8, water: 0.3, y: 6.8 },
  ], -2, '#4a5a6e', PAINT.deck, 5);
  k.box([-31, 5, 0], [9, 6, 11], PAINT.white, 0.05).box([-30.4, 11, 0], [6.4, 3, 9.4], PAINT.white, 0.06).box([-27, 12, 0], [0.5, 1, 8.4], PAINT.glass);
  k.box([-34, 11, 0], [2.6, 5, 3], PAINT.orange, 0.1).mast([-31, 14, 1], 8, 0.3).radome([-29, 14, -2.4], 0.9, 0.5);
  // Spherical tanks: a silhouette nothing else in the fleet has.
  for (let i = 0; i < 4; i++) {
    const x = -18 + i * 12;
    k.cylinder([x, 5, 0], 5.6, 1.6, PAINT.dark, 5.6, 20);
    k.add(new THREE.SphereGeometry(5.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), PAINT.white, new THREE.Matrix4().makeTranslation(x, 6.4, 0));
    k.box([x + 6, 5, 0], [0.8, 3.4, 9], PAINT.yellow);
  }
  k.tube([0, 11.8, 0], 0.4, 44, PAINT.yellow, 6).railing(-26, 6.4, 20, 6.8, 5.1).railing(-26, -6.4, 20, -6.8, 5.1);
  k.greebles(27, 33, -2.4, 2.4, 5.9, 8, 0.9).mark(24.6, 5.2, 0, 0.8, 11, accent).sideNumbers(-14, 2.8, 6.75, 3.6, 0.06);
  return { hull: k.build(), decals: k.decals, height: 20, muzzle: {}, parts: [] };
}

function motherbase(accent: string): Model {
  const k = new Kit(accent, 97);
  const top = 41;
  // Four thick legs with a red splash band, tied by pontoons and braces.
  for (const x of [-38, 38]) for (const z of [-30, 30]) {
    k.box([x, -48, z], [23, 45, 19], PAINT.yellow).box([x, -3, z], [25, 9, 21], PAINT.red, 0).box([x, 6, z], [23, 23, 19], PAINT.yellow, 0.02);
    for (const s of [-1, 1]) {
      k.box([x + s * 11.7, 8, z], [0.5, 19, 1.2], PAINT.deckDark);
      k.box([x + s * 6, 8, z + 9.6], [1, 19, 0.6], '#a08c14').box([x + s * 6, 8, z - 9.6], [1, 19, 0.6], '#a08c14');
    }
    k.box([x, 11, z + 9.7], [7, 7, 0.4], PAINT.dark, [1, 0]).box([x, 12, z + 9.85], [4, 4, 0.4], PAINT.yellow, [1, 0]);
  }
  for (const z of [-30, 30]) k.box([0, 9, z], [54, 4, 5], PAINT.dark);
  for (const x of [-38, 38]) k.box([x, 9, 0], [5, 4, 42], PAINT.dark);
  // Main deck: a chamfered slab with an uneven rim.
  k.box([0, 28, 0], [112, 5, 88], PAINT.dark, -0.04).box([0, 33, 0], [124, 5, 96], PAINT.hull, -0.02).box([0, 38, 0], [128, 3, 100], PAINT.block, 0.02);
  for (const [x, z, sx, sz] of [[-62, -22, 16, 34], [62, 20, 16, 38], [-20, 50, 44, 10], [30, -50, 38, 10], [-60, 32, 12, 18]])
    k.box([x, 35, z], [sx, 5, sz], PAINT.hull, -0.03).box([x, 40, z], [sx, 1, sz], PAINT.deck);
  k.mark(0, top, 0, 120, 94, PAINT.deck);
  for (let i = 0; i < 26; i++) {
    const a = k.random() * 6.28;
    k.box([Math.cos(a) * 63 * 0.98, 32 + k.random() * 4, Math.sign(Math.sin(a)) * 48.6], [3 + k.random() * 6, 2 + k.random() * 3, 2], i % 2 ? PAINT.dark : PAINT.light);
    k.box([Math.sign(Math.cos(a)) * 62.6, 32 + k.random() * 4, Math.sin(a) * 46], [2, 2 + k.random() * 3, 3 + k.random() * 6], i % 2 ? PAINT.dark : PAINT.light);
  }
  // Deck blocks, pads, tanks, pipework.
  for (const [x, z, sx, sy, sz] of [[-44, -30, 26, 9, 20], [-46, 2, 18, 6, 22], [42, -30, 28, 8, 18], [46, 4, 16, 11, 20], [8, 36, 30, 7, 14], [-16, -38, 20, 6, 12]]) {
    k.box([x, top, z], [sx, sy, sz], PAINT.block, 0.06).box([x - 1, top + sy, z], [sx * 0.6, sy * 0.45, sz * 0.6], PAINT.light, 0.1);
    k.greebles(x - sx * 0.42, x + sx * 0.42, z - sz * 0.42, z + sz * 0.42, top + sy, 9, 2.4);
  }
  k.greebles(-58, 58, -45, 45, top, 90, 3.2);
  k.pad([-40, top, 34], 10).pad([42, top, 34], 9).pad([-62, 41, -22], 6).pad([66, 41, 30], 6).pad([22, top, -40], 6, PAINT.orange);
  for (let i = 0; i < 5; i++) k.tube([-2, top + 1.4, 24 + i * 1.7], 0.6, 46, i % 2 ? PAINT.light : PAINT.dark, 6);
  for (let i = 0; i < 4; i++) k.cylinder([52 - i * 5.4, top, 18], 2.2, 7, PAINT.light, 2.2, 12);
  for (const [x, z] of [[-56, -42], [57, -42], [-20, 43], [56, 44]]) k.mast([x, top, z], 20, 0.6);
  for (const [x, z] of [[-30, -44], [30, 44], [-57, 16], [30, -18]]) k.radome([x, top, z], 2.6, 2);
  // Cranes.
  for (const [x, z, r] of [[-54, 42, 2.4], [60, -8, 0.2]] as const) {
    k.cylinder([x, top, z], 1.8, 12, PAINT.yellow, 1.5, 8);
    const c = Math.cos(r), s = Math.sin(r);
    k.box([x + c * 11, top + 12, z - s * 11], [26, 1.4, 1.4], PAINT.yellow, 0, [0, r, 0.22]);
  }
  // The great radome, banded.
  k.cylinder([0, top, 0], 21, 5, PAINT.block, 18, 24).cylinder([0, top + 5, 0], 16, 4, PAINT.dark, 14, 24);
  k.cylinder([0, top + 1, 0], 22.5, 0.8, accent, 22.5, 24);
  const R = 25, bands = 15;
  for (let i = 0; i < bands; i++) {
    const a = (i / bands) * Math.PI, b = Math.PI / bands;
    const g = new THREE.SphereGeometry(R, 40, 3, 0, Math.PI * 2, a, b);
    g.rotateZ(-0.5).rotateX(0.35).translate(0, top + 29, 0);
    k.add(g, i % 2 ? '#aebac4' : PAINT.white);
  }
  k.deckNumber(-10, top + 0.3, -26, 9).deckNumber(42, top + 0.3, 16 - 28, 6);
  k.sideNumbers(-38, 23, 39.6, 5);
  return {
    hull: k.build(), decals: k.decals, height: 100, muzzle: { missile: [-16, 48, -38], gun: [46, 56, 4] },
    parts: [
      { geometry: gunTurret(accent, 2), at: [46, 57.5, 4], motion: 'aim', arc: Math.PI },
      { geometry: gunTurret(accent, 2), at: [-46, 50, 2], motion: 'aim', arc: Math.PI },
      { geometry: dish(12, 6), at: [-45, 55, -30], motion: 'spin', arc: 0 },
    ],
  };
}

/** Resource rig: one-legged derrick that marks a capture point. */
export function resourceRig(): THREE.BufferGeometry {
  const k = new Kit('', 131);
  for (const [x, z] of [[-8, -6], [8, -6], [0, 9]]) k.cylinder([x, -32, z], 2.4, 29, PAINT.yellow, 2.4, 12).cylinder([x, -3, z], 2.6, 7, PAINT.red, 2.6, 12).cylinder([x, 4, z], 2.4, 12, PAINT.yellow, 2.2, 12);
  k.box([0, 15, 1], [32, 3.4, 28], PAINT.hull, 0.04).box([0, 18.4, 1], [31, 0.6, 27], PAINT.deck);
  k.box([-7, 19, 4], [11, 6, 10], PAINT.block, 0.08).box([8, 19, 6], [8, 4, 9], PAINT.light, 0.08).greebles(-13, 13, -10, 13, 19, 26, 2);
  for (const [x, z] of [[3, -9], [11, -9], [3, -1], [11, -1]]) k.box([7 + (x - 7) * 0.6, 19, -5 + (z + 5) * 0.6], [0.7, 22, 0.7], PAINT.orange, 0, [(z + 5) * -0.022, 0, (x - 7) * 0.022]);
  for (let i = 0; i < 5; i++) k.box([7, 22 + i * 4, -5], [6 - i * 0.7, 0.5, 6 - i * 0.7], PAINT.orange);
  k.pad([-9, 19, -7], 5).radome([12, 23, 9], 1.6, 0.8).mast([-12, 19, 12], 12, 0.3);
  return k.build();
}


export const droneGeometry = aircraft;
const BUILDERS: Record<UnitType, (accent: string) => Model> = {
  patrol, railgun, destroyer, carrier, tender, freighter, base: motherbase,
};
export const buildModel = (type: UnitType, accent: string): Model => BUILDERS[type](accent);
