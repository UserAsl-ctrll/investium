'use strict';
{
// WebViews de Android sin actualizar (Chrome < 86)
if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...n) { this.textContent = ''; this.append(...n); };
const $ = id => document.getElementById(id), cv = $('cv'), cx = cv.getContext('2d');
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('puente-' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { v == null ? localStorage.removeItem('puente-' + k) : localStorage.setItem('puente-' + k, JSON.stringify(v)); } catch {} } };
const RN = Object.keys(ROLES), FN = Object.keys(ARMY);
let opts = { me: 'japon', foe: 'hierro', level: 'normal', ...store.get('opciones', {}) };
let game = null, playing = false, ended = false, sel = new Set(), paused = false, speed = 1, aiming = false, marks = [], shake = 0, tipT = 0, time = 0;
const cam = { W: 0, H: 0, s: 1, base: 1, z: 1, x: 640, y: 350, pad: 0 }, layer = {}, mouse = { x: 0, y: 0 };

const crestOf = (() => { const m = {}; return f => { if (!m[f]) { const c = m[f] = el('canvas', { width: 160, height: 160 }), g = c.getContext('2d'); g.translate(80, 80); g.scale(2, 2); ARMY[f].crest(g); } return m[f]; }; })();
const crestTo = f => { const c = el('canvas', { width: 96, height: 96 }); c.getContext('2d').drawImage(crestOf(f), 0, 0, 96, 96); return c; };
// Busto para los botones: centro (metros sobre los pies) y ancho que se ve, en metros
const FRAME = { siege: [0, .75, 3.6], hero: [.1, 1.8, 1.8], '': [.02, 1.28, .98] };
function portrait(f, role) {
  const c = el('canvas', { width: 116, height: 128 }), g = c.getContext('2d'), [x, y, w] = FRAME[role] || FRAME[''], p = Fig.portrait(f, role);
  p.ready.then(() => { if (!p.img) return; const [ox, oy, k] = p.r, q = 116 / w / k; g.fillStyle = mix(ARMY[f].tone, '#d8c8ac', .55); g.fillRect(0, 0, 116, 128); g.imageSmoothingQuality = 'high'; g.drawImage(p.img, 58 - (ox + x * k) * q, 56 - (oy - y * k) * q, p.img.width * q, p.img.height * q); });
  return c;
}

