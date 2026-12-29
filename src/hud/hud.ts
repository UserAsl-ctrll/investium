import './hud.css';
import type { DifficultyName, FormationName, SupportKind, Track, Unit, UnitType, WeaponKind } from '../sim/types';
import { MAX_LEVEL, TRACKS, upgradeCost } from '../sim/upgrades';
import { MISSIONS } from '../campaign';
import { progress } from '../progress';
import { getLang, setLang, t } from '../i18n';
import { BUILDABLE, RULES, SPECS } from '../sim/world';
import { PLAYER, SUPPORT, type Game, type Pending } from '../game';
import { COMMAND_GLYPH, FORMATION_GLYPH, STAR, SUPPORT_GLYPH, svg, UNIT_GLYPH } from './glyphs';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const stars = (n: number, lit = n): string => Array.from({ length: n }, (_, i) => `<svg class="star ${i < lit ? 'lit' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>`).join('');
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface HudActions {
  start(d: DifficultyName): void; mission(i: number): void; again(): void; support(k: SupportKind): void; resume(): void; quit(): void; focusPoint(): void; squad(i: number): void;
  command(c: Exclude<Pending, null | SupportKind> | 'stop' | 'hold' | 'clear'): void; assign(i: number): void; formation(f: FormationName): void;
  build(t: UnitType): void; cancel(i: number): void; pick(ids: number[]): void;
  /** One ship from the strip. `add` keeps the rest of the selection. */
  ship(id: number, add: boolean): void;
  fleet(): void; base(): void; pause(): void; cinema(): void; sky(): void; mute(): void; quality(): void;
  drawing(type: UnitType): HTMLCanvasElement;
}
const SUPPORT_TEXT: Record<SupportKind, [string, string]> = {
  strike: ['Strike', 'Missile strike on an area'], sweep: ['Sweep', 'Radar sweep: reveals an area'], repair: ['Repair', 'Emergency repair for ships in an area'],
};
const SYSTEM = [['fleet', 'Fleet'], ['base', 'Base'], ['pause', 'Pause'], ['cinema', 'Cinema'], ['sky', 'Dusk'], ['mute', 'Sound'], ['quality', 'Auto'], ['more', 'More']];
const GOAL_TEXT = { sink: 'sink the raiders', rigs: 'capture the rigs', escort: 'escort the convoy', survive: 'defend the motherbase', sector: 'seize Sector Delta', raze: 'sink the enemy motherbase' };
export const BUILD_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U'];
const WEAPON: Record<WeaponKind, string> = { gun: 'Guns', rail: 'Railgun', missile: 'Missiles', drone: 'Drones', torpedo: 'Torpedoes' };
/** What a ship is doing, in words. */
function doing(game: Game, u: Unit): string {
  const o = u.order, prey = game.world.units.get(o.kind === 'attack' ? o.target : u.target);
  if (prey) return t('Engaging {0}', t(prey.spec.name));
  return t({ idle: u.type === 'base' ? 'Operational' : 'Standing by', hold: 'Holding position', move: 'Under way', attackMove: 'Advancing', patrol: 'On patrol', attack: 'Advancing' }[o.kind]);
}
const upright = matchMedia('(max-width: 640px) and (orientation: portrait)');
const FORMATIONS: [FormationName, string, string][] = [['wedge', 'Q', 'Wedge'], ['box', 'W', 'Box'], ['diamond', 'E', 'Diamond'], ['echelon', 'R', 'Echelon']];
const COMMANDS = [['move', 'V', 'Move'], ['attack', 'A', 'Attack-move'], ['stop', 'S', 'Stop'], ['hold', 'H', 'Hold position'], ['patrol', 'P', 'Patrol'], ['clear', 'Esc', 'Clear selection']] as const;
const touch = matchMedia('(pointer: coarse)').matches;

/** DOM panels. Structure is rebuilt only when its signature changes; numbers are patched in place. */
export class Hud {
  private signature: Record<string, string> = {};
  private toastTimer = 0;
  private tip = '';
  /** Hull last seen and when it last dropped, to flag ships under fire. */
  private hits = new Map<number, { hp: number; at: number }>();

