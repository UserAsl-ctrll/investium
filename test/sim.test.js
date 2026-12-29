// node test/sim.test.js — juega partidas completas con un jugador automático sencillo.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = ['config', 'sim'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8')).join('\n');
const { Game, Nav, FIELD, MAP, WAVES } = vm.runInNewContext(src + '\n;({Game,Nav,FIELD,MAP,WAVES})', { Math, console });

function play(active) {
  const g = new Game(), log = [];
  g.startWave();
  for (let i = 0; i < 30 * 60 * 20 && !['won', 'lost'].includes(g.phase); i++) {
    const w = g.wave; g.update(1 / 30);
    assert(g.units.every(u => Number.isFinite(u.x + u.y + u.hp)), 'estado no finito');
    if (g.wave !== w) log.push(`${g.wave}:${g.mine.length}e/${Math.round(g.camp)}c/${g.gold}o/${Math.round(g.t)}s`);
    if (!active || i % 30) continue;
    if (g.canBuy('heal') && g.phase === 'break' && g.mine.some(s => s.units.length < 4)) g.buy('heal');
    for (const k of ['spear', 'archer']) if (g.mine.filter(s => s.type === k).length < 5 && g.canBuy(k)) {
      const n = g.mine.filter(s => s.type === k).length, s = g.buy(k);
      k === 'spear' ? g.order([s], 470 + n * 20, 420 + n * 40) : g.order([s], 180 + n * 60, 190);
    }
    const near = g.units.filter(u => u.side && !u.s.wait && u.x < 760);
    if (near.length > 5 || near.some(u => u.d.n === 1)) { if (g.power('rain', near[0].x, near[0].y) || g.power('charge')) continue; g.power('wall'); }
  }
  return { phase: g.phase, wave: g.wave, log };
}
assert(Nav.clear({ x: 660, y: 355 }, { x: 820, y: 250 }), 'el puente se cruza');
assert(!Nav.clear({ x: 400, y: 200 }, { x: 420, y: 400 }), 'el acantilado bloquea');
assert(Nav.next(FIELD.camp, { x: 1100, y: 200 }).x < 1100, 'hay ruta al campamento');
const N = +process.argv[2] || 6, on = Array.from({ length: N }, () => play(true)), off = Array.from({ length: N }, () => play(false));
console.log('activo:', on.map(r => r.phase + r.wave).join(' '), '\n', on[0].log.join('  '));
console.log('pasivo:', off.map(r => r.phase + r.wave).join(' '));
assert([...on, ...off].every(r => r.phase !== 'fight' ), 'ninguna partida se atasca');
assert(on.some(r => r.phase === 'won'), 'se puede ganar');
assert(off.every(r => r.phase === 'lost'), 'sin jugar se pierde');
console.log('OK');
