'use strict';
// Taller de figuras: tinta, luz, texturas, esqueleto y caballo. Cada ejército (js/army/*) solo describe su ropa y sus armas.
// Unidades de dibujo: pies en y=0, un soldado mide unas 100. Mira a la derecha; la luz viene de arriba a la derecha.

const INK = '#1c1418', GOLD = '#e2ab3c', STEEL = '#aeb8bd', WOOD = '#7d5533', LEATHER = '#6b4229', BONE = '#efe4c8';
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;
const pathCache = new Map();
const pathOf = d => { if (typeof d !== 'string') return d; let p = pathCache.get(d); if (!p) pathCache.set(d, p = new Path2D(d)); return p; };
const outside = (p, x, y) => { const q = new Path2D(); q.rect(-400, -400, 800, 800); q.addPath(p, new DOMMatrix([1, 0, 0, 1, x, y])); return q; };

// Pieza: color plano + textura recortada + sombra a la izquierda-abajo + filo de luz + contorno.
function P(c, d, fill, tex, o = {}) {
  const p = pathOf(d), k = o.depth ?? 3;
  c.fillStyle = fill; c.fill(p);
  c.save(); c.clip(p);
  if (tex) tex(c);
  c.fillStyle = 'rgba(24,8,34,.36)'; c.fill(outside(p, k, -k), 'evenodd');
  c.fillStyle = o.shine || 'rgba(255,244,214,.3)'; c.fill(outside(p, -k * .5, k * .5), 'evenodd');
  c.restore();
  if (o.w !== 0) { c.strokeStyle = INK; c.lineWidth = o.w || 2; c.lineJoin = c.lineCap = 'round'; c.stroke(p); }
}
const S = (c, d, color, w = 1.5) => { c.strokeStyle = color; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(pathOf(d)); };
const F = (c, d, color) => { c.fillStyle = color; c.fill(pathOf(d)); };
const dot = (c, x, y, r, color, ink) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = color; c.fill(); if (ink) { c.strokeStyle = INK; c.lineWidth = ink; c.stroke(); } };
const disc = (c, x, y, r, fill, tex, o) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); P(c, p, fill, tex, o); };
const box = (c, x, y, w, h, fill, tex, o) => { const p = new Path2D(); p.rect(x, y, w, h); P(c, p, fill, tex, o); };
const at = (c, x, y, r, fn, sx = 1, sy = sx) => { c.save(); c.translate(x, y); c.rotate(r); c.scale(sx, sy); fn(c); c.restore(); };
const rivets = (c, pts, r = 1.3, color = '#f4e6bd') => pts.forEach(([x, y]) => { dot(c, x + .5, y + .6, r, 'rgba(0,0,0,.45)'); dot(c, x, y, r, color); });

// Texturas (se usan dentro de P, ya recortadas)
const lames = (lace, h = 5, y0 = -100, plate = 'rgba(10,6,14,.55)') => c => {
  for (let y = y0; y < 10; y += h) {
    c.fillStyle = plate; c.fillRect(-60, y + h - 1.4, 120, 1.4);
    c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(-60, y, 120, .9);
    if (lace) { c.fillStyle = lace; for (let x = -60; x < 60; x += 3.2) c.fillRect(x, y + 1.2, 1.5, h - 3); }
  }
};
const lamellar = (hi = 'rgba(255,255,255,.3)', w = 4, h = 6) => c => { for (let y = -110, r = 0; y < 10; y += h, r++) for (let x = -60; x < 60; x += w) { c.fillStyle = 'rgba(12,8,16,.5)'; c.fillRect(x, y, .9, h); c.fillRect(x, y + h - 1, w, 1); c.fillStyle = hi; c.fillRect(x + 1.2, y + .6, w - 2.2, 1.2); dot(c, x + w / 2 + .3, y + h - 2.4, .55, 'rgba(20,10,10,.7)'); } };
const mail = c => { c.strokeStyle = 'rgba(16,14,24,.6)'; c.lineWidth = .8; for (let y = -110, r = 0; y < 10; y += 2.6, r++) for (let x = -50 + (r % 2) * 1.6; x < 50; x += 3.2) { c.beginPath(); c.arc(x, y, 1.6, .2, 2.9); c.stroke(); } };
const quilt = (color = 'rgba(20,10,30,.35)', g = 6) => c => { c.strokeStyle = color; c.lineWidth = 1; for (let i = -160; i < 160; i += g) { c.beginPath(); c.moveTo(i, -120); c.lineTo(i + 130, 10); c.moveTo(i, 10); c.lineTo(i + 130, -120); c.stroke(); } };
const pleats = (color = 'rgba(20,10,30,.35)', g = 5) => c => { c.strokeStyle = color; c.lineWidth = 1.2; for (let x = -40; x < 44; x += g) { c.beginPath(); c.moveTo(x * .7, -60); c.lineTo(x, 10); c.stroke(); } };
const planks = (g = 7, vertical) => c => { c.fillStyle = 'rgba(30,14,8,.5)'; for (let i = -120; i < 120; i += g) vertical ? c.fillRect(i, -200, 1.3, 260) : c.fillRect(-120, i, 260, 1.3); c.fillStyle = 'rgba(255,220,160,.12)'; for (let i = -120; i < 120; i += g) vertical ? c.fillRect(i + 2, -200, 1, 260) : c.fillRect(-120, i + 2, 260, 1); };
const fur = (c, pts, color, r = 4) => { for (const layer of [[INK, r + 1.4], [color, r], ['rgba(255,240,210,.35)', r * .45]]) pts.forEach(([x, y], i) => { for (let k = 0; k < 3; k++) dot(c, x + Math.sin(i * 7 + k * 2.1) * r * .5 + (layer[1] < r ? r * .3 : 0), y + Math.cos(i * 5 + k * 2.1) * r * .5 - (layer[1] < r ? r * .3 : 0), layer[1] * .8, layer[0]); }); };

