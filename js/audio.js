/* All sound is synthesised here: habitat ambience, prey sounds, optional cat music.
 * Every method takes an explicit time, so the same code renders live or offline. */
(function (root) {
  'use strict';

  /* Tunable sound. The purr and melody values are design choices, not measured facts. */
  const TUNE = {
    ambience: 0.5,
    prey: 0.8,
    music: 0.4,
    purrRate: 24, // pulses per second
    breath: 2.8, // seconds per purr breath
    melody: [523, 587, 698, 784, 880, 1047, 1175],
    melodyGap: [3.5, 7],
  };

  class Sound {
    constructor(ctx, rng) {
      this.ctx = ctx;
      this.rng = rng;
      this.last = {};
      this.width = 1.6;

      this.master = ctx.createGain();
      this.master.gain.value = 0;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -16;
      limiter.knee.value = 8;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.2;
      this.master.connect(limiter).connect(ctx.destination);

      this.preyBus = this.bus(TUNE.prey);
      this.ambBus = this.bus(TUNE.ambience);
      this.musicBus = this.bus(0);

      const n = ctx.sampleRate * 4;
      this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = rng() * 2 - 1;
      this.nextTone = 2;
      this.nextAmbient = 1;
    }

    bus(level) {
      const g = this.ctx.createGain();
      g.gain.value = level;
      g.connect(this.master);
      return g;
    }

    setVolume(v, t = this.ctx.currentTime, glide = 0.6) {
      this.master.gain.setTargetAtTime(v * v * 1.6, t, glide);
    }

    setMusic(on, t = this.ctx.currentTime) {
      this.musicOn = on;
      if (on && !this.purr) this.startPurr(t);
      this.musicBus.gain.setTargetAtTime(on ? TUNE.music : 0, t, 1.2);
    }

    loopNoise(t) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      s.start(t, this.rng() * 3);
      return s;
    }

    filter(type, freq, q = 0.7) {
      const f = this.ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    }

    lfo(rate, depth, param, t) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.value = rate;
      g.gain.value = depth;
      o.connect(g).connect(param);
      o.start(t);
      return o;
    }

    startPurr(t) {
      const { ctx } = this;
      const body = ctx.createGain();
      const breath = ctx.createGain();
      body.gain.value = 0.5;
      breath.gain.value = 0.55;
      this.lfo(TUNE.purrRate, 0.45, body.gain, t);
      this.lfo(1 / TUNE.breath, 0.35, breath.gain, t);
      this.loopNoise(t).connect(this.filter('lowpass', 420)).connect(body).connect(breath);
      breath.connect(this.musicBus);
      this.purr = breath;
    }

    /* Crossfade to a scene's background sound. */
    setScene(id, t = this.ctx.currentTime) {
      this.scene = id;
      if (this.bed) {
        this.bed.out.gain.setTargetAtTime(0, t, 0.8);
        this.bed.nodes.forEach((n) => n.stop(t + 6));
        this.bed = null;
      }
      if (!id) return;
      const out = this.ctx.createGain();
      out.gain.value = 0;
      const beds = {
        barn: { type: 'lowpass', f: 380, level: 0.16, sway: 0.09, depth: 120 },
        birds: { type: 'bandpass', f: 900, level: 0.12, sway: 0.13, depth: 350 },
        pond: { type: 'bandpass', f: 620, level: 0.26, sway: 0.31, depth: 260 },
        string: { type: 'lowpass', f: 320, level: 0.08, sway: 0.06, depth: 80 },
        dusk: { type: 'lowpass', f: 520, level: 0.1, sway: 0.07, depth: 160 },
      };
      if (id === 'simple') return;
      const b = beds[id] || beds.string;
      const src = this.loopNoise(t);
      const f = this.filter(b.type, b.f);
      const sway = this.lfo(b.sway, b.depth, f.frequency, t);
      src.connect(f).connect(out).connect(this.ambBus);
      out.gain.setTargetAtTime(b.level, t, 1.5);
      this.bed = { out, nodes: [src, sway] };
      this.nextAmbient = t + 1.5;
    }

    voice(bus, x, level) {
      const g = this.ctx.createGain();
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.75, Math.min(0.75, (x / this.width) * 2 - 1));
      g.gain.value = 0;
      g.connect(p).connect(bus);
      g.peak = level;
      return g;
    }

    shape(g, t, attack, length) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(g.peak, t + attack);
      g.gain.setTargetAtTime(0, t + attack, Math.max(0.005, (length - attack) / 4));
    }

    rustle(t, x, { f = 5000, to = f, q = 1, length = 0.1, level = 0.2, attack = 0.01, bus = this.preyBus }) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noise;
      const flt = this.filter('bandpass', f, q);
      flt.frequency.setValueAtTime(f, t);
      flt.frequency.exponentialRampToValueAtTime(to, t + length);
      const g = this.voice(bus, x, level);
      s.connect(flt).connect(g);
      this.shape(g, t, attack, length);
      s.start(t, this.rng() * 3, length + 0.15);
    }

    tone(t, x, { f, to = f, length = 0.1, level = 0.1, attack = 0.012, type = 'sine', bus = this.preyBus }) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(to, t + length);
      const g = this.voice(bus, x, level);
      o.connect(g);
      this.shape(g, t, attack, length);
      o.start(t);
      o.stop(t + length + 0.15);
    }

    squeak(t, x, level = 0.07) {
      const r = this.rng;
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const f = r.range(5200, 7600);
        this.tone(t + i * 0.11, x, { f, to: f * r.range(1.15, 1.4), length: 0.07, level });
      }
    }

    chirp(t, x, level = 0.09, bus = this.preyBus) {
      const r = this.rng;
      const f = r.range(3200, 5400);
      const n = 2 + Math.floor(r() * 4);
      const up = r() < 0.5;
      for (let i = 0; i < n; i++) {
        this.tone(t + i * 0.13, x, {
          f: up ? f : f * 1.35, to: up ? f * 1.35 : f, length: 0.09, level, bus,
        });
      }
    }

    bubble(t, x, level = 0.09) {
      const f = this.rng.range(350, 800);
      this.tone(t, x, { f, to: f * 2.1, length: 0.08, level });
    }

    flutter(t, x, beats, gap, opts) {
      for (let i = 0; i < beats; i++) this.rustle(t + i * gap, x, opts);
    }

    /* One prey event from CatMotion, played where the animal is. */
    play(e, t = this.ctx.currentTime) {
      const r = this.rng;
      const { kind, type, x } = e;
      const gap = type === 'step' ? { mouse: 0.06, beetle: 0.12, fish: 0.6, moth: 0.25, string: 0.11 }[kind] || 0.1 : 0.05;
      const key = kind + type;
      if (t - (this.last[key] ?? -9) < gap) return;
      this.last[key] = t;

      if (kind === 'ball' && type === 'bounce') this.tone(t, x, { f: 310, to: 120, length: 0.1, level: 0.065 });
      if (kind === 'feather' && type === 'dash') this.rustle(t, x, { f: 2900, to: 1400, length: 0.24, level: 0.14 });
      if (type === 'step') {
        if (kind === 'mouse') this.rustle(t, x, { f: r.range(6000, 9500), q: 2.5, length: 0.035, level: 0.2, attack: 0.006 });
        if (kind === 'beetle') this.rustle(t, x, { f: r.range(4500, 7000), q: 5, length: 0.03, level: 0.2, attack: 0.006 });
        if (kind === 'moth') this.rustle(t, x, { f: r.range(1800, 2600), q: 1.5, length: 0.07, level: 0.07, attack: 0.02 });
        if (kind === 'string') this.rustle(t, x, { f: r.range(2600, 4200), q: 1.2, length: 0.12, level: 0.1, attack: 0.03 });
        if (kind === 'fish' && r() < 0.35) this.bubble(t, x, 0.06);
        return;
      }
      if (kind === 'mouse' || kind === 'beetle') {
        const soft = kind === 'mouse' ? 1 : 0.5;
        if (type === 'peek') this.flutter(t, x, 3, 0.09, { f: 5200, to: 7500, length: 0.08, level: 0.16 * soft });
        if (type === 'dash') this.rustle(t, x, { f: 4000, to: 8000, length: 0.28, level: 0.24 * soft, attack: 0.03 });
        if (type === 'hidden' && e.y > 0) this.flutter(t, x, 4, 0.07, { f: 6500, to: 4200, length: 0.09, level: 0.15 * soft });
        if (type === 'groom') this.flutter(t + 0.4, x, 6, 0.19, { f: 7000, to: 6000, length: 0.07, level: 0.06, attack: 0.02 });
        if (type === 'freeze' && kind === 'mouse' && r() < 0.3) this.squeak(t + 0.2, x);
      }
      if (kind === 'string') {
        if (type === 'dash' || type === 'hide') this.rustle(t, x, { f: 2200, to: 6000, length: 0.35, level: 0.22, attack: 0.05 });
        if (type === 'twitch') this.flutter(t + 0.3, x, 5, 0.12, { f: 4800, q: 2, length: 0.05, level: 0.13, attack: 0.01 });
        if (type === 'wiggle') this.flutter(t + 0.2, x, 6, 0.2, { f: 3000, to: 4200, length: 0.14, level: 0.09, attack: 0.04 });
      }
      if (kind === 'bird') {
        if (type === 'dash' || type === 'hide') this.flutter(t, x, 6, 0.065, { f: 1500, to: 900, length: 0.06, level: 0.22, attack: 0.015 });
        if (type === 'freeze' && r() < 0.6) this.chirp(t + 0.15, x);
        if (type === 'peck') this.rustle(t, x, { f: 2600, q: 3, length: 0.03, level: 0.2, attack: 0.005 });
        if (type === 'ruffle') this.flutter(t + 0.15, x, 8, 0.05, { f: 2100, to: 1500, length: 0.05, level: 0.12, attack: 0.015 });
        if (type === 'land') this.rustle(t, x, { f: 3000, length: 0.04, level: 0.12 });
      }
      if (kind === 'fish') {
        if (type === 'dash') this.rustle(t, x, { f: 1500, to: 420, length: 0.45, level: 0.5, attack: 0.04 });
        if (type === 'peek' || type === 'hidden') { this.bubble(t, x); this.bubble(t + 0.12, x, 0.06); }
      }
      if (kind === 'moth' && type === 'dash') {
        this.flutter(t, x, 7, 0.05, { f: 2400, to: 1700, length: 0.05, level: 0.11, attack: 0.015 });
      }
      if (type === 'caught') this.caught(kind, t + 0.02, x);
    }

    caught(kind, t, x) {
      this.rustle(t, x, { f: 2700, to: 950, length: 0.26, level: 0.14 });
      if (kind === 'mouse') this.squeak(t, x, 0.055);
      else if (kind === 'bird') this.chirp(t, x, 0.12);
      else if (kind === 'fish') this.rustle(t, x, { f: 900, to: 2200, length: 0.35, level: 0.5, attack: 0.03 });
      else this.flutter(t, x, 9, 0.05, { f: 3000, length: 0.045, level: 0.18, attack: 0.012 });
    }

    /* Call often: schedules distant ambience and the melody up to `t`. */
    tick(t = this.ctx.currentTime) {
      const r = this.rng;
      if (this.bed && t >= this.nextAmbient) {
        const x = r.range(0, this.width);
        const bus = this.ambBus;
        if (this.scene === 'dusk') {
          for (let i = 0; i < 4; i++) this.tone(t + i * 0.055, x, { f: 4400, length: 0.04, level: 0.05, bus });
          this.nextAmbient = t + r.range(0.7, 1.8);
        } else if (this.scene === 'birds') {
          this.chirp(t, x, 0.03, bus);
          this.nextAmbient = t + r.range(3, 8);
        } else if (this.scene === 'pond') {
          this.bubble(t, x, 0.05);
          this.nextAmbient = t + r.range(0.6, 3);
        } else {
          this.rustle(t, x, { f: 3500, to: 5500, length: 0.25, level: 0.05, attack: 0.06, bus });
          this.nextAmbient = t + r.range(3, 8);
        }
      }
      if (this.musicOn && t >= this.nextTone) {
        // Long notes that slide between pitches, a little like a mew.
        const a = r.pick(TUNE.melody);
        const length = r.range(1.4, 2.6);
        const x = this.width * r.range(0.35, 0.65);
        this.tone(t, x, { f: a, to: r.pick(TUNE.melody), length, level: 0.13, attack: 0.5, bus: this.musicBus });
        this.nextTone = t + r.range(TUNE.melodyGap[0], TUNE.melodyGap[1]);
      }
    }
  }

  root.CatSound = { Sound, TUNE };
})(globalThis);
