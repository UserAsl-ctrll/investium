import type { Game } from './game';
import type { CameraRig } from './render/cameraRig';
import { PLAYER } from './game';
import { t } from './i18n';

interface Step { touch: string; mouse?: string; done: (c: Coach) => boolean }
const STEPS: Step[] = [
  { touch: 'Drag to move the camera. Pinch to zoom.', mouse: 'Use the arrows to move the camera and the wheel to zoom.', done: (c) => c.moved() },
  { touch: 'Tap Fleet to select your warships.', mouse: 'Press Fleet to select your warships.', done: (c) => c.game.selection.size > 1 },
  { touch: 'Now tap the sea ahead of them to advance.', mouse: 'Now right-click the sea ahead of them to advance.', done: (c) => c.game.orders > 0 },
  { touch: 'Press Sweep and mark the sea ahead: radar reveals hidden ships.', done: (c) => c.game.world.teams[PLAYER].support.sweep > 0 },
  { touch: 'Red ships are hostile. Order your fleet to attack one.', done: (c) => c.game.world.teams[1].lost > 0 },
  { touch: 'Well done. Sink the rest.', done: (c) => c.age > 5 },
];

/** First-mission guide: one line at a time, each cleared by doing what it says. */
export class Coach {
  age = 0;
  private i = 0;
  private from: { x: number; z: number; dist: number };
  constructor(readonly game: Game, private rig: CameraRig, private touch: boolean) { this.from = { ...rig.goal }; }

  moved(): boolean {
    const g = this.rig.goal, f = this.from;
    return Math.hypot(g.x - f.x, g.z - f.z) > 60 || Math.abs(g.dist / f.dist - 1) > 0.12;
  }

  /** Text to show now, or '' when the lesson is over. */
  update(dt: number): string {
    this.age += dt;
    while (STEPS[this.i]?.done(this)) { this.i++; this.age = 0; }
    const s = STEPS[this.i];
    return s ? t((!this.touch && s.mouse) || s.touch) : '';
  }
}
