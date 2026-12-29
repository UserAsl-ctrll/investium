import { MAP } from '../sim/world';
import { PLAYER, type Game } from '../game';
import type { CameraRig } from '../render/cameraRig';
import { TEAM_COLOR } from '../render/vessels';

/** Sensor ellipse: the whole theatre. Click to look there, right-click to send ships. */
export class Radar {
  private ctx: CanvasRenderingContext2D;
  constructor(readonly canvas: HTMLCanvasElement, private rig: CameraRig) { this.ctx = canvas.getContext('2d')!; }

  /** Theatre half size along the screen axes. */
  private radii(): [number, number] { return this.rig.right.x ? [MAP.radiusX, MAP.radiusZ] : [MAP.radiusZ, MAP.radiusX]; }

  toWorld(e: { clientX: number; clientY: number }): { x: number; z: number } {
    const r = this.canvas.getBoundingClientRect();
    const [ru, rv] = this.radii(), { right, down } = this.rig;
    const u = ((e.clientX - r.left) / r.width - 0.5) * 2.06 * ru, v = ((e.clientY - r.top) / r.height - 0.5) * 2.06 * rv;
    return { x: right.x * u + down.x * v, z: right.z * u + down.z * v };
  }

  draw(game: Game, time: number, vw: number, vh: number): void {
    const { canvas, ctx: c } = this, r = Math.min(devicePixelRatio, 3);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w) return;
    if (canvas.width !== Math.round(w * r)) { canvas.width = w * r; canvas.height = h * r; }
    c.setTransform(r, 0, 0, r, 0, 0);
    c.clearRect(0, 0, w, h);
    const [ru, rv] = this.radii(), { right, down } = this.rig;
    const at = (x: number, z: number): [number, number] => [
      w / 2 + ((right.x * x + right.z * z) / ru) * (w / 2.06), h / 2 + ((down.x * x + down.z * z) / rv) * (h / 2.06)];
    const ellipse = (k: number) => { c.beginPath(); c.ellipse(w / 2, h / 2, (w / 2.06) * k, (h / 2.06) * k, 0, 0, 7); };
    ellipse(1); c.fillStyle = 'rgba(22,62,128,.5)'; c.fill(); c.strokeStyle = 'rgba(170,205,245,.75)'; c.lineWidth = 1; c.stroke();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(170,205,245,.2)';
    for (const k of [0.33, 0.66]) { ellipse(k); c.stroke(); }
    c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
    c.fillStyle = 'rgba(196,205,170,.75)';
    for (const i of game.world.setup.theatre.islands) { c.beginPath(); c.ellipse(...at(i.x, i.z), (i.r / ru) * (w / 2.06), (i.r / rv) * (h / 2.06), 0, 0, 7); c.fill(); }
    const a = time * 0.9;
    c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * h); c.strokeStyle = 'rgba(190,225,255,.35)'; c.stroke();
    const { goal } = game.world.setup;
    if (goal.kind === 'escort') { c.strokeStyle = '#a8f0c4'; c.beginPath(); c.ellipse(...at(goal.x, goal.z), (goal.r / ru) * (w / 2.06), (goal.r / rv) * (h / 2.06), 0, 0, 7); c.stroke(); }
    for (const p of goal.kind === 'sector' ? [game.world.sector, ...game.world.points] : game.world.points) {
      c.strokeStyle = p.owner === -1 ? 'rgba(234,244,255,.7)' : TEAM_COLOR[p.owner];
      c.beginPath(); c.ellipse(...at(p.x, p.z), (p.r / ru) * (w / 2.06), (p.r / rv) * (h / 2.06), 0, 0, 7); c.stroke();
    }
    for (const u of game.world.units.values()) {
      if (!game.visible(u)) continue;
      const [x, y] = at(u.x, u.z), a = u.h - Math.atan2(right.z, right.x), s = u.type === 'base' ? 4 : u.type === 'carrier' ? 3.4 : 2.4;
      c.fillStyle = u.team !== PLAYER ? TEAM_COLOR[1] : game.selection.has(u.id) ? '#fff' : TEAM_COLOR[0];
      if (u.type === 'base') { c.fillRect(x - s, y - s, s * 2, s * 2); continue; }
      c.beginPath(); c.moveTo(x + Math.cos(a) * s * 1.5, y + Math.sin(a) * s * 1.5);
      c.lineTo(x + Math.cos(a + 2.4) * s, y + Math.sin(a + 2.4) * s); c.lineTo(x + Math.cos(a - 2.4) * s, y + Math.sin(a - 2.4) * s); c.fill();
    }
    const corners = [[0, 0], [vw, 0], [vw, vh], [0, vh]].map(([x, y]) => this.rig.ground(x, y, vw, vh));
    if (corners.every(Boolean)) {
      c.beginPath(); corners.forEach((p, i) => (i ? c.lineTo(...at(p!.x, p!.z)) : c.moveTo(...at(p!.x, p!.z)))); c.closePath();
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.stroke();
    }
    c.restore();
  }
}
