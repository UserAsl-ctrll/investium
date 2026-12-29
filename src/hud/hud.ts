import './hud.css';
import type { DifficultyName, FormationName, UnitType } from '../sim/types';
import { BUILDABLE, RULES, SPECS } from '../sim/world';
import { PLAYER, type Game, type Pending } from '../game';
import { COMMAND_GLYPH, FORMATION_GLYPH, svg, UNIT_GLYPH } from './glyphs';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface HudActions {
  start(d: DifficultyName): void; resume(): void; quit(): void; focusPoint(): void; squad(i: number): void;
  command(c: Exclude<Pending, null> | 'stop' | 'hold' | 'clear'): void; assign(i: number): void; formation(f: FormationName): void;
  build(t: UnitType): void; cancel(i: number): void; pick(ids: number[]): void;
  fleet(): void; base(): void; pause(): void; cinema(): void; sky(): void; mute(): void; quality(): void;
  drawing(type: UnitType): HTMLCanvasElement;
}
export const BUILD_KEYS = ['Q', 'W', 'E', 'R', 'T'];
const FORMATIONS: [FormationName, string, string][] = [['wedge', 'Q', 'Wedge'], ['box', 'W', 'Box'], ['diamond', 'E', 'Diamond'], ['echelon', 'R', 'Echelon']];
const COMMANDS = [['move', 'V', 'Move'], ['attack', 'A', 'Attack-move'], ['stop', 'S', 'Stop'], ['hold', 'H', 'Hold position'], ['patrol', 'P', 'Patrol'], ['clear', 'Esc', 'Clear selection']] as const;
const touch = matchMedia('(pointer: coarse)').matches;

/** DOM panels. Structure is rebuilt only when its signature changes; numbers are patched in place. */
export class Hud {
  private signature: Record<string, string> = {};
  private toastTimer = 0;
  private tip = '';

