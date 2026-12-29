import * as THREE from 'three';
import type { Unit } from '../sim/types';
import type { World } from '../sim/world';
import { FULLSCREEN_VERTEX } from './glsl/shared';

const SHIPS = 96, SAMPLES = 44, STAMPS = 160;
const WAKE_LIFE = 11, BURSTS = 8;

interface Trail { x: number[]; z: number[]; nx: number[]; nz: number[]; t: number[]; s: number[]; slot: number; alive: boolean; beam: number; length: number }

const PLACE = /* glsl */`uniform vec3 uFrame; vec4 place(vec2 xz){ return vec4((xz.x - uFrame.x) / uFrame.z, -(xz.y - uFrame.y) / uFrame.z, 0.0, 1.0); }`;

/**
 * Water state map: a top-down picture of what hulls do to the sea around the camera.
 * R foam · G aerated water (glows turquoise) · B darkness under and beside hulls.
 * The ocean shader reads it, so wakes sit on the waves and are lit like the rest of the water.
 */
export class SurfaceMap {
  readonly target: THREE.WebGLRenderTarget;
  /** x, z of the centre and half size, in metres. */
  readonly frame = { value: new THREE.Vector3(0, 0, 500) };
  /** Foam that lingers: last frame's residue, reprojected, spread and faded, plus what was stirred up now. */
  readonly residue = { value: null as THREE.Texture | null };
  private history: THREE.WebGLRenderTarget[];
  private lastFrame = new THREE.Vector3(0, 0, 1);
  private bursts: THREE.Vector4[] = Array.from({ length: BURSTS }, () => new THREE.Vector4(0, 0, 1, 0));
  private burstCount = 0;
  private dissipate: THREE.ShaderMaterial;
  private dissipateScene = new THREE.Scene();
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private trails = new Map<number, Trail>();
  private free = Array.from({ length: SHIPS }, (_, i) => SHIPS - 1 - i);
  private ribbon: THREE.BufferGeometry;
  private position: THREE.BufferAttribute;
  private data: THREE.BufferAttribute;
  private stamps: THREE.InstancedBufferGeometry;
  private stampA: THREE.InstancedBufferAttribute;
  private stampB: THREE.InstancedBufferAttribute;

