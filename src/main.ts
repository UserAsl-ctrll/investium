import { Game, PLAYER } from './game';
import { Sound } from './audio';
import { BUILD_KEYS, Hud } from './hud/hud';
import { Overlay } from './hud/overlay';
import { Radar } from './hud/radar';
import { Controls, type KeyActions } from './input/controls';
import { CameraRig, isPortrait } from './render/cameraRig';
import { QUALITIES, Stage, type Quality } from './render/stage';
import { blueprint } from './render/blueprint';
import { BUILDABLE, RULES, SKIRMISH } from './sim/world';
import { MISSIONS, missionSetup, starsFor, type Mission } from './campaign';
import { progress } from './progress';
import { Coach } from './coach';
import { getLang, setLang, t } from './i18n';
import type { DifficultyName, FormationName, SimEvent, SupportKind, UnitType } from './sim/types';
import { orderGroup } from './sim/formation';

setLang(progress.lang ?? getLang());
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
let coach: Coach | null = null;
const touch = matchMedia('(pointer: coarse)').matches;
const slow = { sum: 0, n: 0, grace: 2 };

function begin(difficulty: DifficultyName, seed?: number, mission?: Mission): void {
  const setup = mission ? missionSetup(mission, progress.upgrades) : { ...SKIRMISH, upgrades: seed ? {} : progress.upgrades };
  game = new Game(difficulty, seed, setup, mission);
  game.onOrder = (hostile) => sound.ui(hostile);
  game.onRefused = (why) => hud.toast(t(why), true);
  coach = null;
  stage.vessels.reset();
  stage.setTheatre(setup.theatre);
  hudSky(mission?.sky ?? 'day');
  rig.chase = null; owed = 0;
  if (mission) {
    // Open on the player's ships, a little ahead of them.
    const own = game.own().filter((u) => u.type !== 'base'), mean = (k: 'x' | 'z') => own.reduce((s, u) => s + u[k], 0) / own.length;
    rig.jump(mean('x') - 60, mean('z'), isPortrait() ? 700 : 760);
    stage.post.cut();
    if (mission === MISSIONS[0] && !progress.stars(mission.id)) coach = new Coach(game, rig, touch);
    return;
  }
  // The battle opens with the task force already under way.
  const fleet = game.squads[0].map((id) => game.world.units.get(id)!);
  for (const u of fleet) { game.world.give(u, { kind: 'move', x: u.x - 330, z: u.z + 95, pace: 13 }); u.speed = 13; }
  const wing = game.squads[1].map((id) => game.world.units.get(id)!);
  orderGroup(game.world, wing, 'move', 180, -420, 'echelon');
  for (const u of wing) u.speed = 14;
  if (isPortrait()) rig.jump(585, 5, 780); else rig.jump(570, -62, 850);
  stage.post.cut();
}

function hudSky(sky: 'day' | 'dusk'): void { stage.setSky(sky); hud.label('sky', t(sky === 'day' ? 'Dusk' : 'Day')); }

function setQuality(q: Quality): void { stage.setQuality(q); slow.sum = slow.n = 0; slow.grace = 1.5; }

function cinema(on = !rig.chase): void {
  const u = on ? game.selected()[0] ?? game.own().find((s) => s.type === 'carrier') ?? game.own()[0] : null;
  if (u) { rig.startChase(u); hud.cinema(u.type === 'base' ? t(u.spec.name) : `${t(u.spec.name)} ${u.number}`); }
  else { rig.chase = null; hud.cinema(null); }
  stage.post.aperture = u ? 9 : 6;
  stage.post.cut();
}

function togglePause(): void {
  if (mode !== 'play') return;
  paused = !paused;
  hud.label('pause', t(paused ? 'Resume' : 'Pause'), paused);
}

