import * as THREE from 'three';
import { Kit, PAINT, type Vec3 } from './kit';
import type { Model } from './ships';

/** The three capital classes, laid out from the reference sheet: +x bow, +z starboard. */

/** Flat phased-array panel. `cell` draws the light grid of the destroyer; without it the face is dark. */
function panel(w: number, h: number, cell = 0): THREE.BufferGeometry {
  const k = new Kit('');
  const tilt: Vec3 = [0, 0, 0.3];
  k.cylinder([0, 0, 0], 0.5, 1.6, PAINT.dark, 0.5, 8);
  k.box([0, 1, 0], [0.9, h, w], cell ? PAINT.light : PAINT.block, 0, tilt).box([0.5, 1.15, 0], [0.25, h * 0.94, w * 0.94], cell ? '#77756c' : '#2c3138', 0, tilt);
  const n = cell ? Math.round(w / cell) : 3;
  for (let i = 1; i < n; i++) k.box([0.66, 1.15, (i / n - 0.5) * w], [0.14, h * 0.94, cell ? 0.12 : 0.05], cell ? '#c9c6b8' : PAINT.mast, 0, tilt);
  for (let i = 1; i < (cell ? n : 4); i++) {
    const y = (i / (cell ? n : 4)) * h;
    k.box([0.66 - y * Math.sin(0.3), 1.15 + y * Math.cos(0.3), 0], [0.14, cell ? 0.12 : 0.05, w * 0.94], cell ? '#c9c6b8' : PAINT.mast, 0, tilt);
  }
  k.box([-0.7, 2, 0], [0.8, h * 0.6, w * 0.4], PAINT.mast, 0.1, tilt);
  return k.build();
}

/** Small launch in an open bay, white over red. */
function launch(k: Kit, x: number, y: number, z: number, length = 5): void {
  const s = Math.sign(z);
  k.box([x, y, z + s * 0.5], [length, 0.7, 1.5], '#c4432c', [-0.12, -0.12]);
  k.box([x, y + 0.7, z + s * 0.5], [length * 1.06, 0.5, 1.7], PAINT.white, [0.04, 0]);
  k.box([x - length * 0.06, y + 1.2, z + s * 0.45], [length * 0.5, 0.7, 1.2], PAINT.white, 0.25).box([x + length * 0.1, y + 1.35, z + s * 0.45], [length * 0.2, 0.4, 1.22], PAINT.glass, 0.2);
}

