import * as THREE from 'three';
import { MAP, type World } from '../sim/world';
import type { Atmosphere } from './atmosphere';
import type { SurfaceMap } from './surface';
import { ATMOSPHERE, CAUSTICS, GERSTNER, MAX_AREAS } from './glsl/shared';
import { CAMERA_FAR } from './cameraRig';
import { POINT_SENSOR } from '../sim/vision';

export const SHOCKS = 3;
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

  constructor(atmosphere: Atmosphere, surface: SurfaceMap) {
    const c = document.createElement('canvas');
    c.width = VISION_W; c.height = VISION_H;
    this.vision = c.getContext('2d')!;
    this.visionTexture = new THREE.CanvasTexture(c);
    this.visionTexture.flipY = false;

    const material = new THREE.ShaderMaterial({
      lights: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
        ...atmosphere.uniforms,
        uFrame: surface.frame, uSurface: { value: surface.target.texture },
        uResidue: surface.residue, uRefraction: this.refraction, uRefractionDepth: this.refractionDepth, uView: this.view, uShock: this.shocks,
        uReflection: this.reflection, uReflectionMatrix: this.reflectionMatrix,
        uVision: { value: this.visionTexture },
        uBounds: { value: new THREE.Vector2(MAP.radiusX, MAP.radiusZ) },
        uShoals: { value: Array.from({ length: MAX_AREAS }, () => new THREE.Vector3(9e4, 9e4, 1)) },
      },
      vertexShader: /* glsl */`
        #include <common>
        #include <shadowmap_pars_vertex>
        uniform float uTime; uniform vec3 uFrame; uniform mat4 uReflectionMatrix;
        varying vec2 vRest; varying vec3 vWorld; varying vec4 vReflection; varying float vCalm, vEyeDepth;
        ${GERSTNER}
        void main() {
          // Dense grid around the camera that stretches out to the horizon.
          vec2 t = position.xy;
          vec2 rest = uFrame.xy + t * uFrame.z * 1.5 + pow(abs(t), vec2(9.0)) * sign(t) * 9000.0;
          vCalm = 1.0 - smoothstep(0.75, 1.0, max(abs(t.x), abs(t.y)));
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
        ${CAUSTICS}
        uniform sampler2D uResidue, uRefraction, uRefractionDepth; uniform vec4 uView; uniform vec3 uShock[${SHOCKS}];
        /** Absorption per metre. Red dies first, which is what turns shallow water teal and deep water slate. */
        const vec3 SIGMA = vec3(0.21, 0.052, 0.04);
        uniform vec3 uFrame, uDeep, uMid, uScatter; uniform vec2 uBounds;
        uniform vec3 uShoals[${MAX_AREAS}];
        uniform sampler2D uSurface, uReflection, uVision;
        varying vec2 vRest; varying vec3 vWorld; varying vec4 vReflection; varying float vCalm, vEyeDepth;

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
          float near = 1.0 / (1.0 + eye * 0.0011);
          vec2 chop = (a.rg - 0.5) * 0.36 + (b.rg - 0.5) * 0.34 + (c.rg - 0.5) * 0.4 * near;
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

          // Water body: large tonal drifts, then turquoise over the shoals.
          float drift = cloudNoise(p * 0.0007 + 0.2), streak = texture2D(uSea, p * vec2(0.0016, 0.0044)).a;
          vec3 body = mix(uDeep, uMid, smoothstep(0.3, 0.68, drift) * 0.9 + (a.b - 0.5) * 0.5);
          float shoal = 0.0;
          for (int i = 0; i < ${MAX_AREAS}; i++) {
            float d = distance(p, uShoals[i].xy) / uShoals[i].z;
            shoal = max(shoal, 1.0 - smoothstep(0.1, 1.15, d + (streak - 0.5) * 1.1 + (drift - 0.5) * 0.8));
          }
          // Beer-Lambert: light travels to the seabed and back, losing red, then green, then blue.
          float depth = mix(70.0, 7.0 + 12.0 * (1.0 - streak), smoothstep(0.0, 1.0, shoal));
          float down = depth * (1.0 + 1.0 / sqrt(1.0 - (1.0 - V.y * V.y) / 1.77));
          vec3 clear = exp(-SIGMA * down);
          float focus = caustics(p + N.xz * depth * 0.6) * exp(-depth * 0.06);
          vec3 sand = vec3(0.4, 0.38, 0.32) * (0.55 + 0.8 * texture2D(uSea, p / 120.0).a);
          body = mix(mix(body, uScatter, 0.5) * 0.8, body, 1.0 - exp(-depth * 0.045)) * (1.0 - clear * 0.6) + sand * clear * (0.5 + focus);
          body += uScatter * 0.05 * smoothstep(0.55, 0.75, streak);

          float cloud = cloudLight(p);
          float lit = getShadowMask() * cloud;
          float facing = dot(N, L);

          // Subsurface scattering: sun entering the back of a crest leaves through its thin top.
          float crest = clamp(swell.y * 0.35 * vCalm + (b.b - 0.45) * 1.6, 0.0, 1.5);
          float through = pow(clamp(dot(V, -normalize(L + N * 0.55)) * 0.5 + 0.5, 0.0, 1.0), 2.0);
          vec3 glow = uScatter * uSunColor * (0.035 + 0.22 * through) * crest * lit;
          glow += uScatter * surface.g * (0.1 + 0.07 * lit * uSunColor); // aerated wake water

          vec3 color = body * (0.52 + (0.16 + 0.3 * max(facing, 0.0)) * lit * uSunColor * 0.62) + glow;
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
          float spec = pow(max(dot(sparkle, H), 0.0), 260.0) * 2.2 + pow(max(dot(N, H), 0.0), 36.0) * 0.05;
          color += uSunColor * spec * lit;

          // Foam: density from the map and from breaking crests, eaten away by procedural bubbles.
          vec2 fp = p + swell.xz * 0.5;
          float bubbles = texture2D(uSea, fp / 23.0 + 0.13).a * 0.55 + texture2D(uSea, fp / 7.3).a * 0.3 + (1.0 - c.b) * 0.25;
          float whitecap = smoothstep(0.7, 1.0, c.b * 0.5 + b.b * 0.42 + swell.y * 0.05) * smoothstep(0.4, 0.62, drift) * 0.42;
          float density = max(max(surface.r, whitecap), max(residue * 0.8, blastFoam));
          float foam = smoothstep(0.86 - density * 0.72, 1.2 - density * 0.6, bubbles) * smoothstep(0.02, 0.2, density) * 0.75;
          foam = clamp(foam + surface.r * surface.r * 0.5, 0.0, 1.0);
          vec3 foamColor = uHorizon * 0.5 + uSunColor * vec3(0.13, 0.145, 0.16) * lit * max(facing + 0.2, 0.3);
          color = mix(color, foamColor, foam * 0.9);

          // Water outside sensor range is darker; the edge of the theatre fades out.
          vec2 k = p / uBounds;
          float seen = texture2D(uVision, k * 0.5 + 0.5).r;
          color *= mix(0.6, 1.0, max(seen, smoothstep(1.0, 1.1, length(k)) * 0.0));
          color *= 1.0 - 0.45 * smoothstep(0.98, 1.12, length(k));
          gl_FragColor = vec4(color, 0.0); // alpha 0 marks water for screen-space reflections
        }`,
    });
    this.shoals = material.uniforms.uShoals.value;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 256, 256), material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    // Plane faces +z in the xy grid; winding flips once laid on xz.
    material.side = THREE.DoubleSide;
  }

  /** Shoals are the only part of the sea bed that differs between battles. */
  readonly shoals: THREE.Vector3[];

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
