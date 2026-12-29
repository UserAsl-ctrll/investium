import config from '../../config/upgrades.json';
import type { Track, UnitSpec, UnitType, Upgrades } from './types';

export const TRACKS = config.tracks as Record<Track, { name: string; effect: string; step: number }>;
export const MAX_LEVEL = config.levels;
/** Stars needed to go from `level` to the next one. */
export const upgradeCost = (level: number): number => level + 1;

/** Ship data with the player's permanent upgrades applied. */
export function upgraded(specs: Record<UnitType, UnitSpec>, up: Upgrades): Record<UnitType, UnitSpec> {
  const k = (t: Track) => 1 + (up[t] ?? 0) * TRACKS[t].step;
  return Object.fromEntries(Object.entries(specs).map(([type, s]) => [type, {
    ...s, hp: Math.round(s.hp * k('hull')), speed: s.speed * k('engines'), turn: s.turn * k('engines'),
    weapons: s.weapons.map((w) => ({ ...w, damage: w.damage * k(w.kind === 'gun' || w.kind === 'rail' ? 'guns' : 'ordnance') })),
  }])) as Record<UnitType, UnitSpec>;
}