// --- Menú
const cards = []; let hot = null, hotT = 0;
const BARS = [['Vida', d => d.hp * d.n / 1000], ['Daño', d => d.dmg * d.n / d.cd * (d.splash ? 5 : d.area ? 2.5 : 1) / 140], ['Alcance', d => d.range ? d.range / 310 : .08], ['Velocidad', d => d.speed / 100]];
function menu() {
  const f = opts.me, A = ARMY[f]; if (opts.foe === f) opts.foe = FN.find(x => x !== f);
  store.set('opciones', opts); Promise.all(RN.map(r => Fig.portrait(f, r).ready)).then(() => Fig.army(opts.me, opts.foe)); cards.length = 0;
  $('menu').style.setProperty('--fdeep', A.deep); $('menu').style.setProperty('--ftone', A.tone);
  $('fName').textContent = A.name; $('fEra').textContent = A.era; $('fTrait').textContent = FACTIONS[f].trait;
  $('tabs').replaceChildren(...FN.map(x => { const b = el('button', { title: ARMY[x].name, onclick: () => { opts.me = x; menu(); $('tabs').children[FN.indexOf(x)].focus(); } }, crestTo(x)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', x === f); b.setAttribute('aria-label', ARMY[x].name); return b; }));
  $('foes').replaceChildren(...FN.filter(x => x !== f).map(x => { const b = el('button', { title: ARMY[x].name, onclick: () => { opts.foe = x; menu(); } }, crestTo(x)); b.setAttribute('aria-pressed', x === opts.foe); b.setAttribute('aria-label', 'Rival: ' + ARMY[x].name); return b; }));
  $('levels').replaceChildren(...Object.entries(LEVELS).map(([k, l]) => { const b = el('button', { textContent: l.name, onclick: () => { opts.level = k; menu(); } }); b.setAttribute('aria-pressed', k === opts.level); return b; }));
  const at0 = $('cards').scrollLeft;
  $('cards').replaceChildren(...RN.map((r, i) => {
    const u = A.units[r], c = el('canvas'), d = statsOf(f, r), dl = el('dl');
    for (const [n, fn] of BARS) { const bar = el('i'); bar.style.width = clamp(fn(d), .04, 1) * 100 + '%'; dl.append(el('dt', { textContent: n }), el('dd', {}, bar)); }
    cards.push({ c, r, i }); return el('button', { onclick: () => { hot = hot === r ? null : r; hotT = time; } }, c, el('b', { textContent: u.name }), el('span', { textContent: u.tech }), el('p', { textContent: u.text }), dl);
  }));
  $('cards').scrollLeft = at0;
  const s = store.get('partida'); $('resume').hidden = !s; if (s) $('resume').textContent = `Continuar oleada ${s.save.wave + 1}`;
}
function drawMenu() {
  const A = ARMY[opts.me], dpr = Math.min(devicePixelRatio || 1, 2);
  for (const { c, r } of cards) {
    const W = c.clientWidth, H = c.clientHeight; if (!W || !H) continue;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d'), big = r === 'hero' || r === 'siege', p = Fig.portrait(opts.me, r), y = H * .9; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high';
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, mix(A.tone, '#d9c9ad', .62)); sky.addColorStop(.72, mix(A.tone, '#e3d5b8', .82)); sky.addColorStop(.72, mix(A.tone, '#b9a37c', .82)); sky.addColorStop(1, mix(A.tone, '#a48d68', .8)); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const shade = (x, y, rx) => { g.fillStyle = 'rgba(48,32,24,.3)'; g.beginPath(); g.ellipse(x + rx * .25, y, rx, rx * .34, 0, 0, TAU); g.fill(); };
    if (hot === r) {   // tocada: la escuadra marcha y ataca
      const n = ROLES[r].n, k = Math.min(H / (big ? 108 : 124), W / (big ? 128 : 112)), t = calm ? 0 : (time - hotT) % 4.2, q = t < 2.4 ? Fig.WALK + Math.floor(t * 9) % 6 : t < 2.7 ? Fig.HIT : t < 2.9 ? Fig.HIT + 1 : t < 3.3 ? Fig.HIT + 2 : 0;
      for (let i = 0; i < n; i++) { const x = W / 2 + (n === 1 ? 0 : ((i % 3) - 1) * 32 + (i > 2 ? 14 : -4)) * k, yy = y - (n === 1 ? 6 : 26 - (i > 2 ? 22 : 0) - (i % 3) * 5) * k; shade(x, yy, (big ? 28 : 11) * k); g.save(); g.translate(x, yy); Fig.draw(g, opts.me, r === 'inf' && !i ? 'cap' : r, q, k, dpr); g.restore(); }
    } else if (p.img) {
      const [ox, oy, m] = p.r, k = big ? Math.min(H * .86 / oy, W * .97 / p.img.width) : Math.min(H * .41, W * .56) / m, cx_ = W / 2 - (big ? ox - p.img.width / 2 : 0) * -k; shade(cx_, y, (big ? .95 : .36) * m * k);
      g.drawImage(p.img, cx_ - ox * k, y - oy * k, p.img.width * k, p.img.height * k);
    }
  }
}
const setMenu = on => { document.body.classList.toggle('menu', on); playing = !on; if (on) { ended = false; $('panel').hidden = true; menu(); } else resize(); };

// --- Partida
const tip = (t, s = 4) => { $('tip').textContent = t; tipT = s; };
const NEWS = { 1: 'Vienen tropas de élite y tiradores.', 2: 'Traen artillería, y una escuadra irá a por tus tiradores del cerro.', 3: 'Dos máquinas de asedio. Ve a por ellas cuerpo a cuerpo.', 4: 'Atacan el cerro por dos lados.', 5: 'Tres máquinas. Usa el muro de escudos.', 6: 'Última oleada: viene su héroe.' };
function onEvent(k, u) {
  Sound.play(k);
  if (k === 'camp') { if (!calm) shake = .15; if (tipT <= 0) tip('Están atacando el campamento.', 2); }
  if (k === 'splash') marks.push({ x: u.x, y: u.y, t: 0, kind: 'splash' });
  if (k === 'boom' || k === 'fire') { marks.push({ x: u.x, y: u.y, t: 0, kind: k, r: u.splash }); if (!calm) shake = Math.max(shake, .08); }
  if (k === 'gun') marks.push({ x: u.x + u.face * 46, y: u.y - 46, t: 0, kind: 'puff' });
  if (k === 'clear') { tip(NEWS[game.wave] || '', 7); keep(); }
  if (k === 'won' || k === 'lost') { store.set('partida', null); setTimeout(showEnd, 900, game); }
}
const pack = () => ({ me: opts.me, foe: opts.foe, level: opts.level, save: game.save() });
const keep = () => store.set('partida', pack());
function newGame(save) {
  Fig.army(opts.me, opts.foe);
  game = new Game({ ...opts, save }, onEvent); sel.clear(); marks = []; aiming = ended = false; sig = ''; setPause(false); $('panel').hidden = true;
  $('shop').replaceChildren(...RN.map(r => { const n = ARMY[opts.me].units[r].name, b = el('button', { title: n, onclick: () => buy(r) }, portrait(opts.me, r), el('span', { textContent: ROLES[r].cost })); b.dataset.buy = r; b.setAttribute('aria-label', `Reclutar ${n}, ${ROLES[r].cost} de oro`); return b; }),
    el('button', { id: 'heal', title: 'Cura a todos y repone bajas', onclick: () => buy('heal') }, el('b', { textContent: 'Curar tropas' }), el('span', { textContent: COST_HEAL })));
  $('heal').dataset.buy = 'heal'; document.querySelector('footer').style.setProperty('--tone', ARMY[opts.me].tone);
  setMenu(false); cam.z = cam.base < .62 ? clamp(.62 / cam.base, 1, 2) : 1; cam.x = 620; cam.y = 350; bound(); hud();
}
$('start').onclick = () => { Sound.init(); newGame(); tip('Toca una escuadra y luego el puente. Cuando estés listo, pulsa «Que vengan».', 9); };
$('resume').onclick = () => { const s = store.get('partida'); if (!s) return; Sound.init(); Object.assign(opts, { me: s.me, foe: s.foe, level: s.level }); newGame(s.save); };
$('again').onclick = () => newGame(); $('back').onclick = $('toMenu').onclick = () => setMenu(true);
function showEnd(g) {
  if (g !== game || !playing) return;
  const won = g.phase === 'won'; ended = true;
  $('pTitle').textContent = won ? 'El puente es tuyo' : 'El campamento ha caído';
  $('pText').textContent = won ? `Aguantaste las siete oleadas con el campamento al ${Math.ceil(g.camp)} %. ${g.kills} enemigos abatidos, ${g.lost} bajas propias.` : `Resististe ${g.wave} de ${WAVES.length} oleadas y abatiste a ${g.kills} enemigos. Prueba con dos escuadras de élite en el puente y los tiradores en la punta derecha del cerro.`;
  $('panel').hidden = false; $('again').focus();
}

// --- Cámara: rueda o dos dedos para acercar, un dedo para mover
function resize() {
  const r = $('stage').getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  if (!r.width || !r.height) return;
  Object.assign(cam, { W: r.width, H: r.height, dpr, pad: innerHeight <= 500 ? 50 : 0 });
  const fit = Math.min(cam.W / VIEW.w, cam.H / VIEW.h);
  cam.base = Math.max(fit, cam.W / WORLD.w, cam.H / WORLD.h, Math.min(cam.H / VIEW.h, fit * 2));
  cv.width = cam.W * dpr; cv.height = cam.H * dpr;
  bound(); paintLayers();
}
function bound() {
  cam.z = clamp(cam.z, 1, Math.max(2.4, 1 / cam.base)); cam.s = cam.base * cam.z;
  const w = cam.W / cam.s / 2, h = cam.H / cam.s / 2, p = cam.pad / cam.s;
  cam.x = 2 * w > VIEW.w + 100 ? clamp(VIEW.w / 2, WORLD.x + w, WORLD.x + WORLD.w - w) : clamp(cam.x, w - 40, VIEW.w - w + 60);
  const y0 = Math.max(WORLD.y + h, h - p), y1 = Math.min(WORLD.y + WORLD.h - h, VIEW.h - h + p); cam.y = y0 > y1 ? VIEW.h / 2 : clamp(cam.y, y0, y1);
}
function zoom(k, px, py) { const x = (px - cam.W / 2) / cam.s + cam.x, y = (py - cam.H / 2) / cam.s + cam.y; cam.z *= k; bound(); cam.x = x - (px - cam.W / 2) / cam.s; cam.y = y - (py - cam.H / 2) / cam.s; bound(); }
function paintLayers() {
  const s = Math.min(cam.base * cam.dpr * 1.25, 1.75); if (layer.s && Math.abs(layer.s - s) < .04) return; layer.s = s;
  const make = () => { const c = el('canvas', { width: WORLD.w * s, height: WORLD.h * s }), g = c.getContext('2d'); g.scale(s, s); g.translate(-WORLD.x, -WORLD.y); return [c, g]; };
  const [a, g] = make(), pine = paintMap(g), [b, h] = make(); paintFront(h, pine); layer.map = a; layer.front = b;
}
const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const toWorld = e => { const [x, y] = local(e); return { x: (x - cam.W / 2) / cam.s + cam.x, y: (y - cam.H / 2) / cam.s + cam.y }; };

// --- Dibujo de la batalla
const flag = s => { const n = s.units.length || 1; let x = 0, y = 0; for (const u of s.units) { x += u.x; y += u.y; } return s.d.n > 1 ? { x: x / n - 58, y: y / n - 34 } : { x: x / n - 62, y: y / n - 62 }; };
const ring = (x, y, r, color, w = 2.5) => { cx.strokeStyle = color; cx.lineWidth = w; cx.beginPath(); cx.ellipse(x, y, Math.max(0, r), Math.max(0, r * .62), 0, 0, TAU); cx.stroke(); };
const blob = (x, y, r, color) => { cx.fillStyle = color; cx.beginPath(); cx.ellipse(x, y, r, r * .42, 0, 0, TAU); cx.fill(); };
const ball = (x, y, r, color) => { cx.fillStyle = color; cx.beginPath(); cx.arc(x, y, Math.max(0, r), 0, TAU); cx.fill(); };
// Qué foto toca: de espaldas si va hacia arriba; prepara el golpe justo antes de darlo.
function pose(u) {
  const f = u.foe && !u.foe.dead && u.idle > 3 ? u.foe : null, dx = f ? f.x - u.x : u.x - (u.px ?? u.x), dy = f ? f.y - u.y : u.y - (u.py ?? u.y), w = f ? 9 : Math.hypot(dx, dy); if (!paused) { u.px = u.x; u.py = u.y; }
  if (w > .05) { const k = f ? .2 : Math.min(.2, w * .25); u.hx = (u.hx ?? u.face) * (1 - k) + dx / Math.hypot(dx, dy) * k; u.hy = (u.hy || 0) * (1 - k) + dy / Math.hypot(dx, dy) * k; }
  const up = u.hy / Math.abs(u.hx || .01); u.up = up < -.5 ? true : up > -.25 ? false : !!u.up; const back = u.up ? Fig.BACK : 0;
  if (u.idle < 4) return back + Fig.WALK + (Math.floor(u.walk * 1.5 / TAU * 6 + u.x0) % 6 + 6) % 6;
  const bow = u.d.bullet === 'arrow' && (u.d.faction === 'sultanato' || u.d.faction === 'mongoles') && u.role === 'shot', since = u.d.cd - u.cd;
  if (u.swing > 0) return back + Fig.HIT + (bow || u.swing < .14 ? 2 : 1);
  if (!f && !(u.d.range && u.cd > 0 && since < .8)) return back;
  if (since < (u.role === 'siege' ? .9 : .35)) return back + Fig.HIT + 2;
  const near = u.d.range || dist(u, f || u) < u.d.r + 34; return back + (near && u.cd < (bow ? .9 : .3) ? Fig.HIT + (bow && u.cd < .5 ? 1 : 0) : u.d.range && u.role !== 'siege' ? Fig.HIT : 0);
}
const skin = u => u.role === 'inf' && u.cap ? 'cap' : u.role;
const LEAVES = Array.from({ length: calm ? 0 : 16 }, (_, i) => ({ x: i * 97, y: i * 61 % 850, v: 14 + i % 5 * 6 }));
function drawMark(m) {
  const t = m.t;
  if (m.kind === 'go') return ring(m.x, m.y, 34 * (1 - t), `rgba(255,246,210,${1 - t})`, 4);
  cx.globalAlpha = 1 - t;
  if (m.kind === 'splash') for (let i = 0; i < 7; i++) line(cx, [[m.x + (i - 3) * 6, m.y + 60], [m.x + (i - 3) * (6 + t * 14), m.y + 36 - Math.sin(t * 3) * 26]], '#eafaff', 3);
  if (m.kind === 'puff') for (let i = 0; i < 3; i++) ball(m.x + (i - 1) * 5 * (1 + t), m.y - t * 16 - i * 3, 3 + t * 6, 'rgba(228,224,214,.55)');
  if (m.kind === 'boom' || m.kind === 'fire') {
    const fire = m.kind === 'fire'; blob(m.x, m.y, m.r * .8, 'rgba(38,24,20,.4)');
    for (let i = 0; i < 9; i++) { const a = i * .7, q = m.r * (.25 + t * .6) * (.6 + i % 3 * .25); ball(m.x + Math.cos(a) * q, m.y + Math.sin(a) * q * .55 - t * 34 - i % 3 * 6, (1 - t * .5) * (9 + i % 4 * 3), t < .3 || fire && t < .75 ? ['#ff8a2b', '#ffc94f', '#e2492c'][i % 3] : 'rgba(92,82,80,.6)'); }
    if (t < .2) ball(m.x, m.y - 10, 24, '#fff4c8');
  }
  cx.globalAlpha = 1;
}
function draw() {
  const k = cam.s * cam.dpr, j = shake > 0 ? Math.sin(time * 90) * 3 : 0, box = [WORLD.x, WORLD.y, WORLD.w, WORLD.h];
  cx.setTransform(k, 0, 0, k, (cam.W / 2 - cam.x * cam.s + j) * cam.dpr, (cam.H / 2 - cam.y * cam.s) * cam.dpr);
  cx.drawImage(layer.map, ...box); cx.lineCap = 'round';
  if (!calm) for (let i = 0; i < 44; i++) {
    const t = (time * (.35 + i % 5 * .07) + i * .37) % 1; cx.globalAlpha = Math.sin(t * Math.PI) * .75;
    if (i < 26) { const a = i / 26, x = 392 + a * 210 + t * (150 - a * 115), y = 48 + t * 118; line(cx, [[x, y], [x + 5, y + 20]], '#f2fdff', 3); }
    else { const a = (i - 26) / 18, x = 800 + a * 120 + t * 45, y = 425 + t * 62; line(cx, [[x, y], [x + 16, y + 9]], '#f2fdff', 2.5); }
  }
  cx.globalAlpha = 1;
  const px = cam.s * cam.dpr;
  for (const b of game.bodies) if (!b.fell) {
    cx.save(); cx.globalAlpha = clamp((16 - b.t) / 4, 0, 1); cx.translate(b.x, b.y); cx.scale(b.face, 1);
    if (b.t < .22) { cx.rotate(-b.t * 3.4); Fig.draw(cx, b.d.faction, skin(b), 0, 1, px); } else { if (b.d.n > 1) blob(-4, 2, 24, 'rgba(70,20,14,.25)'); Fig.draw(cx, b.d.faction, skin(b), Fig.DEAD, 1, px); }
    cx.restore();
  }
  for (const s of sel) if (s.moving) { cx.setLineDash([7, 8]); line(cx, [[s.x, s.y], [s.goal.x, s.goal.y]], 'rgba(255,248,220,.6)', 2); cx.setLineDash([]); ring(s.goal.x, s.goal.y, 30, 'rgba(255,248,220,.8)'); }
  // Peana de color: dorada la tuya, roja la suya
  for (const u of game.units) { const r = u.d.n === 1 ? 38 : 12; blob(u.x + r * .4, u.y + 1, r * 1.25, 'rgba(44,32,20,.36)'); ring(u.x, u.y, r, u.side ? 'rgba(196,40,28,.6)' : 'rgba(255,226,130,.6)', 1.4); if (sel.has(u.s)) ring(u.x, u.y, r + 3.5, '#fff', 2.5); if (!u.side && game.wallT > 0 && MELEE.includes(u.role)) ring(u.x, u.y, r + 7, 'rgba(255,205,90,.9)', 3); }
  for (const a of game.arrows) if (a.done) line(cx, [[a.x, a.y], [a.x - (a.x > a.x0 ? 7 : -7), a.y - 12]], '#5b4630', 1.6);
  for (const r of game.rains) ring(r.x, r.y, POWERS.rain.r, 'rgba(210,58,37,.8)', 3);
  if (aiming) { ring(mouse.x, mouse.y, POWERS.rain.r, '#fff', 3); ring(mouse.x, mouse.y, 5, '#fff', 3); }
  for (const u of [...game.units, ...game.bodies.filter(b => b.fell)].sort((a, b) => a.y - b.y)) {
    cx.save(); cx.translate(u.x, u.y + (u.fell ? u.t * u.t * 190 : u.kt > 0 ? -Math.sin(u.kt / .28 * Math.PI) * 14 : 0));
    if (u.fell) { cx.globalAlpha = clamp(1.1 - u.t, 0, 1); cx.rotate(u.t * 5); }
    const moving = u.walk !== u.lastWalk; if (!paused) { u.idle = moving ? 0 : (u.idle || 0) + 1; u.lastWalk = u.walk; }
    u.x0 = u.x0 ?? Math.random() * 6; const q = u.fell ? 0 : pose(u); cx.scale(u.face, 1); if (!u.fell && !(u.idle < 4)) cx.scale(1, 1 + Math.sin(time * 2.6 + u.x0) * .008);
    Fig.draw(cx, u.d.faction, skin(u), q, 1, px);
    if (u.hit > 0) { const h = u.d.n === 1 ? 62 : 40; for (let i = 0; i < 5; i++) { cx.save(); cx.translate(5, -h); cx.rotate(i * 1.257 + .5); cx.fillStyle = '#fff3c4'; cx.fillRect(5, -1.2, 9, 2.4); cx.restore(); } }
    cx.restore();
  }
  for (const a of game.arrows) if (!a.done) {
    const p = t => [a.x0 + (a.x - a.x0) * t, a.y0 + (a.y - a.y0) * t - Math.sin(t * Math.PI) * a.arc], t = a.t / a.T, [x, y] = p(t);
    if (a.kind === 'pot') { ball(x, y, 7, INK); ball(x, y, 5, '#b5623c'); ball(x - 2, y - 7, 5, '#ff8a2b'); ball(x - 2, y - 8, 2.6, '#ffe07a'); }
    else if (a.splash) { line(cx, [p(Math.max(0, t - .12)), [x, y]], 'rgba(235,230,215,.5)', 5); ball(x, y, 6, INK); ball(x + 1.4, y - 1.6, 2.2, '#8d8d95'); }
    else line(cx, [p(Math.max(0, t - (a.kind === 'ball' ? .3 : .08))), [x, y]], a.kind === 'ball' ? '#ffdf8a' : a.side ? '#2a2124' : '#fff3cf', 2.2);
  }
  marks.forEach(drawMark);
  cx.drawImage(layer.front, ...box);
  for (const l of LEAVES) { const x = (l.x + time * l.v) % 1500 - 150, y = (l.y + time * l.v * .5 + Math.sin(time + l.x) * 14) % 850; cx.fillStyle = l.x % 2 ? '#e0a23c' : '#c4512f'; cx.beginPath(); cx.ellipse(x, y, 4, 2, time + l.x, 0, TAU); cx.fill(); }
  const big = clamp(.62 / cam.s, .8, 1.35);
  for (const s of game.squads) {
    const f = flag(s); let hp = 0; for (const u of s.units) hp += Math.max(0, u.hp);
    cx.save(); cx.translate(f.x, f.y); cx.scale(big, big); if (sel.has(s)) ball(0, 0, 24, '#fff'); cx.drawImage(crestOf(s.d.faction), -23, -23, 46, 46);
    cx.fillStyle = '#1c1b1e'; cx.fillRect(-19, 23, 38, 7); cx.fillStyle = s.side ? '#e2412c' : '#b4d25c'; cx.fillRect(-18, 24, 36 * hp / (s.d.n * s.d.hp), 5); cx.restore();
  }
  if (drag?.box) { const { a, b } = drag; cx.fillStyle = 'rgba(255,246,210,.14)'; cx.strokeStyle = '#fff6d2'; cx.lineWidth = 1.5; cx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); cx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); }
  if (paused) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = 'rgba(28,27,30,.22)'; cx.fillRect(0, 0, cv.width, cv.height); }
}