const command = (c: 'move' | 'attack' | 'patrol' | 'stop' | 'hold' | 'clear'): void => {
  if (c === 'clear') { game.select([]); return; }
  if (c === 'stop' || c === 'hold') { game.halt(c === 'stop' ? 'idle' : 'hold'); sound.ui(); }
  else game.pending = game.pending === c ? null : c;
};
const build = (type: UnitType): void => {
  const problem = game.build(type);
  if (problem) hud.toast(t(problem), true); else sound.ui();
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
  showQuality();
};

/** Tier and measured frame rate, so a player can report exactly how it runs. */
let fps = 0;
function showQuality(): void {
  const name = fixed ? t(fixed[0].toUpperCase() + fixed.slice(1)) : t('Auto');
  hud.label('quality', fps ? `${name} ${Math.round(fps)}` : name);
}
const support = (k: SupportKind): void => {
  const me = game.world.teams[PLAYER];
  if (game.pending === k) { game.pending = null; return; }
  if (me.support[k] > 0) { hud.toast(t('Not ready yet'), true); return; }
  if (me.credits < RULES.support[k].cost) { hud.toast(t('Not enough credits'), true); return; }
  game.pending = k;
};
let replay = (): void => {};
function play(difficulty: DifficultyName, mission?: Mission): void {
  replay = () => play(difficulty, mission);
  sound.start(); begin(difficulty, undefined, mission);
  mode = 'play'; paused = false; controls.enabled = true;
  hud.label('pause', t('Pause')); hud.hideMenu();
  if (!mission) hud.toast(t('Sector Delta'));
}

const hud = new Hud({
  start: (d) => play(d), mission: (i) => play('officer', MISSIONS[i]), again: () => replay(), support,
  resume() { paused = false; hud.hideMenu(); controls.enabled = true; hud.label('pause', t('Pause')); },
  quit() { mode = 'menu'; paused = false; controls.enabled = false; begin('officer', 7); hud.title(); },
  focusPoint() { const p = game.nextPoint(); if (p) { rig.goal.x = p.x; rig.goal.z = p.z; } },
  squad: (i) => squad(i), assign: (i) => { game.assign(i); hud.toast(t('Squad {0} stored', i + 1)); }, command, build,
  formation: (f) => { game.setFormation(f); sound.ui(); },
  cancel: (i) => game.world.cancelBuild(PLAYER, i),
  pick: (ids) => game.select(ids.map((id) => game.world.units.get(id)!).filter(Boolean)),
  ship: (id, add) => {
    const u = game.world.units.get(id);
    if (!u) return;
    if (add) { if (game.selection.has(id)) game.selection.delete(id); else game.select([u], true); }
    else if (game.selection.size === 1 && game.selection.has(id)) { rig.goal.x = u.x; rig.goal.z = u.z; }
    else game.select([u]);
  },
  fleet: () => game.selectFleet(), base: () => { game.selectBase(); const b = game.selected()[0]; if (b) { rig.goal.x = b.x; rig.goal.z = b.z; } },
  pause: togglePause, cinema: () => cinema(),
  sky: () => hud.label('sky', t(stage.toggleSky() === 'day' ? 'Dusk' : 'Day')),
  mute: () => mute(),
  quality: cycleQuality,
  drawing: (t) => blueprint(stage.renderer, stage.vessels.models[t]),
});

function mute(): void { progress.muted = sound.toggle(); hud.label('mute', t(sound.muted ? 'Muted' : 'Sound'), sound.muted); }
if (progress.muted) mute();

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
  KeyM: () => mute(), KeyZ: playing(() => support('strike')), KeyX: playing(() => support('sweep')), KeyN: playing(() => support('repair')), KeyG: cycleQuality,
  KeyL: () => hud.label('sky', t(stage.toggleSky() === 'day' ? 'Dusk' : 'Day')),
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