// Miembro articulado con tinta, volumen y codo/rodilla.
function limb(c, a, b, bend, w, color, w2 = w * .86) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
  const e = [mx - dy / d * bend, my + dx / d * bend], go = (o, col, w1, w3) => { c.lineCap = c.lineJoin = 'round'; c.strokeStyle = col; c.lineWidth = w1; c.beginPath(); c.moveTo(a[0] + o, a[1] - o); c.lineTo(e[0] + o, e[1] - o); c.stroke(); c.lineWidth = w3; c.beginPath(); c.moveTo(e[0] + o, e[1] - o); c.lineTo(b[0] + o, b[1] - o); c.stroke(); };
  go(0, INK, w + 4, w2 + 4); go(0, mix(color, '#1a0a24', .34), w, w2); go(w * .1, color, w * .72, w2 * .7); go(w * .24, mix(color, '#fff3d6', .28), w * .18, w2 * .16);
  return e;
}
const hand = (c, x, y, color, r = 4.3) => { disc(c, x, y, r, color, null, { w: 1.8, depth: 1.6 }); };

// --- Caras
const SKIN = { a: '#e9b98d', b: '#c98f63', c: '#a96f48', d: '#f0c7a2' };
const FACE = 'M-7-84 Q-10-66 3-63 Q17-62 17-75 L16-87 Q3-93-7-84Z';
function face(c, skin, o = {}) {
  P(c, FACE, skin, c => { F(c, 'M5-72 Q12-66 18-72 L18-60 L2-60Z', 'rgba(150,50,30,.18)'); }, { depth: 2.4 });
  const y = -77 + (o.dy || 0);
  for (const x of [6.4, 13.4]) { c.fillStyle = '#fffaf0'; c.beginPath(); c.ellipse(x, y, 2.5, 2.9, 0, 0, TAU); c.fill(); dot(c, x + .8, y + .3, 1.5, o.eye || '#2a1a14'); dot(c, x + 1.3, y - .5, .5, '#fff'); }
  S(c, `M3 ${y - 4.6} L8.6 ${y - 3.4} M11.6 ${y - 3.4} L16.4 ${y - 4.8}`, o.brow || '#2b1b15', 2);
  S(c, 'M10.4-74 L12.2-71.4 L10-71', 'rgba(90,30,20,.7)', 1.2);
  if (o.beard) o.beard(c); else S(c, 'M7.6-67.4 Q10.6-66 13-67.8', '#5c2119', 1.4);
}
const beard = (color, len = 8) => c => { P(c, `M-6-73 Q-3-69 4-70 Q10-72 16-70 Q18-64 13-${62 - len} Q8-${58 - len} 3-${62 - len} Q-6-62-6-73Z`, color, c => { for (let x = -4; x < 16; x += 3) S(c, `M${x}-69 Q${x + 1}-62 ${x + 2}-50`, 'rgba(0,0,0,.3)', 1); }, { w: 1.6, depth: 2 }); S(c, 'M6.6-68.6 Q10-70.4 14-68.4', mix(color, '#000000', .5), 2.4); };
const stache = color => c => { S(c, 'M3.4-66.4 Q8-70.6 10.4-69 Q13-70.6 17.4-66', INK, 3.6); S(c, 'M3.8-66.8 Q8-70.4 10.4-69 Q13-70.4 17-66.4', color, 2.2); };

