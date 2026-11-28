// Every sound is synthesised with WebAudio at play time: filtered noise for digging,
// a soft tick for placing, a two-note chime for sunstone. No files, no samples.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
      const length = Math.floor(this.ctx.sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(frequency, duration, { type = 'sine', gain = 0.2, slide = 1, delay = 0 } = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, frequency * slide), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  hiss(duration, frequency, gain) {
    const ctx = this.ensure();
    if (!ctx || !this.noise) return;
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.9;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  dig(id) {
    const hard = id === 3 || id === 8 || id === 11;
    this.hiss(0.09, hard ? 1600 : 620, hard ? 0.28 : 0.34);
    this.tone(hard ? 108 : 78, 0.07, { type: 'triangle', gain: 0.1, slide: 0.6 });
  }

  crack(id) {
    this.hiss(0.16, id === 3 ? 2100 : 900, 0.26);
    this.tone(92, 0.1, { type: 'sawtooth', gain: 0.06, slide: 0.5 });
  }

  place() {
    this.tone(240, 0.07, { type: 'square', gain: 0.08, slide: 0.8 });
    this.hiss(0.05, 700, 0.12);
  }

  ore() {
    this.tone(660, 0.22, { type: 'sine', gain: 0.16 });
    this.tone(990, 0.3, { type: 'sine', gain: 0.12, delay: 0.07 });
    this.tone(1320, 0.34, { type: 'sine', gain: 0.07, delay: 0.14 });
  }

  duskHorn() {
    this.tone(146, 0.9, { type: 'sine', gain: 0.12, slide: 0.94 });
    this.tone(220, 1.1, { type: 'triangle', gain: 0.07, slide: 0.92, delay: 0.1 });
  }

  night() {
    this.tone(92, 1.4, { type: 'sine', gain: 0.18, slide: 0.5 });
    this.tone(61, 1.8, { type: 'triangle', gain: 0.12, slide: 0.6, delay: 0.15 });
  }

  fanfare() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      this.tone(freq, 0.32, { type: 'sine', gain: 0.13, delay: i * 0.11 });
    });
  }
}