  constructor(size: number) {
    this.target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.target.texture.anisotropy = 4;
    this.history = [0, 1].map(() => new THREE.WebGLRenderTarget(size / 2, size / 2, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.dissipate = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        uPrevious: { value: null }, uSurface: { value: this.target.texture }, uFrame: this.frame, uLast: { value: this.lastFrame },
        uDt: { value: 0 }, uBursts: { value: this.bursts },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D uPrevious, uSurface; uniform vec3 uFrame, uLast; uniform float uDt; uniform vec4 uBursts[${BURSTS}];
        void main() {
          vec2 p = uFrame.xy + vec2(vUv.x - 0.5, 0.5 - vUv.y) * uFrame.z * 2.0;
          vec2 q = (p - uLast.xy) / (uLast.z * 2.0); vec2 uv = vec2(q.x + 0.5, 0.5 - q.y);
          float old = 0.0;
          if (max(abs(q.x), abs(q.y)) < 0.5) {
            float s = 0.9 * uDt / uLast.z * 2.0;
            old = texture2D(uPrevious, uv).r * 0.6 + 0.1 * (texture2D(uPrevious, uv + vec2(s, 0.0)).r + texture2D(uPrevious, uv - vec2(s, 0.0)).r
              + texture2D(uPrevious, uv + vec2(0.0, s)).r + texture2D(uPrevious, uv - vec2(0.0, s)).r);
          }
          float foam = max(old * exp(-uDt / 7.0), texture2D(uSurface, vUv).r * 0.42);
          for (int i = 0; i < ${BURSTS}; i++) if (uBursts[i].w > 0.0) foam = max(foam, uBursts[i].w * smoothstep(uBursts[i].z, uBursts[i].z * 0.35, distance(p, uBursts[i].xy)));
          gl_FragColor = vec4(foam, 0.0, 0.0, 1.0);
        }`,
    });
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const quad = new THREE.Mesh(triangle, this.dissipate);
    quad.frustumCulled = false;
    this.dissipateScene.add(quad);
    const blending = {
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    } as const;

    const n = SHIPS * SAMPLES * 2;
    this.position = new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.data = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    for (let s = 0; s < SHIPS; s++) for (let i = 0; i < SAMPLES - 1; i++) {
      const a = (s * SAMPLES + i) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.ribbon = new THREE.BufferGeometry();
    this.ribbon.setAttribute('aXZ', this.position);
    this.ribbon.setAttribute('aWake', this.data);
    this.ribbon.setIndex(index);
    const wake = new THREE.Mesh(this.ribbon, new THREE.ShaderMaterial({
      uniforms: { uFrame: this.frame }, ...blending,
      vertexShader: `${PLACE} attribute vec2 aXZ; attribute vec4 aWake; varying vec4 vWake; void main(){ vWake = aWake; gl_Position = place(aXZ); }`,
      // v across (-w..w metres), age 0..1, strength, half width
      fragmentShader: /* glsl */`
        varying vec4 vWake;
        void main() {
          float w = max(vWake.w, 0.01), v = abs(vWake.x) / w, fade = 1.0 - vWake.y;
          float arm = smoothstep(0.7, 0.9, v) * (1.0 - smoothstep(0.92, 1.0, v));
          arm *= smoothstep(0.0, 0.07, vWake.y);
          arm *= 0.88 + 0.12 * sin(vWake.y * 150.0 - v * 14.0); // Kelvin wavelets along each arm
          float churn = 1.0 - smoothstep(0.12, 0.5, v);
          float foam = arm * pow(fade, 1.1) * 0.95 + churn * (pow(fade, 4.0) * 0.9 + 0.3 * fade);
          float air = (1.0 - smoothstep(0.3, 0.95, v)) * pow(fade, 1.6);
          gl_FragColor = vec4(foam, air, 0.0, 1.0) * vWake.z;
        }`,
    }));

    this.stamps = new THREE.InstancedBufferGeometry();
    this.stamps.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.stamps.setIndex([0, 1, 2, 0, 2, 3]);
    this.stampA = new THREE.InstancedBufferAttribute(new Float32Array(STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.stampB = new THREE.InstancedBufferAttribute(new Float32Array(STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.stamps.setAttribute('aPose', this.stampA);
    this.stamps.setAttribute('aShape', this.stampB);
    const hulls = new THREE.Mesh(this.stamps, new THREE.ShaderMaterial({
      uniforms: { uFrame: this.frame }, ...blending,
      vertexShader: `${PLACE} attribute vec4 aPose, aShape; varying vec2 vP; varying vec4 vShape;
        void main(){ vShape = aShape; vP = position.xy * vec2(aShape.x * 1.3 + 6.0, aShape.y + aShape.x * 0.42 + 6.0);
          gl_Position = place(aPose.xy + mat2(aPose.z, aPose.w, -aPose.w, aPose.z) * vP); }`,
      // shape: half length, half beam, speed 0..1, 1 = square pillar
      fragmentShader: /* glsl */`
        varying vec2 vP; varying vec4 vShape;
        void main() {
          float hl = vShape.x, hb = vShape.y, s = vShape.z, y = abs(vP.y);
          float taper = pow(clamp((vP.x / hl - 0.2) / 0.8, 0.0, 1.0), 1.8);
          float w = hb * (1.0 - taper);
          vec2 q = vShape.w > 0.5 ? abs(vP) - vec2(hl, hb) : vec2(abs(vP.x) - hl, y - w);
          float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
          float skirt = exp(-max(d, 0.0) / (0.6 + 1.3 * s)) * (0.34 + 0.4 * s);
          float back = hl - vP.x;
          float arm = y - (hb * 0.25 + 0.2 * back);
          float bow = back > 0.0 && vShape.w < 0.5
            ? exp(-arm * arm / (1.5 + back * 0.05)) * s * exp(-back / (hl * 1.7)) : 0.0;
          float shade = 1.0 - smoothstep(-0.5, hb * 0.9 + 2.0, d);
          float edge = (1.0 - smoothstep(0.85, 1.0, y / (hb + hl * 0.42 + 6.0)));
          gl_FragColor = vec4(max(skirt, bow) * edge, bow * 0.7 * edge, shade * edge, 1.0);
        }`,
    }));
    wake.frustumCulled = hulls.frustumCulled = false;
    this.scene.add(wake, hulls);
  }

  /** Churns a patch of water white: shell splashes, explosions, sinking ships. */
  burst(x: number, z: number, radius: number, strength: number): void {
    this.bursts[this.burstCount++ % BURSTS].set(x, z, radius, strength);
  }

  private track(u: Unit, x: number, z: number, h: number, now: number): void {
    let t = this.trails.get(u.id);
    if (!t) {
      const slot = this.free.pop();
      if (slot === undefined) return;
      t = { x: [], z: [], nx: [], nz: [], t: [], s: [], slot, alive: true, beam: u.spec.beam, length: u.spec.length };
      this.trails.set(u.id, t);
    }
    t.alive = true;
    const strength = Math.min(1, u.speed / 14) ** 0.8;
    const sx = x - Math.cos(h) * u.spec.length * 0.46, sz = z - Math.sin(h) * u.spec.length * 0.46;
    // Sample 0 rides the stern; older ones are dropped behind at even spacing.
    const step = Math.max(3.5, u.spec.speed * WAKE_LIFE / (SAMPLES - 3));
    const far = t.x.length < 2 || Math.hypot(t.x[1] - sx, t.z[1] - sz) > step;
    const put = (i: number) => { t.x[i] = sx; t.z[i] = sz; t.nx[i] = -Math.sin(h); t.nz[i] = Math.cos(h); t.t[i] = now; t.s[i] = strength; };
    if (far) for (const list of [t.x, t.z, t.nx, t.nz, t.t, t.s]) { list.unshift(0); if (list.length > SAMPLES) list.pop(); }
    put(0);
  }

  /** `pose` returns the interpolated transform the renderer is drawing. */
  update(world: World, now: number, visible: (u: Unit) => boolean, pose: (u: Unit) => [number, number, number], slam: (u: Unit) => number): void {
    for (const t of this.trails.values()) t.alive = false;
    let n = 0;
    const stamp = (x: number, z: number, h: number, hl: number, hb: number, s: number, square: number) => {
      if (n >= STAMPS) return;
      this.stampA.setXYZW(n, x, z, Math.cos(h), Math.sin(h));
      this.stampB.setXYZW(n++, hl, hb, s, square);
    };
    for (const u of world.units.values()) {
      if (u.type === 'base') {
        for (const x of [-38, 38]) for (const z of [-30, 30]) stamp(u.x + x, u.z + z, 0, 12.5, 10.5, 0.3, 1);
        continue;
      }
      if (!visible(u)) continue;
      const [x, z, h] = pose(u);
      this.track(u, x, z, h, now);
      stamp(x, z, h, u.spec.length * 0.51, u.spec.beam * 0.5, Math.min(1.2, u.speed / 18 + slam(u) * 0.45), 0);
    }
    for (const p of world.points) for (const [x, z] of [[-8, -6], [8, -6], [0, 9]]) stamp(p.x + x, p.z + z, 0, 2.3, 2.3, 0.2, 1);
    this.stamps.instanceCount = n;
    this.stampA.needsUpdate = this.stampB.needsUpdate = true;

    const xz = this.position.array as Float32Array, d = this.data.array as Float32Array;
    for (const [id, t] of this.trails) {
      const last = t.x.length - 1;
      if (!t.alive && now - t.t[0] > WAKE_LIFE) {
        d.fill(0, t.slot * SAMPLES * 8, (t.slot + 1) * SAMPLES * 8);
        xz.fill(0, t.slot * SAMPLES * 4, (t.slot + 1) * SAMPLES * 4);
        this.free.push(t.slot);
        this.trails.delete(id);
        continue;
      }
      let run = 0;
      for (let i = 0; i < SAMPLES; i++) {
        const k = Math.min(i, last);
        if (i && i <= last) run += Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]);
        const age = i > last ? 1 : Math.min(1, (now - t.t[k]) / WAKE_LIFE);
        const w = t.beam * 0.42 + t.length * 0.09 + run * 0.13;
        for (let e = 0; e < 2; e++) {
          const v = (t.slot * SAMPLES + i) * 2 + e, side = (e ? 1 : -1) * w;
          xz[v * 2] = t.x[k] + t.nx[k] * side; xz[v * 2 + 1] = t.z[k] + t.nz[k] * side;
          d[v * 4] = side; d[v * 4 + 1] = age; d[v * 4 + 2] = t.s[k] * Math.max(0, Math.min(1, (last - i) / 8)); d[v * 4 + 3] = w;
        }
      }
    }
    this.position.needsUpdate = this.data.needsUpdate = true;
  }

  render(renderer: THREE.WebGLRenderer, x: number, z: number, half: number, dt: number): void {
    this.lastFrame.copy(this.frame.value);
    const texel = (half * 2) / this.target.width;
    this.frame.value.set(Math.round(x / texel) * texel, Math.round(z / texel) * texel, half);
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    if (dt === 0 && this.lastFrame.equals(this.frame.value)) return;
    const [from, to] = this.history;
    this.dissipate.uniforms.uPrevious.value = from.texture;
    this.dissipate.uniforms.uDt.value = dt;
    renderer.setRenderTarget(to);
    renderer.render(this.dissipateScene, this.camera);
    this.history.reverse();
    this.residue.value = to.texture;
    for (const b of this.bursts) b.w = 0;
    this.burstCount = 0;
  }
}
