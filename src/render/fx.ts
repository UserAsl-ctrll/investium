import * as THREE from 'three';
import type { SimEvent, Unit } from '../sim/types';
import type { World } from '../sim/world';
import { altitude } from '../sim/combat';
import { droneGeometry } from '../models/ships';
import type { Vessels } from './vessels';
import type { Atmosphere } from './atmosphere';

const POOL = 3000, SHOTS = 260, BEAMS = 24;
interface Spawn {
  x: number; y: number; z: number; vx?: number; vy?: number; vz?: number;
  life: number; from: number; to: number; color: THREE.Color; /** 0 smoke .. 1 light */ glow: number; gravity?: number; drag?: number;
}
const COLORS = {
  smoke: new THREE.Color('#2b2d31'), steam: new THREE.Color('#aebac4'), water: new THREE.Color('#d8e6ef'),
  fire: new THREE.Color(9, 3.2, 0.7), flash: new THREE.Color(14, 9, 4.5), spark: new THREE.Color(12, 6, 1.6), rail: new THREE.Color(2.4, 7, 16),
};

/** Particle layer. Motion is computed on the GPU; the CPU only writes a particle once, when it is born. */
export class Effects {
  readonly group = new THREE.Group();
  shake = 0;
  /** Reduced motion: no lens pulse. */
  calm = false;
  /** 0..1 pulse for the lens after a heavy hit. */
  aberration = 0;
  /** Where breakers hit land. */
  shore: { x: number; z: number }[] = [];
  onBlast: (x: number, y: number, z: number) => void = () => {};
  onChurn: (x: number, z: number, radius: number, strength: number) => void = () => {};
  private geometry = new THREE.InstancedBufferGeometry();
  private attrs: Record<string, THREE.InstancedBufferAttribute> = {};
  private cursor = 0;
  private uniforms = { uNow: { value: 0 } };
  private shells: THREE.InstancedMesh;
  private missiles: THREE.InstancedMesh;
  private drones: THREE.InstancedMesh;
  private beams: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; age: number; life: number; width: number; from: THREE.Vector3; to: THREE.Vector3; base: THREE.Color }[] = [];
  private now = 0;
  private trailClock = 0;

  constructor(private vessels: Vessels, atmosphere: Atmosphere) {
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, size] of [['aBirth', 4], ['aVel', 4], ['aLook', 4], ['aColor', 4]] as const) {
      this.attrs[name] = new THREE.InstancedBufferAttribute(new Float32Array(POOL * size), size).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, this.attrs[name]);
    }
    g.instanceCount = POOL;
    const particles = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uSunColor: atmosphere.uniforms.uSunColor, uHorizon: atmosphere.uniforms.uHorizon, uSea: atmosphere.uniforms.uSea },
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        attribute vec4 aBirth, aVel, aLook, aColor; uniform float uNow;
        varying vec2 vUv; varying vec4 vColor; varying float vK, vSeed;
        void main() {
          float age = uNow - aVel.w, k = age / max(aLook.x, 0.001);
          vK = k; vUv = position.xy; vColor = aColor; vSeed = fract(aBirth.w * 7.31);
          if (k < 0.0 || k >= 1.0 || aLook.x <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float drag = 1.6, move = (1.0 - exp(-drag * age)) / drag;
          vec3 p = aBirth.xyz + aVel.xyz * move + vec3(age * 1.8, -0.5 * aLook.w * age * age, age * 0.9);
          float size = mix(aLook.y, aLook.z, sqrt(k)), a = vSeed * 6.28 + age * (vSeed - 0.5);
          vec4 v = viewMatrix * vec4(p, 1.0);
          v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
          v.z += size * 0.6;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSunColor, uHorizon; uniform sampler2D uSea;
        varying vec2 vUv; varying vec4 vColor; varying float vK, vSeed;
        void main() {
          float d = length(vUv); if (d > 1.0) discard;
          float n = texture2D(uSea, vUv * 0.09 + vSeed * 3.7).a;
          float puff = smoothstep(1.0, 0.25, d + (n - 0.5) * 1.5);
          float light = pow(1.0 - d, 2.0) * (1.0 - vK);
          vec3 shaded = vColor.rgb * (uHorizon * 0.6 + uSunColor * 0.22 * (0.7 + 0.5 * vUv.y));
          float alpha = puff * pow(1.0 - vK, 1.4) * 0.75 * (1.0 - vColor.a);
          gl_FragColor = vec4(mix(shaded * alpha, vColor.rgb * light, vColor.a), alpha);
        }`,
    }));
    particles.frustumCulled = false;
    particles.renderOrder = 5;

    const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(geo, mat, SHOTS);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.count = 0;
      return m;
    };
    this.shells = instanced(new THREE.BoxGeometry(7, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(10, 6.5, 2.4) }));
    this.missiles = instanced(new THREE.CylinderGeometry(0.35, 0.5, 5, 6).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e8edf0', roughness: 0.6 }));
    this.drones = instanced(droneGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    this.missiles.castShadow = this.drones.castShadow = true;
    this.group.add(particles, this.shells, this.missiles, this.drones);

    const beam = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2);
    for (let i = 0; i < BEAMS; i++) {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(beam, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      mesh.visible = false; mesh.frustumCulled = false;
      this.group.add(mesh);
      this.beams.push({ mesh, age: 1, life: 0, width: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), base: new THREE.Color() });
    }
  }

  private spawn(s: Spawn): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % POOL;
    this.attrs.aBirth.setXYZW(i, s.x, s.y, s.z, Math.random());
    this.attrs.aVel.setXYZW(i, s.vx ?? 0, s.vy ?? 0, s.vz ?? 0, this.now);
    this.attrs.aLook.setXYZW(i, s.life, s.from, s.to, s.gravity ?? 0);
    this.attrs.aColor.setXYZW(i, s.color.r, s.color.g, s.color.b, s.glow);
  }

  private burst(n: number, x: number, y: number, z: number, speed: number, up: number, make: () => Omit<Spawn, 'x' | 'y' | 'z'>): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random());
      this.spawn({ x: x + Math.cos(a) * r, y, z: z + Math.sin(a) * r, vx: Math.cos(a) * r * speed, vz: Math.sin(a) * r * speed, vy: up * (0.4 + Math.random()), ...make() });
    }
  }

  private beam(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color, width: number, life: number): void {
    const b = this.beams.reduce((o, c) => (c.age / (c.life || 1) > o.age / (o.life || 1) ? c : o));
    b.from.copy(from); b.to.copy(to); b.base.copy(color);
    b.width = width; b.life = life; b.age = 0;
    b.mesh.position.lerpVectors(from, to, 0.5);
    b.mesh.lookAt(to);
    b.mesh.visible = true;
  }

  explosion(x: number, y: number, z: number, power: number): void {
    // Smoke first: later particles draw on top.
    this.burst(Math.round(5 * power), x, y, z, 8 * power, 9, () => ({ life: 1.8 + Math.random() * 2, from: 3 * power, to: 9 * power, color: COLORS.smoke, glow: 0 }));
    this.spawn({ x, y: y + 2, z, life: 0.22, from: 7 * power, to: 13 * power, color: COLORS.flash, glow: 1 });
    this.burst(Math.round(5 * power), x, y, z, 14 * power, 9, () => ({ life: 0.5 + Math.random() * 0.4, from: 2.5 * power, to: 6 * power, color: COLORS.fire, glow: 1 }));
    this.burst(Math.round(6 * power), x, y, z, 26 * power, 22, () => ({ life: 0.6 + Math.random() * 0.6, from: 0.7, to: 0.3, color: COLORS.spark, glow: 1, gravity: 24 }));
  }

  private splash(x: number, z: number, power: number): void {
    this.burst(10, x, 0.5, z, 6, 22 * power, () => ({ life: 0.9 + Math.random() * 0.5, from: 1.2, to: 4.5 * power, color: COLORS.water, glow: 0, gravity: 26 }));
  }

  /** Turns simulation events into light, smoke and water. `seen` hides what the player cannot see. */
  handle(e: SimEvent, world: World, seen: (u: Unit) => boolean): void {
    if (e.kind === 'fire') {
      const u = world.units.get(e.unit);
      if (!u) return;
      const at = this.vessels.muzzle(u, e.weapon === 'torpedo' ? 'missile' : e.weapon);
      const c = Math.cos(e.aim), s = Math.sin(e.aim);
      if (e.weapon === 'rail') {
        const to = new THREE.Vector3(e.tx, 7, e.tz);
        this.beam(at, to, COLORS.rail, 0.9, 0.55);
        this.spawn({ x: at.x, y: at.y, z: at.z, life: 0.25, from: 12, to: 22, color: COLORS.rail, glow: 1 });
        this.burst(9, at.x, at.y, at.z, 16, 3, () => ({ life: 1 + Math.random(), from: 2, to: 8, color: COLORS.steam, glow: 0 }));
        this.onBlast(at.x, at.y, at.z);
        // Ionised air rolls back along the rails and the blast lifts a skirt of spray.
        this.burst(14, at.x, 1, at.z, 34, 7, () => ({ life: 0.9 + Math.random() * 0.5, from: 1, to: 5, color: COLORS.water, glow: 0, gravity: 14 }));
        this.burst(8, at.x, at.y, at.z, 20, 10, () => ({ life: 0.35 + Math.random() * 0.3, from: 0.6, to: 0.2, color: COLORS.rail, glow: 1 }));
        this.shake = Math.max(this.shake, 0.7);
      } else if (e.weapon === 'gun') {
        this.spawn({ x: at.x, y: at.y, z: at.z, vx: c * 10, vz: s * 10, life: 0.12, from: 3, to: 5, color: COLORS.flash, glow: 1 });
        this.spawn({ x: at.x, y: at.y, z: at.z, vx: c * 14, vz: s * 14, life: 1, from: 1.4, to: 4.5, color: COLORS.steam, glow: 0 });
      } else if (e.weapon === 'torpedo') {
        this.splash(at.x, at.z, 0.8);
      } else if (e.weapon === 'missile') {
        this.spawn({ x: at.x, y: at.y, z: at.z, life: 0.4, from: 5, to: 9, color: COLORS.flash, glow: 1 });
        this.burst(12, at.x, at.y, at.z, 12, 8, () => ({ life: 2 + Math.random(), from: 2, to: 8, color: COLORS.steam, glow: 0 }));
      }
    } else if (e.kind === 'impact') {
      if (e.hit) this.explosion(e.x, 6, e.z, e.power);
      else this.splash(e.x, e.z, e.power);
      this.onChurn(e.x, e.z, 5 + 6 * e.power, 0.8);
      if (e.power >= 3) this.aberration = this.calm ? 0 : 1; // railgun strike
    } else if (e.kind === 'intercept') {
      this.beam(new THREE.Vector3(e.fx, 12, e.fz), new THREE.Vector3(e.x, e.alt, e.z), COLORS.spark, 0.22, 0.09);
    } else if (e.kind === 'death') {
      const u = e.unit;
      if (seen(u)) this.vessels.sink(u);
      const n = u.type === 'base' ? 26 : 3 + u.spec.length / 14;
      for (let i = 0; i < n; i++) {
        const f = (Math.random() - 0.5) * u.spec.length, w = u.type === 'base' ? (Math.random() - 0.5) * 90 : 0;
        this.explosion(u.x + Math.cos(u.h) * f + w, u.type === 'base' ? 20 + Math.random() * 30 : 7, u.z + Math.sin(u.h) * f + w, 1.2 + u.spec.length / 60);
      }
      this.splash(u.x, u.z, 2.2);
      this.onChurn(u.x, u.z, u.spec.length * 0.6, 1);
      this.aberration = this.calm ? 0 : 1;
      this.shake = Math.max(this.shake, u.type === 'base' ? 3 : 0.6 + u.spec.length / 70);
    }
  }

  private damageSmoke(u: Unit, x: number, z: number, burning: boolean): void {
    const f = ((u.id * 37) % 10) / 10 - 0.5, L = u.spec.length * 0.6;
    const px = x + Math.cos(u.h) * f * L, pz = z + Math.sin(u.h) * f * L, y = u.type === 'base' ? 46 : 9;
    const k = u.type === 'base' ? 2.6 : 1;
    this.spawn({ x: px, y, z: pz, vx: 3, vy: 9, vz: 1, life: 4 + Math.random() * 2, from: 1.8 * k, to: 11 * k, color: COLORS.smoke, glow: 0 });
    if (burning) this.spawn({ x: px + Math.random() * 3, y, z: pz, vy: 7, life: 0.6, from: 2.6 * k, to: 1.2, color: COLORS.fire, glow: 1 });
  }

  /** Light spray where the swell meets platform legs and beaches. */
  private surf(world: World): void {
    const throwUp = (x: number, z: number, up: number) => this.burst(3, x, 0.6, z, 4, up, () => ({ life: 0.9 + Math.random() * 0.4, from: 0.5, to: 2.4, color: COLORS.water, glow: 0, gravity: 15 }));
    if (this.shore.length && Math.random() < 0.6) { const s = this.shore[Math.floor(Math.random() * this.shore.length)]; throwUp(s.x, s.z, 6); }
    for (const u of world.units.values()) if (u.type === 'base' && Math.random() < 0.3)
      throwUp(u.x + (Math.random() < 0.5 ? -38 : 38) + (Math.random() - 0.5) * 24, u.z + (Math.random() < 0.5 ? -40 : 40), 5);
    if (world.points.length && Math.random() < 0.25) { const p = world.points[Math.floor(Math.random() * world.points.length)]; throwUp(p.x + 8, p.z - 6, 3); }
  }

  update(world: World, seen: (u: Unit) => boolean, now: number, alpha: number, dt: number): void {
    this.now = this.uniforms.uNow.value = now;
    this.shake *= Math.exp(-dt * 5);
    this.aberration *= Math.exp(-dt * 7);
    this.trailClock -= dt;
    const emit = this.trailClock <= 0;
    if (emit) this.trailClock = 0.07;

    const counts = { shell: 0, missile: 0, drone: 0 };
    const meshes = { shell: this.shells, missile: this.missiles, drone: this.drones };
    if (emit) this.surf(world);
    const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YZX');
    for (const p of world.projectiles) {
      if (p.kind === 'torpedo') { // only its bubbles reach the surface
        if (emit && p.delay <= 0) for (let i = 0; i < 2; i++) this.spawn({ x: p.x - Math.cos(p.h) * i * 1.5, y: 0.5, z: p.z - Math.sin(p.h) * i * 1.5, life: 2.6, from: 1, to: 2.6, color: COLORS.water, glow: 0 });
        continue;
      }
      if (p.delay > 0 || counts[p.kind] >= SHOTS) continue;
      const x = p.px + (p.x - p.px) * alpha, z = p.pz + (p.z - p.pz) * alpha, y = altitude(p);
      const tilt = p.kind === 'shell' ? Math.cos((p.age / p.flight) * Math.PI) * 0.3 : p.kind === 'missile' ? 0.5 * Math.max(0, 1 - p.age) : 0;
      e.set(0, -p.h, tilt);
      meshes[p.kind].setMatrixAt(counts[p.kind]++, m.makeRotationFromEuler(e).setPosition(x, y, z));
      if (emit && p.kind === 'missile') {
        this.spawn({ x, y, z, life: 1.9, from: 1.5, to: 3.8, color: COLORS.steam, glow: 0 });
        this.spawn({ x, y, z, life: 0.14, from: 2.4, to: 1.4, color: COLORS.fire, glow: 1 });
      }
    }
    for (const k of ['shell', 'missile', 'drone'] as const) {
      meshes[k].count = counts[k];
      meshes[k].visible = counts[k] > 0;
      meshes[k].instanceMatrix.needsUpdate = true;
    }

    if (emit) for (const u of world.units.values()) {
      if (!seen(u)) continue;
      const hp = u.hp / u.spec.hp;
      const [x, z] = this.vessels.pose(u);
      if (hp < 0.6 && Math.random() < 0.75 - hp) this.damageSmoke(u, x, z, hp < 0.35);
      // Bow spray at speed, heavier when the bow digs into a wave.
      const slam = this.vessels.slam(u);
      if (u.speed > 14 && Math.random() < 0.3 + slam) {
        const side = Math.random() < 0.5 ? -1 : 1, bow = u.spec.length * 0.45;
        this.spawn({
          x: x + Math.cos(u.h) * bow, y: 1.5, z: z + Math.sin(u.h) * bow, vx: -Math.sin(u.h) * side * 9 + Math.cos(u.h) * 8, vz: Math.cos(u.h) * side * 9 + Math.sin(u.h) * 8,
          vy: 6 + slam * 5, life: 0.8 + slam * 0.3, from: 0.6, to: 2.4, color: COLORS.water, glow: 0, gravity: 16,
        });
      }
    }
    for (const w of this.vessels.wrecks) if (emit && w.age < 6 && Math.random() < 0.7) {
      const f = (Math.random() - 0.5) * w.unit.spec.length * 0.8;
      this.spawn({ x: w.unit.x + Math.cos(w.unit.h) * f, y: 3, z: w.unit.z + Math.sin(w.unit.h) * f, vy: 12, life: 5, from: 3, to: 16, color: COLORS.smoke, glow: 0 });
      if (Math.random() < 0.3) this.explosion(w.unit.x + Math.cos(w.unit.h) * f, 4, w.unit.z + Math.sin(w.unit.h) * f, 0.8);
    }

    for (const b of this.beams) {
      if (!b.mesh.visible) continue;
      b.age += dt;
      const k = b.age / b.life;
      if (k >= 1) { b.mesh.visible = false; continue; }
      const w = b.width * (1 - k * 0.7);
      b.mesh.scale.set(w, w, b.from.distanceTo(b.to));
      b.mesh.material.color.copy(b.base).multiplyScalar((1 - k) ** 2);
    }
    for (const a of Object.values(this.attrs)) a.needsUpdate = true;
  }
}