// --- Esqueleto humano. d = descripción, p = {walk, act}
function human(c, d, p, mounted) {
  const w = p.walk, s = w == null ? 0 : Math.sin(w), k = w == null ? 0 : Math.cos(w), a = p.act || 0, bob = w == null ? 0 : -Math.abs(k) * 2.4;
  const L = d.legs, stout = d.stout || 1;
  c.save();
  if (!mounted) {
    const leg = (hip, side) => {
      const m = side * s, foot = [hip + m * 10 + side * 1.5, -5 - Math.max(0, side * k) * (w == null ? 0 : 6)];
      limb(c, [hip, -27 + bob], foot, -2.5, 9.5 * stout, side < 0 ? mix(L.color, '#160a20', .25) : L.color, 8.4 * stout);
      if (L.greave) at(c, foot[0], foot[1], 0, c => P(c, 'M-4.6-2 L-5-15 Q0-18 5-15 L5-2Z', L.greave, L.greaveTex, { depth: 2 }));
      if (L.wrap) at(c, foot[0], foot[1], 0, c => S(c, 'M-4-3 L4.4-6 M-4.4-8 L4.4-11', L.wrap, 1.6));
      at(c, foot[0], foot[1], 0, c => P(c, L.point ? 'M-5.6-3 L-5.6 5 L12 5 Q15 0 7-1 L4.6-4Z' : 'M-5.6-3 L-5.6 5 L10 5 Q11.6-1 4.6-3.4Z', L.boot, null, { depth: 2 }));
    };
    leg(6, -1); leg(-5, 1);
  }
  c.translate(a * 4, bob); c.rotate(a * .07);
  const near = [-11 * stout, -56], far = [10 * stout, -57], arm = (from, to, bend, isNear) => {
    limb(c, from, to, bend, 9 * stout, isNear ? d.sleeve : mix(d.sleeve, '#160a20', .25), 7.4 * stout);
    if (d.bracer) { const t = .62, x = lerp(from[0], to[0], t), y = lerp(from[1], to[1], t); at(c, x, y, Math.atan2(to[1] - from[1], to[0] - from[0]), c => P(c, 'M-3-4.6 L8-4 L8 4 L-3 4.6Z', d.bracer, null, { depth: 1.8, w: 1.6 })); }
    hand(c, to[0], to[1], d.glove, 4.3 * stout);
  };
  const g = holds[d.hold](a, d), R = ([x, y]) => { const co = Math.cos(g.r), si = Math.sin(g.r); return [g.x + x * co - y * si, g.y + x * si + y * co]; };
  d.back?.(c, p);
  if (g.farFirst) { arm(far, g.farFirst, -5); }
  d.torso(c); if (!mounted || d.skirtMounted) d.skirt?.(c); d.belt?.(c); d.head(c, p);
  if (g.behind) at(c, g.x, g.y, g.r, c => d.weapon(c, a));
  if (d.shield) { const q = [17 + a * 3, -41]; arm(far, q, -4); at(c, q[0] + 3, q[1], 0, c => d.shield(c)); }
  if (!g.behind) { if (g.far) arm(far, R(g.far), -4); at(c, g.x, g.y, g.r, c => d.weapon(c, a)); }
  arm(near, R(g.near), g.bend ?? 6, true); d.shoulder?.(c);
  if (a > .8) d.spark?.(c, R);
  c.restore();
}
// Cómo se sujeta cada arma: posición, giro y manos, en reposo (a=0) y golpeando (a=1).
const holds = {
  pole: a => ({ x: lerp(18, 30, a), y: lerp(-44, -50, a), r: lerp(-1.5, .02, a), near: [-9, 0], far: [9, 0] }),
  two: a => ({ x: lerp(15, 25, a), y: lerp(-42, -47, a), r: lerp(-1.02, .45, a), near: [-4, 0], far: [4, 0] }),
  one: a => ({ x: lerp(-18, 20, a), y: lerp(-40, -54, a), r: lerp(-1.85, .3, a), near: [0, 0], behind: a < .3, bend: lerp(5, 3, a) }),
  stab: a => ({ x: lerp(-15, 16, a), y: lerp(-44, -56, a), r: lerp(-1.42, -.02, a), near: [0, 0], behind: a < .3 }),
  gun: a => ({ x: 12 - a * 5, y: lerp(-45, -52, a), r: lerp(.1, -.03, a), near: [-6, 2], far: [15, 3], bend: 7 }),
  bow: a => ({ x: lerp(3, -3, a) + 6, y: lerp(-48, -57, a), r: 0, near: [lerp(3, -9, a), 0], farFirst: [26, lerp(-48, -57, a)], bend: 8 }),
};
// Arco: la cuerda llega a la mano; el origen es la mano de tirar.
const bowDraw = (belly, tip, h = 27) => (c, a) => {
  const gx = 20 - (a ? -3 * a : 0), string = lerp(3, -9, a);
  S(c, `M${gx - 7} ${-h} L${a > .2 ? string : gx - 7} 0 L${gx - 7} ${h}`, '#f3ead2', 1.1);
  const bow = `M${gx - 3} ${-h - 4} Q${gx - 10} ${-h + 2} ${gx - 3} ${-h * .62} Q${gx + 6} ${-h * .3} ${gx} 0 Q${gx + 6} ${h * .3} ${gx - 3} ${h * .62} Q${gx - 10} ${h - 2} ${gx - 3} ${h + 4}`;
  S(c, bow, INK, 6.4); S(c, bow, belly, 3.8); S(c, bow, 'rgba(255,240,200,.45)', 1); S(c, `M${gx} -5 L${gx} 5`, tip, 5);
  if (a > .2) { S(c, `M${string} 0 L${gx + 15} 0`, INK, 3); S(c, `M${string} 0 L${gx + 13} 0`, '#d9b98a', 1.6); F(c, `M${gx + 12}-3 L${gx + 20} 0 L${gx + 12} 3Z`, STEEL); F(c, `M${string - 1} 0 L${string + 2}-3 L${string + 9}-3 L${string + 7} 0 L${string + 9} 3 L${string + 2} 3Z`, '#f2efe6'); }
};
const pole = (c, x0, x1, color = WOOD, w = 3) => { S(c, `M${x0} 0 L${x1} 0`, INK, w + 2.6); S(c, `M${x0} 0 L${x1} 0`, color, w); S(c, `M${x0}-.7 L${x1}-.7`, 'rgba(255,230,180,.4)', .9); };
const flash = (x, y = 0, color = '#ffd35a') => (c, a) => { if (a < .8) return; at(c, x, y, 0, c => { F(c, 'M0-3 L10-11 L9-4 L24-6 L15 0 L24 7 L9 4 L10 12 L0 3Z', color); F(c, 'M0-2 L14-2 L18 0 L14 2 L0 2Z', '#fffbe0'); for (const [x, y, r] of [[8, -14, 5], [18, -11, 6], [27, -3, 5], [16, 13, 4]]) dot(c, x, y, r, 'rgba(235,232,222,.55)'); }); };
// Bandera vertical en la espalda; m dibuja el emblema en su centro.
const flagpole = (x, y, h, w, cloth, m, sway = 0) => c => { at(c, x, y, sway, c => { S(c, `M0 0 L0 ${-h}`, INK, 4.4); S(c, `M0 0 L0 ${-h}`, '#a98350', 2.2); P(c, `M0 ${-h + 2} L${-w} ${-h + 3} Q${-w - 3} ${-h * .72} ${-w + 1} ${-h * .42} L0 ${-h * .4}Z`, cloth, m && (c => at(c, -w / 2, -h * .7, 0, m)), { w: 1.8 }); }); };

