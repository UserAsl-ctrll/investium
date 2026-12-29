import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Atmosphere } from './atmosphere';
import { ATMOSPHERE, FULLSCREEN_VERTEX, MAX_AREAS } from './glsl/shared';

const HAZES = 3;

const DEPTH = /* glsl */`
uniform sampler2D uDepth; uniform mat4 uInvProjection; uniform vec2 uTexel;
vec3 viewAt(vec2 uv) {
  uv = (floor(uv / uTexel) + 0.5) * uTexel; // sample and reconstruct at the same texel centre
  vec4 p = uInvProjection * vec4(vec3(uv, textureLod(uDepth, uv, 0.0).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

/** Half resolution: ambient occlusion plus ray-marched haze with sun shafts. */
const ATMOS_FRAGMENT = /* glsl */`
varying vec2 vUv;
${ATMOSPHERE} ${DEPTH}
uniform mat4 uCameraWorld; uniform vec3 uEye; uniform float uFocal, uRadius;
uniform vec3 uFogBanks[${MAX_AREAS}];
float occlusion(vec3 p, float jitter) {
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  float px = min(uFocal * uRadius / -p.z, 60.0), sum = 0.0;
  for (int i = 0; i < 12; i++) {
    float r = (float(i) + 0.5) / 12.0, a = 2.39996 * float(i) + jitter * 6.283;
    vec3 v = viewAt(vUv + vec2(cos(a), sin(a)) * r * px * uTexel) - p;
    float d = length(v) + 0.001;
    sum += max(0.0, dot(n, v) / d - 0.12) * smoothstep(uRadius * 1.6, uRadius * 0.3, d);
  }
  return clamp(1.0 - sum / 12.0 * 2.6, 0.0, 1.0);
}
float haze(vec3 p) {
  float low = 0.00022 * exp(-p.y / 30.0), bank = 0.0;
  for (int i = 0; i < ${MAX_AREAS}; i++) bank = max(bank, 1.0 - smoothstep(0.3, 1.0, distance(p.xz, uFogBanks[i].xy) / uFogBanks[i].z));
  float n = cloudNoise(p.xz * 0.0021 + vec2(uTime * 0.0016, p.y * 0.0012));
  return low * (0.6 + n) + bank * smoothstep(0.3, 0.62, n) * 0.013 * exp(-p.y / 24.0);
}
void main() {
  float depth = textureLod(uDepth, vUv, 0.0).r, jitter = bayer(gl_FragCoord.xy);
  vec3 view = viewAt(vUv);
  vec3 dir = mat3(uCameraWorld) * normalize(view);
  float far = depth >= 1.0 ? 5000.0 : length(view);
  float ao = depth >= 1.0 ? 1.0 : occlusion(view, jitter);
  // March only through the slab where haze lives.
  const float TOP = 80.0; const int STEPS = 14;
  float a = 0.0, b = far;
  if (abs(dir.y) > 0.0001) {
    float t0 = (TOP - uEye.y) / dir.y, t1 = -uEye.y / dir.y;
    a = max(0.0, min(t0, t1)); b = min(far, max(t0, t1));
  }
  float scatter = 0.0, through = 1.0;
  if (b > a) {
    float len = min(b - a, 2500.0) / float(STEPS);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = uEye + dir * (a + (float(i) + jitter) * len);
      float d = haze(p) * len;
      float beam = cloudLight(p.xz - uSunDir.xz / uSunDir.y * p.y);
      scatter += through * d * (0.35 + 0.95 * beam);
      through *= exp(-d);
    }
  }
  float phase = 0.75 + 0.9 * pow(max(dot(dir, uSunDir), 0.0), 4.0);
  gl_FragColor = vec4(scatter * phase, through, ao, 1.0);
}`;

const COMPOSE_FRAGMENT = /* glsl */`
varying vec2 vUv;
uniform mat4 uProjection, uCameraWorld; uniform float uSsrOn;
uniform sampler2D uColor, uAtmos; uniform float uAtmosOn, uHazeStart; ${ATMOSPHERE}
${DEPTH}
/** Screen-space reflections on water. They add what the mirror pass lacks: fire, smoke and tracers. */
vec3 reflectScreen(vec3 color, float water) {
  vec3 p = viewAt(vUv), world = (uCameraWorld * vec4(p, 1.0)).xyz;
  vec2 chop = (texture2D(uSea, world.xz / 60.0 + uTime * 0.012).rg - 0.5) * 0.22;
  vec3 n = normalize((vec4(chop.x, 1.0, chop.y, 0.0) * uCameraWorld).xyz), v = normalize(p), r = reflect(v, n);
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, -v), 0.0), 5.0), t = 2.5, last = 0.0;
  for (int i = 0; i < 20; i++) {
    vec3 q = p + r * t;
    vec4 c = uProjection * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float behind = viewAt(uv).z - q.z;
    if (behind > 0.0 && behind < 6.0 + t * 0.25) {
      for (int j = 0; j < 4; j++) { // refine the crossing
        float m = (last + t) * 0.5; vec4 k = uProjection * vec4(p + r * m, 1.0); vec2 o = k.xy / k.w * 0.5 + 0.5;
        if (viewAt(o).z > (p + r * m).z) { t = m; uv = o; } else last = m;
      }
      vec4 hit = texture2D(uColor, uv);
      vec2 e = smoothstep(vec2(0.0), vec2(0.1), uv) * smoothstep(vec2(0.0), vec2(0.1), 1.0 - uv);
      return mix(color, hit.rgb, water * hit.a * e.x * e.y * clamp(fresnel * 2.5 + 0.06, 0.0, 0.6));
    }
    last = t; t *= 1.22;
  }
  return color;
}
void main() {
  vec4 source = texture2D(uColor, vUv);
  vec3 color = source.rgb;
  if (uSsrOn > 0.5 && source.a < 0.6) color = reflectScreen(color, 1.0 - source.a);
  float depth = textureLod(uDepth, vUv, 0.0).r;
  float d = length(viewAt(vUv));
  if (uAtmosOn > 0.5) {
    vec3 s = vec3(0.0);
    for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) s += texture2D(uAtmos, vUv + (vec2(x, y) - 1.5) * uTexel * 2.0).rgb;
    s /= 16.0;
    color *= mix(1.0, s.b, 0.85);
    color = color * s.g + (uFogColor * 0.72 + uSunColor * 0.035) * s.r;
  }
  if (depth < 1.0) color = mix(color, uFogColor * 0.8, 0.72 * (1.0 - exp(-max(0.0, d - uHazeStart) / (uHazeStart * 1.5))));
  gl_FragColor = vec4(min(color, vec3(40.0)), 1.0);
}`;

/** Lens: depth of field, camera motion blur, tone mapping and grade in one gather. */
const LENS_FRAGMENT = /* glsl */`
varying vec2 vUv;
uniform sampler2D uColor; uniform mat4 uReproject;
uniform float uFocus, uAperture, uShutter, uExposure, uLensOn, uAberration, uClock; uniform vec4 uHaze[${HAZES}]; uniform sampler2D uSea;
${DEPTH}
vec3 aces(vec3 c) {
  c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
}
vec3 lens(vec2 uv) {
  if (uAberration < 0.02) return texture2D(uColor, uv).rgb;
  vec2 off = (uv - 0.5) * uAberration * 0.0075;
  return vec3(texture2D(uColor, uv + off).r, texture2D(uColor, uv).g, texture2D(uColor, uv - off).b);
}
void main() {
  // Heat haze: hot air above a fired railgun bends the picture.
  vec2 at = vUv;
  for (int i = 0; i < ${HAZES}; i++) if (uHaze[i].w > 0.01) {
    vec2 d = (vUv - uHaze[i].xy) * vec2(uTexel.y / uTexel.x, 1.0) / uHaze[i].z;
    float k = smoothstep(1.0, 0.1, length(d)) * uHaze[i].w;
    vec2 n = texture2D(uSea, d * 0.22 + vec2(0.0, -uClock * 0.35)).rg - 0.5;
    at += n * k * uHaze[i].z * 0.16;
  }
  vec3 color = lens(at);
  if (uLensOn > 0.5) {
    float raw = textureLod(uDepth, vUv, 0.0).r, z = -viewAt(vUv).z;
    float coc = min(max(abs(z - uFocus) / z - 0.16, 0.0) * uAperture, uAperture * 0.6);
    coc += smoothstep(0.32, 0.5, abs(vUv.y - 0.5)) * uAperture * 0.22; // slight tilt-shift
    vec4 before = uReproject * vec4(vec3(vUv, raw) * 2.0 - 1.0, 1.0);
    vec2 blur = (vUv - (before.xy / before.w * 0.5 + 0.5)) * uShutter;
    float px = length(blur / uTexel);
    blur *= min(1.0, 22.0 / max(px, 0.001));
    if (coc > 0.4 || px > 0.6) {
      float jitter = grain(gl_FragCoord.xy), total = 1.0;
      for (int i = 0; i < 14; i++) {
        float r = sqrt((float(i) + 0.5) / 14.0), a = 2.39996 * float(i) + jitter * 6.283;
        vec2 uv = at + vec2(cos(a), sin(a)) * r * coc * uTexel + blur * ((float(i) + jitter) / 14.0 - 0.5);
        color += lens(uv); total += 1.0;
      }
      color /= total;
    }
  }
  color = aces(color * uExposure * 1.55);
  vec2 v = vUv - 0.5;
  color *= 1.0 - dot(v, v) * 0.42;
  color = mix(color * 12.92, 1.055 * pow(max(color, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
  gl_FragColor = vec4(color + (grain(gl_FragCoord.xy + 7.0) - 0.5) / 255.0, 1.0);
}`;

/** HDR chain: scene → occlusion + volumetrics → compose → bloom → lens → screen. */
export class Post {
  readonly scene: THREE.WebGLRenderTarget;
  atmos = true; bloom = true; lens = true;
  ssr = true; aberration = 0;
  aperture = 6; shutter = 0.45;
  private hazes: { at: THREE.Vector3; age: number }[] = [];
  private half: THREE.WebGLRenderTarget;
  private full: THREE.WebGLRenderTarget;
  private bloomPass: UnrealBloomPass;
  private quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private stage = new THREE.Scene();
  private camera = new THREE.Camera();
  private atmosMaterial: THREE.ShaderMaterial;
  private composeMaterial: THREE.ShaderMaterial;
  private lensMaterial: THREE.ShaderMaterial;
  private previous = new THREE.Matrix4();
  private hasPrevious = false;

  get fogBanks(): THREE.Vector3[] { return this.atmosMaterial.uniforms.uFogBanks.value; }

  constructor(private renderer: THREE.WebGLRenderer, private atmosphere: Atmosphere) {
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: depth });
    this.half = new THREE.WebGLRenderTarget(4, 4, hdr);
    this.full = new THREE.WebGLRenderTarget(4, 4, hdr);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.55, 1.35);
    const shared = { uDepth: { value: depth }, uInvProjection: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() } };
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERTEX, fragmentShader, uniforms: { ...shared, ...uniforms }, depthTest: false, depthWrite: false });
    this.atmosMaterial = make(ATMOS_FRAGMENT, {
      ...atmosphere.uniforms, uCameraWorld: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
      uFocal: { value: 1 }, uRadius: { value: 7 }, uFogBanks: { value: Array.from({ length: MAX_AREAS }, () => new THREE.Vector3(9e4, 9e4, 1)) },
    });
    this.composeMaterial = make(COMPOSE_FRAGMENT, {
      uColor: { value: this.scene.texture }, uAtmos: { value: this.half.texture }, uAtmosOn: { value: 1 }, uHazeStart: { value: 900 },
      ...atmosphere.uniforms, uProjection: { value: new THREE.Matrix4() }, uCameraWorld: { value: new THREE.Matrix4() }, uSsrOn: { value: 1 },
    });
    this.lensMaterial = make(LENS_FRAGMENT, {
      uColor: { value: this.full.texture }, uReproject: { value: new THREE.Matrix4() }, uFocus: { value: 800 },
      uAperture: { value: 7 }, uShutter: { value: 0.45 }, uExposure: { value: 1 }, uLensOn: { value: 1 }, uAberration: { value: 0 }, uClock: atmosphere.uniforms.uTime, uSea: atmosphere.uniforms.uSea,
      uHaze: { value: Array.from({ length: HAZES }, () => new THREE.Vector4()) },
    });
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(triangle, this.atmosMaterial);
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  resize(w: number, h: number): void {
    this.scene.setSize(w, h);
    this.full.setSize(w, h);
    this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.bloomPass.setSize(w, h);
    this.composeMaterial.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.hasPrevious = false;
  }

  heat(x: number, y: number, z: number): void {
    this.hazes.unshift({ at: new THREE.Vector3(x, y, z), age: 0 });
    this.hazes.length = Math.min(this.hazes.length, HAZES);
  }

  /** Call after a camera cut so the jump is not blurred. */
  cut(): void { this.hasPrevious = false; }

  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.stage, this.camera);
  }

  render(camera: THREE.PerspectiveCamera, focus: number, dt: number): void {
    const inverse = this.composeMaterial.uniforms.uInvProjection.value as THREE.Matrix4;
    inverse.copy(camera.projectionMatrixInverse);
    const viewProjection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    if (this.atmos) {
      const u = this.atmosMaterial.uniforms;
      u.uCameraWorld.value.copy(camera.matrixWorld);
      u.uEye.value.copy(camera.position);
      u.uFocal.value = (this.scene.height * 0.5) * camera.projectionMatrix.elements[5];
      u.uRadius.value = Math.min(11, Math.max(3, focus * 0.011));
      this.pass(this.atmosMaterial, this.half);
    }
    this.composeMaterial.uniforms.uSsrOn.value = this.ssr ? 1 : 0;
    this.composeMaterial.uniforms.uProjection.value.copy(camera.projectionMatrix);
    this.composeMaterial.uniforms.uCameraWorld.value.copy(camera.matrixWorld);
    this.composeMaterial.uniforms.uAtmosOn.value = this.atmos ? 1 : 0;
    this.composeMaterial.uniforms.uHazeStart.value = Math.max(300, focus * 1.02);
    this.pass(this.composeMaterial, this.full);
    if (this.bloom) this.bloomPass.render(this.renderer, this.full, this.full, 0, false);

    const u = this.lensMaterial.uniforms;
    u.uReproject.value.copy(this.previous).multiply(viewProjection.clone().invert());
    u.uFocus.value = focus;
    u.uAperture.value = this.aperture;
    u.uShutter.value = this.hasPrevious ? this.shutter : 0;
    u.uExposure.value = this.atmosphere.exposure;
    u.uLensOn.value = this.lens ? 1 : 0;
    u.uAberration.value = this.aberration;
    (u.uHaze.value as THREE.Vector4[]).forEach((v, i) => {
      const h = this.hazes[i];
      if (!h) { v.w = 0; return; }
      h.age += dt;
      const p = h.at.clone().project(camera), size = 26 / camera.position.distanceTo(h.at) * camera.projectionMatrix.elements[5];
      v.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5 + size * 0.2, size, Math.max(0, 1 - h.age / 2.2));
    });
    this.pass(this.lensMaterial, null);
    this.previous.copy(viewProjection);
    this.hasPrevious = true;
  }
}
