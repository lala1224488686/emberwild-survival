// Emberwild — sound. One file, one job: tiny synthesized effects through WebAudio, no audio
// files at all. Everything is guarded: if the browser has no audio, the game stays silent
// instead of throwing.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  /** Create the audio context on the first user gesture (browsers require one). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', slideTo = null, volume = 1) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0.9 * volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  noise(dur, volume = 0.5, lowpass = 1200) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  chop() { this.noise(0.09, 0.8, 900); this.tone(140, 0.08, 'triangle', 70, 0.7); }
  mine() { this.noise(0.07, 0.7, 2400); this.tone(320, 0.06, 'square', 180, 0.35); }
  pickup() { this.tone(660, 0.09, 'sine', 990, 0.7); }
  eat() { this.tone(420, 0.12, 'sine', 300, 0.7); this.tone(560, 0.1, 'sine', 420, 0.5); }
  build() { this.noise(0.16, 0.8, 700); this.tone(220, 0.16, 'triangle', 330, 0.6); }
  swing() { this.noise(0.12, 0.45, 1800); }
  hit() { this.tone(180, 0.1, 'sawtooth', 90, 0.6); this.noise(0.08, 0.5, 1200); }
  hurt() { this.tone(220, 0.22, 'sawtooth', 110, 0.8); }
  wolfDie() { this.tone(320, 0.35, 'sawtooth', 60, 0.7); }
  dawn() { this.tone(392, 0.3, 'sine', 523, 0.5); this.tone(523, 0.4, 'sine', 659, 0.4); }
  dusk() { this.tone(330, 0.35, 'sine', 220, 0.5); }
  gameOver() {
    this.tone(392, 0.4, 'triangle', 392, 0.6);
    this.tone(311, 0.5, 'triangle', 311, 0.6);
    this.tone(233, 0.9, 'triangle', 220, 0.6);
  }
}