// --- Mandos
const ICON = {
  rain: c => { for (const [x, y] of [[-9, -6], [3, -10], [12, 2]]) at(c, x, y, 1.95, c => { S(c, 'M-12 0 L10 0 M-10 0 L-14-3 M-10 0 L-14 3', BONE, 2); F(c, 'M9-4 L17 0 L9 4Z', '#fff'); }); },
  wall: c => { for (const x of [-11, 11, 0]) { const d = `M${x - 9}-13 Q${x}-16 ${x + 9}-13 L${x + 9} 2 Q${x + 7} 12 ${x} 16 Q${x - 7} 12 ${x - 9} 2Z`; F(c, d, x ? '#c8ccd0' : GOLD); S(c, d + ` M${x}-14 L${x} 15`, INK, 1.8); } },
  charge: c => { F(c, 'M-18 6 Q-6 6 4-12 L16-14 Q18-2 12 6 Q0 16-14 14Z', BONE); S(c, 'M-10 5 L-7 13 M2-6 L10 6', GOLD, 4); S(c, 'M22-14 L27-18 M24-6 L30-6 M22 2 L27 6', '#fff', 2.4); },
};
document.querySelectorAll('[data-power]').forEach(b => { const c = b.firstElementChild, k = b.dataset.power; c.width = c.height = 126; const g = c.getContext('2d'); g.scale(2.6, 2.6); g.translate(k === 'charge' ? 20 : 24, 24); ICON[k](g); b.onclick = () => power(k); });
let sig = '';
function hud() {
  const g = game, left = g.squads.filter(s => s.side).length, set = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
  set('wave', `Oleada ${Math.min(g.wave + 1, WAVES.length)} de ${WAVES.length}`);
  set('status', g.phase === 'ready' ? 'Coloca tus tropas' : g.phase === 'break' ? `Atacan en ${Math.ceil(g.timer)} s` : g.phase === 'fight' ? (left === 1 ? 'Queda 1 escuadra' : `Quedan ${left} escuadras`) : '');
  set('camp', String(Math.ceil(g.camp))); $('campBar').style.width = g.camp + '%'; set('gold', String(g.gold));
  $('go').hidden = ended || !['ready', 'break'].includes(g.phase); set('go', g.phase === 'break' ? `Que vengan (+${Math.round(g.timer)} de oro)` : 'Que vengan');
  document.querySelectorAll('[data-power]').forEach(b => { const k = b.dataset.power, c = g.cd[k]; b.disabled = c > 0; b.style.setProperty('--p', (1 - c / POWERS[k].cd) * 100 + '%'); b.classList.toggle('on', k === 'rain' && aiming); });
  document.querySelectorAll('[data-buy]').forEach(b => { b.disabled = !g.canBuy(b.dataset.buy); });
  const mine = g.mine, now = mine.map(s => s.id).join();
  if (now !== sig) { sig = now; $('squads').replaceChildren(...mine.map((s, i) => { const b = el('button', { onclick: e => pick([s], e.shiftKey) }, portrait(s.d.faction, s.role), el('i', {}, el('u'))); b.setAttribute('aria-label', `${ARMY[s.d.faction].units[s.role].name}, escuadra ${i + 1}`); return b; })); }
  mine.forEach((s, i) => { const b = $('squads').children[i]; let hp = 0; for (const u of s.units) hp += u.hp; b.setAttribute('aria-pressed', sel.has(s)); b.querySelector('u').style.width = hp / (s.d.n * s.d.hp) * 100 + '%'; });
}
const pick = (list, add) => { if (!add) sel.clear(); for (const s of list) add && sel.has(s) && list.length === 1 ? sel.delete(s) : sel.add(s); };
const setPause = v => { paused = v; $('pause').setAttribute('aria-pressed', v); if (v) tip('En pausa. Puedes dar órdenes igualmente.', 3); };
const power = k => { if (k === 'rain') { if (game.cd.rain <= 0) { aiming = !aiming; if (aiming) tip('Toca dónde quieres que caigan las flechas.', 4); } } else game.power(k); };
const buy = k => { const s = game.buy(k); if (s) { pick([s]); tip(`${ARMY[opts.me].units[k].name} en el campamento. Toca adónde debe ir.`, 4); } };
$('go').onclick = () => game.startWave(); $('pause').onclick = () => setPause(!paused);
$('speed').onclick = e => { speed = speed === 1 ? 2 : 1; e.target.textContent = 'x' + speed; };
$('sound').onclick = e => e.target.setAttribute('aria-pressed', Sound.toggle());