let lastAlarm = -99, tension = 0;
function react(e: SimEvent): void {
  if (e.kind === 'fire' || e.kind === 'death') tension = Math.min(1, tension + (e.kind === 'death' ? 0.25 : 0.05));
  stage.handle(e, game.world, game.visible);
  const at = e.kind === 'death' ? e.unit : 'x' in e ? e : null;
  if (at) sound.handle(e, Math.max(0, 1 - Math.hypot(at.x - rig.goal.x, at.z - rig.goal.z) / (rig.goal.dist * 0.9)));
  if (mode !== 'play') return;
  if (e.kind === 'captured') { hud.toast(t(e.team === PLAYER ? '{0} secured' : '{0} lost to the enemy', t(e.name)), e.team !== PLAYER); if (e.team === PLAYER) sound.chime(); else sound.alert(); }
  if (e.kind === 'built' && e.team === PLAYER) { hud.toast(t('{0} ready', t(game.world.units.get(e.unit)!.spec.name))); sound.chime(); }
  if (e.kind === 'death' && e.unit.team === PLAYER && e.unit.type !== 'base') hud.toast(t('{0} {1} lost', t(e.unit.spec.name), e.unit.number), true);
  if (e.kind === 'promoted') { const u = game.world.units.get(e.unit); if (u?.team === PLAYER) { hud.toast(t('{0} {1} promoted', t(u.spec.name), u.number)); sound.chime(); } }
  if (e.kind === 'wave') { hud.toast(t('Enemy ships inbound'), true); sound.alert(); }
  if (e.kind === 'arrived') { hud.toast(t('Supply ship in port')); sound.chime(); }
  if (e.kind === 'support' && e.team !== PLAYER) { hud.toast(t('Incoming missile strike'), true); sound.alert(); }
  if (e.kind === 'underAttack') {
    const u = game.world.units.get(e.unit);
    if (u?.team === PLAYER && u.type === 'base' && time - lastAlarm > 15) { lastAlarm = time; hud.toast(t('Motherbase under attack'), true); sound.alert(); }
  }
  if (e.kind === 'over') {
    mode = 'over'; controls.enabled = false;
    if (rig.chase) cinema(false);
    const ended = game, home = game.world.setup.theatre.fleets[PLAYER].base, { mission } = game;
    if (e.winner !== PLAYER && home && !game.world.base(PLAYER)) [rig.goal.x, rig.goal.z] = home;
    const earned = mission && e.winner === PLAYER ? starsFor(mission, game.world.time, game.world.teams[PLAYER].lost) : 0;
    if (mission && earned) progress.record(mission.id, earned);
    hud.coach('');
    setTimeout(() => { if (game === ended) hud.result(game, earned); }, 3500);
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
  // Drop effects early, but give up reflections and refraction only when it really stutters.
  const floor = stage.quality === 'medium' ? 27 : 42;
  if (mean > 1 / floor && i < QUALITIES.length - 1) setQuality(QUALITIES[i + 1]);
}

let hudClock = 0, frames = 0, since = 0;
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
  tension = Math.max(0, tension - dt * 0.09);
  sound.score(mode === 'play' && !paused ? tension : 0);
  if (mode !== 'menu' && !rig.chase) {
    if (hudClock <= 0) { hudClock = 0.1; hud.update(game); }
    if (coach && mode === 'play') hud.coach(coach.update(paused ? 0 : dt)); else hud.coach('');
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
stage.setQuality(fixed ?? (touch ? 'medium' : 'high'));
resize();
begin('officer', 7);
hud.title();

let last = performance.now();
const loop = (now: number) => {
  const dt = (now - last) / 1000;
  last = now;
  governQuality(dt);
  frames++; since += dt;
  if (since >= 1) { fps = frames / since; frames = since = 0; showQuality(); }
  frame(Math.min(dt, 0.1));
  requestAnimationFrame(loop);
};
// ?manual hands the clock to automated tests and captures.
if (params.has('manual')) Object.assign(window, { flotilla: { frame, stage, rig, get game() { return game; }, controls, cinema } });
else requestAnimationFrame(loop);
