'use strict';
// Todo lo que se toca para equilibrar o ampliar el juego está en este archivo.

// Mundo lógico: la cámara siempre enseña al menos VIEW; el decorado se pinta hasta WORLD.
const VIEW = { w: 1200, h: 850 };
const WORLD = { x: -320, y: -60, w: 1840, h: 980 };

const MAP = {
  west: [[-320,250],[0,200],[310,60],[555,175],[545,300],[603,305],[717,404],[775,455],[700,515],[575,592],[440,690],[345,780],[310,920],[-320,920]],
  hill: [[-320,345],[-320,235],[0,225],[120,150],[230,85],[310,60],[420,75],[555,175],[525,218],[420,262],[330,304],[250,350],[175,392],[60,375],[-60,372]],
  east: [[590,-60],[600,50],[650,165],[735,215],[905,293],[900,345],[960,440],[1060,515],[1095,600],[1185,680],[1215,920],[1520,920],[1520,-60]],
  bridge: [[603,305],[735,215],[905,293],[717,404]],
  bridgeWalk: [[588,342],[757,206],[893,288],[700,424]],
  hillEdge: [[555,175],[525,218],[420,262],[330,304],[250,350],[175,392]],
  cliff: 62,
  camp: { x: 120, y: 768 },
  hillPost: { x: 330, y: 150 },
};

// Papeles comunes a todos los ejércitos. arrow = fracción de daño que recibe de proyectiles; range 0 = cuerpo a cuerpo;
// splash = radio de explosión; area = golpe que barre; camp = daño al campamento por golpe.
const ROLES = {
  inf:   { n: 5, hp: 125, dmg: 16, cd: .95, range: 0,   speed: 58, r: 11, arrow: .75, camp: .9, cost: 70,  gold: 4 },
  guard: { n: 4, hp: 210, dmg: 25, cd: 1.1, range: 0,   speed: 47, r: 12, arrow: .42, camp: 1.4, cost: 110, gold: 7 },
  shot:  { n: 5, hp: 55,  dmg: 15, cd: 1.7, range: 250, speed: 60, r: 11, arrow: 1,   camp: .6, cost: 90,  gold: 4 },
  siege: { n: 1, hp: 520, dmg: 46, cd: 4,   range: 295, speed: 31, r: 26, arrow: .3,  camp: 5,  cost: 150, gold: 30, splash: 60 },
  hero:  { n: 1, hp: 980, dmg: 38, cd: 1.1, range: 0,   speed: 88, r: 20, arrow: .45, camp: 6,  cost: 170, gold: 60, area: 46, max: 1 },
};
const MELEE = ['inf', 'guard', 'hero'];
// Lo que hace distinto a cada ejército: multiplicadores sobre ROLES, qué dispara y de dónde sale la bala de su máquina (muzzle).
const FACTIONS = {
  japon:     { trait: 'Samuráis demoledores y arcabuces que pegan fuerte', muzzle: [50, 36], shot: 'ball', siege: 'ball', mods: { guard: { dmg: 1.3 }, shot: { dmg: 1.75, cd: 1.6 } } },
  europa:    { trait: 'La mejor armadura: las flechas rebotan', muzzle: [40, 28], shot: 'arrow', siege: 'ball', mods: { guard: { hp: 1.15, arrow: .6 }, inf: { arrow: .8 }, shot: { dmg: 1.45, cd: 1.35 } } },
  sultanato: { trait: 'Los más rápidos en moverse y en disparar', muzzle: [38, 74], shot: 'arrow', siege: 'ball', mods: { inf: { speed: 1.18 }, guard: { speed: 1.18 }, shot: { cd: .87, speed: 1.15 }, siege: { speed: 1.4 }, hero: { speed: 1.12 } } },
  mongoles:  { trait: 'Arcos de largo alcance y fuego que se extiende', muzzle: [-10, 107], shot: 'arrow', siege: 'pot', mods: { shot: { range: 1.15 }, siege: { splash: 1.3 }, inf: { speed: 1.08 }, hero: { speed: 1.1 } } },
  hierro:    { trait: 'Fusiles rápidos y máquinas muy resistentes', muzzle: [47, 57], shot: 'ball', siege: 'ball', mods: { shot: { dmg: .72, cd: .62 }, siege: { hp: 1.35, speed: .9 }, inf: { dmg: 1.15, speed: .92 } } },
};
const LEVELS = { facil: { name: 'Fácil', hp: .42, dmg: .7 }, normal: { name: 'Normal', hp: .55, dmg: .85 }, dificil: { name: 'Difícil', hp: .68, dmg: 1 } };

// Una letra por escuadra enemiga. Mayúscula = sube al cerro a por los tiradores.
const WAVE_KEY = { i: 'inf', g: 'guard', s: 'shot', m: 'siege', h: 'hero' };
const WAVES = ['iii', 'iiisg', 'igmsI', 'iigsmsI', 'mgigsiII', 'sgigmsgmI', 'gmhigsmsgI'];

const START = { gold: 90, squads: [['shot',405,140],['shot',290,150],['shot',175,225],['guard',570,385],['inf',490,475],['inf',385,560]] };
const COST_HEAL = 60;
const MAX_SQUADS = 10;
const BREAK = 25;                       // segundos entre oleadas
const HILL = { range: 1.35, dmg: 1.35 }; // ventaja de altura
const POWERS = {
  rain:   { cd: 24, r: 90, arrows: 30, dmg: 22, time: 1.6 },
  wall:   { cd: 28, time: 8, taken: .35 },
  charge: { cd: 26, time: 3, speed: 2, dmg: 28, push: 300 },
};

const statsOf = (faction, role, k = { hp: 1, dmg: 1 }) => {
  const d = { ...ROLES[role], role, faction }, m = FACTIONS[faction].mods[role] || {};
  for (const x in m) d[x] *= m[x];
  d.hp *= k.hp; d.dmg *= k.dmg; d.bullet = d.range ? FACTIONS[faction][role] : null;
  return d;
};
