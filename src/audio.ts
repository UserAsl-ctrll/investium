import type { SimEvent } from './sim/types';

/** Seconds per eighth note. */
const STEP = 60 / 84 / 2;

/** Synthesised sound: no audio files to load. Everything is noise and oscillators through short envelopes. */
export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private nextStep = 0;
  private step = 0;
  private last: Record<string, number> = {};

  /** Browsers only allow audio after a gesture, so call this from a click. */
  start(): void {
    if (this.ctx) return;
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 0.5;
    const comp = c.createDynamicsCompressor();
    this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Open sea: slow swell of filtered noise.
    const sea = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
    sea.buffer = this.noise; sea.loop = true; low.type = 'lowpass'; low.frequency.value = 420; g.gain.value = 0.05;
    lfo.frequency.value = 0.11; depth.gain.value = 0.025;
    lfo.connect(depth).connect(g.gain); sea.connect(low).connect(g).connect(this.out);
    sea.start(); lfo.start();
  }

  /**
   * Score: a slow pad that is always there, plus a pulse and percussion that come in as fighting grows.
   * Notes are booked a little ahead of time, so call it every frame.
   */
  score(tension: number): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.nextStep < c.currentTime) this.nextStep = c.currentTime + 0.05;
    while (this.nextStep < c.currentTime + 0.25) {
      const at = this.nextStep, delay = at - c.currentTime, bar = this.step % 32;
      const root = [55, 43.65, 49, 41.2][Math.floor(this.step / 32) % 4]; // A F G E
      if (bar === 0) for (const [i, k] of [2, 3, 4, 4.76].entries()) this.pad(root * k, delay, 32 * STEP + 1.5, 0.014 - i * 0.002);
      if (tension > 0.12 && bar % 4 === 0) this.tone(root * 1.02, root, 0.34, 0.1 + 0.1 * tension, 'triangle', delay);
      if (tension > 0.3 && [0, 3, 6, 10, 12, 14].includes(bar % 16)) this.tone(root * 2, root * 2, 0.16, 0.035 * tension, 'sawtooth', delay);
      if (tension > 0.45 && bar % 8 === 4) this.burst(1400, 200, 0.22, 0.12 * tension, delay);
      this.nextStep += STEP; this.step++;
    }
  }

  private pad(freq: number, delay: number, time: number, gain: number): void {
    const c = this.ctx!, t = c.currentTime + delay, g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(720, t + time / 2); f.frequency.linearRampToValueAtTime(260, t + time);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + time * 0.3); g.gain.setValueAtTime(gain, t + time * 0.65); g.gain.linearRampToValueAtTime(0.0001, t + time);
    f.connect(g).connect(this.out);
    for (const cents of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = cents; o.connect(f); o.start(t); o.stop(t + time); }
  }

  suspend(off: boolean): void { if (off) void this.ctx?.suspend(); else void this.ctx?.resume(); }

  toggle(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  private burst(freq: number, end: number, time: number, gain: number, delay = 0): void {
    const c = this.ctx!, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(end, t + time);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + time);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random()); s.stop(t + time);
  }

  private tone(from: number, to: number, time: number, gain: number, type: OscillatorType = 'sine', delay = 0): void {
    const c = this.ctx!, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + time);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + time);
  }

  /** Limits how often one kind of sound may start. */
  private ready(name: string, gap: number): boolean {
    if (!this.ctx || this.muted) return false;
    if (this.ctx.currentTime - (this.last[name] ?? -9) < gap) return false;
    this.last[name] = this.ctx.currentTime;
    return true;
  }

  ui(hostile = false): void { if (this.ready('ui', 0.04)) this.tone(hostile ? 420 : 660, hostile ? 300 : 880, 0.09, 0.07, 'triangle'); }
  alert(): void { if (this.ready('alert', 4)) { this.tone(520, 520, 0.16, 0.1, 'square'); this.tone(390, 390, 0.2, 0.1, 'square', 0.2); } }
  chime(): void { if (this.ready('chime', 0.4)) { this.tone(523, 523, 0.25, 0.09); this.tone(784, 784, 0.35, 0.09, 'sine', 0.13); } }

  /** `level` is loudness by distance to the camera, 0..1. */
  handle(e: SimEvent, level: number): void {
    if (level < 0.03) return;
    if (e.kind === 'fire') {
      if (e.weapon === 'gun' && this.ready('gun', 0.07)) this.burst(1900, 240, 0.16, 0.22 * level);
      if (e.weapon === 'missile' && this.ready('missile', 0.15)) this.burst(900, 2600, 1.1, 0.2 * level);
      if (e.weapon === 'torpedo' && this.ready('torpedo', 0.3)) { this.burst(520, 90, 0.9, 0.3 * level); this.tone(140, 60, 0.5, 0.12 * level); }
      if (e.weapon === 'drone' && this.ready('drone', 0.3)) this.tone(110, 240, 1.4, 0.06 * level, 'sawtooth');
      if (e.weapon === 'rail' && this.ready('rail', 0.1)) { this.tone(1900, 70, 0.5, 0.2 * level, 'sawtooth'); this.burst(5200, 180, 0.8, 0.5 * level); this.tone(74, 24, 1.3, 0.55 * level); this.burst(420, 60, 1.9, 0.16 * level, 0.28); }
    } else if (e.kind === 'impact' && this.ready('impact', 0.06)) this.burst(e.hit ? 1100 : 2400, 90, 0.35 + e.power * 0.2, 0.22 * level * Math.min(2, e.power));
    else if (e.kind === 'death' && this.ready('death', 0.1)) { this.burst(700, 40, 2.4, 0.9 * level); this.tone(90, 28, 1.6, 0.5 * level); }
  }
}
