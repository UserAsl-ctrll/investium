// node test/sim.test.js — juega partidas completas con un jugador automático sencillo.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = ['config', 'sim'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8')).join('\n');
const { Game, Nav, FIELD, MAP, WAVES, FACTIONS } = vm.runInNewContext(src + '\n;({Game,Nav,FIELD,MAP,WAVES,FACTIONS})', { Math, console });

function play(active, opts) {
  const g = new Game(opts); g.startWave();
  for (let i = 0; i < 30 * 60 * 20 && !['won', 'lost'].includes(g.phase); i++) {
    g.update(1 / 30);
    if (i % 30) continue;
    assert(g.units.every(u => Number.isFinite(u.x + u.y + u.hp)), 'estado no finito');
    if (!active) continue;
    if (g.canBuy('heal') && g.phase === 'break' && g.mine.some(s => s.units.length < s.d.n / 2)) g.buy('heal');
    for (const [k, max] of [['guard', 2], ['inf', 3], ['shot', 4], ['hero', 1], ['siege', 1]]) {
      const n = g.mine.filter(s => s.role === k).length; if (n >= max || !g.canBuy(k)) continue;
      const s = g.buy(k); s.d.range ? g.order([s], 200 + n * 55, 190) : g.order([s], 480 + n * 30, 400 + n * 45);
    }
    const near = g.units.filter(u => u.side && !u.s.wait && u.x < 760);
    if (near.length > 5 || near.some(u => u.d.n === 1)) { if (g.power('rain', near[0].x, near[0].y) || g.power('charge')) continue; g.power('wall'); }
  }
  return g.phase + g.wave;
}
assert(Nav.clear({ x: 660, y: 355 }, { x: 820, y: 250 }), 'el puente se cruza');
assert(!Nav.clear({ x: 400, y: 200 }, { x: 420, y: 400 }), 'el acantilado bloquea');
assert(Nav.next(FIELD.camp, { x: 1100, y: 200 }).x < 1100, 'hay ruta al campamento');

// node test/sim.test.js [ejército] — sin argumento, los juega todos
const names = Object.keys(FACTIONS), mine = process.argv[2] ? [process.argv[2]] : names, all = [];
for (const me of mine) {
  const row = names.filter(f => f !== me).map(foe => play(true, { me, foe, level: process.argv[3] || 'normal' }));
  const off = play(false, { me, foe: names.find(f => f !== me) });
  all.push(...row); console.log(me.padEnd(10), row.join(' '), '| sin jugar:', off);
  assert(off.startsWith('lost'), 'sin jugar se pierde');
}
assert(all.every(r => !r.startsWith('fight')), 'ninguna partida se atasca');
assert(all.some(r => r.startsWith('won')), 'se puede ganar');
console.log('OK');
