import type { SimEvent } from './sim/types';

/** Synthesised sound: no audio files to load. Everything is noise and oscillators through short envelopes. */
export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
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
      if (e.weapon === 'drone' && this.ready('drone', 0.3)) this.tone(110, 240, 1.4, 0.06 * level, 'sawtooth');
      if (e.weapon === 'rail' && this.ready('rail', 0.1)) { this.tone(1900, 70, 0.5, 0.2 * level, 'sawtooth'); this.burst(5200, 180, 0.8, 0.5 * level); this.tone(74, 24, 1.3, 0.55 * level); this.burst(420, 60, 1.9, 0.16 * level, 0.28); }
    } else if (e.kind === 'impact' && this.ready('impact', 0.06)) this.burst(e.hit ? 1100 : 2400, 90, 0.35 + e.power * 0.2, 0.22 * level * Math.min(2, e.power));
    else if (e.kind === 'death' && this.ready('death', 0.1)) { this.burst(700, 40, 2.4, 0.9 * level); this.tone(90, 28, 1.6, 0.5 * level); }
  }
}
