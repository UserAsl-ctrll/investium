import * as THREE from 'three';
import { MAP } from '../sim/world';
import { clamp } from '../sim/geometry';
import type { Unit } from '../sim/types';

const RAD = Math.PI / 180, FOV = 26;
export const CAMERA_FAR = 14000;
const MIN = 260, MAX = 1750;

/** On upright screens the battlefield turns a quarter: own base at the bottom, enemy at the top. */
export const isPortrait = (): boolean => innerHeight > innerWidth;

/** Elevated RTS camera with damped motion, plus a cinematic chase view of a single ship. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 20, CAMERA_FAR);
  readonly goal = { x: 0, z: 0, dist: 850 };
  chase: Unit | null = null;
  private at = { x: 0, z: 0, dist: 850 };
  private chaseAngle = 0;
  private look = new THREE.Vector3();
  private fit = 1;
  /** Ground directions that point right and down on screen. */
  readonly right = { x: 1, z: 0 };
  readonly down = { x: 0, z: 1 };

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    // Portrait screens pull back so the same width of sea stays in view.
    this.fit = Math.max(1, 1.5 / this.camera.aspect) ** 0.7;
    this.camera.updateProjectionMatrix();
    const upright = h > w;
    Object.assign(this.right, upright ? { x: 0, z: -1 } : { x: 1, z: 0 });
    Object.assign(this.down, upright ? { x: 1, z: 0 } : { x: 0, z: 1 });
  }

  jump(x: number, z: number, dist = this.goal.dist): void {
    Object.assign(this.goal, { x, z, dist });
    Object.assign(this.at, this.goal);
  }

  /** Pan by metres measured along the screen axes. */
  panScreen(sx: number, sy: number): void {
    this.pan(this.right.x * sx + this.down.x * sy, this.right.z * sx + this.down.z * sy);
  }

  pan(dx: number, dz: number): void {
    this.goal.x += dx; this.goal.z += dz;
    const k = Math.hypot(this.goal.x / MAP.radiusX, this.goal.z / MAP.radiusZ);
    if (k > 1) { this.goal.x /= k; this.goal.z /= k; }
  }

  zoom(factor: number, anchor?: { x: number; z: number } | null): void {
    const before = this.goal.dist;
    this.goal.dist = clamp(before * factor, MIN, MAX);
    if (anchor) {
      const k = 1 - this.goal.dist / before;
      this.pan((anchor.x - this.goal.x) * k, (anchor.z - this.goal.z) * k);
    }
  }

  update(dt: number, time: number, shake: number): void {
    const k = 1 - Math.exp(-dt * 9);
    this.at.x += (this.goal.x - this.at.x) * k;
    this.at.z += (this.goal.z - this.at.z) * k;
    this.at.dist += (this.goal.dist - this.at.dist) * k;
    const c = this.camera;
    if (this.chase) {
      const u = this.chase, L = u.spec.length;
      this.chaseAngle += dt * 0.07;
      const a = u.h + 0.75 + Math.sin(this.chaseAngle) * 0.5;
      const r = L * 2.5 + 40;
      this.look.lerp(new THREE.Vector3(u.x, L * 0.06, u.z), 1 - Math.exp(-dt * 6));
      const eye = new THREE.Vector3(u.x + Math.cos(a) * r, L * 0.75 + 16, u.z + Math.sin(a) * r);
      c.position.lerp(eye, 1 - Math.exp(-dt * 3));
      c.lookAt(this.look);
    } else {
      const d = this.at.dist * this.fit;
      const pitch = (35 + 13 * clamp((this.at.dist - MIN) / (MAX - MIN), 0, 1)) * RAD;
      const s = shake * d * 0.0016;
      this.look.set(this.at.x + Math.sin(time * 41) * s, 0, this.at.z + Math.cos(time * 37) * s);
      c.position.set(this.look.x + this.down.x * Math.cos(pitch) * d, Math.sin(pitch) * d, this.look.z + this.down.z * Math.cos(pitch) * d);
      c.lookAt(this.look);
    }
    // A tight depth range keeps the shadow cascades and the depth buffer sharp.
    c.near = this.focusDistance() * (this.chase ? 0.08 : 0.3);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  startChase(u: Unit): void {
    this.chase = u;
    this.chaseAngle = 0;
    this.look.set(u.x, 0, u.z);
    const r = u.spec.length * 2.5 + 40;
    this.camera.position.set(u.x + Math.cos(u.h + 0.75) * r, u.spec.length * 0.75 + 16, u.z + Math.sin(u.h + 0.75) * r);
  }

  focusDistance(): number { return this.camera.position.distanceTo(this.look); }

  /** Square of sea the camera can see, used by the surface map and shadows. */
  span(): { x: number; z: number; half: number } {
    const d = this.focusDistance();
    if (this.chase) {
      const f = this.camera.getWorldDirection(new THREE.Vector3());
      const half = Math.max(260, d * 1.3);
      return { x: this.look.x + f.x * half * 0.5, z: this.look.z + f.z * half * 0.5, half };
    }
    return { x: this.look.x - this.down.x * d * 0.13, z: this.look.z - this.down.z * d * 0.13, half: d * 0.56 * Math.max(0.75, this.camera.aspect / 1.78) };
  }

  /** World point on the water under a screen position (CSS pixels). */
  ground(px: number, py: number, w: number, h: number): { x: number; z: number } | null {
    const v = new THREE.Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(this.camera).sub(this.camera.position);
    if (v.y > -0.001) return null;
    const t = -this.camera.position.y / v.y;
    return { x: this.camera.position.x + v.x * t, z: this.camera.position.z + v.z * t };
  }

  /** Metres of sea per CSS pixel at the centre of the view. */
  metresPerPixel(h: number): number { return (2 * this.focusDistance() * Math.tan((FOV * RAD) / 2)) / h; }
}
