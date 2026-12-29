'use strict';
{
const $ = id => document.getElementById(id), cv = $('cv'), cx = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let game, sel = new Set(), started = false, paused = false, speed = 1, aiming = false, drag = null, marks = [], shake = 0, tipT = 0, time = 0, lastEnd = false;
const cam = { s: 1, x: 0, y: 0, W: 0, H: 0 }, layer = {}, mouse = { x: 0, y: 0 };

// --- Partida
const best = { get: () => { try { return +localStorage.getItem('puente-mejor') || 0; } catch { return 0; } }, set: v => { try { localStorage.setItem('puente-mejor', v); } catch {} } };
const tip = (t, s = 4) => { $('tip').textContent = t; tipT = s; };
const NEWS = { 1: 'Llegan escudos: las flechas apenas los hieren.', 2: 'Un carro blindado. Y una escuadra irá a por tus arqueros del cerro.', 3: 'Traen ballestas. El muro de escudos ayuda.', 4: 'Dos carros. Recibe la carga en el puente.', 5: 'Atacan por los dos frentes.', 6: 'Última oleada: viene el caudillo.' };
function onEvent(k, u) {
  Sound.play(k);
  if (k === 'camp' && !calm) shake = .15;
  if (k === 'camp' && tipT <= 0) tip('Están atacando el campamento.', 2);
  if (k === 'splash') marks.push({ x: u.x, y: u.y, t: 0, kind: 'splash' });
  if (k === 'clear') tip(NEWS[game.wave] || '', 7);
  if (k === 'won' || k === 'lost') setTimeout(showEnd, 900);
}
function newGame(save) {
  game = new Game(save, onEvent); sel.clear(); marks = []; aiming = false; lastEnd = false;
  self.claude?.hot?.snapshot(() => snap);
}
let snap = {}; // se refresca entre oleadas, así una versión nueva de la página no borra la partida
function showEnd() {
  const won = game.phase === 'won', w = game.wave, rec = best.get();
  if (w > rec) best.set(w);
  $('pTitle').textContent = won ? 'El puente es tuyo' : 'El campamento ha caído';
  $('pText').textContent = won ? `Aguantaste las siete oleadas con el campamento al ${Math.ceil(game.camp)} %. ${game.kills} enemigos abatidos, ${game.lost} bajas propias.`
    : `Resististe ${w} de ${WAVES.length} oleadas y abatiste ${game.kills} enemigos. Tu mejor marca: ${Math.max(w, rec)}.`;
  $('pHow').hidden = true; $('pKeys').hidden = won;
  $('pKeys').textContent = 'Prueba con dos escuadras de lanceros en el puente y los arqueros en la punta derecha del cerro.';
  $('start').textContent = 'Jugar otra vez'; $('panel').hidden = false; lastEnd = true; snap = {}; $('start').focus();
}
$('start').onclick = () => {
  Sound.init(); if (lastEnd) newGame();
  started = true; $('panel').hidden = true;
  tip('Toca una escuadra amarilla y mándala al puente.', 8);
};

// --- Cámara: en pantallas verticales se arrastra; en anchas se ve más paisaje.
function resize() {
  const r = $('stage').getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  if (!r.width || !r.height) return;
  const fit = Math.min(r.width / VIEW.w, r.height / VIEW.h), fill = Math.max(r.width / WORLD.w, r.height / WORLD.h);
  const first = !cam.W;
  cam.W = r.width; cam.H = r.height; cam.s = Math.max(fit, fill, Math.min(r.height / VIEW.h, fit * 2)); cam.dpr = dpr;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  if (first) { cam.x = VIEW.w * (r.width < 700 ? .46 : .5); cam.y = VIEW.h / 2; }
  bound(); paintLayers();
}
function bound() {
  const w = cam.W / cam.s / 2, h = cam.H / cam.s / 2;
  const x0 = 2 * w > VIEW.w ? VIEW.w / 2 : 0;
  if (x0) cam.x = clamp(x0, WORLD.x + w, WORLD.x + WORLD.w - w); else cam.x = clamp(cam.x, w - 40, VIEW.w - w + 60);
  cam.y = 2 * h > VIEW.h ? VIEW.h / 2 : clamp(cam.y, h, VIEW.h - h);
}
function paintLayers() {
  const s = Math.min(cam.s * cam.dpr, 2); if (layer.s === s) return; layer.s = s;
  const make = () => { const c = document.createElement('canvas'); c.width = WORLD.w * s; c.height = WORLD.h * s; const g = c.getContext('2d'); g.scale(s, s); g.translate(-WORLD.x, -WORLD.y); return [c, g]; };
  const [a, g] = make(), pine = paintMap(g), [b, h] = make(); paintFront(h, pine);
  layer.map = a; layer.front = b;
}
const toWorld = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - cam.W / 2) / cam.s + cam.x, y: (e.clientY - r.top - cam.H / 2) / cam.s + cam.y }; };