// --- Entrada: ratón (clic, recuadro, rueda) y táctil (tocar, arrastrar, pellizcar)
let drag = null, lastTap = { t: 0 }; const fingers = new Map(); let pinch = null;
function hitSquad(p) {
  let best = null, bd = 1e9; const m = Math.max(24, 24 / cam.s);
  for (const s of game.mine) {
    const f = flag(s), d = Math.hypot(f.x - p.x, f.y - p.y); if (d < m && d < bd) { bd = d; best = s; }
    for (const u of s.units) { const e = Math.hypot(u.x - p.x, (u.y - 28 - p.y) * .7); if (e < (u.d.n === 1 ? 34 : 19) && e < bd) { bd = e; best = s; } }
  }
  return best;
}
const order = p => { const list = [...sel]; if (!list.length) return; game.order(list, p.x, p.y); marks.push({ ...p, t: 0, kind: 'go' }); };
const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
cv.oncontextmenu = e => e.preventDefault();
cv.addEventListener('wheel', e => { e.preventDefault(); if (playing) zoom(Math.exp(-e.deltaY * .0015), ...local(e)); }, { passive: false });
cv.onpointerdown = e => {
  if (!playing || ended) return; Sound.init(); fingers.set(e.pointerId, local(e)); cv.setPointerCapture(e.pointerId);
  if (fingers.size === 2) { drag = null; pinch = spread(); return; }
  if (fingers.size > 2 || pinch) return;
  const p = toWorld(e); Object.assign(mouse, p);
  if (e.button === 2) { aiming = false; order(p); return; }
  drag = { id: e.pointerId, a: p, b: p, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, pan: e.pointerType !== 'mouse' || e.button === 1, far: false };
};
cv.onpointermove = e => {
  Object.assign(mouse, toWorld(e)); if (fingers.has(e.pointerId)) fingers.set(e.pointerId, local(e));
  if (pinch && fingers.size === 2) { const n = spread(); cam.x -= (n.x - pinch.x) / cam.s; cam.y -= (n.y - pinch.y) / cam.s; zoom(n.d / pinch.d, n.x, n.y); pinch = n; return; }
  if (drag?.id !== e.pointerId) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy; if (Math.hypot(dx, dy) > 9) drag.far = true; if (!drag.far) return;
  if (drag.pan) { cam.x = drag.cx - dx / cam.s; cam.y = drag.cy - dy / cam.s; bound(); } else { drag.box = !aiming; drag.b = toWorld(e); }
};
const lift = e => { fingers.delete(e.pointerId); if (!fingers.size) pinch = null; };
cv.onpointercancel = e => { lift(e); drag = null; };
cv.onpointerup = e => {
  lift(e); if (drag?.id !== e.pointerId) return;
  const d = drag, p = toWorld(e); drag = null; if (d.pan && d.far || ended) return;
  if (aiming) { if (game.power('rain', p.x, p.y)) aiming = false; return; }
  if (d.box) { const [x0, x1] = [d.a.x, p.x].sort((a, b) => a - b), [y0, y1] = [d.a.y, p.y].sort((a, b) => a - b); pick(game.mine.filter(s => s.units.some(u => u.x > x0 && u.x < x1 && u.y - 22 > y0 && u.y - 22 < y1)), e.shiftKey); return; }
  const s = hitSquad(p), n = performance.now();
  if (s) { pick(lastTap.s === s && n - lastTap.t < 350 ? game.mine.filter(q => q.role === s.role) : [s], e.shiftKey); lastTap = { s, t: n }; } else order(p);
};
addEventListener('keydown', e => {
  if (!playing || ended || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase(), pw = { q: 'rain', w: 'wall', e: 'charge' }[k];
  if (k === ' ') { e.preventDefault(); if (!e.repeat) setPause(!paused); } else if (pw) power(pw); else if (k === 'a') pick(game.mine);
  else if (k === 'escape') { aiming = false; sel.clear(); } else if (/^\d$/.test(k)) { const s = game.mine[(+k + 9) % 10]; if (s) pick([s], e.shiftKey); }
});
addEventListener('keyup', e => { if (e.key === ' ' && playing) e.preventDefault(); });
const sleep = () => { if (playing && !ended) setPause(true); };
document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); });