  constructor(private act: HudActions) {
    $('secondary').onclick = () => act.focusPoint();
    $('leave').onclick = () => act.cinema();
    $('system').innerHTML = [['fleet', 'Fleet', 'Select all warships (F)'], ['base', 'Base', 'Select motherbase (B)'], ['pause', 'Pause', 'Pause (space)'],
      ['cinema', 'Cinema', 'Cinematic view (C)'], ['sky', 'Dusk', 'Day or dusk (L)'], ['mute', 'Sound', 'Sound (M)'], ['quality', 'Auto', 'Graphics quality (G)'], ['more', 'More', 'More options']]
      .map(([id, text, title]) => `<button data-a="${id}" title="${title}">${text}</button>`).join('');
    $('system').onclick = (e) => {
      const a = (e.target as HTMLElement).dataset.a;
      if (a === 'more') $('system').classList.toggle('open');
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
    $('commands').onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const { c, f, t, q } = b.dataset;
      if (c) act.command(c as 'move'); else if (f) act.formation(f as FormationName); else if (t) act.build(t as UnitType); else if (q) act.cancel(Number(q));
      b.blur();
    };
    $('commands').onpointerover = (e) => { this.tip = (e.target as HTMLElement).closest('button')?.dataset.tip ?? ''; };
    $('commands').onpointerleave = () => { this.tip = ''; };
    $('card').onclick = (e) => {
      const ids = (e.target as HTMLElement).closest('button')?.dataset.ids;
      if (ids) act.pick(ids.split(',').map(Number));
    };
  }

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
    const { world } = game, me = world.teams[PLAYER], foe = world.teams[1];
    const used = world.fleetUsed(PLAYER);
    this.panel('resources', [Math.floor(me.credits), me.income.toFixed(0), used, Math.floor(world.time)].join(), () =>
      `<span>Credits ${Math.floor(me.credits)} ${svg('M12 4 21 20H3Z')}<small>+${me.income.toFixed(0)}/s</small></span>
       <span class="${used > RULES.fleetCap - 5 ? 'low' : ''}">Fleet ${used}/${RULES.fleetCap} ${svg(UNIT_GLYPH.destroyer)}</span><span class="time">${clock(world.time)}</span>`);
    const next = game.nextPoint();
    $('secondary').textContent = next ? `Secondary: capture ${next.name} resource rig` : 'All resource rigs held';
    for (const [name, state, who] of [['own', me, 'Your hold'], ['foe', foe, 'Enemy hold']] as const) {
      const el = document.querySelector<HTMLElement>(`.hold.${name}`)!, k = state.sectorTime / RULES.sectorHoldToWin;
      (el.firstElementChild as HTMLElement).style.width = `${Math.min(100, k * 100)}%`;
      el.lastElementChild!.innerHTML = `<span>${who}</span><span>${Math.floor(k * 100)}%</span>`;
    }
    [...$('squads').children].forEach((b, i) => {
      const ids = game.squads[i].filter((id) => world.units.has(id));
      b.className = `${ids.length ? 'has' : ''} ${ids.length && ids.length === game.selection.size && ids.every((id) => game.selection.has(id)) ? 'on' : ''}`;
    });
    this.updateCard(game);
    this.updateCommands(game);
  }

  private updateCard(game: Game): void {
    const units = game.selected();
    $('card').hidden = !units.length;
    if (!units.length) return;
    const lead = [...units].sort((a, b) => b.spec.fleet - a.spec.fleet || a.id - b.id)[0];
    const byType = new Map<UnitType, typeof units>();
    for (const u of units) byType.set(u.type, [...(byType.get(u.type) ?? []), u]);
    const s = lead.spec, w = s.weapons[0];
    const damage = w ? w.damage * w.salvo : 0;
    if (this.panel('card', units.map((u) => u.id).join(), () => `
      ${byType.size > 1 || units.length > 1 ? `<div class="group">${[...byType].map(([t, list]) => `<button data-ids="${list.map((u) => u.id)}" title="${SPECS[t].name}">${svg(UNIT_GLYPH[t])}${list.length}</button>`).join('')}</div>` : ''}
      <div class="stats">${svg(UNIT_GLYPH[lead.type])}<dl><dt>Speed</dt><dd>${s.speed}</dd><dt>Armour</dt><dd>${s.hp}</dd><dt>Salvo</dt><dd>${damage || '-'}</dd><dt>Range</dt><dd>${w?.range ?? s.repair?.range ?? '-'}</dd></dl></div>
      <div class="plan"><b>${s.name}${lead.type === 'base' ? '' : ` ${String(lead.number).padStart(2, '0')}`}</b></div>
      <div class="hull"><i></i><b></b></div>`)) $('card').querySelector('.plan')!.append(this.act.drawing(lead.type));
    const hp = units.reduce((n, u) => n + u.hp, 0), max = units.reduce((n, u) => n + u.spec.hp, 0);
    const hull = $('card').querySelector('.hull')!;
    (hull.firstElementChild as HTMLElement).style.width = `${(hp / max) * 100}%`;
    hull.lastElementChild!.textContent = `Hull ${Math.ceil(hp)}/${max}`;
  }

  private updateCommands(game: Game): void {
    const state = game.world.teams[PLAYER];
    const ships = game.selected().some((u) => u.type !== 'base');
    if (ships) {
      this.panel('commands', `ships ${game.formation} ${game.pending}`, () => `<p></p>
        ${FORMATIONS.map(([f, k, t]) => `<button data-f="${f}" data-tip="${t} formation" aria-label="${t} formation" class="${game.formation === f ? 'on' : ''}">${svg(FORMATION_GLYPH[f])}<kbd>${k}</kbd></button>`).join('')}
        ${COMMANDS.map(([c, k, t]) => `<button data-c="${c}" data-tip="${t}" aria-label="${t}" class="${game.pending === c ? 'on' : ''}">${svg(COMMAND_GLYPH[c])}<em>${t.split(/[ -]/)[0]}</em><kbd>${k}</kbd></button>`).join('')}`);
    } else {
      this.panel('commands', `build ${state.queue.map((q) => q.type)}`, () => `<p></p><div class="queue">${state.queue.slice(0, 7).map((q, i) => `<button data-q="${i}" data-tip="Cancel and refund" aria-label="Cancel ${SPECS[q.type].name}"><i></i>${svg(UNIT_GLYPH[q.type])}</button>`).join('')}</div>
        ${BUILDABLE.map((t, i) => `<button class="build" data-t="${t}" data-tip="${SPECS[t].name}. ${SPECS[t].role}" aria-label="Build ${SPECS[t].name}">${svg(UNIT_GLYPH[t])}<em>${t}</em><small>${SPECS[t].cost}</small><kbd>${BUILD_KEYS[i]}</kbd></button>`).join('')}`);
      for (const b of $('commands').querySelectorAll<HTMLElement>('.build')) b.classList.toggle('no', state.credits < SPECS[b.dataset.t as UnitType].cost);
      const bar = $('commands').querySelector<HTMLElement>('.queue i'), q = state.queue[0];
      if (bar && q) bar.style.height = `${(1 - q.left / q.total) * 100}%`;
    }
    $('commands').classList.toggle('pending', !!game.pending);
    const idle = game.pending ? `${touch ? 'Tap' : 'Click'} the sea to confirm` : ships ? (touch ? 'Tap the sea to move, an enemy to attack' : 'Right-click to move or attack') : 'Shipyard';
    $('commands').querySelector('p')!.textContent = this.tip || idle;
  }

  cinema(text: string | null): void {
    $('cinema').hidden = text === null; $('hud').hidden = text !== null;
    if (text !== null) $('cinema').querySelector('p')!.textContent = text;
  }

  hideMenu(): void { $('menu').hidden = true; $('hud').hidden = false; }

  private menu(html: string, bind: Record<string, () => void>): void {
    const m = $('menu');
    m.innerHTML = html; m.hidden = false; $('hud').hidden = true;
    for (const id in bind) m.querySelector<HTMLElement>(`[data-m=${id}]`)!.onclick = bind[id];
  }

  title(): void {
    this.menu(`<h1>FLOTILLA</h1>
      <p>Take Sector Delta and hold it for ${RULES.sectorHoldToWin / 60} minutes in total, or sink the enemy motherbase. Resource rigs pay for new ships.</p>
      <div class="row">${Object.entries(RULES.difficulty).map(([k, d]) => `<button data-m="${k}" class="${k === 'officer' ? 'main' : ''}">${d.label}</button>`).join('')}<button data-m="help">Ships and controls</button></div>`,
    { ...Object.fromEntries(Object.keys(RULES.difficulty).map((k) => [k, () => this.act.start(k as DifficultyName)])), help: () => this.help(() => this.title()) });
  }

  help(back: () => void): void {
    this.menu(`<div class="ships">${BUILDABLE.map((t) => `<div>${svg(UNIT_GLYPH[t])}<p style="font-size:15px">${SPECS[t].name}. <span>${SPECS[t].role}</span></p></div>`).join('')}</div>
      <table>${(touch ? [['Tap a ship', 'Select it. Double tap selects its class'], ['Hold, then drag', 'Select with a box'], ['Tap the sea or an enemy', 'Move or attack'], ['Drag, pinch', 'Move and zoom the camera'],
        ['Tap 1 to 5', 'Recall a squad. Hold to store the selection'], ['Fleet, Base', 'All warships, or the shipyard']] : [['Click or drag a box', 'Select ships'], ['Right-click', 'Move, or attack an enemy. Shift queues orders'], ['A, then click', 'Advance and fight anything on the way'], ['Q W E R', 'Formation, or build with the base selected'],
        ['Shift+1 to 9, then 1 to 9', 'Assign and recall squads'], ['Arrows, middle drag, wheel', 'Move and zoom the camera'], ['Space', 'Pause. You can still give orders'], ['C / L', 'Cinematic view / day and dusk']]).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
      <p style="font-size:15px">Turquoise shoals slow heavy ships. Fog banks halve the distance at which ships are detected.</p>
      <div class="row"><button class="main" data-m="back">Back</button></div>`, { back });
  }

  pauseMenu(): void {
    this.menu('<h1>PAUSED</h1><div class="row"><button class="main" data-m="resume">Resume</button><button data-m="help">Ships and controls</button><button data-m="quit">Abandon battle</button></div>',
      { resume: () => this.act.resume(), help: () => this.help(() => this.pauseMenu()), quit: () => this.act.quit() });
  }

  result(game: Game): void {
    const [me, foe] = game.world.teams, won = game.world.winner === PLAYER;
    this.menu(`<h1>${won ? 'SECTOR SECURED' : 'FLEET DEFEATED'}</h1>
      <table>${[['Battle time', clock(game.world.time)], ['Enemy ships sunk', foe.lost], ['Ships lost', me.lost], ['Ships built', me.built]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
      <div class="row"><button class="main" data-m="again">Fight again</button><button data-m="menu">Change difficulty</button></div>`,
    { again: () => this.act.start(game.difficulty), menu: () => this.act.quit() });
  }
}
