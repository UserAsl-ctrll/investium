import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PAINT = {
  hull: '#7b828b', deck: '#6b6a68', deckDark: '#4c4e51', block: '#838a93', light: '#9ba1a6', mast: '#59606a', keel: '#7a3228',
  dark: '#262d36', white: '#eef2f4', yellow: '#d6bb1e', red: '#c03a28', orange: '#d8661f', glass: '#16222f',
  stripe: '#c9dcf0',
};

/** Text-free number placement: centre, reading direction, up direction and height. */
export interface Decal { at: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; size: number }
export interface Section { x: number; deck: number; knuckle: number; water: number; y: number }
export type Vec3 = [number, number, number];

const TILE = 26; // metres covered by one repeat of the panel texture

/**
 * Small hard-surface modelling kit. Every call adds painted geometry in ship space
 * (+x bow, +y up, +z starboard); build() merges it all into a single draw call.
 */
export class Kit {
  readonly decals: Decal[] = [];
  private parts: THREE.BufferGeometry[] = [];
  private seed: number;
  constructor(readonly accent: string, seed = 1) { this.seed = seed; }

  random(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  add(source: THREE.BufferGeometry, color: string, matrix?: THREE.Matrix4, grounded = false): this {
    const g = source.index ? source.toNonIndexed() : source.clone();
    if (matrix) g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const c = new THREE.Color(color);
    const colors = new Float32Array(pos.count * 3);
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
      // Box-projected UVs keep panel lines the same real size on every part.
      if (ny > nx && ny > nz) { uvs[i * 2] = x / TILE; uvs[i * 2 + 1] = z / TILE; }
      else if (nx > nz) { uvs[i * 2] = z / TILE; uvs[i * 2 + 1] = y / TILE; }
      else { uvs[i * 2] = x / TILE; uvs[i * 2 + 1] = y / TILE; }
      // Baked occlusion: walls darken toward whatever they stand on.
      const k = grounded && ny < 0.6 ? 0.5 + 0.5 * Math.min(1, (y - min.y) / Math.max(0.1, max.y - min.y)) : 1;
      colors[i * 3] = c.r * k; colors[i * 3 + 1] = c.g * k; colors[i * 3 + 2] = c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.parts.push(g);
    return this;
  }

  private place(at: Vec3, rot: Vec3 = [0, 0, 0]): THREE.Matrix4 {
    return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at);
  }