// --- Sprites en caché: tipo x paso x golpe
const atlas = {}, SZ = 128, SC = 2;
function sprite(type, walk, act) {
  const f = type === 'wagon' ? Math.floor(walk * 2) % 9 : Math.floor(walk / 6.283 * 8) % 8, k = type + f + (act ? 'a' : '');
  if (!atlas[k]) { const c = document.createElement('canvas'); c.width = c.height = SZ * SC; const g = c.getContext('2d'); g.scale(SC, SC); g.translate(SZ / 2, SZ * .75); drawSoldier(g, type, type === 'wagon' ? f / 2 : f / 8 * 6.283, act); atlas[k] = c; }
  return atlas[k];
}
const crest = (c, type) => { c.width = 76; c.height = 84; const g = c.getContext('2d'); g.translate(38, 41); drawCrest(g, type, 34); };
document.querySelectorAll('[data-crest]').forEach(c => crest(c, c.dataset.crest));

// --- Dibujo
const flag = s => { const n = s.units.length || 1; let x = 0, y = 0; for (const u of s.units) { x += u.x; y += u.y; } return { x: x / n - (s.units.length > 1 ? 46 : 0), y: y / n - (s.units.length > 1 ? 34 : s.type === 'wagon' ? 84 : 78) }; };
const ring = (x, y, r, color, w = 2.5) => { cx.strokeStyle = color; cx.lineWidth = w; cx.beginPath(); cx.ellipse(x, y, r, r * .62, 0, 0, 7); cx.stroke(); };
const LEAVES = Array.from({ length: calm ? 0 : 16 }, (_, i) => ({ x: i * 97, y: i * 61 % 850, v: 14 + i % 5 * 6 }));
function draw() {
  const k = cam.s * cam.dpr, j = shake > 0 ? Math.sin(time * 90) * 3 : 0;
  cx.setTransform(k, 0, 0, k, (cam.W / 2 - cam.x * cam.s + j) * cam.dpr, (cam.H / 2 - cam.y * cam.s) * cam.dpr);
  cx.drawImage(layer.map, WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  // Agua viva
  cx.lineCap = 'round';
  if (!calm) for (let i = 0; i < 44; i++) {
    const t = (time * (.35 + i % 5 * .07) + i * .37) % 1, up = i < 26;
    cx.globalAlpha = Math.sin(t * 3.14) * .75;
    if (up) { const a = i / 26, x = 392 + a * 210 + t * (150 - a * 115), y = 48 + t * 118; line(cx, [[x, y], [x + 5, y + 20]], '#f2fdff', 3); }
    else { const a = (i - 26) / 18, x = 800 + a * 120 + t * 45, y = 425 + t * 62; line(cx, [[x, y], [x + 16, y + 9]], '#f2fdff', 2.5); }
  }
  cx.globalAlpha = 1;
  for (const b of game.bodies) {
    if (b.fell) continue;
    cx.save(); cx.globalAlpha = clamp((16 - b.t) / 4, 0, .8); cx.translate(b.x, b.y);
    if (b.type === 'wagon') { cx.globalAlpha *= .8; cx.scale(1, .45); } else cx.rotate(-b.face * Math.min(1.45, b.t * 7));
    cx.scale(b.face, 1); cx.drawImage(sprite(b.type, 0, 0), -SZ / 2, -SZ * .75, SZ, SZ); cx.restore();
  }
  for (const s of sel) if (s.moving) { cx.setLineDash([7, 8]); line(cx, [[s.x, s.y], [s.goal.x, s.goal.y]], 'rgba(255,248,220,.5)', 2); cx.setLineDash([]); ring(s.goal.x, s.goal.y, 26, 'rgba(255,248,220,.8)'); }
  for (const s of sel) for (const u of s.units) ring(u.x, u.y, 12, '#fff6d2', 2);
  if (game.wallT > 0) for (const u of game.units) if (u.type === 'spear') ring(u.x, u.y, 14, 'rgba(255,205,90,.9)', 3);
  for (const a of game.arrows) if (a.done) line(cx, [[a.x, a.y], [a.x - (a.x > a.x0 ? 7 : -7), a.y - 12]], '#5b4630', 1.6);
  for (const m of marks) {
    if (m.kind === 'go') ring(m.x, m.y, 34 * Math.max(0, 1 - m.t), `rgba(255,246,210,${1 - m.t})`, 4);
    else { cx.globalAlpha = 1 - m.t; for (let i = 0; i < 7; i++) line(cx, [[m.x + (i - 3) * 6, m.y + 60], [m.x + (i - 3) * (6 + m.t * 14), m.y + 36 - Math.sin(m.t * 3) * 26]], '#eafaff', 3); cx.globalAlpha = 1; }
  }
  for (const r of game.rains) ring(r.x, r.y, POWERS.rain.r, 'rgba(210,58,37,.8)', 3);
  if (aiming) { ring(mouse.x, mouse.y, POWERS.rain.r, '#fff', 3); ring(mouse.x, mouse.y, 5, '#fff', 3); }
  const list = [...game.units, ...game.bodies.filter(b => b.fell)].sort((a, b) => a.y - b.y);
  for (const u of list) {
    cx.save(); cx.translate(u.x, u.y + (u.fell ? u.t * u.t * 190 : u.kt > 0 ? -Math.sin(u.kt / .28 * 3.14) * 14 : 0)); if (u.fell) { cx.globalAlpha = clamp(1.1 - u.t, 0, 1); cx.rotate(u.t * 5); }
    cx.scale(u.face, 1); cx.drawImage(sprite(u.type, u.walk || 0, u.swing > 0), -SZ / 2, -SZ * .75, SZ, SZ);
    if (u.hit > 0) { cx.fillStyle = '#fff3c4'; const h = u.d.n === 1 ? 34 : 18; for (let i = 0; i < 4; i++) { cx.save(); cx.translate(4, -h); cx.rotate(i * 1.57 + .5); cx.fillRect(4, -1, 7, 2); cx.restore(); } }
    cx.restore();
  }
  for (const a of game.arrows) if (!a.done) {
    const p = t => [a.x0 + (a.x - a.x0) * t, a.y0 + (a.y - a.y0) * t - Math.sin(t * 3.1416) * a.arc], t = a.t / a.T;
    line(cx, [p(Math.max(0, t - .07)), p(t)], a.side ? '#26262b' : '#fff3cf', 2.2);
  }
  cx.drawImage(layer.front, WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  for (const l of LEAVES) { const x = (l.x + time * l.v) % 1500 - 150, y = (l.y + time * l.v * .5 + Math.sin(time + l.x) * 14) % 850; cx.fillStyle = l.x % 2 ? '#e0a23c' : '#c4512f'; cx.beginPath(); cx.ellipse(x, y, 4, 2, time + l.x, 0, 7); cx.fill(); }
  const hurt = clamp(1 / cam.s * .62, 1, 1.5); // los estandartes no encogen demasiado en el móvil
  for (const s of game.squads) {
    const f = flag(s), n = UNITS[s.type].n; let hp = 0; for (const u of s.units) hp += Math.max(0, u.hp);
    const on = sel.has(s); cx.save(); cx.translate(f.x, f.y); cx.scale(hurt, hurt);
    cx.fillStyle = 'rgba(40,32,20,.3)'; cx.beginPath(); cx.ellipse(4, 4, 21, 22, 0, 0, 7); cx.fill();
    if (on) { cx.fillStyle = '#fff6d2'; cx.beginPath(); cx.arc(0, 0, 26, 0, 7); cx.fill(); }
    drawCrest(cx, s.type, 20);
    cx.fillStyle = '#1c1b1e'; cx.fillRect(-19, 26, 38, 6); cx.fillStyle = s.side ? '#d23a25' : '#a6c25a'; cx.fillRect(-18, 27, 36 * hp / (n * UNITS[s.type].hp), 4); cx.restore();
  }
  if (drag?.box) { cx.fillStyle = 'rgba(255,246,210,.14)'; cx.strokeStyle = '#fff6d2'; cx.lineWidth = 1.5; const { a, b } = drag; cx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); cx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); }
  if (paused && started) { cx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0); cx.fillStyle = 'rgba(28,27,30,.18)'; cx.fillRect(0, 0, cam.W, cam.H); }
}

