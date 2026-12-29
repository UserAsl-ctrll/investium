import * as THREE from 'three';

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d', { willReadFrequently: false })!;
}

export interface PlatingMaps { albedo: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture }

/** Tiling ship plating: seams, hatches and rain streaks, with matching normal and roughness maps. */
export function platingMaps(): PlatingMaps {
  const S = 512, ctx = canvas(S, S), relief = canvas(S, S);
  let seed = 99;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = '#e4e4e4'; ctx.fillRect(0, 0, S, S);
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    if (depth && (w > 120 || h > 120)) {
      const k = Math.round((0.3 + rnd() * 0.4) * 8) / 8;
      if (w > h) { split(x, y, w * k, h, depth - 1); split(x + w * k, y, w * (1 - k), h, depth - 1); }
      else { split(x, y, w, h * k, depth - 1); split(x, y + h * k, w, h * (1 - k), depth - 1); }
      return;
    }
    const v = 218 + rnd() * 22;
    ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(40,46,54,.38)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1; ctx.strokeRect(x + 2, y + 2, w - 2, h - 2);
    const raised = 142 + rnd() * 14;
    relief.fillStyle = `rgb(${raised},${raised},${raised})`; relief.fillRect(x, y, w, h);
    relief.strokeStyle = '#5c5c5c'; relief.lineWidth = 2; relief.strokeRect(x, y, w, h);
    if (rnd() < 0.22) {
      ctx.fillStyle = 'rgba(30,36,44,.28)'; ctx.fillRect(x + w * 0.3, y + h * 0.35, w * 0.25, h * 0.2);
      relief.fillStyle = '#e8e8e8'; relief.fillRect(x + w * 0.3, y + h * 0.35, w * 0.25, h * 0.2);
    }
  };
  split(0, 0, S, S, 5);
  for (let i = 0; i < 140; i++) {
    const x = rnd() * S, y = rnd() * S, l = 20 + rnd() * 90;
    const g = ctx.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, `rgba(50,44,40,${0.05 + rnd() * 0.16})`); g.addColorStop(1, 'rgba(50,44,40,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, 1 + rnd() * 5, l);
  }
  const tile = (source: CanvasRenderingContext2D, srgb = false) => {
    const t = new THREE.CanvasTexture(source.canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const h = relief.getImageData(0, 0, S, S).data;
  const paint = ctx.getImageData(0, 0, S, S).data;
  const height = (x: number, y: number) => h[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  const normal = canvas(S, S), rough = canvas(S, S);
  const n = normal.createImageData(S, S), r = rough.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const dx = (height(x - 1, y) - height(x + 1, y)) * 1.6, dy = (height(x, y + 1) - height(x, y - 1)) * 1.6;
    const l = Math.hypot(dx, dy, 1);
    n.data[i] = 127.5 + (dx / l) * 127.5; n.data[i + 1] = 127.5 + (dy / l) * 127.5;
    n.data[i + 2] = 127.5 + 127.5 / l; n.data[i + 3] = 255;
    // Grime is matte, clean paint keeps a slight sheen. Three reads roughness from green.
    const v = 235 - paint[i] * 0.42 + (rnd() - 0.5) * 18;
    r.data[i] = r.data[i + 1] = r.data[i + 2] = v; r.data[i + 3] = 255;
  }
  normal.putImageData(n, 0, 0); rough.putImageData(r, 0, 0);
  return { albedo: tile(ctx, true), normal: tile(normal), roughness: tile(rough) };
}

/** Stencil digits drawn as vectors: ten cells, chamfered corners, bridge gaps. */
export function digitTexture(): THREE.Texture {
  const SCALE = 2.5, W = 96, H = 144, ctx = canvas(W * 10 * SCALE, H * SCALE);
  ctx.scale(SCALE, SCALE);
  const l = 24, r = 72, t = 24, m = 72, b = 120, c = 14;
  const P: Record<number, number[][][]> = {
    0: [[[l + c, t], [r - c, t], [r, t + c], [r, b - c], [r - c, b], [l + c, b], [l, b - c], [l, t + c], [l + c, t]]],
    1: [[[l + 8, t + 14], [48, t], [48, b]], [[l + 6, b], [r - 6, b]]],
    2: [[[l, t + c], [l + c, t], [r - c, t], [r, t + c], [r, m - 10], [l, b], [r, b]]],
    3: [[[l, t], [r - c, t], [r, t + c], [r, m - c], [r - 10, m], [r, m + c], [r, b - c], [r - c, b], [l, b]], [[l + 14, m], [r - 10, m]]],
    4: [[[r - 12, b], [r - 12, t], [l, m + 18], [r + 4, m + 18]]],
    5: [[[r, t], [l, t], [l, m - 6], [r - c, m - 6], [r, m + 8], [r, b - c], [r - c, b], [l, b]]],
    6: [[[r, t], [l + c, t], [l, t + c], [l, b - c], [l + c, b], [r - c, b], [r, b - c], [r, m + c], [r - c, m], [l, m]]],
    7: [[[l, t], [r, t], [l + 18, b]]],
    8: [[[l + c, t], [r - c, t], [r, t + c], [r, m - 10], [r - 8, m], [r, m + 10], [r, b - c], [r - c, b], [l + c, b], [l, b - c], [l, m + 10], [l + 8, m], [l, m - 10], [l, t + c], [l + c, t]], [[l + 8, m], [r - 8, m]]],
    9: [[[l, b], [r - c, b], [r, b - c], [r, t + c], [r - c, t], [l + c, t], [l, t + c], [l, m - c], [l + c, m], [r, m]]],
  };
  ctx.lineWidth = 17; ctx.lineJoin = 'bevel'; ctx.lineCap = 'butt'; ctx.strokeStyle = '#fff';
  // A dark offset copy under each digit makes the number read as raised lettering.
  for (const [shade, off] of [['#23282e', 7], ['#fff', 0]] as const) { ctx.strokeStyle = shade; for (let d = 0; d < 10; d++) {
    for (const line of P[d]) {
      ctx.beginPath();
      line.forEach(([x, y], i) => (i ? ctx.lineTo(d * W + x + off, y + off) : ctx.moveTo(d * W + x + off, y + off)));
      ctx.stroke();
    }
    // Stencil bridges.
    if ([0, 3, 6, 8, 9].includes(d)) { ctx.clearRect(d * W + 45, 10, 6, 28); ctx.clearRect(d * W + 45, 106, 6, 28); }
  } }
  const tex = new THREE.CanvasTexture(ctx.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Tiling sea surface: normal.xz in RG, height in B, value noise in A. */
export function seaTexture(): THREE.DataTexture {
  const S = 256, data = new Uint8Array(S * S * 4);
  let seed = 4242;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const waves: { kx: number; ky: number; a: number; p: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const k = 2 + Math.floor(rnd() * rnd() * 34);
    const dir = 0.7 + (rnd() - 0.5) * 2.2; // spread around the wind
    waves.push({ kx: Math.round(Math.cos(dir) * k), ky: Math.round(Math.sin(dir) * k), a: 1 / Math.pow(k, 1.15), p: rnd() * 6.283 });
  }
  const lattice = Array.from({ length: 5 }, (_, o) => {
    const n = 4 << o; return { n, v: Float32Array.from({ length: n * n }, rnd) };
  });
  const h = new Float32Array(S * S);
  let lo = 9, hi = -9;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    for (const w of waves) {
      const s = 1 - Math.abs(Math.sin(((w.kx * x + w.ky * y) / S) * Math.PI + w.p)); // sharp crests
      v += w.a * s;
    }
    h[y * S + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  const at = (x: number, y: number) => (h[((y + S) % S) * S + ((x + S) % S)] - lo) / (hi - lo);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let n = 0, amp = 0.5;
    for (const { n: c, v } of lattice) {
      const fx = (x / S) * c, fy = (y / S) * c, ix = Math.floor(fx), iy = Math.floor(fy);
      const sx = (fx - ix) ** 2 * (3 - 2 * (fx - ix)), sy = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
      const g = (i: number, j: number) => v[((iy + j) % c) * c + ((ix + i) % c)];
      n += amp * ((g(0, 0) * (1 - sx) + g(1, 0) * sx) * (1 - sy) + (g(0, 1) * (1 - sx) + g(1, 1) * sx) * sy);
      amp *= 0.55;
    }
    const i = (y * S + x) * 4;
    data[i] = 127 + Math.max(-1, Math.min(1, (at(x - 1, y) - at(x + 1, y)) * 7)) * 127;
    data[i + 1] = 127 + Math.max(-1, Math.min(1, (at(x, y - 1) - at(x, y + 1)) * 7)) * 127;
    data[i + 2] = at(x, y) * 255;
    data[i + 3] = Math.min(255, (n / 1.0) * 255);
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
