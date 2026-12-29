'use strict';
// Efectos sintetizados: sin archivos de audio.
const Sound = (() => {
  let ctx, noise, on = true; const last = {};
  const init = () => {
    if (ctx) return;
    try {
      ctx = new AudioContext(); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch { ctx = null; }
  };
  const env = (node, v, t) => { const g = ctx.createGain(), n = ctx.currentTime; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); node.connect(g).connect(ctx.destination); node.start(n); node.stop(n + t); };
  const tone = (f, f2, v, t, type = 'triangle') => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(f2, ctx.currentTime + t); env(o, v, t); };
  const hiss = (f, v, t) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; const start = s.start.bind(s); s.connect(b); b.start = n => start(n, Math.random() * .5); b.stop = n => s.stop(n); env(b, v, t); };
  const horn = () => { tone(146, 150, .16, 1.1, 'sawtooth'); tone(220, 224, .09, 1.1, 'sawtooth'); };
  const FX = {
    bow: [60, () => hiss(2600, .05, .1)], clash: [70, () => { tone(1500 + Math.random() * 1400, 900, .03, .09, 'square'); hiss(3800, .05, .06); }],
    gun: [55, () => { hiss(1100, .16, .13); tone(190, 60, .08, .1, 'square'); }], cannon: [80, () => { tone(120, 38, .35, .45); hiss(420, .3, .35); }],
    boom: [80, () => { tone(80, 30, .35, .5); hiss(260, .35, .5); }], fire: [80, () => { hiss(900, .3, .7); tone(90, 40, .2, .4); }],
    die: [90, () => tone(170, 70, .08, .18)], splash: [120, () => hiss(700, .3, .45)], camp: [260, () => tone(110, 60, .25, .25)],
    rain: [0, () => hiss(1800, .2, 1.3)], wall: [0, () => { tone(260, 120, .2, .35, 'square'); hiss(900, .2, .2); }], charge: [0, horn], wave: [0, horn],
    clear: [0, () => { tone(392, 392, .1, .5); setTimeout(() => tone(523, 523, .1, .7), 160); }], buy: [0, () => tone(880, 1320, .07, .15)],
    won: [0, () => [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone(f, f, .14, .8), i * 170))], lost: [0, () => tone(200, 60, .25, 1.4, 'sawtooth')],
  };
  return {
    init, get ctx() { return ctx; }, toggle: () => (on = !on),
    play(k) { const f = FX[k], n = performance.now(); if (!on || !ctx || !f || n - (last[k] || 0) < f[0]) return; last[k] = n; f[1](); },
  };
})();
