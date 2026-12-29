import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Area, Theatre } from '../sim/types';
import { MAP } from '../sim/world';
import { elevation, noise } from '../sim/terrain';
import { hullClip } from './hullMaterial';
import { HULL_LAYER } from './vessels';
import type { Atmosphere } from './atmosphere';

const W = 512, H = 336, GRID = 60;
const TREES = 360, ROCKS = 140;

/** Deformed ball with flat shading: the building block of both trees and rocks. */
function lump(detail: number, seed: number, rough: number, color: string, scale: [number, number, number], at: [number, number, number]): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (noise(p.getX(i) * 2.1 + seed, p.getZ(i) * 2.1 + p.getY(i) * 1.7) - 0.5) * rough;
    p.setXYZ(i, p.getX(i) * k * scale[0] + at[0], p.getY(i) * k * scale[1] + at[1], p.getZ(i) * k * scale[2] + at[2]);
  }
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  const c = new THREE.Color(color), colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.62 + 0.38 * Math.min(1, Math.max(0, (p.getY(i) - at[1]) / scale[1] + 0.7)); colors.set([c.r * k, c.g * k, c.b * k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Everything the terrain draws: the depth map the water reads, and the islands with their trees and rocks. */
export class Islands {
  readonly group = new THREE.Group();
  /** Ground height in metres over the whole map, for the ocean shader. */
  readonly seabed: THREE.DataTexture;
  /** Half size of the area the depth map covers. */
  readonly extent = new THREE.Vector2(MAP.radiusX * 1.06, MAP.radiusZ * 1.06);
  /** Points on the waterline, where surf throws spray. */
  shore: { x: number; z: number }[] = [];
  private ground: THREE.MeshStandardMaterial;
  private trees: THREE.InstancedMesh;
  private rocks: THREE.InstancedMesh;
  private meshes: THREE.Mesh[] = [];
  private loaded = '';

  constructor(atmosphere: Atmosphere) {
    this.seabed = new THREE.DataTexture(new Uint16Array(W * H), W, H, THREE.RedFormat, THREE.HalfFloatType);
    this.seabed.minFilter = this.seabed.magFilter = THREE.LinearFilter;
    this.ground = this.material(atmosphere, true);
    const plants = this.material(atmosphere, false);
    const tree = mergeGeometries([
      lump(1, 1, 0.9, '#3f5a2c', [2.7, 2, 2.6], [0, 2.4, 0]), lump(0, 5, 0.9, '#4d6a33', [1.8, 1.5, 1.9], [1.5, 3.3, 0.8]), lump(0, 9, 0.9, '#35502a', [1.7, 1.4, 1.6], [-1.3, 2.7, -1.1]),
    ]), rock = lump(0, 3, 1.3, '#6d6a62', [1.9, 1.3, 1.5], [0, 0, 0]);
    this.trees = new THREE.InstancedMesh(tree, plants, TREES);
    this.rocks = new THREE.InstancedMesh(rock, plants, ROCKS);
    for (const m of [this.trees, this.rocks]) this.prepare(m);
  }

  private prepare(m: THREE.Mesh): void {
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = !(m instanceof THREE.InstancedMesh);
    m.layers.set(HULL_LAYER);
    this.group.add(m);
  }

  /** Painted by height and slope: wet sand, beach, scrub, bare rock. */
  private material(atmosphere: Atmosphere, terrain: boolean): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, vertexColors: !terrain });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uClip: hullClip, uSea: atmosphere.uniforms.uSea });
      const instance = terrain ? '' : ' * instanceMatrix';
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSite, vUp;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSite = (modelMatrix${instance} * vec4(position, 1.0)).xyz; vUp = normal;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSite, vUp; uniform float uClip; uniform sampler2D uSea;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uClip > 0.5 && vSite.y < -0.2) discard;')
        .replace('#include <normal_fragment_maps>', terrain ? /* glsl */`#include <normal_fragment_maps>
          vec3 bump = vec3(texture2D(uSea, vSite.xz / 17.0 + vSite.y * 0.05).rg - 0.5, texture2D(uSea, vSite.zy / 11.0).r - 0.5) + vec3(texture2D(uSea, vSite.xz / 4.9).rg - 0.5, texture2D(uSea, vSite.xy / 4.1).g - 0.5) * 0.7;
          normal = normalize(normal + (viewMatrix * vec4(bump.x, bump.z, bump.y, 0.0)).xyz * smoothstep(1.5, 5.0, vSite.y) * 1.1);` : '#include <normal_fragment_maps>')
        .replace('#include <color_fragment>', terrain ? /* glsl */`#include <color_fragment>
          float y = vSite.y, big = texture2D(uSea, vSite.xz / 97.0).a, mid = texture2D(uSea, vSite.xz / 23.0).a, fine = texture2D(uSea, vSite.xz / 5.3).a;
          float layers = texture2D(uSea, vec2(dot(vSite.xz, vec2(0.7)) / 90.0, y / 26.0 + big * 0.2)).a;
          float flatness = normalize(vUp).y;
          vec3 sand = mix(vec3(0.5, 0.42, 0.29), vec3(0.62, 0.54, 0.39), mid);
          vec3 stone = mix(vec3(0.15, 0.145, 0.135), vec3(0.36, 0.34, 0.3), layers * 0.7 + fine * 0.4);
          vec3 scrub = mix(vec3(0.075, 0.115, 0.04), vec3(0.19, 0.23, 0.085), mid * 0.7 + fine * 0.45);
          vec3 ground = mix(sand, scrub, smoothstep(2.4, 4.2, y + (big - 0.5) * 6.0 + (fine - 0.5) * 2.0));
          ground = mix(ground, stone, smoothstep(0.82, 0.62, flatness + (fine - 0.5) * 0.35 + (mid - 0.5) * 0.3) * smoothstep(1.0, 3.0, y));
          ground *= mix(0.5, 1.0, smoothstep(0.3, 1.5, y + (mid - 0.5))); // swash keeps the lowest sand wet
          diffuseColor.rgb = ground * (0.8 + 0.4 * fine);` : /* glsl */`#include <color_fragment>
          diffuseColor.rgb *= (0.7 + 0.6 * texture2D(uSea, vSite.xz / 3.1 + vSite.y * 0.2).a) * mix(0.45, 1.0, smoothstep(0.0, 1.2, vSite.y));`);
    };
    m.customProgramCacheKey = () => (terrain ? 'land' : 'plants');
    return m;
  }

  load(theatre: Theatre): void {
    const { shoals, islands } = theatre, key = JSON.stringify([shoals, islands]);
    if (key === this.loaded) return;
    this.loaded = key;
    const data = this.seabed.image.data as unknown as Uint16Array;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++)
      data[j * W + i] = THREE.DataUtils.toHalfFloat(elevation(theatre, ((i + 0.5) / W * 2 - 1) * this.extent.x, ((j + 0.5) / H * 2 - 1) * this.extent.y));
    this.seabed.needsUpdate = true;

    for (const m of this.meshes) { this.group.remove(m); m.geometry.dispose(); }
    this.shore = [];
    this.meshes = islands.map((area) => { const m = new THREE.Mesh(this.land(theatre, area), this.ground); this.prepare(m); return m; });
    this.scatter(theatre);
  }

  private land(theatre: Theatre, area: Area): THREE.BufferGeometry {
    const size = area.r * 2.7, n = GRID + 1, g = new THREE.PlaneGeometry(size, size, GRID, GRID).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position'), index: number[] = [];
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + area.x, elevation(theatre, p.getX(i) + area.x, p.getZ(i) + area.z), p.getZ(i) + area.z);
    const y = (i: number) => p.getY(i);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1, top = Math.max(y(a), y(b), y(c), y(d));
      if (top < -2) continue;
      if (top > 0 && Math.min(y(a), y(b), y(c), y(d)) < 0) this.shore.push({ x: p.getX(a), z: p.getZ(a) });
      index.push(a, c, b, b, c, d);
    }
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }

  private scatter(theatre: Theatre): void {
    let seed = 77;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const put = (mesh: THREE.InstancedMesh, x: number, y: number, z: number, s: number) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, rnd() * 6.28), new THREE.Vector3(s, s * (0.8 + rnd() * 0.4), s));
      mesh.setMatrixAt(mesh.count++, m);
    };
    this.trees.count = this.rocks.count = 0;
    const share = theatre.islands.reduce((sum, i) => sum + i.r * i.r, 0);
    for (const i of theatre.islands) for (let n = 0, tries = 0; n < (TREES * i.r * i.r) / share && tries < 900; tries++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * i.r, x = i.x + Math.cos(a) * d, z = i.z + Math.sin(a) * d, y = elevation(theatre, x, z);
      const slope = Math.abs(elevation(theatre, x + 2, z) - y) + Math.abs(elevation(theatre, x, z + 2) - y);
      if (y < 4 || slope > 2.6 || noise(x / 30, z / 30) < 0.4) continue;
      put(this.trees, x, y - 0.6, z, 0.7 + rnd() * 0.7);
      n++;
    }
    for (let n = 0; this.shore.length && n < ROCKS; n++) {
      const s = this.shore[Math.floor(rnd() * this.shore.length)], x = s.x + (rnd() - 0.5) * 12, z = s.z + (rnd() - 0.5) * 12, y = elevation(theatre, x, z);
      if (y > -2.5) put(this.rocks, x, y + 0.2, z, 0.5 + rnd() * rnd() * 1.9);
    }
    this.trees.instanceMatrix.needsUpdate = this.rocks.instanceMatrix.needsUpdate = true;
  }
}
