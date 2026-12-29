import { Game, PLAYER } from './game';
import { Sound } from './audio';
import { BUILD_KEYS, Hud } from './hud/hud';
import { Overlay } from './hud/overlay';
import { Radar } from './hud/radar';
import { Controls, type KeyActions } from './input/controls';
import { CameraRig, isPortrait } from './render/cameraRig';
import { QUALITIES, Stage, type Quality } from './render/stage';
import { blueprint } from './render/blueprint';
import { BUILDABLE, RULES } from './sim/world';
import type { DifficultyName, FormationName, SimEvent, UnitType } from './sim/types';
import { orderGroup } from './sim/formation';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const stage = new Stage(el<HTMLCanvasElement>('view'));
const rig = new CameraRig();
const overlay = new Overlay(el<HTMLCanvasElement>('overlay'), rig, stage.vessels);
const radar = new Radar(el<HTMLCanvasElement>('radar'), rig);
const sound = new Sound();
let game = new Game('officer', 7);
let mode: 'menu' | 'play' | 'over' = 'menu';
let paused = false;
let time = 0;
let owed = 0;

// Quality: automatic by measured frame time unless the player (or ?q=) fixes a tier.
let fixed = QUALITIES.includes(params.get('q') as Quality) ? (params.get('q') as Quality) : null;
const slow = { sum: 0, n: 0, grace: 2 };

function begin(difficulty: DifficultyName, seed?: number): void {
  game = new Game(difficulty, seed);
  game.onOrder = (hostile) => sound.ui(hostile);
  stage.vessels.reset();
  // The battle opens with the task force already under way.
  const fleet = game.squads[0].map((id) => game.world.units.get(id)!);
  for (const u of fleet) { game.world.give(u, { kind: 'move', x: u.x - 330, z: u.z + 95, pace: 13 }); u.speed = 13; }
  const wing = game.squads[1].map((id) => game.world.units.get(id)!);
  orderGroup(game.world, wing, 'move', 180, -420, 'echelon');
  for (const u of wing) u.speed = 14;
  rig.chase = null;
  if (isPortrait()) rig.jump(585, 5, 780); else rig.jump(570, -62, 850);
  stage.post.cut();
  owed = 0;
}

function setQuality(q: Quality): void { stage.setQuality(q); slow.sum = slow.n = 0; slow.grace = 1.5; }

function cinema(on = !rig.chase): void {
  const u = on ? game.selected()[0] ?? game.own().find((s) => s.type === 'carrier') ?? game.own()[0] : null;
  if (u) { rig.startChase(u); hud.cinema(u.type === 'base' ? u.spec.name : `${u.spec.name} ${u.number}`); }
  else { rig.chase = null; hud.cinema(null); }
  stage.post.aperture = u ? 9 : 6;
  stage.post.cut();
}

function togglePause(): void {
  if (mode !== 'play') return;
  paused = !paused;
  hud.label('pause', paused ? 'Resume' : 'Pause', paused);
}

const command = (c: 'move' | 'attack' | 'patrol' | 'stop' | 'hold' | 'clear'): void => {
  if (c === 'clear') { game.select([]); return; }
  if (c === 'stop' || c === 'hold') { game.halt(c === 'stop' ? 'idle' : 'hold'); sound.ui(); }
  else game.pending = game.pending === c ? null : c;
};
const build = (t: UnitType): void => {
  const problem = game.build(t);
  if (problem) hud.toast(problem, true); else sound.ui();
};
const squad = (i: number, assign = false): void => {
  if (assign || !game.squads[i].some((id) => game.world.units.has(id))) { game.assign(i); return; }
  const again = game.squads[i].every((id) => game.selection.has(id) || !game.world.units.has(id));
  const units = game.recall(i);
  if (again && units.length) rig.jump(units.reduce((s, u) => s + u.x, 0) / units.length, units.reduce((s, u) => s + u.z, 0) / units.length);
};
const cycleQuality = (): void => {
  const i = fixed ? QUALITIES.indexOf(fixed) + 1 : 0;
  fixed = QUALITIES[i] ?? null;
  if (fixed) setQuality(fixed);
  hud.label('quality', fixed ? fixed[0].toUpperCase() + fixed.slice(1) : 'Auto');
};