// --- Interfaz
let sig = '';
function hud() {
  const g = game, left = g.squads.filter(s => s.side).length, set = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
  set('wave', `Oleada ${Math.min(g.wave + 1, WAVES.length)} de ${WAVES.length}`);
  set('status', g.phase === 'ready' ? 'Coloca tus tropas' : g.phase === 'break' ? `Atacan en ${Math.ceil(g.timer)} s` : g.phase === 'fight' ? (left === 1 ? 'Queda 1 escuadra' : `Quedan ${left} escuadras`) : '');
  set('camp', String(Math.ceil(g.camp))); $('campBar').style.width = g.camp + '%'; set('gold', String(g.gold));
  $('go').hidden = !started || !['ready', 'break'].includes(g.phase);
  set('go', g.phase === 'break' ? `Que vengan (+${Math.round(g.timer)} de oro)` : 'Que vengan');
  document.querySelectorAll('[data-power]').forEach(b => { const k = b.dataset.power, c = g.cd[k]; b.disabled = c > 0 || !started; b.style.setProperty('--p', (1 - c / POWERS[k].cd) * 100 + '%'); b.classList.toggle('on', k === 'rain' && aiming); });
  document.querySelectorAll('[data-buy]').forEach(b => { b.disabled = !started || !g.canBuy(b.dataset.buy); const t = COST[b.dataset.buy] + ' de oro'; if (b.lastElementChild.textContent !== t) b.lastElementChild.textContent = t; });
  const mine = g.mine, now = mine.map(s => s.id).join();
  if (now !== sig) {
    sig = now;
    $('squads').replaceChildren(...mine.map((s, i) => { const b = document.createElement('button'), c = document.createElement('canvas'), bar = document.createElement('i'); crest(c, s.type); bar.append(document.createElement('u')); b.append(c, bar); b.setAttribute('aria-label', `${UNITS[s.type].name}, escuadra ${i + 1}`); b.onclick = e => pick([s], e.shiftKey); return b; }));
  }
  mine.forEach((s, i) => { const b = $('squads').children[i]; let hp = 0; for (const u of s.units) hp += u.hp; b.setAttribute('aria-pressed', sel.has(s)); b.querySelector('u').style.width = hp / (UNITS[s.type].n * UNITS[s.type].hp) * 100 + '%'; });
}
const pick = (list, add) => { if (!add) sel.clear(); for (const s of list) add && sel.has(s) && list.length === 1 ? sel.delete(s) : sel.add(s); };
const togglePause = () => { if (!started || lastEnd) return; paused = !paused; $('pause').setAttribute('aria-pressed', paused); tip(paused ? 'En pausa. Puedes dar órdenes igualmente.' : '', 3); };
const power = k => { if (!started) return; if (k === 'rain') { if (game.cd.rain <= 0) { aiming = !aiming; if (aiming) tip('Toca dónde quieres que caigan las flechas.', 4); } } else game.power(k); };
$('go').onclick = () => game.startWave();
$('pause').onclick = togglePause;
$('speed').onclick = e => { speed = speed === 1 ? 2 : 1; e.target.textContent = 'x' + speed; };
$('sound').onclick = e => e.target.setAttribute('aria-pressed', Sound.toggle());
document.querySelectorAll('[data-power]').forEach(b => b.onclick = () => power(b.dataset.power));
document.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { const s = game.buy(b.dataset.buy); if (s) { pick([s]); tip('Escuadra lista en el campamento. Dile adónde ir.', 4); } });