// --- Montura (caballo o corcel mecánico) con su jinete
function rider(c, d, p) {
  const h = d.horse, w = p.walk, s = w == null ? 0 : Math.sin(w), k = w == null ? 0 : Math.cos(w), a = p.act || 0, up = w == null ? 0 : -Math.abs(k) * 4;
  const leg = (x, y, ph, col) => { const q = w == null ? 0 : Math.sin(w + ph), l = w == null ? 0 : Math.max(0, Math.cos(w + ph)); const foot = [x + q * 15, -6 - l * 11]; limb(c, [x, y + up], foot, x < 0 ? 5 : -4, 11, col, 6.6); at(c, foot[0], foot[1], -l * .5, c => { if (h.sock) S(c, 'M0-6 L0-1', h.sock, 6); P(c, 'M-4.4-1 L5-1 L7 6 L-5.4 6Z', h.hoof || '#33262a', null, { depth: 1.6 }); }); };
  const dk = mix(h.coat, '#160a20', .32);
  c.save(); c.scale(.98, .98);
  leg(-24, -44, 2.2, dk); leg(28, -44, 3.6, dk);
  P(c, `M-42 ${-66 + up} Q${-66 - s * 4} ${-64 + up} -62 -30 Q-56-18-52-32 Q-46-48-38 ${-54 + up}Z`, h.mane, c => S(c, 'M-44-62 Q-58-56-57-28 M-42-58 Q-52-50-52-34', 'rgba(255,255,255,.18)', 1.6));
  leg(-32, -44, 0, h.coat); leg(20, -44, 5, h.coat);
  c.translate(0, up); c.rotate(-a * .05);
  P(c, 'M-44-58 Q-48-76-28-75 Q0-69 22-75 Q38-78 41-64 Q44-46 30-39 Q0-32-30-37 Q-44-42-44-58Z', h.coat, h.tex, { depth: 5 });
  P(c, 'M16-70 Q24-98 42-112 L44-122 L51-112 Q66-106 75-91 Q78-82 69-80 Q58-81 53-89 Q50-72 42-54 Q26-50 16-70Z', h.coat, h.tex, { depth: 4 });
  P(c, 'M14-70 Q16-98 40-116 L46-118 Q46-110 40-108 Q30-98 28-86 Q26-76 20-66Z', h.mane, c => S(c, 'M20-74 L30-104 M24-78 L36-106', 'rgba(255,255,255,.2)', 1.6));
  dot(c, 57, -99, 2.6, h.eye || '#1c1418'); dot(c, 57.8, -99.8, .9, '#fff'); dot(c, 71, -87, 1.4, INK);
  h.cloth?.(c); S(c, 'M52-108 L58-86 M50-96 L70-94 M66-96 L64-82', h.rein || LEATHER, 2.4); S(c, 'M64-86 Q40-74 14-80', h.rein || LEATHER, 1.8);
  c.save(); c.translate(-5, -34); c.scale(.94, .94); human(c, d, { act: a }, true); c.restore();
  h.saddle?.(c); const L = d.legs;
  limb(c, [-6, -67], [6, -39], -9, 11, L.color, 9); at(c, 6, -38, .1, c => P(c, 'M-5.6-6 L-5.6 5 L11 5 Q13-1 5-4 L4.6-8Z', L.boot, null, { depth: 2 })); S(c, 'M-2-31 L15-31', GOLD, 2.4);
  h.front?.(c); c.restore();
}
const wheel = (c, x, y, r, turn, o = {}) => { disc(c, x, y, r, o.rim || WOOD, null, { depth: 2 }); dot(c, x, y, r - 4.4, o.gap || '#33231c', 1.2); at(c, x, y, turn, c => { for (let i = 0; i < (o.n || 4); i++) at(c, 0, 0, i * Math.PI / (o.n || 4), c => { S(c, `M${-r + 3} 0 L${r - 3} 0`, INK, 4.6); S(c, `M${-r + 3} 0 L${r - 3} 0`, o.rim || WOOD, 2.6); }); }); disc(c, x, y, r * .27, o.hub || '#8b8d90', null, { depth: 1.4 }); if (o.studs) for (let i = 0; i < 10; i++) dot(c, x + Math.cos(turn + i * .628) * (r - 2.2), y + Math.sin(turn + i * .628) * (r - 2.2), 1.1, o.studs); };
const smoke = (c, x, y, n = 3) => { for (let i = 0; i < n; i++) dot(c, x - i * 6, y - i * 8, 4 + i * 2, `rgba(70,66,72,${.5 - i * .12})`); };
// Operario que asoma detrás de una máquina
const crew = (c, d, x, y, s, act) => { c.save(); c.translate(x, y); c.scale(s, s); human(c, d, { act }); c.restore(); };

const ARMY = {}; // lo rellenan los archivos de js/army
