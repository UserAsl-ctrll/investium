import * as THREE from 'three';
import type { Unit } from '../sim/types';
import { RULES, World } from '../sim/world';
import { t } from '../i18n';
import type { CameraRig } from '../render/cameraRig';
import type { Vessels } from '../render/vessels';
import { TEAM_COLOR } from '../render/vessels';
import { PLAYER, type Game } from '../game';
import { COMMAND_GLYPH, strokeGlyph, UNIT_GLYPH } from './glyphs';

const WHITE = '#eaf4ff';

/** Crisp vector layer over the 3D view: markers, hull bars, selection rings, orders and capture zones. */
export class Overlay {
  private ctx: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private v = new THREE.Vector3();
  box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  hover: Unit | null = null;
  /** Course being drawn with a finger from a ship. */
  course: { x: number; y: number; target: Unit | null } | null = null;
  /** Mouse position, to preview area orders. */
  pointer: { x: number; y: number } | null = null;

  constructor(private canvas: HTMLCanvasElement, private rig: CameraRig, private vessels: Vessels) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(w: number, h: number): void {
    this.w = w; this.h = h;
    const r = Math.min(devicePixelRatio, 3);
    this.canvas.width = w * r; this.canvas.height = h * r;
    this.ctx.setTransform(r, 0, 0, r, 0, 0);
  }

  project(x: number, y: number, z: number): [number, number, boolean] {
    this.v.set(x, y, z).project(this.rig.camera);
    return [(this.v.x * 0.5 + 0.5) * this.w, (0.5 - this.v.y * 0.5) * this.h, this.v.z < 1];
  }

