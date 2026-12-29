import * as THREE from 'three';
import { MAP, type World } from '../sim/world';
import type { Atmosphere } from './atmosphere';
import type { SurfaceMap } from './surface';
import type { Islands } from './islands';
import { ATMOSPHERE, CAUSTICS, GERSTNER } from './glsl/shared';
import { CAMERA_FAR } from './cameraRig';
import { POINT_SENSOR } from '../sim/vision';

export const SHOCKS = 3;
const SEABED = /* glsl */`
uniform sampler2D uSeabed; uniform vec2 uExtent;
/** Height of the ground, sea level at 0. */
float ground(vec2 p) { return textureLod(uSeabed, p / uExtent * 0.5 + 0.5, 0.0).r; }`;
const VISION_W = 160, VISION_H = 104;

/** The sea: Gerstner swell, subsurface glow, Fresnel mix of sky and planar reflection, procedural foam. */
export class Ocean {
  readonly mesh: THREE.Mesh;
  readonly reflectionMatrix = { value: new THREE.Matrix4() };
  readonly reflection: { value: THREE.Texture | null } = { value: null };
  /** Hulls below the waterline, seen through the surface. */
  readonly refraction = { value: null as THREE.Texture | null };
  readonly refractionDepth = { value: null as THREE.Texture | null };
  readonly view = { value: new THREE.Vector4(1, 1, 1, 1) };
  /** Railgun muzzle blasts: x, z, start time. */
  readonly shocks = { value: Array.from({ length: SHOCKS }, () => new THREE.Vector3(0, 0, -99)) };
  private nextShock = 0;
  private vision: CanvasRenderingContext2D;
  private visionTexture: THREE.CanvasTexture;

