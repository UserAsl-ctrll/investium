import * as THREE from 'three';
import type { Team, Unit, UnitType } from '../sim/types';
import { SPECS, type World } from '../sim/world';
import { angleDelta } from '../sim/geometry';
import { buildModel, resourceRig, type Model } from '../models/ships';
import type { Decal, Vec3 } from '../models/kit';
import { digitTexture, platingMaps } from './textures';
import { waveHeight } from './glsl/shared';
import type { Atmosphere } from './atmosphere';
import { hullMaterial } from './hullMaterial';

export const HULL_LAYER = 1;
export const TEAM_COLOR = ['#8fc4ff', '#ff5a46'] as const;
const PAINT: { tint: string; accent: string }[] = [{ tint: '#ffffff', accent: '#8a9198' }, { tint: '#b9aca6', accent: '#b5281c' }];
const CAPACITY = 48, DIGITS = 1400;

interface Batch { model: Model; hull: THREE.InstancedMesh; parts: THREE.InstancedMesh[]; count: number }
/** Heave, pitch and roll with their velocities. `slam` is how deep the bow is buried, in metres. */
interface Float { y: number; vy: number; pitch: number; vp: number; roll: number; vr: number; slam: number }
interface Wreck { unit: Unit; age: number; roll: number }

/** Draws every ship through instancing: one batch per class and team, one more for all hull numbers. */
export class Vessels {
  readonly group = new THREE.Group();
  readonly rigs: THREE.InstancedMesh;
  wrecks: Wreck[] = [];
  readonly navLights: THREE.Points;
  readonly models: Record<UnitType, Model>;
  private batches = new Map<string, Batch>();
  private digits: THREE.InstancedMesh;
  private digitIndex: THREE.InstancedBufferAttribute;
  private digitCount = 0;
  private lightCount = 0;
  private turretAim = new Map<number, number>();
  private m = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private poseMatrix = new THREE.Matrix4();
  private alpha = 1;
  private time = 0;

  private floats = new Map<number, Float>();