export function carrier(accent: string): Model {
  const k = new Kit(accent, 53), D = 12.6; // flight deck height
  k.loft([
    { x: -52, deck: 9, knuckle: 8.9, water: 8.5, y: 9.4 }, { x: 14, deck: 10, knuckle: 9.5, water: 8.6, y: 9.4 },
    { x: 38, deck: 8.4, knuckle: 7, water: 4.6, y: 9.4 }, { x: 51, deck: 5, knuckle: 2, water: 0.4, y: 9.4 },
  ], -2.5, PAINT.hull, PAINT.dark, 7);
  // Lower deck that shows through the notch on the quarter, and the lip under the flight deck.
  k.slab([[-44, 6], [-26, 6], [-26, 12], [-42, 12]], 6.6, 0.8, PAINT.hull, PAINT.deck).slab([[-44, 2], [-26, 2], [-26, 8.4], [-44, 8.4]], 7.4, 4, PAINT.dark);
  k.railing(-41, 11.7, -27, 11.7, 7.4).box([-33, 7.4, 9.4], [5, 0.4, 3], PAINT.deckDark);
  // Flight deck: one angular slab. Starboard has the notch and the rounded bulge, the bow is a square prow.
  const deck: [number, number][] = [
    [-54, -9], [-54, 8], [-45, 8.6], [-27, 8.6], [-27, 13], [-25.6, 14], [-16, 14], [-13.4, 13], [-12, 10.8], [-10, 10],
    [42, 10], [42, 9.4], [55, 9.4], [55, -8], [45, -8], [45, -10], [6, -10], [6, -12.4], [-14, -12.4], [-16, -10], [-44, -10],
  ];
  k.slab(deck, D - 1.5, 1.5, PAINT.hull, PAINT.deck);
  k.slab(deck.map(([x, z]) => [x * 0.985, z * 0.94]), D - 3, 1.5, PAINT.dark);
  // Working galleries one step down on both sides, with hatches, lockers and launch buttons.
  k.slab([[-13, 9], [47, 9], [47, 14.4], [43, 16], [-13, 16]], 10.1, 0.9, PAINT.hull, PAINT.deck).slab([[7, -9], [49, -9], [49, -15.4], [7, -15.4], [4, -12]], 10.4, 0.9, PAINT.hull, PAINT.deck);
  k.railing(-13, 15.9, 43, 15.9, 11).railing(7, -15.3, 49, -15.3, 11.3);
  k.slab([[-13, 15.2], [43, 15.2], [43, 16.3], [-13, 16.3]], 8.4, 0.35, PAINT.deckDark).railing(-13, 16.2, 43, 16.2, 8.7);
  for (const [x, z, y] of [[14, 13.4, 11], [17, 13.4, 11], [20, 13.4, 11], [32, -12.6, 11.3], [35, -12.6, 11.3], [38, -12.6, 11.3]])
    k.box([x, y, z], [2.1, 0.5, 1.8], PAINT.light).cylinder([x, y + 0.5, z], 0.72, 0.35, PAINT.red, 0.72, 12);
  k.box([-3, 11, 12.4], [13, 1.5, 1.6], PAINT.hull, 0.03).box([4, 11, 14], [3, 0.8, 1.6], PAINT.light, 0.1);
  for (const [x, z, sx, sz] of [[26, 13.2, 4, 2.4], [31, 13.4, 3, 2.6], [14, -13, 9, 1.4], [20, -12, 5, 1.2], [25, -13.4, 3, 1.6]]) k.box([x, z > 0 ? 11 : 11.3, z], [sx, 0.12, sz], PAINT.dark);
  k.greebles(-11, 40, 11, 12, 11, 14, 0.8).greebles(10, 46, -11.2, -10.4, 11.3, 12, 0.7);
  // Saw-tooth hangar bays: ribbed doors that lean out over triangular sills.
  for (const s of [1, -1]) for (const x of [3, 20, 36]) {
    const w = 11.5, z0 = x > 30 ? 8.6 : 9.6, out = 5.4;
    k.slab([[x - w * 0.42, s * (z0 - 2)], [x + w * 0.62, s * (z0 - 2)], [x + w * 0.5, s * (z0 + out)], [x - w * 0.42, s * (z0 + 1.2)]], 2, 0.7, PAINT.hull);
    k.quad([[x - w * 0.4, 9.8, s * (z0 + 3.4)], [x + w * 0.62, 9.8, s * (z0 + 3.4)], [x + w * 0.5, 2.7, s * (z0 + out)], [x - w * 0.42, 2.7, s * (z0 + 1.2)]], '#20262e', s < 0);
    for (let i = 0; i <= 7; i++) {
      const t = i / 7, a: Vec3 = [x - w * 0.4 + w * 1.02 * t, 9.8, s * (z0 + 3.55)], b: Vec3 = [x - w * 0.42 + w * 0.92 * t, 2.7, s * (z0 + 1.35 + (out - 1.2) * t)];
      k.beam(a, b, i % 7 ? 0.16 : 0.5, i % 7 ? PAINT.mast : PAINT.block);
    }
    k.quad([[x + w * 0.62, 9.8, s * (z0 + 3.4)], [x + w * 0.62, 9.8, s * (z0 - 2)], [x + w * 0.62, 2.7, s * (z0 - 2)], [x + w * 0.5, 2.7, s * (z0 + out)]], PAINT.hull, s < 0);
  }
  // Landing platforms on struts at both quarters.
  for (const [x, z, sx, sz] of [[-51, 11, 6, 4.4], [-45, 11.8, 6.4, 4.6], [-38.6, 12.2, 6, 4.4], [-49, -11.4, 7, 4.6], [-41.4, -12, 7, 5]]) {
    k.pad([x, D + 0.3, z], [sx, sz], PAINT.block);
    for (const d of [-1.4, 1.4]) k.box([x + d, 6.5, z - Math.sign(z) * 1.2], [0.8, 6.2, 0.8], PAINT.hull);
  }
  k.box([-47, 7.6, 10.2], [13, 2.6, 3.4], PAINT.hull, 0.05).box([-52, 8.6, 12.8], [5, 0.8, 1.2], PAINT.block).tube([-54.6, 9.4, 12.8], 0.25, 4, PAINT.dark, 6).tube([-42, 8, 14], 0.3, 5, PAINT.dark, 6);
  k.platform([-38.4, D, -13], 2, 3).mast([-38.4, D + 4, -13], 6, 0.3).radome([-46, D, -13.8], 0.7, 1);
  // Runway: seven hairlines with paired dashes, threshold bars and the lift outlines.
  for (let i = 0; i < 7; i++) {
    const z = -5.4 + i * 1.8;
    k.mark(1, D, z, 78, 0.1, '#aab2b8');
    for (let n = 0; n < 13; n++) if ((n + i) % 2) k.mark(-35 + n * 6, D, z, 1.1, 0.34, PAINT.white);
  }
  k.mark(54.4, D, 0.7, 0.6, 17.2, '#b8a637').mark(-53.4, D, -0.5, 0.6, 16.6, '#b8a637').mark(17, D, -7.6, 14, 3.6, PAINT.deckDark).mark(-20, D, 11.2, 11, 4.6, PAINT.deckDark);
  for (const z of [-1, 1]) k.beam([-9, D + 0.1, 9.9 * z], [41, D + 0.1, 9.9 * z], 0.18, PAINT.light);
  k.mark(0, D, -9.5, 60, 0.3, accent).mark(16, D, 9.4, 50, 0.3, accent);
  k.radome([-26, D, 12.6], 1.15, 0.6);
  // Bow gun platform to starboard: two mushroom decks, a fire-control screen and a red-lit director.
  k.platform([33.6, 11, 13.6], 2.5, 2.2, PAINT.deckDark).platform([37.6, 11, 14], 2.1, 1.6, PAINT.deckDark).box([35.6, 13.8, 12.6], [4, 3.2, 0.4], PAINT.block, 0, [0.2, 0.5, 0]);
  k.box([41, 11, 13.6], [2.8, 2.6, 2.4], PAINT.block, 0.08).box([41.4, 12.2, 14.8], [1.5, 0.8, 0.12], '#c23a30').radome([42, 13.6, 13], 0.6, 0.3).mast([34.4, 13.8, 13], 5, 0.18);
  k.box([45, 11, 13.6], [2.6, 1.6, 2], PAINT.light, 0.2).tube([49, 11.4, 14.4], 0.35, 8, PAINT.dark, 6, [0, -0.2, -0.06]);
  k.box([45, 11.3, -13], [4.6, 2, 3.8], PAINT.dark, 0.08).box([45, 13.3, -13], [5.4, 0.4, 4.6], PAINT.block).radome([44.6, 13.7, -13], 1.3, 0.3).tube([52, 11.8, -14.4], 0.3, 9, PAINT.dark, 6, [0, 0.2, 0]);
  // The island stands to port. Each storey is wider than the one below.
  const X = -8, Z = -9.6;
  k.box([X, D, Z], [8.6, 4.6, 5.2], PAINT.block, [-0.04, 0]).box([X + 6, D, Z + 0.4], [4, 2.6, 4], PAINT.hull, 0.04).pad([X + 6, D + 2.9, Z + 0.4], [4.8, 4.4], PAINT.block);
  k.box([X - 0.2, D + 4.6, Z], [9.4, 0.5, 6.4], PAINT.light).box([X - 0.2, D + 5.1, Z], [9, 2.2, 6], PAINT.hull, [-0.08, -0.06]);
  k.box([X - 0.2, D + 7.3, Z], [11, 0.45, 8], PAINT.light).box([X + 0.4, D + 7.75, Z], [8, 2.6, 5.8], PAINT.block, -0.05).box([X + 4.6, D + 8.4, Z], [0.3, 0.8, 5.4], PAINT.glass);
  k.box([X - 5.8, D + 7.75, Z + 1], [4, 2.4, 5], PAINT.block, 0.04).box([X, D + 10.35, Z], [9.6, 0.45, 7], PAINT.light);
  k.box([X - 1, D + 10.8, Z], [5.6, 1.8, 4.4], PAINT.hull, 0.08).lattice([X - 1, D + 12.6, Z], 3.2, 4.4);
  k.box([X + 1.4, D + 11.6, Z - 0.8], [1.6, 6.4, 2], PAINT.block, 0.08).railing(X - 4.6, Z + 3.4, X + 4.6, Z + 3.4, D + 10.8).railing(X - 5.4, Z + 3.9, X + 5, Z + 3.9, D + 7.7);
  k.radome([X + 3.6, D + 10.8, Z + 1.6], 1, 0.4).radome([X + 3.4, D + 7.75, Z + 3.1], 0.6, 0.3);
  k.shell([X + 2, D + 8.6, Z - 4], 2.6, 5).mast([X + 2.6, D + 10.8, Z - 2.6], 5.6, 0.25);
  k.greebles(X - 4, X + 4, Z - 2.8, Z + 2.8, D + 7.75, 8, 0.7);
  k.deckNumber(-46.4, D, 0.6, 10, [0, 0, -1]).deckNumber(48, D, 0.8, 10, [0, 0, -1]);
  k.number([-41, 5.6, 9.2], 2.6).number([X - 5.8, D + 9, Z + 3.65], 2).number([X, D + 2.6, Z + 2.75], 2.6).number([-41, 5.6, -9.2], 2.6, -1);
  k.ports(-24, -6, 5.6, 9.45, 5, 2.2, 0.8);
  return {
    hull: k.build(), decals: k.decals, height: 35, muzzle: { drone: [52, 14, 0] },
    parts: [{ geometry: panel(7.4, 8.4), at: [X - 1, D + 16.4, Z], motion: 'sweep', arc: 0 }],
  };
}