  constructor(atmosphere: Atmosphere, surface: SurfaceMap, islands: Islands) {
    const c = document.createElement('canvas');
    c.width = VISION_W; c.height = VISION_H;
    this.vision = c.getContext('2d')!;
    this.visionTexture = new THREE.CanvasTexture(c);
    this.visionTexture.flipY = false;

    const material = new THREE.ShaderMaterial({
      lights: true, defines: { STEPS: 6 },
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
        ...atmosphere.uniforms,
        uFrame: surface.frame, uSurface: { value: surface.target.texture },
        uResidue: surface.residue, uRefraction: this.refraction, uRefractionDepth: this.refractionDepth, uView: this.view, uShock: this.shocks,
        uReflection: this.reflection, uReflectionMatrix: this.reflectionMatrix,
        uVision: { value: this.visionTexture },
        uBounds: { value: new THREE.Vector2(MAP.radiusX, MAP.radiusZ) },
        uSeabed: { value: islands.seabed }, uExtent: { value: islands.extent },
      },
      vertexShader: /* glsl */`
        #include <common>
        #include <shadowmap_pars_vertex>
        uniform float uTime; uniform vec3 uFrame; uniform mat4 uReflectionMatrix;
        varying vec2 vRest; varying vec3 vWorld; varying vec4 vReflection; varying float vCalm, vEyeDepth;
        ${GERSTNER} ${SEABED}
        void main() {
          // Dense grid around the camera that stretches out to the horizon.
          vec2 t = position.xy;
          vec2 rest = uFrame.xy + t * uFrame.z * 1.5 + pow(abs(t), vec2(9.0)) * sign(t) * 9000.0;
          vCalm = 1.0 - smoothstep(0.75, 1.0, max(abs(t.x), abs(t.y)));
          vCalm *= mix(0.1, 1.0, smoothstep(0.5, 14.0, -ground(rest))); // swell dies in the shallows
          vec3 n;
          vec4 worldPosition = vec4(vec3(rest.x, 0.0, rest.y) + gerstner(rest, uTime, n) * vCalm, 1.0);
          vRest = rest; vWorld = worldPosition.xyz;
          vReflection = uReflectionMatrix * vec4(rest.x, 0.0, rest.y, 1.0);
          vec4 mvPosition = viewMatrix * worldPosition;
          vEyeDepth = -mvPosition.z;
          gl_Position = projectionMatrix * mvPosition;
          vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);
          #include <shadowmap_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        #include <packing>
        #include <bsdfs>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>
        ${ATMOSPHERE}
        ${GERSTNER}
        ${CAUSTICS} ${SEABED}
        uniform sampler2D uResidue, uRefraction, uRefractionDepth; uniform vec4 uView; uniform vec3 uShock[${SHOCKS}];
        /** Absorption per metre. Red dies first: white sand turns aquamarine, then turquoise, then blue. */
        const vec3 SIGMA = vec3(0.17, 0.03, 0.024);
        uniform vec3 uFrame, uDeep, uMid, uScatter; uniform vec2 uBounds;
        uniform sampler2D uSurface, uReflection, uVision;
        varying vec2 vRest; varying vec3 vWorld; varying vec4 vReflection; varying float vCalm, vEyeDepth;

        float broadNoise(vec2 p) { return texture2D(uSea, p / 140.0).a; }
        void main() {
          vec3 toEye = cameraPosition - vWorld;
          float eye = length(toEye);
          vec3 V = toEye / eye, L = uSunDir;
          vec2 p = vRest;

          // Swell normal plus three drifting layers of chop. Fine chop fades with distance to stay calm on screen.
          vec3 N; vec3 swell = gerstner(p, uTime, N);
          vec4 a = texture2D(uSea, p / 210.0 + uTime * vec2(0.006, 0.004));
          vec4 b = texture2D(uSea, mat2(0.8, 0.6, -0.6, 0.8) * p / 87.0 - uTime * vec2(0.011, 0.007));
          vec4 c = texture2D(uSea, p / 31.0 + uTime * vec2(0.028, 0.019));
          #ifdef LITE
          vec4 d = c;
          #else
          vec4 d = texture2D(uSea, mat2(0.28, 0.96, -0.96, 0.28) * p / 9.5 - uTime * vec2(0.05, 0.034));
          #endif
          float near = 1.0 / (1.0 + eye * 0.0011);
          vec2 chop = (a.rg - 0.5) * 0.36 + (b.rg - 0.5) * 0.34 + (c.rg - 0.5) * 0.4 * near + (d.rg - 0.5) * 0.3 * near * near;
          // Railgun blast: a ring runs outward and the water behind it is pressed flat.
          float blastFoam = 0.0; vec2 blast = vec2(0.0);
          for (int i = 0; i < ${SHOCKS}; i++) {
            float age = uTime - uShock[i].z;
            if (age < 0.0 || age > 3.0) continue;
            vec2 away = p - uShock[i].xy; float d = length(away) + 0.01, r = 6.0 + 62.0 * age * exp(-age * 0.35);
            float ring = exp(-pow((d - r) / (2.5 + r * 0.09), 2.0)) * exp(-age * 1.5);
            chop *= 1.0 - 0.9 * smoothstep(r, r * 0.55, d) * exp(-age * 1.3);
            blast += away / d * ring * 0.75; blastFoam = max(blastFoam, ring * 0.7);
          }
          chop += blast;
          N = normalize(vec3(N.x * vCalm + chop.x, N.y, N.z * vCalm + chop.y));

          vec2 suv = (p - uFrame.xy) / (uFrame.z * 2.0);
          vec4 surface = max(abs(suv.x), abs(suv.y)) < 0.5 ? texture2D(uSurface, vec2(suv.x + 0.5, 0.5 - suv.y)) : vec4(0.0);
          float residue = max(abs(suv.x), abs(suv.y)) < 0.5 ? texture2D(uResidue, vec2(suv.x + 0.5, 0.5 - suv.y)).r : 0.0;
          if (surface.r > 0.01) { // wake arms are real ridges: tilt the normal along the foam gradient
            vec2 e = vec2(1.5 / 2048.0, 0.0), k = vec2(suv.x + 0.5, 0.5 - suv.y);
            N = normalize(N + vec3(texture2D(uSurface, k - e.xy).r - texture2D(uSurface, k + e.xy).r, 0.0, texture2D(uSurface, k + e.yx).r - texture2D(uSurface, k - e.yx).r) * 0.45);
          }

          float cloud = cloudLight(p);
          float lit = getShadowMask() * cloud;

          // Water body: large tonal drifts of deep blue.
          float drift = cloudNoise(p * 0.0007 + 0.2), streak = texture2D(uSea, p * vec2(0.0016, 0.0044)).a;
          vec3 body = mix(uDeep, uMid, smoothstep(0.3, 0.68, drift) * 0.9 + (a.b - 0.5) * 0.5);
          float here = -ground(p), depth = clamp(here, 0.2, 36.0);

          // Clear water: follow the bent line of sight down to the seabed.
          vec3 ray = refract(-V, normalize(vec3(N.x * 0.4, 1.0, N.z * 0.4)), 0.752);
          vec2 q = p;
          for (int i = 0; i < STEPS; i++) { q = p + ray.xz / -ray.y * depth; depth = mix(depth, max(-ground(q), 0.2), 0.55); }
          vec3 clear = exp(-SIGMA * depth * (1.15 - 1.0 / ray.y));
          vec3 seen = vec3(0.0);
          if (clear.b > 0.015) {
            float broad = texture2D(uSea, q / 71.0).a, patchy = texture2D(uSea, q / 19.0 + 0.4).a, grain = texture2D(uSea, q / 5.7).a;
            #ifdef LITE
            vec2 fall = vec2(0.0);
            float focus = caustics(q + N.xz * 2.0) * 1.2 * exp(-depth * 0.045);
            #else
            vec2 e = vec2(4.0, 0.0), fall = vec2(ground(q - e.xy) - ground(q + e.xy), ground(q - e.yx) - ground(q + e.yx));
            // Caustics sharpen near the surface and blur away with depth.
            float focus = (caustics(q + N.xz * 2.0) * 0.8 + caustics(q * 2.6 + 11.0) * 0.55) * exp(-depth * 0.045);
            #endif
            float steep = length(fall) / 8.0;
            vec3 bn = normalize(vec3(fall.x, 5.0, fall.y));
            float reef = max(smoothstep(0.47, 0.56, broad * 0.6 + patchy * 0.42), smoothstep(0.35, 0.8, steep)) * smoothstep(1.2, 3.5, depth);
            vec3 sand = vec3(0.72, 0.65, 0.5) * (0.78 + 0.36 * grain) * (0.94 + 0.06 * sin(dot(q, vec2(1.1, 0.7)) + patchy * 14.0));
            vec3 coral = mix(vec3(0.1, 0.105, 0.05), mix(vec3(0.3, 0.17, 0.12), vec3(0.27, 0.25, 0.12), smoothstep(0.4, 0.6, broad)), smoothstep(0.4, 0.72, grain));
            seen = mix(sand, coral, reef) * (0.3 * uHorizon + uSunColor * lit * (0.16 + 0.34 * focus) * max(dot(bn, L), 0.0)) * (1.0 - 0.35 * reef * (1.0 - grain));
          }
          float shallow = exp(-depth * 0.055);
          body = mix(body, uScatter, shallow * 0.62) * (1.0 - clear * 0.72);
          body += uScatter * 0.05 * smoothstep(0.55, 0.75, streak);

          float facing = dot(N, L);

          // Subsurface scattering: sun entering the back of a crest leaves through its thin top.
          float crest = clamp(swell.y * 0.35 * vCalm + (b.b - 0.45) * 1.6, 0.0, 1.5);
          float through = pow(clamp(dot(V, -normalize(L + N * 0.55)) * 0.5 + 0.5, 0.0, 1.0), 2.0);
          vec3 glow = uScatter * uSunColor * (0.03 + 0.27 * through) * crest * lit * (1.0 + shallow);
          glow += uScatter * surface.g * (0.1 + 0.07 * lit * uSunColor); // aerated wake water

          vec3 color = body * (0.52 + (0.16 + 0.3 * max(facing, 0.0)) * lit * uSunColor * 0.62) + seen * clear + glow;
          color *= 1.0 - surface.b * 0.55;

          // Refraction: keels and platform legs seen through the surface, absorbed along the ray.
          if (uView.w > 0.5) {
            vec2 ruv = gl_FragCoord.xy / uView.xy, bent = ruv - N.xz * 14.0 / eye;
            vec4 under = texture2D(uRefraction, bent);
            if (under.a < 0.5) { bent = ruv; under = texture2D(uRefraction, bent); }
            if (under.a > 0.01) {
              float z = perspectiveDepthToViewZ(texture2D(uRefractionDepth, bent).r, uView.z, ${CAMERA_FAR.toFixed(1)});
              float path = max(0.0, -z - vEyeDepth);
              vec3 through2 = exp(-SIGMA * path * 1.5);
              color = mix(color, under.rgb * through2 * (0.55 + 0.7 * caustics(p) * lit) + color * (1.0 - through2), under.a * exp(-path * 0.045) * 0.9);
            }
          }

          // Fresnel reflection: ships from the mirror pass over the HDR sky.
          float cosine = max(dot(N, V), 0.0);
          float fresnel = 0.02 + 0.98 * pow(1.0 - cosine, 5.0);
          vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02;
          vec3 mirror = skyColor(normalize(R));
          vec2 ruv = vReflection.xy / vReflection.w + N.xz * vec2(0.035, 0.05) * clamp(500.0 / eye, 0.3, 1.0);
          vec4 ships = texture2D(uReflection, ruv);
          color = mix(color, mirror, fresnel * 0.8);
          color = mix(color, ships.rgb * 0.72, ships.a * clamp(fresnel * 3.0 + 0.2, 0.0, 0.75));

          // Sun glitter.
          vec3 H = normalize(L + V);
          vec3 sparkle = normalize(N + vec3(c.r - 0.5, 0.0, c.g - 0.5) * 0.5 * near);
          float spec = pow(max(dot(sparkle, H), 0.0), 260.0) * 1.8 + pow(max(dot(normalize(N + vec3(d.r - 0.5, 0.0, d.g - 0.5) * 0.7), H), 0.0), 1100.0) * 9.0 * near + pow(max(dot(N, H), 0.0), 36.0) * 0.05;
          color += uSunColor * spec * lit;

          // Foam: density from the map and from breaking crests, eaten away by procedural bubbles.
          vec2 fp = p + swell.xz * 0.5;
          // Four scales of bubbles, from torn sheets down to fizz.
          float bubbles = texture2D(uSea, fp / 23.0 + 0.13).a * 0.46 + texture2D(uSea, fp / 7.3).a * 0.3 + (1.0 - c.b) * 0.22 + (1.0 - d.b) * 0.12;
          float whitecap = smoothstep(0.7, 1.0, c.b * 0.5 + b.b * 0.42 + swell.y * 0.05) * smoothstep(0.4, 0.62, drift) * smoothstep(0.52, 0.66, d.b) * 0.5;
          // Surf: sets of breakers roll up the beach and drain back through the rocks.
          float roll = sin(here * 1.5 + uTime * 0.75 + broadNoise(p) * 9.0) * 0.5 + 0.5;
          float surf = smoothstep(4.6, 0.4, here + (1.0 - roll) * 1.7) * (0.5 + 0.5 * roll) + smoothstep(1.1, 0.1, here) * 0.5;
          float density = max(max(surface.r, whitecap), max(max(residue * 0.8, blastFoam), min(surf, 1.0)));
          float foam = smoothstep(0.86 - density * 0.72, 1.2 - density * 0.6, bubbles) * smoothstep(0.02, 0.2, density) * 0.82;
          foam = clamp(foam + surface.r * surface.r * 0.5, 0.0, 1.0);
          vec3 foamColor = uHorizon * 0.5 + uSunColor * vec3(0.13, 0.145, 0.16) * lit * max(facing + 0.2, 0.3);
          color = mix(color, foamColor, foam * 0.9);

          // Water outside sensor range is darker; the edge of the theatre fades out.
          vec2 k = p / uBounds;
          float sensed = texture2D(uVision, k * 0.5 + 0.5).r;
          color *= mix(0.6, 1.0, max(sensed, smoothstep(1.0, 1.1, length(k)) * 0.0));
          color *= 1.0 - 0.45 * smoothstep(0.98, 1.12, length(k));
          gl_FragColor = vec4(color, 0.0); // alpha 0 marks water for screen-space reflections
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 256, 256), material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    // Plane faces +z in the xy grid; winding flips once laid on xz.
    material.side = THREE.DoubleSide;
  }

  /** Cheaper water for slow phones: one ripple layer less and a simpler seabed. */
  set lite(on: boolean) {
    const m = this.mesh.material as THREE.ShaderMaterial;
    if ('LITE' in m.defines === on) return;
    m.defines = on ? { STEPS: 3, LITE: 1 } : { STEPS: 6 };
    m.needsUpdate = true;
  }

  shock(x: number, z: number, time: number): void {
    this.shocks.value[this.nextShock++ % SHOCKS].set(x, z, time);
  }

  updateVision(world: World): void {
    const g = this.vision, kx = VISION_W / (2 * MAP.radiusX), kz = VISION_H / (2 * MAP.radiusZ);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000'; g.fillRect(0, 0, VISION_W, VISION_H);
    g.globalCompositeOperation = 'lighten';
    const light = (x: number, z: number, r: number) => {
      g.save();
      g.translate((x + MAP.radiusX) * kx, (z + MAP.radiusZ) * kz);
      g.scale(r * kx, r * kz);
      const grad = g.createRadialGradient(0, 0, 0.8, 0, 0, 1.05);
      grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#000');
      g.fillStyle = grad;
      g.beginPath(); g.arc(0, 0, 1.05, 0, 7); g.fill();
      g.restore();
    };
    for (const u of world.units.values()) if (u.team === 0) light(u.x, u.z, u.spec.sensor);
    for (const s of world.scans) if (s.team === 0) light(s.x, s.z, s.r);
    for (const p of world.points) if (p.owner === 0) light(p.x, p.z, POINT_SENSOR);
    this.visionTexture.needsUpdate = true;
  }
}