  constructor(atmosphere: Atmosphere) {
    const maps = platingMaps();
    const hulls = PAINT.map((p) => hullMaterial(p.tint, maps, atmosphere, true));
    const fittings = PAINT.map((p) => hullMaterial(p.tint, maps, atmosphere, false));
    const instanced = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const mesh = new THREE.InstancedMesh(g, m, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.layers.set(HULL_LAYER);
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    this.models = {} as Record<UnitType, Model>;
    for (const type of Object.keys(SPECS) as UnitType[]) for (const team of [0, 1] as Team[]) {
      const model = buildModel(type, PAINT[team].accent);
      const n = type === 'base' ? 2 : CAPACITY;
      if (team === 0) this.models[type] = model;
      this.batches.set(type + team, {
        model, count: 0, hull: instanced(model.hull, hulls[team], n),
        parts: model.parts.map((p) => instanced(p.geometry, fittings[team], n)),
      });
    }
    this.rigs = instanced(resourceRig(), hulls[0], 8);

    const quad = new THREE.PlaneGeometry(0.62, 1);
    this.digitIndex = new THREE.InstancedBufferAttribute(new Float32Array(DIGITS), 1).setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute('aDigit', this.digitIndex);
    const stencil = new THREE.MeshStandardMaterial({
      map: digitTexture(), color: '#dfe6ea', transparent: true, depthWrite: false, roughness: 0.8,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    stencil.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDigit;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (0.14 + vMapUv.x * 0.72 + aDigit) * 0.1;');
    };
    this.digits = instanced(quad, stencil, DIGITS);
    this.digits.castShadow = false;

    const lights = new THREE.BufferGeometry();
    lights.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAPACITY * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    lights.setAttribute('color', new THREE.BufferAttribute(new Float32Array(CAPACITY * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.navLights = new THREE.Points(lights, new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0 }, uScale: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 color; varying vec3 vC; uniform float uScale; void main(){ vC=color; vec4 p=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*p; gl_PointSize=max(2.0, 3.2*uScale/-p.z); }',
      fragmentShader: 'varying vec3 vC; uniform float uPower; void main(){ float d=length(gl_PointCoord-0.5)*2.0; gl_FragColor=vec4(vC*uPower*9.0*pow(max(0.0,1.0-d),2.0),1.0); }',
    }));
    this.navLights.frustumCulled = false;
  }

  /** Interpolated x, z, heading for this frame. */
  pose = (u: Unit): [number, number, number] => [
    u.px + (u.x - u.px) * this.alpha, u.pz + (u.z - u.pz) * this.alpha, u.ph + angleDelta(u.ph, u.h) * this.alpha,
  ];

  /** World position of a weapon mount. */
  muzzle(u: Unit, kind: keyof Model['muzzle'], out = new THREE.Vector3()): THREE.Vector3 {
    const at: Vec3 = this.batches.get(u.type + u.team)!.model.muzzle[kind] ?? [0, 8, 0];
    const h = kind === 'rail' ? this.turretAim.get(u.id) ?? u.h : u.h;
    return out.set(u.x + Math.cos(h) * at[0] - Math.sin(h) * at[2], at[1], u.z + Math.sin(h) * at[0] + Math.cos(h) * at[2]);
  }

  /**
   * Buoyancy: the sea is sampled under the bow, stern and both beams. The four heights give the
   * attitude the hull is pushed toward, and a damped spring moves it there with the inertia of its length.
   */
  private float(u: Unit, x: number, z: number, h: number, dt: number): Float {
    let f = this.floats.get(u.id);
    const c = Math.cos(h), s = Math.sin(h), L = u.spec.length * 0.42, B = u.spec.beam * 0.5, t = this.time;
    const bow = waveHeight(x + c * L, z + s * L, t), stern = waveHeight(x - c * L, z - s * L, t);
    const starboard = waveHeight(x - s * B, z + c * B, t), port = waveHeight(x + s * B, z - c * B, t);
    const y = (bow + stern + starboard + port) / 4;
    const pitch = Math.atan2(bow - stern, 2 * L) + Math.min(0.035, u.speed * 0.0014);
    const roll = -Math.atan2(starboard - port, 2 * B) * 0.7 + angleDelta(u.ph, u.h) * u.speed * 0.25;
    if (!f) this.floats.set(u.id, (f = { y, vy: 0, pitch, vp: 0, roll, vr: 0, slam: 0 }));
    const w = 2.6 / Math.sqrt(u.spec.length / 30), step = Math.min(dt, 0.05);
    const spring = (at: number, v: number, goal: number, k: number, zeta: number) => v + (k * k * (goal - at) - 2 * zeta * k * v) * step;
    f.vy = spring(f.y, f.vy, y, w, 0.5); f.y += f.vy * step;
    f.vp = spring(f.pitch, f.vp, pitch, w, 0.35); f.pitch += f.vp * step;
    f.vr = spring(f.roll, f.vr, roll, w * 0.8, 0.22); f.roll += f.vr * step;
    f.slam = Math.max(0, bow - f.y - Math.sin(f.pitch) * L) * Math.min(1, u.speed / 10);
    return f;
  }

  slam = (u: Unit): number => this.floats.get(u.id)?.slam ?? 0;

  private setPose(u: Unit, dt: number, sink = 0, roll = 0): void {
    const [x, z, h] = this.pose(u);
    const f = u.type === 'base' ? null : this.float(u, x, z, h, dt);
    const e = new THREE.Euler((f?.roll ?? 0) + roll, -h, (f?.pitch ?? 0) - sink * 0.012, 'YZX');
    this.poseMatrix.makeRotationFromEuler(e).setPosition(x, (f?.y ?? 0) - sink, z);
  }

  private draw(u: Unit): void {
    const batch = this.batches.get(u.type + u.team)!;
    if (batch.count >= batch.hull.instanceMatrix.count) return;
    const i = batch.count++;
    batch.hull.setMatrixAt(i, this.poseMatrix);
    const previous = this.turretAim.get(u.id) ?? u.h;
    const aim = previous + angleDelta(previous, u.aim) * 0.12;
    this.turretAim.set(u.id, aim);
    batch.model.parts.forEach((p, n) => {
      const off = p.motion === 'spin' ? -this.time * 0.9 - u.id : p.motion === 'sweep' ? -0.75 + Math.sin(this.time * 0.35 + u.id) * 0.5 : -Math.max(-p.arc, Math.min(p.arc, angleDelta(u.h, aim)));
      this.local.makeRotationY(off).setPosition(...p.at);
      batch.parts[n].setMatrixAt(i, this.m.multiplyMatrices(this.poseMatrix, this.local));
      if (p.decals) this.stencil(u, p.decals, this.m.clone());
    });
    this.stencil(u, batch.model.decals, this.poseMatrix);
    this.addLights(u, batch.model.height);
  }

  private stencil(u: Unit, decals: Decal[], on: THREE.Matrix4): void {
    const text = String(u.number).padStart(2, '0');
    const basis = new THREE.Matrix4();
    for (const d of decals) for (let k = 0; k < 2; k++) {
      if (this.digitCount >= DIGITS) break;
      const normal = new THREE.Vector3().crossVectors(d.right, d.up);
      const at = d.at.clone().addScaledVector(d.right, (k - 0.5) * d.size * 0.72).addScaledVector(normal, 0.05);
      basis.makeBasis(d.right, d.up, normal).scale(new THREE.Vector3(d.size, d.size, d.size)).setPosition(at);
      this.digits.setMatrixAt(this.digitCount, this.m.multiplyMatrices(on, basis));
      this.digitIndex.setX(this.digitCount++, Number(text[k]));
    }
  }

  private addLights(u: Unit, height: number): void {
    const pos = this.navLights.geometry.getAttribute('position'), col = this.navLights.geometry.getAttribute('color');
    const L = u.spec.length, B = u.spec.beam;
    const blink = (this.time * 0.8 + u.id * 0.37) % 1 < 0.12 ? 1.6 : 0.15;
    const list: [number, number, number, number, number, number][] = u.type === 'base'
      ? [[0, height, 0, blink * 2, 0.2, 0.1], [-60, 46, 46, 1, 0.75, 0.4], [60, 46, 46, 1, 0.75, 0.4], [60, 46, -46, 1, 0.75, 0.4]]
      : [[L * 0.1, height * 0.55, -B * 0.5, 1, 0.08, 0.05], [L * 0.1, height * 0.55, B * 0.5, 0.05, 1, 0.3], [-L * 0.48, 7, 0, 0.8, 0.8, 0.75], [-L * 0.1, height, 0, blink, blink * 0.9, blink * 0.8]];
    const v = new THREE.Vector3();
    for (const [x, y, z, r, g, b] of list) {
      if (this.lightCount >= pos.count) return;
      v.set(x, y, z).applyMatrix4(this.poseMatrix);
      pos.setXYZ(this.lightCount, v.x, v.y, v.z);
      col.setXYZ(this.lightCount++, r, g, b);
    }
  }

  sink(unit: Unit): void { this.wrecks.push({ unit, age: 0, roll: (unit.id % 2 ? 1 : -1) * 0.5 }); }

  reset(): void { this.wrecks = []; this.floats.clear(); this.turretAim.clear(); }

  update(world: World, visible: (u: Unit) => boolean, alpha: number, time: number, dt: number, night: number, scale: number): void {
    this.alpha = alpha; this.time = time;
    this.digitCount = this.lightCount = 0;
    for (const b of this.batches.values()) b.count = 0;
    for (const u of world.units.values()) if (visible(u)) { this.setPose(u, dt); this.draw(u); }
    this.wrecks = this.wrecks.filter((w) => {
      w.age += dt;
      const k = Math.min(1, w.age / 9);
      this.setPose(w.unit, dt, k * k * (w.unit.type === 'base' ? 90 : 14 + w.unit.spec.beam), w.roll * k * (w.unit.type === 'base' ? 0.3 : 1));
      this.draw(w.unit);
      return w.age < 9;
    });
    world.points.forEach((p, i) => this.rigs.setMatrixAt(i, this.m.makeTranslation(p.x, 0, p.z)));
    this.rigs.count = world.points.length;
    this.rigs.instanceMatrix.needsUpdate = true;
    for (const b of this.batches.values()) for (const mesh of [b.hull, ...b.parts]) {
      mesh.count = b.count;
      mesh.visible = b.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.digits.count = this.digitCount;
    this.digits.instanceMatrix.needsUpdate = this.digitIndex.needsUpdate = true;
    const g = this.navLights.geometry;
    g.setDrawRange(0, this.lightCount);
    g.getAttribute('position').needsUpdate = g.getAttribute('color').needsUpdate = true;
    const uniforms = (this.navLights.material as THREE.ShaderMaterial).uniforms;
    uniforms.uPower.value = night;
    uniforms.uScale.value = scale;
    this.navLights.visible = night > 0.01;
  }
}