export function railgun(accent: string): Model {
  const k = new Kit(accent, 23), D = 6.4;
  k.loft([
    { x: -38, deck: 7.2, knuckle: 7.2, water: 6.9, y: D }, { x: -8, deck: 7.5, knuckle: 7.4, water: 7, y: D },
    { x: 14, deck: 7.4, knuckle: 7.1, water: 6.3, y: D }, { x: 25, deck: 6.6, knuckle: 5.6, water: 3.6, y: D },
    { x: 37, deck: 3.4, knuckle: 1.8, water: 0.4, y: D },
  ], -2, PAINT.hull, PAINT.deck, 5);
  // Foredeck: a thin, blunt slab that overhangs the stem, with a pale rim and the notch for the bow radome.
  k.slab([[14, 7.5], [24, 7.3], [31, 5.4], [31, 4.2], [38, 4.2], [38, -5], [27, -7.4], [14, -7.5]], D, 0.7, PAINT.light, PAINT.deck);
  k.slab([[29, 3], [29, 6.2], [37.4, 4.8], [37.4, 3]], D - 1.6, 0.4, PAINT.hull, PAINT.deckDark).radome([35, D - 1.2, 4.6], 0.95, 0.2);
  k.box([37.7, D - 0.7, -0.4], [0.9, 0.8, 9], PAINT.light);
  // Armoured belts that stand proud of the hull and rise above the deck.
  for (const s of [1, -1]) {
    k.wall([[-27, 2.6], [-9, 2.6], [-6.4, 5], [-6.4, 7], [-8, 8], [-27, 8]], s * 7.55, 0.5, PAINT.hull);
    k.wall([[7, 3.6], [15.4, 3.6], [16, 5], [15.6, 7.4], [9, 7.8], [7, 7]], s * 7.45, 0.45, PAINT.hull);
    k.box([-33, 3.6, s * 7.1], [4.4, 1.6, 0.6], PAINT.dark).box([-3.6, 1.8, s * 7.2], [3, 3.6, 0.5], PAINT.deckDark).box([-3.6, 1.8, s * 7.32], [0.2, 3.6, 0.5], PAINT.mast);
    k.box([1.4, 1.8, s * 7.1], [5.4, 3, 0.8], '#1b2027').box([1.4, 4.8, s * 7.3], [6, 0.25, 0.7], PAINT.light);
    launch(k, 1.4, 1.9, s * 6.95, 4.4);
    k.railing(-6, s * 7.3, 7, s * 7.35, D).railing(16, s * 7.3, 24, s * 7.1, D + 0.7);
    k.box([20, 4.4, s * 6.2], [0.5, 0.5, 0.8], PAINT.light);
  }
  // Quarterdeck: four framed pads, one more on the deckhouse, masts with square feet, a locker.
  k.box([-31.6, D, 0], [12, 0.8, 13.6], PAINT.hull, 0.01).mark(-31.6, D + 0.8, 0, 11.8, 13.4, PAINT.deck);
  k.pad([-35, 7.5, 5.8], [5.4, 4.2]).pad([-30, 7.3, 6.4], [5.4, 4.2]).pad([-31, 7.7, -4.6], [5.8, 4.2]).pad([-25.4, 8.6, -4.4], [6, 4.4]);
  k.box([-24.6, D, 1], [7, 3.6, 7.4], PAINT.block, 0.06).pad([-25, 10.4, 2.8], [6, 4.4]);
  for (const [x, z] of [[-37, 2.6], [-36.4, -5.2]]) k.box([x, D + 0.8, z], [1.1, 3, 1.1], PAINT.block, 0.1).platform([x, D + 3.6, z], 0.9, 0.3).mast([x, D + 4.4, z], 5.4, 0.25);
  k.box([-35, D + 0.8, -1], [2.6, 1.9, 2.4], PAINT.light, 0.06).radome([-37.2, D + 0.8, 5.4], 0.7, 0.4).radome([-35.4, D + 0.8, -6], 0.55, 0.3);
  // Splinter wall with the class number, then the citadel. The bridge juts forward on raked struts.
  for (const s of [1, -1]) k.wall([[-28, 6.4], [-21.4, 6.4], [-21.4, 10.6], [-23, 11.6], [-26.4, 11], [-28, 9]], s * 6.2, 0.5, PAINT.hull);
  k.box([-16.4, D, 0], [10, 4.4, 11.4], PAINT.block, [0.04, 0.06]).box([-17, D + 4.4, 0], [11.6, 0.4, 12.6], PAINT.light);
  k.wall([[-11.6, 6.4], [-9.6, 6.4], [-5.6, 11.2], [-11.6, 11.2]], 0, 8.4, PAINT.hull);
  for (const s of [1, -1]) k.beam([-10, 6.6, s * 4.8], [-5.2, 11.2, s * 5.4], 0.9, PAINT.light).beam([-13.6, 6.6, s * 6], [-10.4, 10.8, s * 6.2], 0.6, PAINT.block);
  k.box([-12.4, 11.2, 0], [15, 1.9, 13], PAINT.hull, [-0.03, 0]).box([-4.8, 11.9, 0], [0.3, 0.6, 11.6], PAINT.glass).box([-11, 11.9, 0], [10, 0.5, 13.1], PAINT.glass);
  k.box([-12, 13.1, 0], [16, 0.7, 13.8], PAINT.light, 0.01);
  for (let i = 0; i < 14; i++) k.box([-3.95, 13.14, -6.2 + i * 0.95], [0.12, 0.6, 0.42], PAINT.dark, 0, [0.5, 0, 0]); // hazard edge
  k.railing(-19.6, 6.7, -4.2, 6.7, 13.8).railing(-19.6, -6.7, -4.2, -6.7, 13.8);
  k.box([-13.4, 13.8, 0], [9, 2.3, 7.4], PAINT.block, 0.06).box([-8.8, 14.5, 0], [0.3, 0.8, 6.2], PAINT.glass).box([-14, 16.1, 0], [7.4, 0.45, 8.4], PAINT.light);
  k.pad([-8, 16.2, -4.2], [5.4, 4]).pad([-18, 16.2, -3.6], [5, 4]);
  k.greebles(-9, -4.6, -5.6, 5.6, 13.8, 12, 0.8).greebles(-19.4, -9, 4, 6.2, 13.8, 8, 0.8);
  // Sensor deck: two double mushrooms, the box array and the white radome on top of everything.
  for (const [x, z, h] of [[-9.6, 4.4, 2.2], [-8.6, -4.6, 5]]) { k.platform([x, 13.8, z], 1.7, h).platform([x, 14.8 + h, z], 2.1, 1.1).mast([x, 16.9 + h, z], 5, 0.22); }
  k.box([-15.4, 16.5, 0], [2.8, 3.4, 2.6], PAINT.hull, 0.14).box([-15.4, 19.6, 0], [6, 0.4, 5], PAINT.block).box([-15.2, 20, 0], [2, 1.4, 2], PAINT.mast);
  k.box([-15.2, 21.2, 0], [2.6, 2.1, 6], '#3f4146', 0, [0, 0.35, 0]);
  for (let i = 0; i < 5; i++) k.box([-13.8 + Math.sin(0.35) * (i - 2) * 1.1, 21.4, (i - 2) * 1.1], [0.2, 1.7, 0.12], PAINT.light, 0, [0, 0.35, 0]);
  k.radome([-15.2, 23.1, 0], 2.3, 0.4);
  for (const [x, y, z, r] of [[-6, 13.8, 4.6, 0.95], [-5.4, 13.8, -5, 0.95], [-17.4, 16.5, 3.2, 0.7], [-13, 16.5, -3.4, 0.7], [-20.6, 10.9, 5.4, 0.6]]) k.radome([x, y, z], r, 0.5);
  // Gun well: round pit, fan-shaped floor and the yellow traverse arc.
  const pivot = 1.4, fan: [number, number][] = [[pivot, 4.6]];
  for (let i = 0; i <= 10; i++) { const a = 0.4 - i * 0.08; fan.push([pivot + Math.cos(a) * 16.8, Math.sin(a) * 16.8]); }
  fan.push([pivot, -4.6]);
  k.slab(fan.map(([x, z]) => [x, Math.max(-6.2, Math.min(6.2, z))]), D, 0.1, PAINT.deckDark);
  for (let i = 0; i < 16; i++) { const a = -0.42 + i * 0.056; k.box([pivot + Math.cos(a) * 17, D, Math.sin(a) * 17], [0.35, 0.35, 1.02], i > 7 ? PAINT.yellow : PAINT.block, 0, [0, -a, 0]); }
  k.cylinder([pivot, D, 0], 4, 1.5, PAINT.block, 3.6, 24).cylinder([pivot, D, 0], 5.4, 0.35, PAINT.block, 5.4, 32).cylinder([pivot, D + 0.1, 0], 4.8, 0.35, PAINT.deckDark, 4.8, 32);
  k.pad([-0.6, 7, 6.3], [5, 3.8]).pad([0.4, 7, -6.2], [5, 3.8]).radome([8.4, D, 6.4], 0.85, 0.5).radome([9, D, -6.4], 0.6, 0.4);
  k.greebles(18, 34, -3.6, 3.4, D + 0.7, 14, 0.6).greebles(-8, 12, 6, 6.8, D, 7, 0.6);
  k.mark(31.4, D + 0.7, 0, 0.5, 8.6, accent).mark(-20.6, D + 0.05, 0, 0.5, 14, accent);
  k.number([-19.6, 4.7, 7.9], 5).number([-19.6, 4.7, -7.9], 5, -1).number([12, 5.6, 7.75], 2.1).number([12, 5.6, -7.75], 2.1, -1);
  k.number([-24.6, 9, 6.5], 2.2).number([-24.6, 9, -6.5], 2.2, -1);

  // The weapon, pivoting in the well: armoured cheeks, twin rails, and chevron capacitors over the muzzle half.
  const g = new Kit(accent, 5);
  g.cylinder([0, 0, 0], 3.8, 0.9, PAINT.block, 3.6, 24).box([-1, 0.9, 0], [6, 1.8, 3.8], PAINT.dark, 0.06);
  for (const s of [1, -1]) {
    g.wall([[-6.4, 0.2], [2, 0.2], [2.6, 1.4], [2.6, 5], [1.4, 6.2], [-6.4, 6.2]], s * 3, 0.4, PAINT.hull).number([-1.7, 3.6, s * 3.2], 3.4, s as 1 | -1);
    g.beam([-4, 1.4, s * 2.8], [1.4, 1.4, s * 2.8], 0.4, PAINT.light);
  }
  g.box([-2, 2.6, 0], [5.4, 2.4, 2.8], PAINT.block, 0.06).box([-1.4, 3.1, 1.5], [2.2, 1.6, 0.5], '#d9bd22').box([-0.2, 4.6, 0], [2, 0.7, 2.2], '#d9bd22', 0.1).box([1.4, 1, 1.4], [1.8, 1, 1], '#b98a1d');
  // Upper barrel: polished steel tube on a cradle. Lower rail: conduit and recoil sleds.
  g.tube([11.4, 4.1, 0], 0.85, 25, '#5f748f', 14).box([12, 2.9, 0], [25, 0.8, 1.3], PAINT.dark).tube([11, 1.8, 0.9], 0.45, 19, PAINT.light, 8).tube([11, 1.8, -0.9], 0.45, 19, PAINT.block, 8);
  g.box([8.6, 1.5, 1], [4.4, 1, 1.1], '#a9b9c9').box([12.4, 1.2, 0], [20, 0.5, 2.6], PAINT.mast);
  g.box([18, 0.8, 0], [2.2, 3.4, 2.6], '#5b4636', 0.08).box([21, 1.2, 0], [3.6, 1.8, 2.2], PAINT.dark);
  for (let i = 0; i < 14; i++) for (const s of [1, -1]) g.box([12.2 + i * 0.93, 3, s * 0.68], [0.36, 2.35, 1.7], '#dbe9f6', 0, [0, s * 0.66, 0]);
  g.box([18.6, 3, 0], [13.4, 2.1, 1.9], '#15243c').box([25.4, 2.4, 0], [1.2, 2.8, 2.5], PAINT.light, 0.04).box([26, 3.5, 0], [0.3, 1.1, 1.1], PAINT.dark);
  return {
    hull: k.build(), decals: k.decals, height: 31, muzzle: { rail: [22, 11.8, 0] },
    parts: [{ geometry: g.build(), at: [pivot, D + 1.5, 0], motion: 'aim', arc: 0.36, decals: g.decals }],
  };
}