const hud = new Hud({
  start(d) {
    sound.start(); begin(d); mode = 'play'; paused = false; hud.label('pause', 'Pause'); hud.hideMenu(); controls.enabled = true;
    hud.toast('Take Sector Delta');
  },
  resume() { paused = false; hud.hideMenu(); controls.enabled = true; hud.label('pause', 'Pause'); },
  quit() { mode = 'menu'; paused = false; controls.enabled = false; begin('officer', 7); hud.title(); },
  focusPoint() { const p = game.nextPoint(); if (p) { rig.goal.x = p.x; rig.goal.z = p.z; } },
  squad: (i) => squad(i), assign: (i) => { game.assign(i); hud.toast(`Squad ${i + 1} stored`); }, command, build,
  formation: (f) => { game.setFormation(f); sound.ui(); },
  cancel: (i) => game.world.cancelBuild(PLAYER, i),
  pick: (ids) => game.select(ids.map((id) => game.world.units.get(id)!).filter(Boolean)),
  fleet: () => game.selectFleet(), base: () => { game.selectBase(); const b = game.selected()[0]; if (b) { rig.goal.x = b.x; rig.goal.z = b.z; } },
  pause: togglePause, cinema: () => cinema(),
  sky: () => hud.label('sky', stage.toggleSky() === 'day' ? 'Dusk' : 'Day'),
  mute: () => hud.label('mute', sound.toggle() ? 'Muted' : 'Sound'),
  quality: cycleQuality,
  drawing: (t) => blueprint(stage.renderer, stage.vessels.models[t]),
});

const keys: KeyActions = {};
const playing = (f: (e: KeyboardEvent) => void) => (e: KeyboardEvent) => { if (mode === 'play' && !rig.chase && controls.enabled) f(e); };
const FORMATION_KEYS: FormationName[] = ['wedge', 'box', 'diamond', 'echelon'];
BUILD_KEYS.forEach((k, i) => {
  keys[`Key${k}`] = playing(() => {
    if (game.selected().some((u) => u.type !== 'base')) { if (FORMATION_KEYS[i]) game.setFormation(FORMATION_KEYS[i]); }
    else build(BUILDABLE[i]);
  });
});
for (let i = 0; i < 9; i++) keys[`Digit${i + 1}`] = playing((e) => squad(i, e.shiftKey));
Object.assign(keys, {
  KeyV: playing(() => command('move')), KeyA: playing(() => command('attack')), KeyP: playing(() => command('patrol')),
  KeyS: playing(() => command('stop')), KeyH: playing(() => command('hold')),
  KeyF: playing(() => game.selectFleet()), KeyB: playing(() => game.selectBase()),
  KeyM: () => hud.label('mute', sound.toggle() ? 'Muted' : 'Sound'), KeyG: cycleQuality,
  KeyL: () => hud.label('sky', stage.toggleSky() === 'day' ? 'Dusk' : 'Day'),
  KeyC: () => { if (mode === 'play' && (controls.enabled || rig.chase)) cinema(); },
  Space: togglePause,
  Escape: () => {
    if (mode !== 'play') return;
    if (rig.chase) cinema(false);
    else if (game.pending) game.pending = null;
    else if (game.selection.size) game.select([]);
    else openPauseMenu();
  },
} satisfies KeyActions);
const controls = new Controls(el<HTMLCanvasElement>('view'), rig, overlay, radar, () => game, keys);

let lastAlarm = -99;
function react(e: SimEvent): void {
  stage.handle(e, game.world, game.visible);
  const at = e.kind === 'death' ? e.unit : 'x' in e ? e : null;
  if (at) sound.handle(e, Math.max(0, 1 - Math.hypot(at.x - rig.goal.x, at.z - rig.goal.z) / (rig.goal.dist * 0.9)));
  if (mode !== 'play') return;
  if (e.kind === 'captured') { hud.toast(`${e.name} ${e.team === PLAYER ? 'secured' : 'lost to the enemy'}`, e.team !== PLAYER); if (e.team === PLAYER) sound.chime(); else sound.alert(); }
  if (e.kind === 'built' && e.team === PLAYER) { hud.toast(`${game.world.units.get(e.unit)!.spec.name} ready`); sound.chime(); }
  if (e.kind === 'death' && e.unit.team === PLAYER && e.unit.type !== 'base') hud.toast(`${e.unit.spec.name} ${e.unit.number} lost`, true);
  if (e.kind === 'underAttack') {
    const u = game.world.units.get(e.unit);
    if (u?.team === PLAYER && u.type === 'base' && time - lastAlarm > 15) { lastAlarm = time; hud.toast('Motherbase under attack', true); sound.alert(); }
  }
  if (e.kind === 'over') {
    mode = 'over'; controls.enabled = false;
    if (rig.chase) cinema(false);
    const base = game.world.base(PLAYER);
    if (e.winner !== PLAYER && !base) { rig.goal.x = 820; rig.goal.z = -130; }
    setTimeout(() => hud.result(game), 4500);
  }
}

