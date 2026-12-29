window.TGrowth = window.TGrowth || {};

// Pure Web Audio API Procedural ASMR Soundscape (Zero external audio files)
TGrowth.AudioEngine = class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterVolume = 0.5;
    this.lastBirdTime = 0;
    this.lastCricketTime = 0;
    this.lastThunderTime = 0;
    this.onThunderFlash = null;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    // 1. Wind Layer (Filtered Brown-ish Noise)
    const windBuffer = this._createNoiseBuffer(4, "brown");
    const windSource = this.ctx.createBufferSource();
    windSource.buffer = windBuffer;
    windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = "lowpass";
    this.windFilter.frequency.value = 260;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.05;

    windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSource.start();

    // 2. Rain Layer (Filtered Pink Noise)
    const rainBuffer = this._createNoiseBuffer(4, "pink");
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = rainBuffer;
    rainSource.loop = true;

    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = "bandpass";
    this.rainFilter.frequency.value = 1150;
    this.rainFilter.Q.value = 0.6;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    rainSource.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSource.start();
  }

  _createNoiseBuffer(seconds, type) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (type === "brown") {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.2;
      } else {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 1.4;
      }
    }
    return buffer;
  }

  toggle() {
    this.init();
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.enabled ? this.masterVolume : 0, now, 0.35);
    return this.enabled;
  }

  setVolume(val) {
    this.masterVolume = val;
    if (this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.15);
    }
  }

  pause() {
    if (this.ctx && this.ctx.state === "running") {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (this.ctx && this.enabled && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  update(weather) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    // Modulate wind gently with organic gust waves
    const gust = 0.8 + 0.25 * Math.sin(now * 0.45) + 0.15 * Math.sin(now * 1.1);
    const windLevel = Math.min(0.65, (0.04 + weather.windSpeed * 0.42) * gust);
    const windFreq = 180 + weather.windSpeed * 620 * gust;
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.4);
    this.windFilter.frequency.setTargetAtTime(windFreq, now, 0.4);

    // Modulate rain (more noticeable & soothing during rain/storm)
    const isSnow = weather.season === "Winter" && weather.temperature <= 1;
    const rainLevel = isSnow ? 0.02 : weather.rainIntensity * 0.48;
    this.rainGain.gain.setTargetAtTime(rainLevel, now, 0.5);
    this.rainFilter.frequency.setTargetAtTime(950 + weather.rainIntensity * 750, now, 0.5);

    // Distant thunder during storms
    if (weather.currentType === "storm" && now - this.lastThunderTime > 9) {
      if (Math.random() < 0.015) {
        this._playThunder();
        this.lastThunderTime = now;
        if (this.onThunderFlash) this.onThunderFlash();
      }
    }

    // Soft birds chirping during calm dawn/morning
    const isMorning = weather.timeOfDay > 0.23 && weather.timeOfDay < 0.46;
    if (isMorning && weather.rainIntensity < 0.15 && weather.season !== "Winter") {
      if (now - this.lastBirdTime > 4.5 && Math.random() < 0.018) {
        this._playBirdChirp();
        this.lastBirdTime = now;
      }
    }

    // Quiet summer/autumn evening crickets
    const isEvening = weather.timeOfDay > 0.74 || weather.timeOfDay < 0.20;
    if (isEvening && weather.rainIntensity < 0.1 && (weather.season === "Summer" || weather.season === "Autumn")) {
      if (now - this.lastCricketTime > 2.2 && Math.random() < 0.03) {
        this._playCricket();
        this.lastCricketTime = now;
      }
    }
  }

  _playBirdChirp() {
    const now = this.ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 2);
    const baseFreq = 2600 + Math.random() * 1400;

    for (let i = 0; i < notes; i++) {
      const start = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.2 + Math.random() * 0.25), start + 0.05);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, start + 0.09);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.035, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.11);
    }
  }

  _playCricket() {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = 4100 + Math.random() * 350;

    gain.gain.setValueAtTime(0.0001, now);
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      gain.gain.linearRampToValueAtTime(0.012, t + 0.015);
      gain.gain.linearRampToValueAtTime(0.0001, t + 0.045);
    }

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  _playThunder() {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(4.5, "brown");

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + 3.8);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 4.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 4.3);
  }
};