export function destroyer(accent: string): Model {
  const k = new Kit(accent, 37), D = 5.4;
  k.loft([
    { x: -44, deck: 5, knuckle: 5, water: 4.8, y: D }, { x: -14, deck: 5.3, knuckle: 5.2, water: 4.9, y: D },
    { x: 14, deck: 5.2, knuckle: 5, water: 4.5, y: D }, { x: 30, deck: 4.3, knuckle: 3.7, water: 2.2, y: D },
    { x: 43, deck: 1.4, knuckle: 0.7, water: 0.2, y: D },
  ], -2, PAINT.hull, PAINT.deck, 5);
  // Arrow-shaped foredeck slab with yellow gutters.
  k.slab([[24, 5], [30, 5], [44, 1.7], [44, -1.7], [31, -5], [24, -5]], D, 0.55, PAINT.light, PAINT.deck);
  for (const s of [1, -1]) k.beam([31, D + 0.6, s * 4.4], [43.4, D + 0.6, s * 1.4], 0.16, '#a89a45');
  k.box([43.8, D - 0.3, 0], [0.5, 0.7, 3.6], PAINT.light);
  // Stern: winged bulwarks with the number, winch house, mooring gear.
  for (const s of [1, -1]) k.wall([[-45, 3.4], [-41, 3.4], [-40, 4.6], [-40, 8], [-42, 8.6], [-45, 8.2]], s * 5.2, 0.45, PAINT.hull);
  k.box([-42.4, D, -2.2], [3.4, 3, 3.4], PAINT.block, 0.06).box([-42.4, 8.4, -2.2], [2, 1.2, 4], PAINT.light, 0.1).radome([-42.6, D, 3.4], 0.75, 1.6).radome([-36.6, 7.6, -4], 0.8, 0.7);
  k.mast([-44, 8, 4.4], 3.6, 0.2).mast([-37.6, 7.6, -3.2], 4.6, 0.2).mast([-35.6, 7.6, -4.4], 5.4, 0.2);
  // Long deckhouse with two launch rails sunk in the roof, and the four torpedo tubes under an awning.
  k.box([-31, D, -0.4], [20, 2, 7.4], PAINT.hull, 0.01).mark(-31, D + 2, -0.4, 19.6, 7, PAINT.deck);
  for (const z of [1.4, -0.8, -3]) k.box([-31, D + 1.95, z], [19, 0.35, 0.3], PAINT.light);
  k.mark(-31, D + 2.02, 0.3, 18.6, 1.6, PAINT.dark).mark(-31, D + 2.02, -1.9, 18.6, 1.6, PAINT.dark).greebles(-38, -22, -3.6, -2.4, D + 2, 14, 1);
  for (const s of [1, -1]) {
    k.box([-32.6, 3.6, s * 4.9], [11, 3.4, 0.5], '#2a3038').box([-32.4, 7.3, s * 4.5], [11.6, 0.35, 3], PAINT.light);
    for (let i = 0; i < 4; i++) {
      const at: Vec3 = [-36.6 + i * 2.7, 5.4, s * 4.9], turn: Vec3 = [0, -s * (Math.PI / 2 - 0.12), 0];
      k.tube(at, 1.12, 3.6, PAINT.light, 16, turn).tube([at[0] + 0.1, at[1], at[2] + s * 1.3], 1.24, 0.5, PAINT.block, 16, turn);
      k.tube([at[0] + 0.2, at[1], at[2] + s * 1.86], 0.86, 0.12, '#b8392a', 16, turn);
    }
    k.box([-25, 4.2, s * 5], [4.4, 2.6, 1.6], PAINT.hull, 0.06).radome([-24.6, 6.8, s * 5], 0.95, 0.5).radome([-27, 6.6, s * 5], 0.5, 0.6);
  }
  // Raised waist, square funnel-masts, and the sloped citadel wall.
  for (const s of [1, -1]) {
    k.wall([[-22, 2.4], [-9.6, 2.4], [-8.4, 4], [-8.4, 6], [-10, 6.6], [-22, 8]], s * 5.35, 0.5, PAINT.hull);
    k.box([-19.4, 6.4, s * 5.45], [2.4, 0.9, 0.5], PAINT.dark);
    k.wall([[-19.6, D], [-11.6, D], [-12.4, 9.6], [-14, 10.4], [-19.6, 10.4]], s * 3.9, 0.4, PAINT.block);
    k.box([-9.2, 6, s * 5.2], [2.4, 0.9, 1.6], PAINT.light, 0.1).cylinder([-9.6, 6.9, s * 5.2], 0.45, 1, PAINT.white, 0.45, 10).add(new THREE.SphereGeometry(0.45, 10, 6), PAINT.white, new THREE.Matrix4().makeTranslation(-9.6, 7.9, s * 5.2));
  }
  for (const [x, z, h] of [[-22.6, 2.6, 14.4], [-18.4, -4.2, 16.4]]) {
    k.box([x, D, z], [0.95, h, 0.95], PAINT.mast, 0.12).box([x, D + h, z], [1.2, 0.35, 1.2], PAINT.dark);
    k.box([x + 0.8, D + h * 0.7, z], [1.2, 0.15, 0.15], PAINT.mast).box([x + 0.7, D + h * 0.4, z], [1, 0.15, 0.15], PAINT.mast);
  }
  k.box([-15.6, D, 0], [8, 4.4, 7], PAINT.hull, 0.02).pad([-17, 10.2, 0.6], [6, 5]).box([-13, 9.8, -2.6], [2.4, 1.6, 2], PAINT.block, 0.1);
  // Octagonal conning block, busy roof, radomes on brackets.
  k.slab([[-11.6, -3.6], [-11.6, 3.6], [-9.6, 4.8], [-5, 4.6], [-3, 2.6], [-3, -2.6], [-5, -4.6], [-9.6, -4.8]], D, 2.6, PAINT.block, PAINT.deck).slab([[-11, -2.8], [-11, 2.8], [-8, 3.4], [-5.4, 2], [-5.4, -2], [-8, -3.4]], 8, 1.7, PAINT.hull, PAINT.deck);
  k.box([-5.3, 8.6, 0], [0.25, 0.7, 3.6], PAINT.glass).box([-2.95, 6.6, 0], [0.2, 0.6, 4.6], PAINT.glass).greebles(-10.6, -6.4, -2.4, 2.4, 9.7, 26, 1).greebles(-11, -4, -4, 4, 8, 10, 0.6);
  for (const [x, y, z, r] of [[-7.2, 8, 4, 0.85], [-4.4, 8, 3, 0.85], [-4.2, 8, -3.4, 0.7], [-9, 8, -4, 0.7]]) k.radome([x, y, z], r, 0.4);
  for (let i = 0; i < 5; i++) k.box([-7.6, 5.6 + i * 0.5, 4.95 - i * 0.05], [1.2, 0.1, 0.4], PAINT.light); // ladder
  // Missile deck. Port: five racks of long tubes laid across the ship. Starboard: five racks of red-tipped quads.
  k.mark(6, D, 0, 18, 9.8, PAINT.deckDark);
  for (let i = 0; i < 5; i++) {
    const x = -0.8 + i * 3.2;
    for (let n = 0; n < 3; n++) k.tube([x + n * 0.78, D + 1.35 - n * 0.36, -2.4], 0.4, 5.4, n % 2 ? '#8b8d8c' : PAINT.light, 8, [0, Math.PI / 2 - 0.1, 0.12]);
    k.box([x + 0.9, D, -2.4], [2.4, 0.6, 4.4], PAINT.dark, 0.05);
    k.box([x + 0.9, D, 2.9], [2, 0.8, 2.4], PAINT.dark, 0.05);
    for (let n = 0; n < 4; n++) {
      const at: Vec3 = [x + (n % 2) * 0.9 + 0.4, D + 1.1 + (n > 1 ? 0.78 : 0), 2.9], turn: Vec3 = [0, -Math.PI / 2 + 0.12, 0];
      k.tube(at, 0.36, 2.8, '#8e9194', 8, turn).tube([at[0] + 0.17, at[1], at[2] + 1.42], 0.31, 0.12, '#cf5546', 8, turn);
    }
  }
  k.wall([[-9, 1.4], [-1, 1.4], [-3, 4.6], [-9.6, 4.6]], 5.15, 0.4, '#181d24').wall([[-9, 1.4], [-1, 1.4], [-3, 4.6], [-9.6, 4.6]], -5.15, 0.4, '#181d24');
  for (const s of [1, -1]) launch(k, -4.4, 1.7, s * 5, 4.4);
  // Hatches, framed helipads with a davit, and the cut-out side decks.
  for (const [x, z] of [[16, -2.8], [15.4, 3]]) k.box([x, D, z], [2.2, 0.9, 1.8], PAINT.light, 0.2).box([x, D + 0.9, z], [1.2, 0.2, 1], PAINT.dark);
  k.pad([21, D + 0.7, -2.1], [7, 4]).pad([21.4, D + 0.7, 2.4], [7, 4]);
  k.box([18.4, D, -4.6], [0.4, 2.8, 0.4], PAINT.light).box([20.4, D + 2.6, -4.6], [4.6, 0.3, 0.3], PAINT.light).box([22.6, D + 1.8, -4.6], [0.2, 0.9, 0.2], PAINT.dark);
  for (const s of [1, -1]) {
    k.box([22, 3, s * 4.7], [9, 1.9, 0.9], '#262c34').slab([[17.6, s * 4], [26.6, s * 4], [26.6, s * 5.6], [17.6, s * 6]], 2.6, 0.35, PAINT.hull, PAINT.deck);
    for (const x of [18.6, 22, 25.4]) k.box([x, 2.95, s * 5.3], [0.12, 0.06, 1.2], '#c9b53a');
    k.box([28.6, 2.8, s * 4.6], [3.8, 2.4, 2.4], PAINT.hull, 0.08).radome([28, 5.2, s * 5], 0.75, 0.3).box([29.8, 5.2, s * 4.8], [1.4, 0.5, 1], PAINT.light);
    k.railing(12, s * 5, 17, s * 4.9, D);
  }
  // Bow: the big radome on a clawed ring, whip masts, the boxed gun.
  k.cylinder([31, D + 0.5, 0], 1.6, 0.6, PAINT.dark, 1.2, 12).radome([31, D + 0.7, 0], 2.25, 0.5);
  for (let i = 0; i < 6; i++) k.box([31 + Math.cos(i * 1.05) * 1.7, D + 0.5, Math.sin(i * 1.05) * 1.7], [0.7, 0.5, 0.4], PAINT.light, 0.2, [0, -i * 1.05, 0]);
  k.mast([28.6, D + 0.5, -2.6], 6, 0.2).mast([27.2, 5.2, 4.2], 5, 0.2).radome([33.4, D + 0.5, -3.2], 0.75, 0.8).box([32.6, D + 0.5, -2.8], [1.4, 1, 1], PAINT.block, 0.1);
  k.mark(26.3, D + 0.55, 0, 0.4, 8, accent).mark(-20.9, D + 0.05, 0, 0.4, 10, accent);
  k.number([6, 2.9, 5.35], 4.7).number([6, 2.9, -5.35], 4.7, -1).number([-42.6, 6.1, 5.5], 2.4).number([-42.6, 6.1, -5.5], 2.4, -1).number([-15.6, 8.2, 4.2], 2.1).number([-15.6, 8.2, -4.2], 2.1, -1);
  const gun = new Kit(accent);
  gun.box([0, 0, 0], [2.6, 2, 2.4], PAINT.light, [0.08, 0.05]).box([1.4, 0.8, 0], [0.4, 0.8, 1], PAINT.dark).tube([3.6, 1.2, 0], 0.2, 4.6, PAINT.mast, 8);
  return {
    hull: k.build(), decals: k.decals, height: 23, muzzle: { missile: [6, 7, 0], gun: [41, 7.2, 0] },
    parts: [{ geometry: panel(6, 6, 0.86), at: [-13, 11, -2.4], motion: 'sweep', arc: 0 }, { geometry: gun.build(), at: [36, D + 0.5, 0], motion: 'aim', arc: 2.4 }],
  };
}