function resize(): void {
  const w = innerWidth, h = innerHeight;
  stage.resize(w, h); rig.resize(w, h); overlay.resize(w, h);
}

function governQuality(dt: number): void {
  if (fixed || document.hidden || dt > 4) return; // longer gaps are tab switches, not slow frames
  if (slow.grace > 0) { slow.grace -= dt; return; }
  slow.sum += dt; slow.n++;
  if (slow.sum < 1.5) return;
  const mean = slow.sum / slow.n, i = QUALITIES.indexOf(stage.quality);
  slow.sum = slow.n = 0;
  if (mean > 1 / 42 && i < QUALITIES.length - 1) setQuality(QUALITIES[i + 1]);
}

let hudClock = 0;
/** Fixed-step simulation, interpolated rendering. */
function frame(dt: number): void {
  if (!paused) {
    time += dt;
    owed = Math.min(owed + dt, RULES.tick * 6);
    while (owed >= RULES.tick) { game.world.step(); owed -= RULES.tick; }
    for (const e of game.world.drainEvents()) react(e);
  }
  if (rig.chase && !game.world.units.has(rig.chase.id)) cinema(false);
  if (mode === 'menu') { rig.goal.x = isPortrait() ? 640 : 560 + Math.sin(time * 0.05) * 40; rig.goal.z = isPortrait() ? -10 : -20; }
  controls.update(dt);
  rig.update(dt, time, calm ? 0 : stage.effects.shake);
  stage.render(game.world, rig, game.visible, owed / RULES.tick, time, paused ? 0 : dt);
  overlay.draw(game, time, dt, !!rig.chase || mode === 'menu');
  hudClock -= dt;
  if (mode !== 'menu' && !rig.chase) {
    if (hudClock <= 0) { hudClock = 0.1; hud.update(game); }
    radar.draw(game, time, innerWidth, innerHeight);
  }
}

addEventListener('resize', resize);

/** Leaves the battle on hold. Used by Esc, the Android back button and when the app goes to the background. */
function openPauseMenu(): void {
  if (mode !== 'play' || !controls.enabled) return;
  if (rig.chase) cinema(false);
  paused = true; controls.enabled = false; hud.pauseMenu();
}
document.addEventListener('visibilitychange', () => { sound.suspend(document.hidden); if (document.hidden) openPauseMenu(); });
/** Android back button. Returns false when there is nothing left to close, so the app can exit. */
Object.assign(window, {
  appBack(): boolean {
    if (mode === 'play' && rig.chase) cinema(false);
    else if (mode === 'play' && controls.enabled) { if (game.pending) game.pending = null; else openPauseMenu(); }
    else if (document.querySelector('[data-m=back]')) document.querySelector<HTMLElement>('[data-m=back]')!.click();
    else if (mode === 'play') document.querySelector<HTMLElement>('[data-m=resume]')?.click();
    else return false;
    return true;
  },
});
if (calm) { stage.post.shutter = 0; stage.effects.calm = true; }
stage.setQuality(fixed ?? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'));
resize();
begin('officer', 7);
hud.title();

let last = performance.now();
const loop = (now: number) => {
  const dt = (now - last) / 1000;
  last = now;
  governQuality(dt);
  frame(Math.min(dt, 0.1));
  requestAnimationFrame(loop);
};
// ?manual hands the clock to automated tests and captures.
if (params.has('manual')) Object.assign(window, { flotilla: { frame, stage, rig, get game() { return game; }, controls, cinema } });
else requestAnimationFrame(loop);