// --- Bucle: simulación a paso fijo de 1/60
let prev = 0, acc = 0, hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now; time += dt;
  if (!playing) { drawMenu(); return; }
  shake -= dt; if (tipT > 0 && (tipT -= dt) <= 0) $('tip').textContent = '';
  if (!paused) { acc += dt * speed; while (acc >= 1 / 60) { game.update(1 / 60); acc -= 1 / 60; } }
  for (const s of sel) if (!s.units.length) sel.delete(s);
  for (const m of marks) m.t += dt * 1.5; marks = marks.filter(m => m.t < 1);
  if (cam.W && layer.map) draw();
  if ((hudT -= dt) <= 0) { hudT = .1; hud(); }
}
// Botón Atrás de Android: pausa, luego menú, luego salir (false).
self.puente = { get game() { return game; }, get cam() { return cam; }, newGame, opts, sleep, back() { if (!playing) return false; if (paused || ended) setMenu(true); else setPause(true); return true; } };
new ResizeObserver(resize).observe($('stage'));
menu(); requestAnimationFrame(frame);
// Una versión nueva de la página no borra la oleada en curso: se recupera desde el menú.
self.claude?.hot?.snapshot(() => playing && !ended && game.phase === 'break' ? { p: pack() } : {});
self.claude?.hot?.ready?.(d => { if (d?.p) { store.set('partida', d.p); menu(); } });
}
