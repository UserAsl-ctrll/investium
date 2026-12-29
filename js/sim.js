'use strict';
// Reglas del juego. No toca el DOM: se puede ejecutar en Node (ver test/).

const inPoly = (p, x, y) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [d, e] = p[j];
    if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c;
  }
  return c;
};
// La vista es inclinada: una unidad vertical en pantalla "mide" más sobre el terreno.
const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);

const Nav = (() => {
  const S = 16, cols = Math.ceil(WORLD.w / S), rows = Math.ceil(WORLD.h / S);
  const band = [...MAP.hillEdge, ...MAP.hillEdge.map(([x, y]) => [x, y + MAP.cliff]).reverse()];
  const land = (x, y) => inPoly(MAP.bridge, x, y) || inPoly(MAP.west, x, y) || inPoly(MAP.east, x, y);
  const open = (x, y) => {
    if (inPoly(MAP.bridgeWalk, x, y)) return true;
    if (inPoly(MAP.hill, x, y)) return y > 95 && x > -220;
    if (inPoly(band, x, y)) return false;
    if (inPoly(MAP.west, x, y)) return y > 340 && y < 830 && x > -220;
    return inPoly(MAP.east, x, y) && y > 60 && y < 350 && x < 1500;
  };
  const free = new Uint8Array(cols * rows);
  for (let i = 0; i < free.length; i++) {
    const x = WORLD.x + (i % cols + .5) * S, y = WORLD.y + ((i / cols | 0) + .5) * S;
    free[i] = [[0,0],[9,0],[-9,0],[0,8],[0,-8]].every(([a, b]) => open(x + a, y + b)) ? 1 : 0;
  }
  const cell = (x, y) => {
    const c = (x - WORLD.x) / S | 0, r = (y - WORLD.y) / S | 0;
    return x < WORLD.x || y < WORLD.y || c >= cols || r >= rows ? -1 : r * cols + c;
  };
  const center = i => ({ x: WORLD.x + (i % cols + .5) * S, y: WORLD.y + ((i / cols | 0) + .5) * S });
  const ok = (x, y) => free[cell(x, y)] === 1;
  const clear = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 9);
    for (let i = 1; i <= n; i++) if (!ok(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
    return true;
  };
  const near = (x, y) => {
    if (ok(x, y)) return { x, y };
    let best = null, bd = 1e9;
    for (let i = 0; i < free.length; i++) if (free[i]) {
      const c = center(i), d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };
  const NB = [[1,0,1],[-1,0,1],[0,1,1.3],[0,-1,1.3],[1,1,1.7],[1,-1,1.7],[-1,1,1.7],[-1,-1,1.7]];
  // Campo de distancias hasta un destino: lo comparte toda la escuadra, sin buscar ruta por soldado.
  const field = goal => {
    const f = new Float64Array(free.length).fill(1e9), buckets = [[cell(goal.x, goal.y)]];
    f[buckets[0][0]] = 0;
    for (let b = 0; b < buckets.length; b++) for (const i of buckets[b] || []) {
      if ((f[i] | 0) !== b) continue;
      for (const [dx, dy, w] of NB) {
        const j = i + dx + dy * cols, v = f[i] + w;
        if (!free[j] || v >= f[j] || (dx && dy && !(free[i + dx] && free[i + dy * cols]))) continue;
        f[j] = v; (buckets[v | 0] = buckets[v | 0] || []).push(j);
      }
    }
    return f;
  };
  const next = (f, p) => {
    let i = cell(p.x, p.y), out = center(i);
    for (let k = 0; k < 7; k++) {
      let b = i;
      for (const [dx, dy] of NB) {
        const j = i + dx + dy * cols;
        if (free[j] && f[j] < f[b] && (!(dx && dy) || (free[i + dx] && free[i + dy * cols]))) b = j;
      }
      if (b === i) break;
      const c = center(b);
      if (k && !clear(p, c)) break;
      i = b; out = c;
    }
    return out;
  };
  return { ok, clear, near, field, next, land };
})();

const onHill = u => inPoly(MAP.hill, u.x, u.y);
const FIELD = { camp: Nav.field(Nav.near(MAP.camp.x + 55, MAP.camp.y - 35)), hill: Nav.field(Nav.near(MAP.hillPost.x, MAP.hillPost.y)) };

class Game {
  constructor({ me = 'japon', foe = 'europa', level = 'normal', save } = {}, emit = () => {}) {
    this.emit = emit; this.level = level; this.factions = [me, foe];
    this.stats = this.factions.map((f, i) => Object.fromEntries(Object.keys(ROLES).map(r => [r, statsOf(f, r, i ? LEVELS[level] : undefined)])));
    Object.assign(this, { t: 0, id: 1, wave: 0, phase: 'ready', timer: BREAK, gold: START.gold, camp: 100, kills: 0, lost: 0,
      squads: [], units: [], arrows: [], bodies: [], rains: [], cd: { rain: 0, wall: 0, charge: 0 }, wallT: 0, chargeT: 0 });
    if (save?.squads) Object.assign(this, { wave: save.wave, gold: save.gold, camp: save.camp, kills: save.kills, lost: save.lost, phase: 'break' });
    for (const [role, x, y, n] of save?.squads || START.squads) this.addSquad(0, role, x, y, n);
    this.muster();
  }
  save() {
    return { wave: this.wave, gold: this.gold, camp: this.camp, kills: this.kills, lost: this.lost,
      squads: this.squads.filter(s => !s.side).map(s => [s.role, s.x, s.y, s.units.length]) };
  }
  addSquad(side, role, x, y, n, extra) {
    const d = this.stats[side][role], p = Nav.near(x, y);
    n = n ?? d.n;
    const s = { id: this.id++, role, d, side, x: p.x, y: p.y, goal: p, field: null, moving: false, units: [], face: side ? -1 : 1, ...extra };
    this.squads.push(s);
    for (let i = 0; i < n; i++) this.addUnit(s);
    return s;
  }
  addUnit(s, at) {
    const d = s.d, i = s.units.length, o = this.slot(s, i), p = at || (Nav.ok(o.x, o.y) ? o : s);
    const u = { s, d, role: s.role, cap: !s.units.some(v => v.cap), side: s.side, x: p.x, y: p.y, hp: d.hp, cd: Math.random() * d.cd, face: s.face, walk: 0, hit: 0, swing: 0, look: Math.random() * .3, foe: null, kx: 0, ky: 0, kt: 0 };
    s.units.push(u); this.units.push(u);
  }
  slot(s, i) {
    if (s.d.n === 1) return { x: s.x, y: s.y };
    const cols = s.d.range ? 2 : 3, c = i % cols, r = i / cols | 0;
    return s.d.range ? { x: s.x + (c - .5) * 36 + (r % 2) * 12, y: s.y + (r - 1) * 22 }
      : { x: s.x + (c - 1) * 31 + (r - .5) * 18, y: s.y + (r - .5) * 25 + (c - 1) * 9 };
  }
  // La siguiente oleada ya se ve formada al otro lado del puente.
  muster() {
    [...(WAVES[this.wave] || '')].forEach((k, i) => {
      const low = k.toLowerCase(), c = i / 3 | 0, r = i % 3;
      this.addSquad(1, WAVE_KEY[low], 850 + r * 105 + c * 160, 122 + r * 78 - c * 14, undefined,
        { wait: true, delay: i * 2.4, field: k === low ? FIELD.camp : FIELD.hill, flank: k !== low, moving: true });
    });
  }
  startWave() {
    if (this.phase !== 'ready' && this.phase !== 'break') return;
    if (this.phase === 'break') this.gold += Math.round(this.timer);
    this.phase = 'fight';
    for (const s of this.squads) if (s.side) s.wait = false;
    this.emit('wave');
  }
  order(squads, x, y) {
    const n = squads.length, c = Math.ceil(Math.sqrt(n));
    squads.forEach((s, i) => {
      const r = i / c | 0, inRow = Math.min(c, n - r * c);
      s.goal = Nav.near(x + (i % c - (inRow - 1) / 2) * 84 + r * 24, y + (r - (Math.ceil(n / c) - 1) / 2) * 62);
      s.field = Nav.field(s.goal); s.moving = true;
      for (const u of s.units) u.foe = null;
    });
  }
  get mine() { return this.squads.filter(s => !s.side); }
  cost(k) { return k === 'heal' ? COST_HEAL : ROLES[k].cost; }
  canBuy(k) {
    if (this.phase === 'won' || this.phase === 'lost' || this.gold < this.cost(k)) return false;
    if (k !== 'heal' && ROLES[k].max && this.mine.some(s => s.role === k)) return false;
    return k === 'heal' ? this.camp < 100 || this.mine.some(s => s.units.length < s.d.n || s.units.some(u => u.hp < u.d.hp)) : this.mine.length < MAX_SQUADS;
  }
  buy(k) {
    if (!this.canBuy(k)) return null;
    this.gold -= this.cost(k); this.emit('buy');
    if (k !== 'heal') { const i = this.mine.length; return this.addSquad(0, k, 190 + i % 3 * 75, 640 + (i % 2) * 65); }
    this.camp = Math.min(100, this.camp + 20);
    for (const s of this.mine) {
      for (const u of s.units) u.hp = u.d.hp;
      while (s.units.length < s.d.n) this.addUnit(s);
    }
    return null;
  }
  power(k, x, y) {
    if (this.cd[k] > 0 || this.phase === 'won' || this.phase === 'lost') return false;
    const p = POWERS[k]; this.cd[k] = p.cd;
    if (k === 'rain') this.rains.push({ x, y, left: p.arrows, t: 0 });
    if (k === 'wall') this.wallT = p.time;
    if (k === 'charge') { this.chargeT = p.time; for (const u of this.units) u.hitCharge = false; }
    this.emit(k); return true;
  }
  hurt(u, dmg, arrow) {
    if (u.dead) return;
    if (u.s.wait) this.startWave();
    if (arrow) dmg *= arrow === 'blast' ? Math.max(.6, u.d.arrow) : u.d.arrow;
    if (!u.side && MELEE.includes(u.role) && this.wallT > 0) dmg *= POWERS.wall.taken;
    u.hp -= dmg; u.hit = .12;
    if (u.hp <= 0) this.kill(u);
  }
  kill(u, fell) {
    if (u.dead) return;
    u.dead = true; u.s.units.splice(u.s.units.indexOf(u), 1);
    if (u.side) { this.kills++; this.gold += u.d.gold; } else this.lost++;
    this.bodies.push({ x: u.x, y: u.y, role: u.role, cap: u.cap, d: u.d, side: u.side, face: u.face, t: 0, fell });
    if (this.bodies.length > 140) this.bodies.shift();
    this.emit(fell ? 'splash' : 'die', u);
  }
  shoot(u, x, y, dmg) {
    const d = Math.hypot(x - u.x, y - u.y), siege = u.role === 'siege', [mx, my] = siege ? FACTIONS[u.d.faction].muzzle : [28, 45], kind = u.d.bullet, flat = kind === 'ball';
    this.arrows.push({ x0: u.x + u.face * mx, y0: u.y - my, x, y, t: 0, T: siege ? .35 + d / 380 : flat ? .08 + d / 1300 : .25 + d / 520, arc: kind === 'pot' ? 60 + d * .3 : siege ? 18 + d * .1 : flat ? 0 : 20 + d * .22, dmg, side: u.side, kind, splash: u.d.splash });
  }
  step(u, to, speed, dt) {
    const dx = to.x - u.x, dy = to.y - u.y, d = Math.hypot(dx, dy);
    if (d < 1.5) return;
    const k = Math.min(d, speed * dt * (1 - .23 * Math.abs(dy) / d)) / d;
    this.shift(u, dx * k, dy * k);
    if (Math.abs(dx) > 3) u.face = dx > 0 ? 1 : -1;
    u.walk += dt * speed / 9;
  }
  shift(u, dx, dy) {
    if (Nav.ok(u.x + dx, u.y + dy)) { u.x += dx; u.y += dy; }
    else if (Nav.ok(u.x + dx, u.y)) u.x += dx;
    else if (Nav.ok(u.x, u.y + dy)) u.y += dy;
  }
  seek(u) {
    const melee = !u.d.range, reach = melee ? 240 : u.d.range * (onHill(u) ? HILL.range : 1);
    let best = null, bd = reach;
    for (const v of this.units) if (v.side !== u.side && !v.dead) {
      if (v.s.wait && (!melee || dist(u, v) > 90)) continue;
      const d = dist(u, v) * (melee ? 1 : v.d.arrow < .5 ? 1.35 : 1);
      // Los lanceros solo salen lejos a por tiradores; al resto lo esperan.
      const lim = v.d.range ? 240 : 125;
      if (d < bd && (!melee || (d < lim && dist(v, u.s) < lim + 50 && Nav.clear(u, v)))) { bd = d; best = v; }
    }
    return best;
  }
  strike(u, v) {
    u.swing = .25; u.cd = u.d.cd * (.85 + Math.random() * .3);
    if (u.d.area) { for (const w of this.units) if (w.side !== u.side && dist(u, w) < u.d.area + u.d.r) this.hurt(w, u.d.dmg); }
    else this.hurt(v, u.d.dmg);
    this.emit('clash', u);
  }
  update(dt) {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.t += dt;
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.wallT = Math.max(0, this.wallT - dt); this.chargeT = Math.max(0, this.chargeT - dt);
    if (this.phase === 'break' && (this.timer -= dt) <= 0) { this.timer = 0; this.startWave(); }
    for (const s of this.squads) this.moveSquad(s, dt);
    for (const u of this.units) if (!u.dead) this.moveUnit(u, dt);
    this.separate(); this.fly(dt);
    for (const b of this.bodies) b.t += dt;
    this.bodies = this.bodies.filter(b => b.t < (b.fell ? 1 : 16));
    this.units = this.units.filter(u => !u.dead);
    this.squads = this.squads.filter(s => s.units.length);
    if (this.camp <= 0) { this.camp = 0; this.phase = 'lost'; this.emit('lost'); }
    else if (this.phase === 'fight' && !this.squads.some(s => s.side)) {
      this.wave++; this.gold += 55 + this.wave * 15;
      if (this.wave === WAVES.length) { this.phase = 'won'; this.emit('won'); }
      else { this.phase = 'break'; this.timer = BREAK; this.muster(); this.emit('clear'); }
    }
  }
  moveSquad(s, dt) {
    if (!s.moving || s.wait) return;
    if (s.delay > 0) { s.delay -= dt; return; }
    if (s.side) {
      if (s.units.some(u => u.foe)) return;
      if (s.flank && dist(s, MAP.hillPost) < 50) { s.flank = false; s.field = FIELD.camp; }
    }
    // El estandarte espera a los rezagados para que la escuadra llegue unida.
    let far = 0; for (const u of s.units) far += dist(u, s) > 95 ? 1 : 0;
    if (far > s.units.length / 2) return;
    const goal = s.side ? null : s.goal, to = goal && Nav.clear(s, goal) ? goal : Nav.next(s.field, s);
    const dx = to.x - s.x, dy = to.y - s.y, d = Math.hypot(dx, dy);
    if (d < 4) { if (goal && Math.hypot(goal.x - s.x, goal.y - s.y) < 6) s.moving = false; else if (s.side) s.moving = s.flank; return; }
    const k = Math.min(1, s.d.speed * dt / d); s.x += dx * k; s.y += dy * k;
    if (Math.abs(dx) > 3) s.face = dx > 0 ? 1 : -1;
  }
  moveUnit(u, dt) {
    const d = u.d, s = u.s;
    u.cd -= dt; u.hit -= dt; u.swing -= dt;
    if (u.kt > 0) {
      u.kt -= dt; u.x += u.kx * dt; u.y += u.ky * dt;
      if (u.kt <= 0 && !Nav.ok(u.x, u.y)) Nav.land(u.x, u.y) ? Object.assign(u, Nav.near(u.x, u.y)) : this.kill(u, true);
      return;
    }
    if (s.wait) return;
    const orders = !s.side && s.moving;
    if ((u.look -= dt) <= 0) { u.look = .25 + Math.random() * .15; u.foe = this.seek(u); }
    const f = u.foe && !u.foe.dead ? u.foe : (u.foe = null);
    const charge = !u.side && MELEE.includes(u.role) && this.chargeT > 0, speed = d.speed * (charge ? POWERS.charge.speed : 1);
    if (f) {
      const gap = dist(u, f), touch = d.r + f.d.r + 10;
      if (d.range) {
        if (!orders) {
          u.face = f.x > u.x ? 1 : -1;
          if (u.cd <= 0) {
            const h = onHill(u), j = gap * .05;
            this.shoot(u, f.x + (Math.random() - .5) * j, f.y + (Math.random() - .5) * j, d.dmg * (h ? HILL.dmg : 1));
            u.cd = d.cd * (.85 + Math.random() * .3); u.swing = .3; this.emit(d.splash ? 'cannon' : d.bullet === 'ball' ? 'gun' : 'bow', u);
          }
          return;
        }
      } else if (gap < touch) {
        u.face = f.x > u.x ? 1 : -1;
        if (charge && !u.hitCharge) {
          u.hitCharge = true;
          if (f.d.n > 1) {
            const a = Math.atan2(f.y - u.y, f.x - u.x) + (Math.random() - .5) * 2.2;
            f.kx = Math.cos(a) * POWERS.charge.push; f.ky = Math.sin(a) * POWERS.charge.push * .8; f.kt = .28;
          }
          this.hurt(f, POWERS.charge.dmg); this.emit('clash', u);
        } else if (u.cd <= 0) this.strike(u, f);
        if (!orders) return;
      } else if (!orders) { this.step(u, f, speed, dt); return; }
    } else if (u.side && dist(u, MAP.camp) < 95) {
      if (u.cd <= 0) { u.cd = d.cd; u.swing = .25; this.camp -= d.camp; this.emit('camp', u); }
      return;
    }
    const o = this.slot(s, s.units.indexOf(u));
    const to = Nav.ok(o.x, o.y) ? o : s;
    if (Math.hypot(to.x - u.x, to.y - u.y) < 3) { if (!s.moving) u.face = s.face; return; }
    this.step(u, Nav.clear(u, to) || !s.field ? to : Nav.next(s.field, u), speed * 1.15, dt);
  }
  separate() {
    const grid = new Map(), C = 56, key = (x, y) => (x / C | 0) * 1000 + (y / C | 0) + 1e6;
    for (const u of this.units) { const k = key(u.x + 400, u.y + 100); grid.has(k) ? grid.get(k).push(u) : grid.set(k, [u]); }
    for (const [k, list] of grid) for (const dk of [0, 1, 1000, 1001, 999]) {
      const other = grid.get(k + dk); if (!other) continue;
      for (const a of list) for (const b of other) {
        if (a === b || (!dk && a.x > b.x) || a.kt > 0 || b.kt > 0) continue;
        const dx = b.x - a.x || .1, dy = (b.y - a.y) * 1.3, d = Math.hypot(dx, dy), m = a.d.r + b.d.r;
        if (d >= m) continue;
        const p = (m - d) * .22 / d, w = a.d.r / m;
        this.shift(a, -dx * p * (1 - w) * 2, -dy * p * (1 - w) * 1.5);
        this.shift(b, dx * p * w * 2, dy * p * w * 1.5);
      }
    }
  }
  fly(dt) {
    for (const r of this.rains) {
      r.t += dt;
      const p = POWERS.rain;
      while (r.left > 0 && (p.arrows - r.left) / p.arrows * p.time < r.t) {
        r.left--; const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * p.r;
        const x = r.x + Math.cos(a) * q, y = r.y + Math.sin(a) * q * .72;
        this.arrows.push({ x0: x - 190, y0: y - 420, x, y, t: 0, T: .55, arc: 0, dmg: p.dmg, side: 0, big: true, kind: 'arrow' });
      }
    }
    this.rains = this.rains.filter(r => r.t < POWERS.rain.time + .6);
    for (const a of this.arrows) {
      a.t += dt;
      if (a.t < a.T || a.done) continue;
      a.done = true;
      if (a.splash) {
        for (const u of this.units) if (u.side !== a.side && !u.dead && dist(u, a) < a.splash + u.d.r * .5) this.hurt(u, a.dmg * (1 - .5 * dist(u, a) / (a.splash + u.d.r)), 'blast');
        this.emit(a.kind === 'pot' ? 'fire' : 'boom', a); continue;
      }
      let best = null, bd = a.big ? 30 : 20;
      for (const u of this.units) if (u.side !== a.side && !u.dead) { const d = dist(u, a) - (u.d.r > 12 ? u.d.r : 0); if (d < bd) { bd = d; best = u; } }
      if (best) this.hurt(best, a.dmg, true);
      a.stuck = !best && a.kind === 'arrow' && Nav.land(a.x, a.y);
    }
    this.arrows = this.arrows.filter(a => !a.done || (a.stuck && a.t < a.T + 5));
  }
}
if (typeof module !== 'undefined') module.exports = { Game, Nav, FIELD };
