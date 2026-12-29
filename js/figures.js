'use strict';
// Carga y dibujo de los sprites. Cada lámina trae 21 fotos: [parado, 6 de marcha, 3 de ataque] de frente, lo mismo de espaldas, y caído.
const M = 38;   // píxeles del mundo por metro
const Fig = (() => {
  const sheets = new Map(), pics = new Map();
  const image = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  // Copia a mitad de tamaño para que de lejos no salgan dientes de sierra.
  const half = i => { const c = document.createElement('canvas'); c.width = Math.ceil(i.width / 2); c.height = Math.ceil(i.height / 2); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, i.width / 2, i.height / 2); return c; };
  const load = key => { if (!sheets.has(key)) { const s = { f: SPRITES[key].f }; s.ready = image(`sprites/${key}.webp`).then(i => { if (i) { s.big = i; s.small = half(i); } }); sheets.set(key, s); } return sheets.get(key); };
  return {
    WALK: 1, HIT: 7, BACK: 10, DEAD: 20,
    // Carga un ejército entero y suelta los que no se usan (memoria del móvil).
    army(...names) { for (const k of sheets.keys()) if (!names.some(n => k.startsWith(n + '-'))) sheets.delete(k); return Promise.all(Object.keys(SPRITES).filter(k => names.some(n => k.startsWith(n + '-'))).map(k => load(k).ready)); },
    // Pies en (0, 0); k = tamaño respecto al del campo de batalla; px = píxeles reales por unidad, para elegir la copia.
    draw(g, army, role, i, k = 1, px = 1) {
      const s = load(army + '-' + role); if (!s.big) return;
      const [x, y, w, h, ox, oy] = s.f[i], q = M / SPRITE_PX * k, far = q * px < .62, d = far ? .5 : 1;
      g.drawImage(far ? s.small : s.big, x * d, y * d, w * d, h * d, -ox * q, -oy * q, w * q, h * q);
    },
    portrait(army, role) { const key = army + '-' + role; if (!pics.has(key)) { const p = { r: SPRITES[key].r, img: null }; p.ready = image(`sprites/${key}-retrato.webp`).then(i => { p.img = i; }); pics.set(key, p); } return pics.get(key); },
  };
})();