  /** Box standing on `at` (bottom centre). `taper` shrinks the roof for sloped stealth walls. */
  box(at: Vec3, size: Vec3, color: string, taper: number | [number, number] = 0, rot?: Vec3): this {
    const [tx, tz] = typeof taper === 'number' ? [taper, taper] : taper;
    const g = new THREE.BoxGeometry(...size).toNonIndexed();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) * (1 - tx)); p.setZ(i, p.getZ(i) * (1 - tz));
    }
    g.translate(0, size[1] / 2, 0);
    g.computeVertexNormals();
    return this.add(g, color, this.place(at, rot), true);
  }

  cylinder(at: Vec3, radius: number, height: number, color: string, top = radius, sides = 12, rot?: Vec3): this {
    const g = new THREE.CylinderGeometry(top, radius, height, sides);
    g.translate(0, height / 2, 0);
    return this.add(g, color, this.place(at, rot));
  }

  /** Horizontal tube along x (rot turns it). */
  tube(at: Vec3, radius: number, length: number, color: string, sides = 10, rot?: Vec3): this {
    const g = new THREE.CylinderGeometry(radius, radius, length, sides);
    g.rotateZ(Math.PI / 2);
    return this.add(g, color, this.place(at, rot));
  }

  radome(at: Vec3, r: number, pedestal = r * 0.6): this {
    this.cylinder(at, r * 0.55, pedestal, PAINT.block, r * 0.5, 8);
    const g = new THREE.SphereGeometry(r, r > 3 ? 24 : 12, r > 3 ? 16 : 8);
    return this.add(g, PAINT.white, this.place([at[0], at[1] + pedestal + r * 0.8, at[2]]));
  }

  mast(at: Vec3, height: number, r = 0.35): this {
    r *= 0.75;
    this.cylinder(at, r, height, PAINT.mast, r * 0.35, 5);
    this.box([at[0], at[1] + height * 0.62, at[2]], [r, r, r * 9], PAINT.mast);
    return this.box([at[0], at[1] + height * 0.8, at[2]], [r, r, r * 6], PAINT.mast);
  }

  /** Guard rail along a deck edge, from (x0, z0) to (x1, z1). */
  railing(x0: number, z0: number, x1: number, z1: number, y: number): this {
    const l = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0), n = Math.max(2, Math.round(l / 3.2));
    for (const h of [0.6, 1.15]) this.box([(x0 + x1) / 2, y + h, (z0 + z1) / 2], [l, 0.09, 0.09], PAINT.light, 0, [0, a, 0]);
    for (let i = 0; i <= n; i++) this.box([x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n], [0.1, 1.2, 0.1], PAINT.light);
    return this;
  }

  /** Mushroom platform: a narrow stem under a wide sensor deck. */
  platform(at: Vec3, r: number, stem: number, color = PAINT.block): this {
    this.cylinder(at, r * 0.42, stem, PAINT.dark, r * 0.5, 8);
    this.cylinder([at[0], at[1] + stem, at[2]], r * 0.7, 0.7, color, r, 10);
    return this.cylinder([at[0], at[1] + stem + 0.7, at[2]], r, 0.35, PAINT.light, r, 10);
  }

  /** Row of dark ports along both flanks. */
  ports(x0: number, x1: number, y: number, z: number, n: number, w = 1.1, h = 0.55): this {
    for (let i = 0; i < n; i++) for (const s of [1, -1]) this.box([x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y, s * z], [w, h, 0.25], PAINT.glass);
    return this;
  }

  /** Framed landing pad: dark chamfered plate, thin rim, tapering underside. `size` is a radius or [length, width]. */
  pad(at: Vec3, size: number | [number, number], rim = '#a99a3c'): this {
    const [l, w] = typeof size === 'number' ? [size * 1.8, size * 1.8] : size, c = Math.min(l, w) * 0.24;
    const ring = (k: number): [number, number][] => {
      const x = l / 2 - k, z = w / 2 - k;
      return [[-x, -z + c], [-x, z - c], [-x + c, z], [x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z]].map(([px, pz]) => [at[0] + px, at[2] + pz]);
    };
    this.slab(ring(0.5), at[1] - 0.35, 0.35, PAINT.dark).slab(ring(0), at[1], 0.28, rim);
    return this.slab(ring(0.24), at[1] + 0.05, 0.27, PAINT.deckDark);
  }

  private prism(shape: [number, number][], depth: number): THREE.BufferGeometry {
    return new THREE.ExtrudeGeometry(new THREE.Shape(shape.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
  }

  /** Horizontal plate with any outline ([x, z] corners), standing on height `y`. */
  slab(outline: [number, number][], y: number, h: number, side: string, top = side): this {
    this.add(this.prism(outline.map(([x, z]) => [x, -z]), h).rotateX(-Math.PI / 2), side, this.place([0, y, 0]));
    if (top === side) return this;
    const cap = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    return this.add(cap, top, this.place([0, y + h + 0.03, 0]));
  }

  /** Upright plate with any profile ([x, y] corners), centred on `z`. */
  wall(profile: [number, number][], z: number, thick: number, color: string): this {
    return this.add(this.prism(profile, thick), color, this.place([0, 0, z - thick / 2]));
  }

  /** Single four-cornered face. */
  quad(p: [Vec3, Vec3, Vec3, Vec3], color: string, flip = false): this {
    const [a, b, c, d] = flip ? [p[3], p[2], p[1], p[0]] : p, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...d, ...c, ...a, ...c, ...b]), 3));
    g.computeVertexNormals();
    return this.add(g, color);
  }

  /** Square bar between two points. */
  beam(a: Vec3, b: Vec3, w: number, color: string): this {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), l = from.distanceTo(to);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(from).normalize()));
    return this.add(new THREE.BoxGeometry(l, w, w), color, m.setPosition(from.add(to).multiplyScalar(0.5)));
  }

  /** Four-legged braced tower standing on `at`. */
  lattice(at: Vec3, w: number, h: number, color = PAINT.mast): this {
    const c: [number, number][] = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, z]) => [at[0] + (x * w) / 2, at[2] + (z * w) / 2]);
    c.forEach(([x, z], i) => {
      const [nx, nz] = c[(i + 1) % 4];
      this.beam([x, at[1], z], [x, at[1] + h, z], 0.35, color).beam([x, at[1], z], [nx, at[1] + h / 2, nz], 0.2, color).beam([nx, at[1] + h / 2, nz], [x, at[1] + h, z], 0.2, color);
    });
    return this;
  }

  /** Upright half-cylinder antenna, open side forward. */
  shell(at: Vec3, r: number, h: number): this {
    return this.add(new THREE.CylinderGeometry(r, r, h, 12, 1, true, Math.PI * 0.9, Math.PI * 0.9).translate(0, h / 2, 0), PAINT.mast, this.place(at));
  }

  /** Flat painted marking on a deck. */
  mark(x: number, y: number, z: number, sx: number, sz: number, color: string): this {
    const g = new THREE.PlaneGeometry(sx, sz);
    g.rotateX(-Math.PI / 2);
    return this.add(g, color, this.place([x, y + 0.12, z]));
  }

  /** Hull or deck slab swept through cross-sections from stern to bow. */
  loft(sections: Section[], bottom: number, side: string, deck: string, keel = 0): this {
    const quads = (pick: (s: Section) => [Vec3, Vec3]): Float32Array => {
      const v: number[] = [];
      for (let i = 0; i < sections.length - 1; i++) {
        const [a, b] = pick(sections[i]);
        const [d, c] = pick(sections[i + 1]);
        v.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
      return new Float32Array(v);
    };
    const skin = (data: Float32Array, color: string) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(data, 3));
      g.computeVertexNormals();
      this.add(g, color);
    };
    const knuckle = (s: Section) => bottom + (s.y - bottom) * 0.55;
    skin(quads((s) => [[s.x, s.y, -s.deck], [s.x, s.y, s.deck]]), deck);
    for (const k of [1, -1]) {
      const order = (a: Vec3, b: Vec3): [Vec3, Vec3] => (k > 0 ? [a, b] : [b, a]);
      skin(quads((s) => order([s.x, s.y, k * s.deck], [s.x, knuckle(s), k * s.knuckle])), side);
      skin(quads((s) => order([s.x, knuckle(s), k * s.knuckle], [s.x, bottom, k * s.water])), side);
      if (keel) skin(quads((s) => order([s.x, bottom, k * s.water], [s.x * 0.96, bottom - keel, k * s.water * 0.45])), PAINT.keel);
    }
    for (const [s, dir] of [[sections[0], -1], [sections.at(-1)!, 1]] as [Section, number][]) {
      const ring: Vec3[] = [
        [s.x, s.y, -s.deck], [s.x, s.y, s.deck], [s.x, knuckle(s), s.knuckle],
        [s.x, bottom, s.water], [s.x, bottom, -s.water], [s.x, knuckle(s), -s.knuckle],
      ];
      const v: number[] = [];
      for (let i = 1; i < 5; i++) dir > 0 ? v.push(...ring[0], ...ring[i], ...ring[i + 1]) : v.push(...ring[0], ...ring[i + 1], ...ring[i]);
      skin(new Float32Array(v), side);
    }
    return this;
  }

  /** Scatter of small lockers, vents and hatches inside a deck rectangle. */
  greebles(x0: number, x1: number, z0: number, z1: number, y: number, n: number, max = 2): this {
    const paints = [PAINT.block, PAINT.hull, PAINT.dark, PAINT.light, PAINT.deckDark];
    for (let i = 0; i < n; i++) {
      const s = 0.35 + this.random() * max;
      const at: Vec3 = [x0 + this.random() * (x1 - x0), y, z0 + this.random() * (z1 - z0)];
      if (this.random() < 0.2) this.cylinder(at, s * 0.4, s * 0.8, paints[i % 5], s * 0.3, 7);
      else this.box(at, [s * (0.6 + this.random()), s * (0.3 + this.random() * 0.7), s * (0.5 + this.random())], paints[i % 5], 0.12);
    }
    return this;
  }

  deckNumber(x: number, y: number, z: number, size: number, facing: Vec3 = [1, 0, 0]): this {
    const right = new THREE.Vector3(...facing);
    this.decals.push({ at: new THREE.Vector3(x, y + 0.2, z), right, up: new THREE.Vector3(right.z, 0, -right.x), size });
    return this;
  }

  /** Hull number on an upright face; `side` 1 faces starboard, -1 port. */
  number(at: Vec3, size: number, side: 1 | -1 = 1): this {
    this.decals.push({ at: new THREE.Vector3(at[0], at[1], at[2] + side * 0.06), right: new THREE.Vector3(side, 0, 0), up: new THREE.Vector3(0, 1, 0), size });
    return this;
  }

  /** Same number stencilled on both flanks. */
  sideNumbers(x: number, y: number, z: number, size: number, lean = 0): this {
    for (const k of [1, -1]) this.decals.push({
      at: new THREE.Vector3(x, y, k * (z + 0.15)), right: new THREE.Vector3(k, 0, 0),
      up: new THREE.Vector3(0, 1, k * lean).normalize(), size,
    });
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
}
