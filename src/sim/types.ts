export type Team = 0 | 1;
export type UnitType = 'patrol' | 'railgun' | 'destroyer' | 'carrier' | 'tender' | 'base';
export type WeaponKind = 'gun' | 'rail' | 'missile' | 'drone';
export type FormationName = 'wedge' | 'box' | 'diamond' | 'echelon';
export type DifficultyName = 'recruit' | 'officer' | 'admiral';

export interface WeaponSpec {
  kind: WeaponKind; range: number; damage: number; salvo: number;
  reload: number; arc: number; speed: number;
}
export interface UnitSpec {
  name: string; role: string; cost: number; buildTime: number; fleet: number;
  hp: number; speed: number; accel: number; turn: number; length: number; beam: number;
  sensor: number; deepDraft: boolean; firstNumber: number; weapons: WeaponSpec[];
  pd?: { range: number; reload: number; chance: number };
  repair?: { range: number; rate: number };
}

export type Order =
  | { kind: 'idle' }
  | { kind: 'hold' }
  | { kind: 'move'; x: number; z: number; pace?: number }
  | { kind: 'attackMove'; x: number; z: number; pace?: number }
  | { kind: 'patrol'; x: number; z: number; bx: number; bz: number; pace?: number }
  | { kind: 'attack'; target: number };

export interface Unit {
  id: number; team: Team; type: UnitType; spec: UnitSpec; number: number;
  x: number; z: number; h: number; speed: number;
  /** Previous tick transform, for render interpolation. */
  px: number; pz: number; ph: number;
  hp: number; order: Order; queue: Order[];
  /** Seconds left before each weapon can fire. */
  cooldown: number[]; pdCooldown: number;
  target: number; aim: number;
  /** Seen by the opposing team this tick. */
  seen: boolean; revealed: number;
  /** Drones on deck, and timers of the ones being replaced. */
  drones: number; droneTimers: number[];
}

export interface Projectile {
  id: number; team: Team; kind: 'shell' | 'missile' | 'drone';
  x: number; z: number; px: number; pz: number; h: number;
  sx: number; sz: number; tx: number; tz: number;
  target: number; owner: number; damage: number; speed: number;
  age: number; flight: number; hp: number; returning: boolean; delay: number;
}

export interface CapturePoint {
  name: string; x: number; z: number; r: number;
  owner: Team | -1; /** -1 (team 1) .. +1 (team 0) */ control: number; contested: boolean;
}

export interface BuildItem { type: UnitType; left: number; total: number }
export interface TeamState {
  credits: number; income: number; incomeFactor: number; queue: BuildItem[];
  sectorTime: number; rallyX: number; rallyZ: number; nextNumber: Record<UnitType, number>;
  built: number; lost: number;
}

export type SimEvent =
  | { kind: 'fire'; weapon: WeaponKind; unit: number; x: number; z: number; aim: number; tx: number; tz: number }
  | { kind: 'impact'; x: number; z: number; power: number; hit: boolean }
  | { kind: 'intercept'; x: number; z: number; fx: number; fz: number; alt: number }
  | { kind: 'death'; unit: Unit }
  | { kind: 'built'; unit: number; team: Team }
  | { kind: 'captured'; name: string; team: Team }
  | { kind: 'underAttack'; unit: number }
  | { kind: 'over'; winner: Team };
