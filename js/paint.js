'use strict';
// El escenario, pintado por código. Las tropas son sprites: ver figures.js.

const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mix = (a, b, t) => {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join('');
};
const poly = (c, p, fill) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } };
const line = (c, p, color, w) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = color; c.lineWidth = w; c.stroke(); };

function paintMap(c) {
  const R = rng(77), r = (a, b) => a + R() * (b - a), pick = a => a[R() * a.length | 0];
  const lin = (x0, y0, x1, y1, ...s) => { const g = c.createLinearGradient(x0, y0, x1, y1); s.forEach((k, i) => g.addColorStop(i / (s.length - 1), k)); return g; };
  const inside = (p, fn) => { c.save(); poly(c, p); c.clip(); fn(); c.restore(); };
  // Pinceladas planas y anguladas, como gouache.
  const dabs = (n, box, colors, w, h, alpha, tilt = -.42) => {
    for (let i = 0; i < n; i++) {
      const x = r(box[0], box[2]), y = r(box[1], box[3]), a = r(.4, 1) * w, b = r(.35, 1) * h, t = tilt + r(-.14, .14);
      c.globalAlpha = alpha * r(.4, 1); c.save(); c.translate(x, y); c.rotate(t);
      poly(c, [[-a, r(-b, 0)], [-a * .4, -b], [a * .8, -b * r(.5, 1)], [a, r(-.2, .6) * b], [a * .3, b], [-a * .7, b * r(.4, 1)]], pick(colors)); c.restore();
    }
    c.globalAlpha = 1;
  };
  const ROCK = ['#6d4a3c', '#5b3d36', '#7d5645', '#4c3431', '#8a6350', '#644238'];
  // Pared de roca bajo un borde: columnas facetadas con cornisas.
  const cliff = (edge, h, dark, sway = 0, taper = false) => {
    const face = [...edge, ...edge.map(([x, y], i) => [x + sway, y + (taper && i === edge.length - 1 ? 3 : h)]).reverse()];
    inside(face, () => {
      const xs = edge.map(p => p[0]), ys = edge.map(p => p[1]);
      c.fillStyle = lin(0, Math.min(...ys), 0, Math.max(...ys) + h, mix('#7a5343', '#2b2229', dark), mix('#3f2d30', '#231d27', dark)); c.fillRect(Math.min(...xs) - 50, Math.min(...ys), Math.max(...xs) - Math.min(...xs) + 100, 1200);
      for (let i = 0; i < edge.length - 1; i++) {
        const [x0, y0] = edge[i], [x1, y1] = edge[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / 20));
        for (let k = 0; k < n; k++) {
          const a = k / n, b = (k + 1) / n, ax = x0 + (x1 - x0) * a, ay = y0 + (y1 - y0) * a, bx = x0 + (x1 - x0) * b, by = y0 + (y1 - y0) * b;
          let y = 0; const col = pick(ROCK);
          while (y < h) {
            const s = r(.16, .5) * Math.min(h, 170), t = y / h, j = r(-5, 5);
            const shade = mix(mix(col, pick(ROCK), .5), '#271f2a', dark + t * .55);
            poly(c, [[ax + sway * t, ay + y], [bx + 1 + sway * t, by + y], [bx + 1 + sway * t + j, by + y + s + 1], [ax + sway * t + j, ay + y + s + 1]], shade);
            if (R() < .6) poly(c, [[ax + sway * t, ay + y], [bx + sway * t, by + y], [bx + sway * t - 3, by + y + 5], [ax + sway * t + 2, ay + y + 4]], mix(shade, '#d39a72', .3));
            if (R() < .5) line(c, [[ax + sway * t, ay + y], [ax + sway * t + j, ay + y + s]], 'rgba(30,20,28,.45)', 2);
            y += s;
          }
          if (R() < .2) { let vx = ax, vy = ay + 4; const v = [[vx, vy]]; for (let q = 0; q < 5; q++) { R() < .5 ? vx += r(-9, 9) : 0; vy += h * r(.06, .16); v.push([vx, vy]); } line(c, v, 'rgba(142,150,66,.75)', 2); }
        }
      }
    });
    line(c, edge, '#d0c57c', 5); line(c, edge.map(([x, y]) => [x, y + 4]), 'rgba(60,40,30,.5)', 3);
  };

  // --- Fondo y río
  c.fillStyle = lin(0, -60, 0, 900, '#4d9cc4', '#69c0dc', '#4793ba', '#2f6f96'); c.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  poly(c, [[250,-60],[600,-60],[600,42],[380,44]], lin(0, -60, 0, 44, '#3f8fbb', '#7ccbe4'));
  poly(c, [[380,44],[610,36],[640,170],[540,195]], lin(0, 40, 0, 190, '#cdeff5', '#58b3d6', '#8ed8ec'));
  for (let i = 0; i < 46; i++) { const x = r(395, 625), y = r(46, 130); line(c, [[x, y], [x + r(2, 16), y + r(25, 70)]], pick(['rgba(235,252,255,.55)', 'rgba(35,110,155,.35)', 'rgba(150,222,240,.6)']), r(2, 6)); }
  dabs(60, [520, 185, 760, 330], ['#d9f4f8', '#7fd0e6', '#3a87b0'], 28, 5, .6, .55);
  dabs(90, [700, 380, 1010, 530], ['#8ad6ea', '#d5f2f7', '#3b8ab4', '#5fb9d9'], 34, 7, .6, .5);

  // --- Cascada inferior: terrazas de roca con agua
  const step = (x, y, w, h, top) => {
    poly(c, [[x, y], [x + w * .55, y - w * .2], [x + w, y + w * .08], [x + w * .5, y + w * .3]], top);
    poly(c, [[x, y], [x + w * .5, y + w * .3], [x + w * .5, y + w * .3 + h], [x, y + h]], pick(['#5d4242', '#6d4c45', '#4f3a3f']));
    poly(c, [[x + w * .5, y + w * .3], [x + w, y + w * .08], [x + w, y + w * .08 + h], [x + w * .5, y + w * .3 + h]], pick(['#3b2e37', '#44333a']));
  };
  for (let row = 0; row < 9; row++) for (let i = 0; i < 9; i++) {
    const x = 640 + i * 66 + r(-22, 22) + (row % 2) * 30, y = 520 + row * 46 + r(-16, 16);
    if (R() < .3 - (row < 2 ? .1 : 0)) { poly(c, [[x, y], [x + 62, y + 8], [x + 58, y + 82], [x + 6, y + 76]], lin(0, y, 0, y + 80, '#e3f7fa', '#57b0d3', '#a9e2ef')); continue; }
    step(x, y, r(60, 104), r(50, 95), pick(['#8b6657', '#7b574b', '#916f5c', '#8c9a4c', '#745047', '#5fb4d3']));
  }
  dabs(60, [690, 560, 1100, 880], ['#e8fafc', '#9fdded'], 20, 4, .7, .3);

  // --- Orilla este
  const bankTop = [[590,-60],[600,50],[650,165],[735,215]], bankLow = [[905,293],[900,345],[960,440],[1060,515],[1095,600],[1185,680],[1215,920]];
  cliff([[735,215],[905,293]], 95, .62); cliff(bankTop, 88, .28, -6); cliff(bankLow, 210, .12, -26);
  inside(MAP.east, () => {
    c.fillStyle = lin(700, -60, 1200, 900, '#6f7c3c', '#a5a154', '#79803f', '#4f6437'); c.fillRect(560, -60, 1000, 1000);
    dabs(260, [580, -60, 1520, 920], ['#5f7039', '#8b9149', '#4d6135', '#9a9b50', '#6f7e3e'], 80, 20, .5);
    poly(c, [[735,215],[700,130],[760,72],[930,48],[1200,40],[1520,30],[1520,330],[1230,372],[1010,362],[905,293]], '#c3b468');
    dabs(200, [720, 50, 1520, 360], ['#cfc078', '#b8a85c', '#d8ca86', '#c1b066', '#ab9d56'], 90, 15, .5);
  });
  // --- Hondonada tras el cerro
  poly(c, [[-320,-60],[250,-60],[380,44],[345,150],[-320,430]], lin(0, -60, 0, 260, '#3c4d33', '#6a7440'));
  inside([[-320,-60],[250,-60],[380,44],[345,150],[-320,430]], () => dabs(120, [-320, -60, 380, 260], ['#33452f', '#566538', '#7a8044', '#465734'], 70, 24, .55));
  // --- Campo oeste
  const lip = [[717,404],[775,455],[700,515],[575,592],[440,690],[345,780],[310,920]];
  cliff([[555,175],[545,300],[603,305]], 60, .5); cliff([[603,305],[717,404]], 70, .6);
  cliff(lip, 260, .05, 18);
  inside(MAP.west, () => {
    c.fillStyle = lin(700, 250, -200, 900, '#c9ba6c', '#bfb062', '#8f9148'); c.fillRect(-320, 40, 1200, 900);
    dabs(420, [-320, 250, 790, 920], ['#cfc176', '#b7a95c', '#d9cc88', '#a9a155', '#c4b468'], 105, 15, .5);
    dabs(130, [-320, 700, 400, 920], ['#7d8745', '#697a3f', '#929448', '#5a6d3a'], 80, 22, .6);
    dabs(60, [-320, 330, -90, 920], ['#7d8745', '#697a3f', '#929448'], 90, 26, .6);
    for (let i = 0; i < 26; i++) { const x = r(-100, 640), y = r(400, 700); line(c, [[x, y], [x + r(25, 80), y - r(10, 34)]], 'rgba(130,112,58,.28)', 2); }
  });
  // --- Cerro
  c.save(); c.globalAlpha = .3; poly(c, MAP.hillEdge.map(([x, y]) => [x, y + 60]).concat([[330,400],[560,275]]), '#4b3d35'); c.restore();
  cliff(MAP.hillEdge, MAP.cliff, .02, 0, true);
  inside(MAP.hill, () => {
    c.fillStyle = lin(400, 60, -100, 400, '#d6c97e', '#c8ba6c', '#a7a056'); c.fillRect(-320, 40, 900, 400);
    dabs(230, [-320, 60, 570, 400], ['#ddd08b', '#c5b769', '#d2c47a', '#b6ab5f'], 85, 13, .5);
    dabs(70, [-320, 60, 0, 390], ['#7d8745', '#8f9349', '#687a40'], 80, 24, .5);
  });
  line(c, [[0,225],[120,150],[230,85],[310,60],[420,75],[555,175]], '#8c8b48', 6);
  inside(MAP.west, () => dabs(50, [-260, 345, 190, 420], ['#c5b769', '#b9ad60', '#cdbf74'], 90, 16, .7));

  // --- Puente
  const [A, B, C2, D] = MAP.bridge, at = (u, v) => [A[0] + (B[0] - A[0]) * u + (D[0] - A[0]) * v + (A[0] - B[0] + C2[0] - D[0]) * u * v, A[1] + (B[1] - A[1]) * u + (D[1] - A[1]) * v + (A[1] - B[1] + C2[1] - D[1]) * u * v];
  poly(c, [D, C2, [C2[0], C2[1] + 26], [D[0], D[1] + 26]], '#33302c');
  for (let i = 0; i <= 6; i++) { const [x, y] = at(i / 6, 1); line(c, [[x, y + 12], [x, y + 62]], '#2c2a2a', 7); if (i < 6) { const [p, q] = at((i + 1) / 6, 1); line(c, [[x, y + 58], [p, q + 18]], '#3a3530', 5); } }
  poly(c, MAP.bridge, '#77683f');
  for (let i = 0; i < 22; i++) {
    const a = i / 22, b = (i + .93) / 22, e = r(-.025, .02), f = r(-.02, .03);
    poly(c, [at(a, e), at(b, e), at(b, 1 + f), at(a, 1 + f)], pick(['#8d7c4d', '#7c6d46', '#988657', '#6f6341', '#85764b']));
    line(c, [at(a + .012, r(0, .4)), at(a + .012, r(.5, 1))], 'rgba(60,50,35,.35)', 1.5);
  }
  for (const v of [0, 1]) {
    const y = v ? 0 : 3;
    for (let i = 0; i <= 7; i++) { const [px, py] = at(i / 7, v); line(c, [[px, py + 6], [px + 2, py - 26]], '#2d3a34', 7); line(c, [[px - 2, py + 4], [px, py - 25]], '#62704f', 2); }
    const rail = Array.from({ length: 8 }, (_, i) => { const [px, py] = at(i / 7, v); return [px, py - 20 + (i % 2) * 5 + y]; });
    line(c, rail, '#3a4539', 6); line(c, rail.map(([p, q]) => [p, q - 3]), '#8b8a5a', 2);
  }

  // --- Vegetación y detalles
  const shadow = (x, y, w) => { c.fillStyle = 'rgba(50,45,25,.28)'; c.beginPath(); c.ellipse(x + w * .5, y, w, w * .28, -.1, 0, 7); c.fill(); };
  const twig = (x, y, h, lean, bark, leaves) => {
    shadow(x, y, h * .2); line(c, [[x, y], [x + lean * .4, y - h * .5], [x + lean, y - h]], bark, Math.max(2, h * .035));
    for (let i = 0; i < 11; i++) { const t = r(.28, .95), s = i % 2 ? 1 : -1, bx = x + lean * t, by = y - h * t, l = h * .3 * (1.15 - t) + 5; line(c, [[bx, by], [bx + s * l * .6, by - l * .5], [bx + s * l, by - l * .9]], bark, 1.6); }
    if (leaves) for (let i = 0; i < 80; i++) { const t = r(.35, 1.04), w = h * .27 * (1.25 - t); c.globalAlpha = r(.6, 1); c.fillStyle = pick(leaves); c.beginPath(); c.ellipse(x + lean * t + r(-w, w), y - h * t + r(-6, 6), r(2, 5.5), r(1.5, 3), r(-.6, .6), 0, 7); c.fill(); }
    c.globalAlpha = 1;
  };
  const GOLD = ['#d9b64a', '#c79b38', '#e6cc6c', '#a99a45'], RED = ['#b5432e', '#d1603c', '#8c2f2b', '#e07f4a'], OR = ['#c9793b', '#7a5570', '#d79a4c', '#945046'];
  const bush = (x, y, s) => { shadow(x, y, s); for (let i = 0; i < 12; i++) { c.fillStyle = pick(['#6e7c3c', '#55692f', '#8c9546', '#44582c']); c.beginPath(); c.ellipse(x + r(-s, s), y - r(0, s * .9), s * .42, s * .3, r(-1, 1), 0, 7); c.fill(); } };
  twig(338, 384, 128, 8, '#dcd3ae', GOLD); twig(712, 500, 110, -6, '#cfc49b', GOLD); twig(806, 590, 100, 6, '#4b2f33', RED);
  twig(1066, 470, 150, -8, '#4f3943', OR); twig(1122, 580, 165, 8, '#5a3338', RED); twig(1040, 610, 130, 10, '#4d3b39');
  twig(1150, 46, 120, 10, '#d8cda5', RED); twig(98, 92, 130, 14, '#3a332f'); twig(60, 80, 150, -8, '#3a332f'); twig(1190, 700, 90, -6, '#d8cda5', GOLD); twig(-150, 420, 150, 10, '#dcd3ae', GOLD); twig(1370, 420, 160, 8, '#5a3338', RED);
  bush(374, 372, 17); bush(306, 396, 12); bush(960, 380, 16); bush(1290, 392, 18); bush(-60, 420, 18); bush(1010, 40, 14);
  const pine = c2 => (x, y, h, tone = 0) => {
    const w = h * .27; c2.fillStyle = mix('#33262a', '#141b1f', tone); c2.fillRect(x - h * .02, y - h * .12, h * .04, h * .14);
    for (let i = 0; i < 9; i++) {
      const t = i / 9, yy = y - h * .07 - t * h * .84, ww = w * (1.05 - t) * r(.85, 1.1), hh = h * .19;
      const p = [[x + r(-2, 2), yy - hh]]; for (let k = 0; k <= 6; k++) p.push([x + ww * (1 - k / 3), yy + (k % 2 ? -hh * .16 : r(0, hh * .13)) + Math.abs(1 - k / 3) * hh * .16]);
      poly(c2, p, mix(pick(['#26392f', '#1f3029', '#2f4433']), '#10191b', tone));
      poly(c2, [[x, yy - hh], [x - ww * .75, yy], [x - ww * .28, yy - hh * .12]], mix('#4c6240', '#1b2a27', tone + .1));
    }
  };
  const P = pine(c);
  for (const [x, y, h] of [[640,70,130],[690,40,110],[838,28,140],[880,20,120],[1155,560,190],[1200,480,175],[1240,620,215],[1290,520,190],[1350,640,230],[1420,560,210],[1180,790,200],[1290,800,240],[1400,820,240],[1470,700,230],[1450,30,150],[1400,10,120],[-250,250,190],[-180,190,170],[-110,140,150],[-290,330,200],[10,60,140],[170,20,110],[-60,70,150]]) { shadow(x, y, h * .2); P(x, y, h); }
  for (let i = 0; i < 38; i++) { const [x, y] = pick([[r(-200, 640), r(330, 700)], [r(60, 480), r(110, 240)], [r(800, 1450), r(80, 330)]]); if (!inPoly(MAP.west, x, y) && !inPoly(MAP.east, x, y)) continue; c.fillStyle = '#7d7147'; c.beginPath(); c.ellipse(x, y, r(2, 6), r(1.5, 3.5), 0, 0, 7); c.fill(); }

  // --- Campamento
  const post = [[40,690],[72,676],[104,690],[136,706],[166,724]];
  shadow(110, 790, 74);
  post.forEach(([x, y]) => line(c, [[x, y + 8], [x + 2, y - 26]], '#4a382e', 5));
  line(c, post.map(([x, y]) => [x, y - 18]), '#6d5340', 4); line(c, post.map(([x, y]) => [x, y - 6]), '#5a4437', 4);
  const tent = (x, y, s) => {
    poly(c, [[x - 58 * s, y], [x - 6 * s, y - 60 * s], [x + 16 * s, y + 18 * s]], '#e8dcae');
    poly(c, [[x - 6 * s, y - 60 * s], [x + 62 * s, y - 40 * s], [x + 82 * s, y - 2 * s], [x + 16 * s, y + 18 * s]], '#c6b684');
    poly(c, [[x - 6 * s, y - 60 * s], [x + 62 * s, y - 40 * s], [x + 66 * s, y - 32 * s], [x - 2 * s, y - 48 * s]], '#f2e8c2');
    poly(c, [[x - 30 * s, y + 5 * s], [x - 8 * s, y - 42 * s], [x - 4 * s, y + 12 * s]], '#4b3a30');
  };
  tent(120, 770, 1); tent(28, 760, .72); tent(60, 822, .8);
  for (let i = 0; i < 6; i++) line(c, [[196 + i * 3, 752 + i * 9], [226 - i * 2, 744 + i * 10]], pick(['#6e3a2e', '#7f4838', '#55302a']), 6);
  c.fillStyle = '#e2783a'; c.beginPath(); c.ellipse(222, 812, 9, 6, 0, 0, 7); c.fill(); c.fillStyle = '#ffd675'; c.beginPath(); c.ellipse(222, 808, 5, 6, 0, 0, 7); c.fill();
  return pine;
}
// Pinos en primer plano: van por encima de las tropas.
function paintFront(c, pine) {
  const P = pine(c);
  for (const [x, y, h] of [[18,900,130],[102,905,120],[338,915,185],[436,912,170],[-90,910,170],[-200,915,210],[975,912,170],[1070,915,150],[1170,918,190],[1290,915,170],[1420,918,220],[700,915,80]]) P(x, y, h, .55);
}