  constructor(private act: HudActions) {
    $('leave').onclick = () => act.cinema();
    $('system').innerHTML = SYSTEM.map(([id]) => `<button data-a="${id}"></button>`).join('');
    this.labels();
    $('support').onclick = (e) => { const k = (e.target as HTMLElement).closest('button')?.dataset.s; if (k) act.support(k as SupportKind); };
    $('system').onclick = (e) => {
      const a = (e.target as HTMLElement).dataset.a;
      if (a === 'more') $('hud').classList.toggle('open');
      else if (a) act[a as 'fleet']();
      (e.target as HTMLElement).blur();
    };
    $('squads').innerHTML = Array.from({ length: 9 }, (_, i) => `<button title="Squad ${i + 1}. Shift+${i + 1} assigns the selection">${i + 1}</button>`).join('');
    [...$('squads').children].forEach((b, i) => { 
      const el = b as HTMLElement;
      let timer = 0, held = false;
      // Tap recalls, a long press stores the selection.
      el.onpointerdown = () => { held = false; timer = window.setTimeout(() => { held = true; act.assign(i); navigator.vibrate?.(18); }, 450); };
      el.onpointerup = el.onpointerleave = () => clearTimeout(timer);
      el.onclick = () => { if (!held) act.squad(i); };
    });
    const strip = $('roster');
    let hold = 0, held = false;
    const chip = (e: Event) => Number((e.target as HTMLElement).closest('button')?.dataset.u);
    strip.onpointerdown = (e) => { held = false; const id = chip(e); if (id) hold = window.setTimeout(() => { held = true; act.ship(id, true); navigator.vibrate?.(18); }, 380); };
    strip.onpointerup = strip.onpointercancel = strip.onpointerleave = () => clearTimeout(hold);
    strip.onscroll = () => clearTimeout(hold);
    strip.onclick = (e) => { const id = chip(e); if (id && !held) act.ship(id, e.shiftKey); };
    $('commands').onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const { c, f, t, q } = b.dataset;
      if (c) act.command(c as 'move'); else if (f) {
        // Upright phones show one formation key that steps through the four.
        const i = FORMATIONS.findIndex(([k]) => k === f);
        act.formation(upright.matches ? FORMATIONS[(i + 1) % 4][0] : (f as FormationName));
      } else if (t) act.build(t as UnitType); else if (q) act.cancel(Number(q));
      b.blur();
    };
    $('commands').onpointerover = (e) => { this.tip = (e.target as HTMLElement).closest('button')?.dataset.tip ?? ''; };
    $('commands').onpointerleave = () => { this.tip = ''; };
    $('card').onclick = (e) => {
      const ids = (e.target as HTMLElement).closest('button')?.dataset.ids;
      if (ids) act.pick(ids.split(',').map(Number));
    };
  }

  /** Every fixed text, again after a change of language. */
  labels(): void {
    for (const [id, text] of SYSTEM) this.label(id, t(text));
    $('leave').textContent = t('Back to command');
    $('sensors').querySelector('h2')!.textContent = t('Sensors');
    this.signature = {};
  }

  coach(text: string): void { const el = $('coach'); if (el.textContent !== text) { el.textContent = text; el.hidden = !text; } }

  label(id: string, text: string, on = false): void {
    const b = document.querySelector<HTMLElement>(`#system [data-a=${id}]`)!;
    b.textContent = text; b.classList.toggle('on', on);
  }

  toast(text: string, bad = false): void {
    const t = $('toast');
    t.textContent = text; t.className = bad ? 'show bad' : 'show';
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { t.className = bad ? 'bad' : ''; }, 2600);
  }

  /** Rebuilds a panel only if what it shows has changed. */
  private panel(id: string, signature: string, html: () => string): boolean {
    if (this.signature[id] === signature) return false;
    this.signature[id] = signature;
    $(id).innerHTML = html();
    return true;
  }

  update(game: Game): void {
    const { world } = game, me = world.teams[PLAYER];
    const used = world.fleetUsed(PLAYER);
    this.panel('resources', [Math.floor(me.credits), me.income.toFixed(0), used, Math.floor(world.time)].join(), () =>
      `<span>${t('Credits')} ${Math.floor(me.credits)} ${svg('M12 4 21 20H3Z')}<small>+${me.income.toFixed(0)}/s</small></span>
       <span ${world.base(PLAYER) ? '' : 'hidden'} class="${used > RULES.fleetCap - 5 ? 'low' : ''}">${t('Fleet')} ${used}/${RULES.fleetCap} ${svg(UNIT_GLYPH.destroyer)}</span><span class="time">${clock(world.time)}</span>`);
    [...$('squads').children].forEach((b, i) => {
      const ids = game.squads[i].filter((id) => world.units.has(id));
      b.className = `${ids.length ? 'has' : ''} ${ids.length && ids.length === game.selection.size && ids.every((id) => game.selection.has(id)) ? 'on' : ''}`;
    });
    this.updateGoal(game);
    this.updateSupport(game);
    document.querySelector<HTMLElement>('#system [data-a=base]')!.hidden = !world.base(PLAYER);
    this.updateRoster(game);
    this.updateCard(game);
    this.updateCommands(game);
  }

  /** Objective header: a title and up to two bars, by kind of mission. */
  private updateGoal(game: Game): void {
    const { world } = game, [me, foe] = world.teams, goal = world.setup.goal;
    type Bar = [text: string, value: string, fill: number, hostile?: boolean];
    let bars: Bar[];
    if (goal.kind === 'sector') bars = [['Your hold', me, false] as const, ['Enemy hold', foe, true] as const].map(([n, s, h]) => [n, `${Math.floor((s.sectorTime / goal.seconds) * 100)}%`, s.sectorTime / goal.seconds, h]);
    else if (goal.kind === 'sink') { const left = [...world.units.values()].filter((u) => u.team === 1).length, all = left + foe.lost; bars = [['Enemies sunk', `${foe.lost}/${all}`, foe.lost / Math.max(1, all)]]; }
    else if (goal.kind === 'rigs') { const n = world.points.filter((p) => p.owner === PLAYER).length; bars = [['Rigs held', `${n}/${goal.need}`, n / goal.need]]; }
    else if (goal.kind === 'escort') { bars = [['Supply ships in port', `${world.arrived}/${goal.need}`, world.arrived / goal.need]]; }
    else if (goal.kind === 'survive') bars = [['Time left', clock(Math.max(0, goal.seconds - world.time)), world.time / goal.seconds]];
    else { const b = world.base(1), k = b ? b.hp / b.spec.hp : 0; bars = [['Enemy base', `${Math.ceil(k * 100)}%`, k, true]]; }
    this.panel('objective', `${goal.kind} ${bars.length}`, () => `<h1>${t('Objective')}: <span>${t(GOAL_TEXT[goal.kind])}</span></h1><button id="secondary"></button>${bars.map((b) => `<div class="hold ${b[3] ? 'foe' : 'own'}"><i></i><b></b></div>`).join('')}`);
    document.querySelectorAll<HTMLElement>('#objective .hold').forEach((el, n) => {
      const [text, value, fill] = bars[n];
      (el.firstElementChild as HTMLElement).style.width = `${Math.min(100, fill * 100)}%`;
      el.lastElementChild!.innerHTML = `<span>${t(text)}</span><span>${value}</span>`;
    });
    const next = game.nextPoint(), line = $('secondary');
    line.hidden = !world.points.length;
    line.textContent = next ? t('Next: capture {0} rig', t(next.name)) : t('All resource rigs held');
    line.onclick = () => this.act.focusPoint();
  }

  private updateSupport(game: Game): void {
    const me = game.world.teams[PLAYER];
    this.panel('support', `${game.pending}`, () => SUPPORT.map((k, i) => `<button data-s="${k}" class="${game.pending === k ? 'on' : ''}" title="${t(SUPPORT_TEXT[k][1])}" aria-label="${t(SUPPORT_TEXT[k][1])}"><i></i>${svg(SUPPORT_GLYPH[k])}<em>${t(SUPPORT_TEXT[k][0])}</em><small>${RULES.support[k].cost}</small><kbd>${'ZXN'[i]}</kbd></button>`).join(''));
    for (const b of $('support').children as unknown as HTMLElement[]) {
      const k = b.dataset.s as SupportKind, wait = me.support[k];
      b.classList.toggle('no', wait > 0 || me.credits < RULES.support[k].cost);
      (b.firstElementChild as HTMLElement).style.height = `${(wait / RULES.support[k].cooldown) * 100}%`;
      b.querySelector('small')!.textContent = wait > 0 ? `${Math.ceil(wait)}s` : String(RULES.support[k].cost);
    }
  }

  /** Strip with every ship: class, hull, what it is doing. */
  private updateRoster(game: Game): void {
    const rank = (u: Unit) => BUILDABLE.indexOf(u.type) + (u.type === 'freighter' ? -9 : 0);
    const ships = game.own().filter((u) => u.type !== 'base').sort((a, b) => rank(a) - rank(b) || a.id - b.id), now = game.world.time;
    if (this.panel('roster', ships.map((u) => u.id).join(), () => ships.map((u) => `<button data-u="${u.id}" aria-label="${t(u.spec.name)} ${u.number}">${svg(UNIT_GLYPH[u.type])}<small>${String(u.number).padStart(2, '0')}</small><i><b></b></i></button>`).join('')))
      for (const id of this.hits.keys()) if (!game.world.units.has(id)) this.hits.delete(id);
    [...$('roster').children].forEach((el, i) => {
      const u = ships[i], k = u.hp / u.spec.hp, hit = this.hits.get(u.id) ?? { hp: u.hp, at: -9 };
      if (u.hp < hit.hp - 0.5) hit.at = now;
      hit.hp = u.hp;
      this.hits.set(u.id, hit);
      el.className = `${game.selection.has(u.id) ? 'on' : ''} ${now - hit.at < 1.5 ? 'hit' : ''} ${u.target ? 'busy' : u.speed > 1 ? 'going' : ''}`;
      const bar = el.querySelector('b')!;
      bar.style.width = `${k * 100}%`;
      bar.className = k < 0.3 ? 'low' : k < 0.65 ? 'mid' : '';
    });
  }

  private updateCard(game: Game): void {
    const units = game.selected();
    $('card').hidden = !units.length;
    if (!units.length) return;
    const lead = [...units].sort((a, b) => b.spec.fleet - a.spec.fleet || a.id - b.id)[0];
    const byType = new Map<UnitType, typeof units>();
    for (const u of units) byType.set(u.type, [...(byType.get(u.type) ?? []), u]);
    const s = lead.spec, w = s.weapons[0];
    const damage = w ? Math.round(w.damage * w.salvo) : 0;
    if (this.panel('card', units.map((u) => u.id).join(), () => `
      ${byType.size > 1 || units.length > 1 ? `<div class="group">${[...byType].map(([k, list]) => `<button data-ids="${list.map((u) => u.id)}" title="${t(SPECS[k].name)}">${svg(UNIT_GLYPH[k])}${list.length}</button>`).join('')}</div>` : ''}
      <div class="stats">${svg(UNIT_GLYPH[lead.type])}<dl><dt>${t('Speed')}</dt><dd>${Math.round(s.speed)}</dd><dt>${t('Hull')}</dt><dd>${s.hp}</dd><dt>${t('Salvo')}</dt><dd>${damage || '-'}</dd><dt>${t('Range')}</dt><dd>${w?.range ?? s.repair?.range ?? '-'}</dd></dl></div>
      <div class="plan"><b>${t(s.name)}${lead.type === 'base' ? '' : ` ${String(lead.number).padStart(2, '0')}`}</b><small></small></div>
      <div class="hull"><i></i><b></b></div>${w ? '<div class="hull load"><i></i><b></b></div>' : ''}`)) $('card').querySelector('.plan')!.append(this.act.drawing(lead.type));
    const hp = units.reduce((n, u) => n + u.hp, 0), max = units.reduce((n, u) => n + u.spec.hp, 0);
    const hull = $('card').querySelector('.hull')!;
    (hull.firstElementChild as HTMLElement).style.width = `${(hp / max) * 100}%`;
    hull.lastElementChild!.textContent = `${t('Hull')} ${Math.ceil(hp)}/${max}`;
    hull.classList.toggle('low', hp / max < 0.3);
    $('card').querySelector('.plan small')!.textContent = doing(game, lead);
    const load = $('card').querySelector('.load');
    if (load && w) {
      const ready = 1 - Math.min(1, lead.cooldown[0] / w.reload);
      (load.firstElementChild as HTMLElement).style.width = `${ready * 100}%`;
      load.lastElementChild!.textContent = ready > 0.99 ? t('{0} ready', t(WEAPON[w.kind])) : `${t(WEAPON[w.kind])} ${Math.ceil(lead.cooldown[0])}s`;
    }
  }

  private updateCommands(game: Game): void {
    const state = game.world.teams[PLAYER];
    const ships = game.selected().some((u) => u.type !== 'base');
    if (ships) {
      this.panel('commands', `ships ${game.formation} ${game.pending}`, () => `<p></p>
        ${FORMATIONS.map(([f, k, name]) => `<button data-f="${f}" data-tip="${t(name)}" aria-label="${t(name)}" class="${game.formation === f ? 'on' : ''}">${svg(FORMATION_GLYPH[f])}<em>${t(name)}</em><kbd>${k}</kbd></button>`).join('')}
        ${COMMANDS.map(([c, k, name]) => `<button data-c="${c}" data-tip="${t(name)}" aria-label="${t(name)}" class="${game.pending === c ? 'on' : ''}">${svg(COMMAND_GLYPH[c])}<em>${t(name.split(/[ -]/)[0])}</em><kbd>${k}</kbd></button>`).join('')}`);
    } else if (!game.world.base(PLAYER)) this.panel('commands', 'none', () => '<p></p>');
    else {
      this.panel('commands', `build ${state.queue.map((q) => q.type)}`, () => `<p></p><div class="queue">${state.queue.slice(0, 7).map((q, i) => `<button data-q="${i}" data-tip="${t('Cancel and refund')}" aria-label="${t('Cancel and refund')}"><i></i>${svg(UNIT_GLYPH[q.type])}</button>`).join('')}</div>
        ${BUILDABLE.map((k, i) => `<button class="build" data-t="${k}" data-tip="${t(SPECS[k].name)}. ${t(SPECS[k].role)}" aria-label="${t(SPECS[k].name)}">${svg(UNIT_GLYPH[k])}<em>${t(k)}</em><small>${SPECS[k].cost}</small><kbd>${BUILD_KEYS[i]}</kbd></button>`).join('')}`);
      const room = RULES.fleetCap - game.world.fleetUsed(PLAYER);
      for (const b of $('commands').querySelectorAll<HTMLElement>('.build')) { const spec = SPECS[b.dataset.t as UnitType]; b.classList.toggle('no', state.credits < spec.cost || room < spec.fleet); }
      const bar = $('commands').querySelector<HTMLElement>('.queue i'), q = state.queue[0];
      if (bar && q) bar.style.height = `${(1 - q.left / q.total) * 100}%`;
    }
    $('commands').classList.toggle('pending', !!game.pending);
    $('commands').classList.toggle('empty', !ships && !game.world.base(PLAYER));
    const idle = t(game.pending ? (touch ? 'Tap the sea to confirm' : 'Click the sea to confirm') : ships ? (touch ? 'Tap the sea to move, an enemy to attack' : 'Right-click to move or attack') : 'Shipyard');
    $('commands').querySelector('p')!.textContent = this.tip || idle;
  }

  cinema(text: string | null): void {
    $('cinema').hidden = text === null; $('hud').hidden = text !== null;
    if (text !== null) $('cinema').querySelector('p')!.textContent = text;
  }

  hideMenu(): void { $('menu').hidden = true; $('hud').hidden = false; $('hud').classList.remove('open'); }

  private menu(html: string, bind: Record<string, () => void>): void {
    const m = $('menu');
    m.innerHTML = html; m.hidden = false; $('hud').hidden = true;
    for (const id in bind) (m.querySelector<HTMLElement>(`[data-m=${id}]`) ?? document.createElement('a')).onclick = bind[id];
    m.scrollTop = 0;
  }

  title(): void {
    const n = progress.next(), fresh = !n && !progress.stars(MISSIONS[0].id);
    this.menu(`<h1>FLOTILLA</h1><p>${t('Command a fleet. Hold the strait.')}</p>
      <div class="row"><button class="main wide" data-m="go">${progress.complete ? t('Campaign') : `${t(fresh ? 'Start campaign' : 'Continue')}<small>${n + 1}. ${t(MISSIONS[n].name)}</small>`}</button>
      ${fresh ? '' : `<button data-m="campaign">${t('Campaign')}</button><button data-m="upgrades">${t('Upgrades')}${progress.free ? ` <small>${stars(1)}${progress.free}</small>` : ''}</button>`}
      <button data-m="skirmish">${t('Skirmish')}</button><button data-m="help">${t('Ships and controls')}</button><button data-m="lang">${getLang() === 'es' ? 'English' : 'Español'}</button></div>`,
    {
      go: () => (progress.complete ? this.campaign() : this.briefing(n)), campaign: () => this.campaign(), upgrades: () => this.upgrades(() => this.title()),
      skirmish: () => this.skirmish(), help: () => this.help(() => this.title()),
      lang: () => { progress.lang = getLang() === 'es' ? 'en' : 'es'; setLang(progress.lang); this.labels(); this.title(); },
    });
  }

  campaign(): void {
    this.menu(`<h2>${t('Campaign')}</h2><div class="missions">${MISSIONS.map((m, i) => `<button data-m="m${i}" ${progress.unlocked(i) ? '' : 'disabled'}>
      <b>${i + 1}</b><span>${t(m.name)}<small>${progress.unlocked(i) ? stars(3, progress.stars(m.id)) : t('Locked')}</small></span></button>`).join('')}</div>
      <div class="row"><button class="main" data-m="back">${t('Back')}</button><button data-m="upgrades">${t('Upgrades')}</button></div>`,
    { ...Object.fromEntries(MISSIONS.map((_, i) => [`m${i}`, () => this.briefing(i)])), back: () => this.title(), upgrades: () => this.upgrades(() => this.campaign()) });
  }

  briefing(i: number): void {
    const m = MISSIONS[i], got = progress.stars(m.id);
    const aims = [t('Win'), ...(m.goal.kind === 'survive' ? [] : [t('Finish within {0}', clock(m.par))]), m.losses ? t('Lose {0} ships or fewer', m.losses) : t('Lose no ships')];
    this.menu(`<h2><small>${t('Mission {0}', i + 1)} ${got ? stars(3, got) : ''}</small>${t(m.name)}</h2><p>${t(m.brief)}</p>
      <ul>${aims.map((a) => `<li>${stars(1)}${a}</li>`).join('')}</ul>
      <div class="row"><button class="main" data-m="go">${t('Begin')}</button><button data-m="back">${t('Back')}</button></div>`,
    { go: () => this.act.mission(i), back: () => this.campaign() });
  }

  upgrades(back: () => void): void {
    this.menu(`<h2>${t('Upgrades')}<small>${stars(1)}${t('{0} stars to spend', progress.free)}</small></h2><p>${t('Upgrades apply to your ships in every battle.')}</p>
      <div class="missions">${(Object.keys(TRACKS) as Track[]).map((k) => {
        const level = progress.level(k), full = level >= MAX_LEVEL, cost = upgradeCost(level);
        return `<button data-m="${k}" ${full || cost > progress.free ? 'disabled' : ''}><span>${t(TRACKS[k].name)}<small>${t(TRACKS[k].effect)}</small></span>
          <i>${Array.from({ length: MAX_LEVEL }, (_, n) => `<u class="${n < level ? 'on' : ''}"></u>`).join('')}</i><em>${full ? t('Max') : `${stars(1)}${cost}`}</em></button>`;
      }).join('')}</div>
      <div class="row"><button class="main" data-m="back">${t('Back')}</button><button data-m="reset">${t('Reset')}</button></div>`,
    {
      ...Object.fromEntries((Object.keys(TRACKS) as Track[]).map((k) => [k, () => { progress.buy(k); this.upgrades(back); }])),
      back, reset: () => { progress.refund(); this.upgrades(back); },
    });
  }

  skirmish(): void {
    this.menu(`<h2>${t('Skirmish')}</h2><p>${t('Hold Sector Delta for {0} minutes in total, or sink the enemy motherbase.', RULES.sectorHoldToWin / 60)}</p>
      <div class="row">${Object.entries(RULES.difficulty).map(([k, d]) => `<button data-m="${k}" class="${k === 'officer' ? 'main' : ''}">${t(d.label)}</button>`).join('')}<button data-m="back">${t('Back')}</button></div>`,
    { ...Object.fromEntries(Object.keys(RULES.difficulty).map((k) => [k, () => this.act.start(k as DifficultyName)])), back: () => this.title() });
  }

  help(back: () => void): void {
    const rows = touch ? [['Tap a ship', 'Select it. Double tap selects its class'], ['Hold the sea, then drag', 'Select with a box'], ['Tap the sea or an enemy', 'Move or attack'], ['Drag, pinch', 'Move and zoom the camera'], ['Tap the sea twice', 'Advance and fight anything on the way'], ['Hold a ship, then drag', 'Draw its course, or drop it on an enemy to attack'], ['Tap the ship strip', 'Pick one ship. Again to go to it, hold to add it']]
      : [['Click or drag a box', 'Select ships'], ['Right-click', 'Move, or attack an enemy. Shift queues orders'], ['A, then click', 'Advance and fight anything on the way'], ['Z X N, then click', 'Missile strike, radar sweep, emergency repair'], ['Q W E R', 'Formation, or build with the base selected'],
        ['Shift+1 to 9, then 1 to 9', 'Assign and recall squads'], ['Arrows, middle drag, wheel', 'Move and zoom the camera'], ['Space', 'Pause. You can still give orders'], ['C / L', 'Cinematic view / day and dusk']];
    this.menu(`<div class="ships">${BUILDABLE.map((k) => `<div>${svg(UNIT_GLYPH[k])}<p style="font-size:15px">${t(SPECS[k].name)}. <span>${t(SPECS[k].role)}</span></p></div>`).join('')}</div>
      <table>${rows.map(([a, b]) => `<tr><td>${t(a)}</td><td>${t(b)}</td></tr>`).join('')}</table>
      <p style="font-size:15px">${t('Turquoise shoals slow heavy ships. Islands block sight, guns and railguns. Fog banks halve the distance at which ships are detected. Ships that sink enemies rank up and hit harder.')}</p>
      <div class="row"><button class="main" data-m="back">${t('Back')}</button></div>`, { back });
  }

  pauseMenu(): void {
    this.menu(`<h2>${t('Paused')}</h2><div class="row"><button class="main" data-m="resume">${t('Resume')}</button><button data-m="again">${t('Restart')}</button><button data-m="help">${t('Ships and controls')}</button><button data-m="quit">${t('Abandon battle')}</button></div>`,
      { resume: () => this.act.resume(), again: () => this.act.again(), help: () => this.help(() => this.pauseMenu()), quit: () => this.act.quit() });
  }

  result(game: Game, earned: number): void {
    const [me, foe] = game.world.teams, won = game.world.winner === PLAYER, { mission } = game;
    const i = mission ? MISSIONS.indexOf(mission) : -1, last = i === MISSIONS.length - 1;
    const next = won && mission && !last;
    this.menu(`<h2>${t(!won ? 'Mission failed' : last ? 'Campaign complete' : 'Mission complete')}</h2>${won && mission ? `<div class="earned">${stars(3, earned)}</div>` : ''}
      <table>${[['Battle time', clock(game.world.time)], ['Enemy ships sunk', foe.lost], ['Ships lost', me.lost], ['Ships built', me.built]].map(([a, b]) => `<tr><td>${t(String(a))}</td><td>${b}</td></tr>`).join('')}</table>
      <div class="row">${next ? `<button class="main" data-m="next">${t('Next mission')}</button>` : ''}<button class="${next ? '' : 'main'}" data-m="again">${t(won ? 'Fight again' : 'Restart')}</button>
      ${mission ? `<button data-m="upgrades">${t('Upgrades')}${progress.free ? ` <small>${stars(1)}${progress.free}</small>` : ''}</button>` : ''}<button data-m="menu">${t('Menu')}</button></div>`,
    { next: () => this.briefing(i + 1), again: () => this.act.again(), upgrades: () => this.upgrades(() => this.result(game, earned)), menu: () => this.act.quit() });
  }
}