  /** Closest visible unit to a screen point, measured on the projected hull. */
  pick(px: number, py: number, game: Game, slack = 14): Unit | null {
    let best: Unit | null = null, score = Infinity;
    for (const u of game.world.units.values()) {
      if (!game.visible(u)) continue;
      const half = u.type === 'base' ? 0 : u.spec.length * 0.5;
      const c = Math.cos(u.h) * half, s = Math.sin(u.h) * half, y = u.type === 'base' ? 38 : 6;
      const [ax, ay, f] = this.project(u.x - c, y, u.z - s), [bx, by] = this.project(u.x + c, y, u.z + s);
      if (!f) continue;
      const l = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = l ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l)) : 0;
      const radius = (u.type === 'base' ? 62 : u.spec.beam * 0.6) / this.rig.metresPerPixel(this.h) + slack;
      const d = Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)) / radius;
      if (d < 1 && d < score) { score = d; best = u; }
    }
    return best;
  }

  inBox(game: Game): Unit[] {
    const b = this.box!;
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    return game.own().filter((u) => {
      if (u.type === 'base') return false;
      const [x, y] = this.project(u.x, 5, u.z);
      return x > x0 && x < x1 && y > y0 && y < y1;
    });
  }

  private ring(x: number, z: number, r: number, color: string, width: number, from = 0, to = 1, dash?: number[]): void {
    const c = this.ctx, n = Math.max(8, Math.ceil(56 * (to - from)));
    c.beginPath();
    let pen = false;
    for (let i = 0; i <= n; i++) {
      const a = (from + ((to - from) * i) / n) * Math.PI * 2 - Math.PI / 2;
      const [px, py, front] = this.project(x + Math.cos(a) * r, 0, z + Math.sin(a) * r);
      if (!front) { pen = false; continue; }
      if (pen) c.lineTo(px, py); else c.moveTo(px, py);
      pen = true;
    }
    c.setLineDash(dash ?? []);
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
    c.setLineDash([]);
  }

  private ticks(x: number, z: number, r: number, color: string): void {
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const p = this.project(x + Math.cos(a) * r * 0.93, 0, z + Math.sin(a) * r * 0.93), q = this.project(x + Math.cos(a) * r * 1.09, 0, z + Math.sin(a) * r * 1.09);
      if (!p[2] || !q[2]) continue;
      c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]);
    }
    c.stroke();
  }

  private zones(game: Game, time: number): void {
    const { world } = game;
    const goal = world.setup.goal;
    if (goal.kind === 'escort') {
      this.ring(goal.x, goal.z, goal.r, 'rgba(150,240,190,.95)', 1.8, 0, 1, [10, 6]);
      this.ticks(goal.x, goal.z, goal.r, 'rgba(150,240,190,.95)');
      const [x, y, front] = this.project(goal.x, 0, goal.z);
      if (front) { this.ctx.font = '500 13px Barlow, sans-serif'; this.ctx.textAlign = 'center'; this.ctx.fillStyle = '#a8f0c4'; this.ctx.fillText(t('Convoy'), x, y); }
    }
    for (const s of world.scans) if (s.team === PLAYER) this.ring(s.x, s.z, s.r, `rgba(143,216,255,${Math.min(0.7, s.left / 4)})`, 1.2, 0, 1, [2, 5]);
    // Impact points of missile strikes, yours and theirs.
    for (const p of world.projectiles) if (p.splash) this.ring(p.tx, p.tz, 9, p.team === PLAYER ? 'rgba(255,200,140,.8)' : 'rgba(255,80,60,.95)', 1.4);
    for (const p of goal.kind === 'sector' ? [...world.points, world.sector] : world.points) {
      const sector = p === world.sector;
      const color = p.owner === -1 ? 'rgba(234,244,255,.6)' : p.owner === PLAYER ? 'rgba(143,196,255,.95)' : 'rgba(255,90,70,.95)';
      this.ring(p.x, p.z, p.r, color, sector ? 1.6 : 1.2, 0, 1, sector ? [10, 6] : [5, 5]);
      this.ticks(p.x, p.z, p.r, color);
      if (Math.abs(p.control) > 0.01 && Math.abs(p.control) < 1)
        this.ring(p.x, p.z, p.r * 0.93, TEAM_COLOR[p.control > 0 ? 0 : 1], 3.5, 0, Math.abs(p.control));
      const [x, y, front] = this.project(p.x, sector ? 0 : 46, p.z);
      if (!front) continue;
      const c = this.ctx;
      c.font = `500 ${sector ? 13 : 12}px Barlow, sans-serif`;
      c.textAlign = 'center';
      const label = p.contested && Math.sin(time * 8) > 0 ? t('Contested') : t(p.name);
      c.fillStyle = 'rgba(8,22,44,.5)'; c.fillText(label, x + 1, y + 1);
      c.fillStyle = color; c.fillText(label, x, y);
    }
  }

  private orders(game: Game, units: Unit[]): void {
    const c = this.ctx;
    c.lineWidth = 1; c.setLineDash([3, 5]);
    for (const u of units) {
      const [ux, uz] = this.vessels.pose(u);
      let [px, py] = this.project(ux, 0, uz);
      for (const o of [u.order, ...u.queue]) {
        const t = o.kind === 'attack' ? game.world.units.get(o.target) : 'x' in o ? o : null;
        if (!t) continue;
        const [qx, qy, front] = this.project(t.x, 0, t.z);
        if (!front) break;
        c.strokeStyle = o.kind === 'attack' || o.kind === 'attackMove' ? 'rgba(255,140,120,.7)' : 'rgba(190,220,255,.6)';
        c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke();
        c.strokeRect(qx - 2, qy - 2, 4, 4);
        px = qx; py = qy;
      }
    }
    c.setLineDash([]);
  }

  private unit(u: Unit, selected: boolean, scale: number): void {
    const [x, z] = this.vessels.pose(u);
    const c = this.ctx, enemy = u.team !== PLAYER, base = u.type === 'base';
    const color = enemy ? TEAM_COLOR[1] : WHITE;
    if (selected || u === this.hover) {
      const r = base ? 88 : u.spec.length * 0.52 + 3;
      this.ring(x, z, r, enemy ? 'rgba(255,110,90,.9)' : selected ? 'rgba(214,234,255,.75)' : 'rgba(214,234,255,.4)', 1.2);
      this.ticks(x, z, r, color);
    }
    const [px, py, front] = this.project(x, base ? 112 : 10 + u.spec.length * 0.2, z);
    if (!front || px < -40 || py < -40 || px > this.w + 40 || py > this.h + 40) return;
    const size = (base ? 17 : u.type === 'carrier' ? 16 : 12) * scale;
    const y = py - 10 * scale - (base ? 8 : 0);
    strokeGlyph(c, UNIT_GLYPH[u.type], px, y, size, color, 1.7);
    const rank = World.rank(u);
    if (rank) {
      c.strokeStyle = '#ffd76a'; c.lineWidth = 1.6; c.beginPath();
      for (let i = 0; i < rank; i++) { const ry = y + 3 - i * 4; c.moveTo(px + size * 0.75, ry); c.lineTo(px + size * 0.75 + 4, ry - 3); c.lineTo(px + size * 0.75 + 8, ry); }
      c.stroke();
    }
    const hp = u.hp / u.spec.hp;
    if (base || hp < 0.995 || selected || u === this.hover) {
      const w = base ? 84 * scale : Math.max(22, u.spec.length * 0.42) * scale, by = y + size * 0.5 + (base ? 13 : 5);
      c.fillStyle = 'rgba(8,24,48,.6)'; c.fillRect(px - w / 2 - 1, by - 1, w + 2, base ? 5 : 4);
      c.fillStyle = hp < 0.3 ? '#ffb14a' : enemy ? TEAM_COLOR[1] : '#a9d2f5'; c.fillRect(px - w / 2, by, w * hp, base ? 3 : 2);
      // Main weapon: fills while it reloads, bright when ready.
      if (selected && !base && u.cooldown.length) {
        const ready = 1 - Math.min(1, u.cooldown[0] / u.spec.weapons[0].reload);
        c.fillStyle = 'rgba(8,24,48,.6)'; c.fillRect(px - w / 2 - 1, by + 3, w + 2, 3);
        c.fillStyle = ready > 0.99 ? '#ffe6a3' : 'rgba(255,214,140,.65)'; c.fillRect(px - w / 2, by + 3.5, w * ready, 2);
      }
      if (base) {
        c.font = '500 11px Barlow, sans-serif'; c.textAlign = 'center'; c.fillStyle = color;
        c.fillText(`${Math.ceil(u.hp)}/${u.spec.hp}`, px, by - 4);
      }
    }
  }

  draw(game: Game, time: number, dt: number, cinematic: boolean): void {
    const c = this.ctx;
    c.clearRect(0, 0, this.w, this.h);
    if (cinematic) return;
    c.lineJoin = 'miter';
    this.zones(game, time);
    const selected = game.selected();
    this.orders(game, selected);
    for (const u of selected) if (selected.length === 1 && u.spec.weapons.length) this.ring(u.x, u.z, u.spec.weapons[0].range, 'rgba(255,190,170,.35)', 1, 0, 1, [2, 6]);
    const scale = Math.max(0.85, Math.min(1.25, 1.1 / Math.sqrt(this.rig.metresPerPixel(this.h))));
    const chosen = new Set(selected);
    for (const u of game.world.units.values()) if (game.visible(u)) this.unit(u, chosen.has(u), scale);

    game.pings = game.pings.filter((p) => (p.age += dt) < 0.7);
    for (const p of game.pings) {
      const k = p.age / 0.7;
      this.ring(p.x, p.z, 26 * (1 - k * 0.7), p.hostile ? `rgba(255,110,90,${1 - k})` : `rgba(190,225,255,${1 - k})`, 2);
    }
    // Area of the support call waiting for a target.
    const support = game.pending && game.pending in RULES.support ? RULES.support[game.pending as 'strike'] : null, m = this.pointer;
    if (support && m) { const g = this.rig.ground(m.x, m.y, this.w, this.h); if (g) this.ring(g.x, g.z, support.radius, 'rgba(255,230,160,.9)', 1.6, 0, 1, [6, 4]); }
    if (this.course) {
      const p = this.course, foe = p.target && p.target.team !== PLAYER, color = foe ? 'rgba(255,120,100,.95)' : 'rgba(230,243,255,.95)';
      c.strokeStyle = color; c.lineWidth = 2; c.setLineDash([8, 6]); c.beginPath();
      for (const u of selected) { const [ux, uz] = this.vessels.pose(u), [sx, sy] = this.project(ux, 0, uz); c.moveTo(sx, sy); c.lineTo(p.x, p.y); }
      c.stroke(); c.setLineDash([]);
      c.beginPath(); c.arc(p.x, p.y, 26, 0, 7); c.stroke();
      strokeGlyph(c, foe ? COMMAND_GLYPH.attack : COMMAND_GLYPH.move, p.x, p.y - 52, 24, color);
    }
    if (this.box) {
      const b = this.box;
      c.fillStyle = 'rgba(110,170,240,.14)'; c.strokeStyle = 'rgba(214,234,255,.9)'; c.lineWidth = 1;
      c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); c.strokeRect(b.x0 + 0.5, b.y0 + 0.5, b.x1 - b.x0, b.y1 - b.y0);
    }
  }
}
