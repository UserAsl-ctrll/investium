import * as THREE from 'three';
import { Kit, PAINT, type Decal, type Vec3 } from './kit';
import { carrier, destroyer, railgun } from './heroes';
import type { UnitType } from '../sim/types';

export interface Part { geometry: THREE.BufferGeometry; at: Vec3; motion: 'aim' | 'spin' | 'sweep'; arc: number; decals?: Decal[] }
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

/** Air-defence frigate: a flat-panel radar pyramid, twin close-in guns and a missile garden. */
function frigate(accent: string): Model {
  const k = new Kit(accent, 61), D = 4.6;
  k.loft([
    { x: -30, deck: 5, knuckle: 5, water: 4.2, y: D }, { x: 2, deck: 5.6, knuckle: 5.4, water: 4.3, y: D },
    { x: 18, deck: 4.2, knuckle: 3.4, water: 2, y: D }, { x: 30, deck: 1.2, knuckle: 0.7, water: 0.2, y: D + 0.6 },
  ], -1.8, PAINT.hull, PAINT.deck, 4);
  k.pad([-23, D + 0.3, 0], [11, 8.4]).radome([-29, D, 3.8], 0.6, 0.6).radome([-29, D, -3.8], 0.6, 0.6);
  k.box([-11, D, 0], [11, 3.6, 7.6], PAINT.hull, [0.04, 0.12]).box([-12, D + 3.6, 0], [6, 1.6, 4.6], PAINT.block, 0.1).box([-15, D + 5, 0], [2.4, 3.2, 2.6], PAINT.mast, 0.2);
  // Radar pyramid with a dark array on each face.
  k.box([0.6, D, 0], [11, 4.2, 9.4], PAINT.block, [0.06, 0.1]).box([1, D + 4.2, 0], [9.6, 0.4, 8.8], PAINT.light).box([1, D + 4.6, 0], [8, 6.6, 7], PAINT.hull, 0.36);
  k.box([5.9, D + 2.6, 0], [0.3, 0.9, 7], PAINT.glass);
  for (const s of [1, -1]) k.box([1, D + 5.6, s * 3.3], [3.8, 3.9, 0.3], '#2c3138', 0.05, [-s * 0.19, 0, 0]).box([-3, D, s * 4.9], [5, 2.6, 0.5], PAINT.hull, 0.1);
  k.box([4.35, D + 5.6, 0], [0.3, 3.6, 3.6], '#2c3138', 0.05, [0, 0, 0.22]);
  k.platform([1, D + 11.2, 0], 1.7, 0.8).radome([1, D + 12, 0], 1.5, 0.5).mast([-1.4, D + 10.8, 1.2], 6, 0.2).mast([-1.4, D + 10.8, -1.2], 5, 0.2).mast([-15, D + 8, 0], 7, 0.24);
  for (const s of [1, -1]) k.radome([5, D + 4.6, s * 3.4], 0.75, 0.4).railing(-28, s * 4.7, -18, s * 4.8, D);
  // Vertical launch cells.
  k.box([11, D, 0], [6.4, 0.7, 5.6], PAINT.block, 0.03);
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) k.box([8.8 + x * 1.45, D + 0.7, -1.95 + z * 1.3], [1, 0.12, 0.9], (x + z) % 5 ? PAINT.mast : '#a8503f');
  k.greebles(-8, 6, -4, 4, D, 8, 0.7).greebles(20, 27, -1.4, 1.4, D + 0.3, 6, 0.6).mark(15.4, D + 0.05, 0, 0.4, 7.4, accent);
  k.number([-22, 2.7, 5.15], 2.8).number([-22, 2.7, -5.15], 2.8, -1).deckNumber(-23, D + 0.65, 0, 3.6);
  return {
    hull: k.build(), decals: k.decals, height: 24, muzzle: { missile: [11, 6.5, 0] },
    parts: [{ geometry: gunTurret(accent, 0.9), at: [19.4, D + 0.1, 0], motion: 'aim', arc: 2.4 }, { geometry: gunTurret(accent, 0.6), at: [-11.6, D + 5.2, 0], motion: 'aim', arc: Math.PI }],
  };
}

/** Attack submarine running awash: dark round hull, faceted sail, torpedo doors. */
function submarine(accent: string): Model {
  const k = new Kit(accent, 29), skin = '#343a42', deck = '#3d434b';
  const ring = (x: number, r: number, y = 0) => ({ x, r, y });
  const spine = [ring(-35, 0.5, -0.4), ring(-28, 2.4, -0.5), ring(-18, 4, -0.8), ring(18, 4.2, -0.8), ring(28, 3.6, -0.7), ring(33, 2.2, -0.5), ring(35, 0.6, -0.3)];
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i], b = spine[i + 1];
    k.add(new THREE.CylinderGeometry(b.r, a.r, b.x - a.x, 20, 1, true).rotateZ(-Math.PI / 2), skin, new THREE.Matrix4().makeTranslation((a.x + b.x) / 2, (a.y + b.y) / 2, 0));
  }
  k.slab([[-24, -1.3], [-24, 1.3], [24, 1.7], [29, 0.8], [29, -0.8], [24, -1.7]], 2.9, 0.6, skin, deck);
  k.slab([[-1, -1.5], [-3.6, 0], [-1, 1.5], [6, 1.5], [9.4, 0], [6, -1.5]], 3.3, 5, skin, deck).slab([[-0.6, -1.2], [-2.6, 0], [-0.6, 1.2], [5.6, 1.2], [8.4, 0], [5.6, -1.2]], 8.3, 0.4, PAINT.mast);
  k.box([7.6, 6.6, 0], [1.6, 0.8, 1.5], PAINT.glass, 0.2).mast([2, 8.6, 0.3], 5, 0.26).mast([3.4, 8.6, -0.3], 3.4, 0.36).radome([0.4, 8.6, 0], 0.55, 0.9);
  for (const s of [1, -1]) k.slab([[3.6, s * 1.4], [6.2, s * 1.4], [5.4, s * 4.4], [4, s * 4.4]], 5.6, 0.3, skin).slab([[-31, s * 0.8], [-26, s * 1.8], [-27.6, s * 5.4], [-30, s * 5.4]], 0.3, 0.3, skin);
  k.wall([[-32, -1], [-25.6, 1], [-27, 5.4], [-30, 5.4]], 0, 0.5, skin);
  for (let i = 0; i < 6; i++) k.box([12 + i * 2.1, 3.5, 0], [1.5, 0.1, 1.7], PAINT.mast);
  for (const x of [-20, -10, 25]) k.cylinder([x, 3.5, 0], 0.6, 0.2, PAINT.block, 0.6, 12);
  k.mark(-6, 3.55, 0, 0.5, 2.6, accent).number([2.6, 6, 1.55], 2).number([2.6, 6, -1.55], 2, -1);
  return { hull: k.build(), decals: k.decals, height: 14, muzzle: { missile: [34, 0.5, 0] }, parts: [] };
}

function aircraft(): THREE.BufferGeometry {
  const k = new Kit('');
  k.box([0, 0.4, 0], [4.6, 0.7, 0.9], PAINT.light, [0.25, 0.3]).box([-0.5, 0.6, 0], [1.5, 0.18, 5.6], PAINT.block, [0.25, 0.05]);
  k.box([-2, 0.7, 0], [0.7, 0.9, 1.9], PAINT.dark, [0.3, 0.2]);
  return k.build();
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
  patrol, frigate, submarine, railgun, destroyer, carrier, tender, freighter, base: motherbase,
};
export const buildModel = (type: UnitType, accent: string): Model => BUILDERS[type](accent);
