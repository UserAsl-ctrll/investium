import type { Track, Upgrades } from './sim/types';
import { MAX_LEVEL, TRACKS, upgradeCost } from './sim/upgrades';
import { MISSIONS } from './campaign';
import type { Lang } from './i18n';

const KEY = 'flotilla.v1';
interface Saved { stars: Record<string, number>; upgrades: Upgrades; lang?: Lang; muted?: boolean }

/** The player's saved progress. Lives on the device; a blocked or damaged store just means starting over. */
class Progress {
  private data: Saved = { stars: {}, upgrades: {} };
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
      this.data = { ...this.data, ...saved, stars: { ...saved.stars }, upgrades: { ...saved.upgrades } };
    } catch { /* keep the defaults */ }
  }
  private save(): void { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* play on without saving */ } }

  get lang(): Lang | undefined { return this.data.lang; }
  set lang(v: Lang | undefined) { this.data.lang = v; this.save(); }
  get muted(): boolean { return !!this.data.muted; }
  set muted(v: boolean) { this.data.muted = v; this.save(); }

  get upgrades(): Upgrades { return { ...this.data.upgrades }; }
  stars(id: string): number { return this.data.stars[id] ?? 0; }
  record(id: string, stars: number): void { this.data.stars[id] = Math.max(stars, this.stars(id)); this.save(); }

  unlocked(i: number): boolean { return i === 0 || this.stars(MISSIONS[i - 1].id) > 0; }
  /** First mission still to be won, or the last one. */
  next(): number { const i = MISSIONS.findIndex((m) => !this.stars(m.id)); return i < 0 ? MISSIONS.length - 1 : i; }
  get complete(): boolean { return MISSIONS.every((m) => this.stars(m.id)); }

  level(t: Track): number { return this.data.upgrades[t] ?? 0; }
  /** Stars earned minus stars already put into upgrades. */
  get free(): number {
    const earned = MISSIONS.reduce((s, m) => s + this.stars(m.id), 0);
    const spent = (Object.keys(TRACKS) as Track[]).reduce((s, t) => { for (let i = 0; i < this.level(t); i++) s += upgradeCost(i); return s; }, 0);
    return earned - spent;
  }
  buy(t: Track): boolean {
    const level = this.level(t);
    if (level >= MAX_LEVEL || upgradeCost(level) > this.free) return false;
    this.data.upgrades[t] = level + 1;
    this.save();
    return true;
  }
  refund(): void { this.data.upgrades = {}; this.save(); }
}
export const progress = new Progress();