// --- Entrada
function hitSquad(p) {
  let best = null, bd = 1e9; const m = Math.max(24, 22 / cam.s);
  for (const s of game.mine) {
    const f = flag(s), d = Math.hypot(f.x - p.x, f.y - p.y); if (d < m * 1.1 && d < bd) { bd = d; best = s; }
    for (const u of s.units) { const e = Math.hypot(u.x - p.x, u.y - 14 - p.y); if (e < 17 && e < bd) { bd = e; best = s; } }
  }
  return best;
}
const go = p => { const list = [...sel]; if (!list.length) return; game.order(list, p.x, p.y); marks.push({ ...p, t: 0, kind: 'go' }); };
let lastTap = { t: 0 };
cv.oncontextmenu = e => e.preventDefault();
cv.onpointerdown = e => {
  if (!started || lastEnd) return; Sound.init();
  if (drag) return;
  const p = toWorld(e); Object.assign(mouse, p);
  if (e.button === 2) { aiming = false; go(p); return; }
  cv.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, a: p, b: p, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, touch: e.pointerType !== 'mouse', far: false };
};
cv.onpointermove = e => {
  Object.assign(mouse, toWorld(e)); if (drag?.id !== e.pointerId) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (Math.hypot(dx, dy) > 9) drag.far = true;
  if (!drag.far) return;
  if (drag.touch) { cam.x = drag.cx - dx / cam.s; cam.y = drag.cy - dy / cam.s; bound(); }
  else { drag.box = !aiming; drag.b = toWorld(e); }
};
cv.onpointercancel = () => { drag = null; };
cv.onpointerup = e => {
  if (drag?.id !== e.pointerId) return;
  const d = drag, p = toWorld(e); drag = null;
  if (d.touch && d.far) return;
  if (aiming) { if (game.power('rain', p.x, p.y)) aiming = false; return; }
  if (d.box) {
    const [x0, x1] = [d.a.x, p.x].sort((a, b) => a - b), [y0, y1] = [d.a.y, p.y].sort((a, b) => a - b);
    pick(game.mine.filter(s => s.units.some(u => u.x > x0 && u.x < x1 && u.y - 12 > y0 && u.y - 12 < y1)), e.shiftKey); return;
  }
  const s = hitSquad(p), n = performance.now();
  if (s) { pick(lastTap.s === s && n - lastTap.t < 350 ? game.mine.filter(q => q.type === s.type) : [s], e.shiftKey); lastTap = { s, t: n }; if (tipT > 0 && game.phase === 'ready') tip('Ahora toca el puente para que vayan.', 5); }
  else go(p);
};
addEventListener('keydown', e => {
  if (!started || lastEnd || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase(), power_ = { q: 'rain', w: 'wall', e: 'charge' }[k];
  if (k === ' ') { e.preventDefault(); if (!e.repeat) togglePause(); }
  else if (power_) power(power_);
  else if (k === 'a') pick(game.mine);
  else if (k === 'escape') { aiming = false; sel.clear(); }
  else if (/^\d$/.test(k)) { const s = game.mine[(+k + 9) % 10]; if (s) pick([s], e.shiftKey); }
});
addEventListener('keyup', e => { if (e.key === ' ' && started) e.preventDefault(); });

// --- Bucle: simulación a paso fijo de 1/60
let prev = 0, acc = 0, hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now; time += dt; shake -= dt;
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').textContent = '';
  if (started && !paused) { acc += dt * speed; while (acc >= 1 / 60) { game.update(1 / 60); acc -= 1 / 60; } }
  for (const s of sel) if (!s.units.length) sel.delete(s);
  for (const m of marks) m.t += dt * 1.5; marks = marks.filter(m => m.t < 1);
  if (started && !lastEnd && game.phase === 'break') snap = { save: game.save() };
  if (cam.W) draw();
  if ((hudT -= dt) <= 0) { hudT = .1; hud(); }
}
const boot = d => { newGame(d?.save); if (d?.save) { started = true; paused = true; $('panel').hidden = true; $('pause').setAttribute('aria-pressed', true); tip('Partida recuperada. Pulsa Pausa para seguir.', 9); } };
const ro = new ResizeObserver(resize); ro.observe($('stage')); resize();
newGame(); self.claude?.hot?.ready?.(d => { if (d?.save) boot(d); });
self.puente = { get game() { return game; } }; // para probar desde la consola
requestAnimationFrame(frame);
}
