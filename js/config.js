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

// arrow = fracción de daño que recibe de flechas. range = 0 -> cuerpo a cuerpo.
const UNITS = {
  archer:  { side: 0, name: 'Arqueros',  n: 6, hp: 44,  dmg: 13, cd: 1.7, range: 250, speed: 64, r: 9,  arrow: 1 },
  spear:   { side: 0, name: 'Lanceros',  n: 6, hp: 112, dmg: 15, cd: .9,  range: 0,   speed: 60, r: 9,  arrow: .7 },
  raider:  { side: 1, name: 'Saqueadores', n: 7, hp: 46, dmg: 9, cd: .9,  range: 0,   speed: 62, r: 9,  arrow: 1,   gold: 3 },
  guard:   { side: 1, name: 'Escudos',   n: 6, hp: 105, dmg: 12, cd: 1,   range: 0,   speed: 42, r: 10, arrow: .3,  gold: 5 },
  bow:     { side: 1, name: 'Ballestas', n: 5, hp: 38,  dmg: 9,  cd: 2.1, range: 205, speed: 50, r: 9,  arrow: 1,   gold: 4 },
  wagon:   { side: 1, name: 'Carro',     n: 1, hp: 620, dmg: 20, cd: 1.4, range: 0,   speed: 27, r: 26, arrow: .1,  gold: 35, area: 46, camp: 5 },
  warlord: { side: 1, name: 'Caudillo',  n: 1, hp: 1500, dmg: 34, cd: 1.3, range: 0,  speed: 32, r: 18, arrow: .4,  gold: 100, area: 48, camp: 8 },
};

// Una letra por escuadra. Mayúscula = sube al cerro a por los arqueros.
const WAVE_KEY = { r: 'raider', g: 'guard', b: 'bow', w: 'wagon', j: 'warlord' };
const WAVES = ['rrr', 'rrrgg', 'rgwgR', 'rgbgbrR', 'wgrgwrRR', 'gbgwbgwrbR', 'gwgjgbwbrR'];

const START = { gold: 80, squads: [['archer',405,140],['archer',290,150],['archer',175,225],['spear',560,390],['spear',500,480],['spear',400,560]] };
const COST = { spear: 70, archer: 90, heal: 50 };
const MAX_SQUADS = 10;
const BREAK = 25;                       // segundos entre oleadas
const HILL = { range: 1.35, dmg: 1.35 }; // ventaja de altura
const POWERS = {
  rain:   { cd: 24, r: 90, arrows: 30, dmg: 20, time: 1.6 },
  wall:   { cd: 28, time: 8, taken: .35 },
  charge: { cd: 26, time: 3, speed: 2.1, dmg: 26, push: 300 },
};
