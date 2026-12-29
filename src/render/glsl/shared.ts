/** Gerstner wave set. One table feeds both the shaders and the CPU that makes ships ride the swell. */
export const WAVES = [
  { dx: 0.86, dz: 0.51, length: 138, amp: 1.25, steep: 0.55 },
  { dx: 0.55, dz: 0.835, length: 83, amp: 0.8, steep: 0.6 },
  { dx: 0.98, dz: -0.2, length: 51, amp: 0.5, steep: 0.65 },
  { dx: 0.2, dz: 0.98, length: 31, amp: 0.3, steep: 0.7 },
  { dx: 0.92, dz: 0.39, length: 19, amp: 0.15, steep: 0.75 },
  { dx: 0.64, dz: -0.77, length: 12, amp: 0.08, steep: 0.8 },
];
const f = (n: number) => n.toFixed(5);

/** displaced offset; `n` receives the analytic normal. */
export const GERSTNER = /* glsl */`
vec3 gerstner(vec2 p, float t, out vec3 n) {
  vec3 o = vec3(0.0); n = vec3(0.0, 1.0, 0.0);
  float k, a, s; vec2 d;
  ${WAVES.map((w) => `
  d = vec2(${f(w.dx)}, ${f(w.dz)}); k = ${f((Math.PI * 2) / w.length)};
  a = k * dot(d, p) - ${f(Math.sqrt(9.8 * ((Math.PI * 2) / w.length)))} * t; s = sin(a);
  o += vec3(d.x * ${f(w.amp * w.steep)} * cos(a), ${f(w.amp)} * s, d.y * ${f(w.amp * w.steep)} * cos(a));
  n.xz -= d * k * ${f(w.amp)} * cos(a); n.y -= ${f(w.steep * w.amp)} * k * s;`).join('')}
  n = normalize(n);
  return o;
}`;

export function waveHeight(x: number, z: number, t: number): number {
  let y = 0;
  for (const w of WAVES) {
    const k = (Math.PI * 2) / w.length;
    const a = k * (w.dx * x + w.dz * z) - Math.sqrt(9.8 * k) * t;
    y += w.amp * Math.sin(a);
  }
  return y;
}

/** Uniforms every lit shader shares; the values live in Atmosphere. */
export const ATMOSPHERE = /* glsl */`
uniform vec3 uSunDir, uSunColor, uZenith, uHorizon, uFogColor;
uniform float uTime, uClouds;
uniform sampler2D uSea;
/** 4x4 ordered jitter: a matching 4x4 blur cancels it exactly. */
float bayer(vec2 p) {
  vec2 a = floor(mod(p, 4.0)), b = mod(a, 2.0), c = floor(a * 0.5);
  return (mod(3.0 * b.y + 2.0 * b.x - 4.0 * b.x * b.y + 4.0, 4.0) * 4.0 + mod(3.0 * c.y + 2.0 * c.x - 4.0 * c.x * c.y + 4.0, 4.0) + 0.5) / 16.0;
}
float cloudNoise(vec2 p) {
  return textureLod(uSea, p, 0.0).a * 0.62 + textureLod(uSea, p * 2.7 + 0.31, 0.0).a * 0.38;
}
/** Sunlight left after the cloud deck, at a point on the water. Drives moving light patches and shafts. */
float cloudLight(vec2 xz) {
  return mix(1.0, smoothstep(0.36, 0.56, cloudNoise(xz * 0.00042 + uTime * 0.0011)), uClouds);
}
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColor * (0.09 * pow(s, 6.0) + 0.25 * pow(s, 60.0));
  vec2 p = d.xz / (d.y + 0.18);
  float cover = smoothstep(0.42, 0.7, cloudNoise(p * 0.13 + uTime * 0.0006)) * smoothstep(0.0, 0.25, d.y);
  return mix(c, uHorizon * 1.15 + uSunColor * 0.1 * (0.4 + s), cover * 0.75);
}`;

/** Light focused by the waves: two drifting ridge patterns, bright only where both peak. */
export const CAUSTICS = /* glsl */`
float caustics(vec2 p) {
  float a = texture2D(uSea, p / 58.0 + uTime * vec2(0.013, 0.008)).b;
  float b = texture2D(uSea, mat2(0.6, 0.8, -0.8, 0.6) * p / 43.0 - uTime * vec2(0.009, 0.012)).b;
  return pow(smoothstep(0.28, 0.72, min(a, b)), 2.0) * 2.4;
}`;

export const FULLSCREEN_VERTEX = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Shoals or fog banks one battlefield may have. Unused slots sit far outside the map. */
export const MAX_AREAS = 6;
