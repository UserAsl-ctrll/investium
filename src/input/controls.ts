import type { CameraRig } from '../render/cameraRig';
import type { Overlay } from '../hud/overlay';
import type { Radar } from '../hud/radar';
import { PLAYER, type Game } from '../game';

export interface KeyActions { [code: string]: (e: KeyboardEvent) => void }

/** Mouse, touch and keyboard in one place. Everything ends up as calls on Game or CameraRig. */
export class Controls {
  enabled = false;
  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number }>();
  private down: { x: number; y: number; button: number; moved: boolean; touch: boolean } | null = null;
  private pinch = 0;
  private hold = 0;
  private mouse = { x: -1, y: -1 };
  private lastTap = { id: 0, time: 0, x: 0, y: 0 };
  /** Camera speed in px/s, so a flick keeps gliding. */
  private glide = { x: 0, y: 0, at: 0 };

  constructor(private view: HTMLCanvasElement, private rig: CameraRig, private overlay: Overlay, radar: Radar, private game: () => Game, actions: KeyActions) {
    view.addEventListener('pointerdown', (e) => this.onDown(e));
    addEventListener('pointermove', (e) => this.onMove(e));
    addEventListener('pointerup', (e) => this.onUp(e));
    addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.down = null; this.overlay.box = this.overlay.course = null; });
    document.addEventListener('pointerleave', () => { this.mouse.x = -1; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    view.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.enabled && !this.rig.chase) this.rig.zoom(Math.exp(Math.sign(e.deltaY) * Math.min(0.25, Math.abs(e.deltaY) * 0.0016)), e.deltaY < 0 ? this.at(e) : null);
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      const act = actions[e.code];
      if (act && !e.repeat) { act(e); e.preventDefault(); }
      if (e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    const look = (e: PointerEvent) => { const p = radar.toWorld(e); this.rig.goal.x = p.x; this.rig.goal.z = p.z; this.rig.pan(0, 0); };
    radar.canvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const p = radar.toWorld(e), g = this.game();
      if (e.button === 2 || g.pending) g.orderAt(p.x, p.z, null, e.shiftKey, g.pending);
      else { radar.canvas.setPointerCapture(e.pointerId); look(e); }
    });
    radar.canvas.addEventListener('pointermove', (e) => { if (e.buttons & 1) look(e); });
  }

  private at(e: { clientX: number; clientY: number }) { return this.rig.ground(e.clientX, e.clientY, innerWidth, innerHeight); }

  private onDown(e: PointerEvent): void {
    if (!this.enabled || this.rig.chase) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.glide.x = this.glide.y = 0;
    if (this.pointers.size === 2) { this.down = null; this.overlay.box = this.overlay.course = null; this.pinch = this.spread(); return; }
    this.down = { x: e.clientX, y: e.clientY, button: e.button, moved: false, touch: e.pointerType === 'touch' };
    clearTimeout(this.hold);
    // Touch: hold still, then drag. From a ship it draws a course, from open sea a selection box.
    if (this.down.touch) this.hold = window.setTimeout(() => {
      if (!this.down || this.down.moved || this.pointers.size !== 1) return;
      const game = this.game(), ship = this.overlay.pick(this.down.x, this.down.y, game, 18);
      if (ship?.team === PLAYER && ship.type !== 'base') {
        if (!game.selection.has(ship.id)) game.select([ship]);
        this.overlay.course = { x: this.down.x, y: this.down.y, target: null };
      } else this.overlay.box = { x0: this.down.x, y0: this.down.y, x1: this.down.x, y1: this.down.y };
      navigator.vibrate?.(18);
    }, 320);
    this.view.setPointerCapture(e.pointerId);
  }

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private drag(dx: number, dy: number): void {
    const m = this.rig.metresPerPixel(innerHeight);
    this.rig.panScreen(-dx * m, -dy * m * 1.5);
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerType === 'mouse') { this.mouse = { x: e.clientX, y: e.clientY }; this.overlay.pointer = this.mouse; }
    const p = this.pointers.get(e.pointerId);
    if (!this.enabled) return;
    if (!p) { this.overlay.hover = e.pointerType === 'mouse' && e.target === this.view ? this.overlay.pick(e.clientX, e.clientY, this.game(), 6) : null; this.view.style.cursor = this.overlay.hover?.team === 1 && this.game().selection.size ? 'crosshair' : ''; return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.pointers.size === 2) {
      const s = this.spread();
      this.rig.zoom(this.pinch / Math.max(1, s)); this.pinch = s;
      this.drag(dx / 2, dy / 2);
      return;
    }
    const d = this.down;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > (d.touch ? 10 : 5)) d.moved = true;
    if (!d.moved) return;
    if (this.overlay.course) this.overlay.course = { x: e.clientX, y: e.clientY, target: this.overlay.pick(e.clientX, e.clientY, this.game(), 26) };
    else if (this.overlay.box) { this.overlay.box.x1 = e.clientX; this.overlay.box.y1 = e.clientY; }
    else if (d.touch || d.button === 1) {
      this.drag(dx, dy);
      const g = this.glide, gap = Math.max(8, e.timeStamp - g.at);
      g.at = e.timeStamp;
      g.x += ((dx / gap) * 1000 - g.x) * 0.4; g.y += ((dy / gap) * 1000 - g.y) * 0.4;
    }
    else if (d.button === 0) this.overlay.box = { x0: d.x, y0: d.y, x1: e.clientX, y1: e.clientY };
  }

  private onUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    const d = this.down;
    this.down = null;
    if (!d || !this.enabled) return;
    const game = this.game();
    clearTimeout(this.hold);
    // A finger that rested before lifting meant to stop, not to throw.
    if (!d.moved || !d.touch || e.timeStamp - this.glide.at > 60) this.glide.x = this.glide.y = 0;
    const { course } = this.overlay;
    if (course) {
      this.overlay.course = null;
      const g = this.at(e);
      if (d.moved && g) game.orderAt(g.x, g.z, course.target?.team === PLAYER ? null : course.target);
      return;
    }
    if (this.overlay.box) {
      const units = this.overlay.inBox(game);
      if (units.length || (!e.shiftKey && !d.touch)) game.select(units, e.shiftKey);
      this.overlay.box = null;
      return;
    }
    if (d.moved && d.button !== 2) return;
    const unit = this.overlay.pick(e.clientX, e.clientY, game, d.touch ? (game.selection.size ? 28 : 22) : 12), ground = this.at(e);
    if (d.button === 2 || (d.button === 0 && game.pending)) {
      if (d.button === 2 || ground) game.orderAt(ground?.x ?? 0, ground?.z ?? 0, unit, e.shiftKey, d.button === 2 ? null : game.pending);
      return;
    }
    if (d.button !== 0) return;
    if (unit?.team === PLAYER) {
      const twice = this.lastTap.id === unit.id && e.timeStamp - this.lastTap.time < 350;
      this.lastTap = { id: unit.id, time: e.timeStamp, x: e.clientX, y: e.clientY };
      if (twice) game.select(game.own().filter((u) => { const [x, y] = this.overlay.project(u.x, 0, u.z); return u.type === unit.type && x > 0 && y > 0 && x < innerWidth && y < innerHeight; }));
      else game.select([unit], e.shiftKey);
    } else if (d.touch && game.selection.size && ground) {
      // A second tap on the same spot turns the move into an advance that fights on the way.
      const last = this.lastTap, twice = !last.id && e.timeStamp - last.time < 380 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 36;
      this.lastTap = { id: 0, time: twice ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };
      game.orderAt(ground.x, ground.z, unit, false, twice ? 'attack' : null);
    }
    else if (!e.shiftKey) game.select([]);
  }

  update(dt: number): void {
    if (!this.enabled || this.rig.chase) return;
    const k = this.keys, edge = 10;
    let x = Number(k.has('ArrowRight')) - Number(k.has('ArrowLeft')), z = Number(k.has('ArrowDown')) - Number(k.has('ArrowUp'));
    const { x: mx, y: my } = this.mouse;
    if (mx >= 0 && !this.down) {
      if (mx < edge) x--; else if (mx > innerWidth - edge) x++;
      if (my < edge) z--; else if (my > innerHeight - edge) z++;
    }
    const g = this.glide;
    if (!this.down && Math.hypot(g.x, g.y) > 12) { this.drag(g.x * dt, g.y * dt); g.x *= Math.exp(-dt * 4.5); g.y *= Math.exp(-dt * 4.5); }
    const s = this.rig.goal.dist * 0.75 * dt;
    if (x || z) this.rig.panScreen(x * s, z * s);
  }
}
