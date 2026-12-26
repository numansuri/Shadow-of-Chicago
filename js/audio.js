export class CityAudio {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.muted = false;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);

      // Shared white-noise buffer for wind, city ambience, footsteps, and slashes
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // 1. Distant Chicago city rumble
      const citySrc = this.ctx.createBufferSource();
      citySrc.buffer = this.noiseBuf;
      citySrc.loop = true;
      const cityFilter = this.ctx.createBiquadFilter();
      cityFilter.type = 'lowpass';
      cityFilter.frequency.value = 180;
      this.cityGain = this.ctx.createGain();
      this.cityGain.gain.value = 0.2;
      citySrc.connect(cityFilter).connect(this.cityGain).connect(this.master);
      citySrc.start();

      // 2. High-altitude Chicago rooftop wind
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 420;
      this.windFilter.Q.value = 1.4;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.04;
      windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
      windSrc.start();

      // 3. Rain layer
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuf;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1600;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;
      rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.master);
      rainSrc.start();

      this.unlocked = true;
    } catch {
      // Ignore audio failures on headless browsers
    }
  }

  // rolling thunder: a low rumble that arrives after the flash and fades slowly
  playThunder(strength = 0.7, delay = 1.5) {
    if (!this.unlocked || !this.ctx) return;
    const at = this.ctx.currentTime + delay, len = 2.6 + strength * 3, src = this.ctx.createBufferSource(), lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this.noiseBuf; src.loop = true; lp.type = 'lowpass'; lp.frequency.setValueAtTime(420 - delay * 40, at); lp.frequency.exponentialRampToValueAtTime(70, at + len);
    g.gain.setValueAtTime(0.0001, at); let t = at; for (let i = 0; i < 6; i++) { t += 0.05 + Math.random() * 0.4; g.gain.linearRampToValueAtTime(0.55 * strength * (1 - i / 8) * (0.5 + Math.random() * 0.5), t); } g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(lp).connect(g).connect(this.master); src.start(at); src.stop(at + len + 0.1);
  }

  // rain: true / false or an amount 0..1; wind: metres per second at street level
  updateAmbience(altitude, speed, isRaining, trainDist = 999, wind = 4) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // the sound engine keeps every change in a list, so ten updates a second are plenty
    if (now - (this.lastAmbience ?? -1) < 0.09) return;
    this.lastAmbience = now;
    const altFactor = Math.min(1, Math.max(0, altitude / 95));
    const spdFactor = Math.min(1, speed / 35);
    const windLevel = Math.min(0.5, (0.012 + 0.0045 * wind) + altFactor * (0.12 + 0.03 * Math.min(wind, 9)) + spdFactor * 0.16);
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.12);
    this.windFilter.frequency.setTargetAtTime(340 + altFactor * 420 + spdFactor * 380, now, 0.12);

    const trainRumble = trainDist < 45 ? (1 - trainDist / 45) * 0.28 : 0;
    this.cityGain.gain.setTargetAtTime(0.16 * (1 - altFactor * 0.4) + trainRumble, now, 0.15);
    this.rainGain.gain.setTargetAtTime(isRaining === true ? 0.12 : 0.16 * Math.min(1, Number(isRaining) || 0), now, 0.25);
  }

  _burstNoise(freq, q, dur, vol, type = 'bandpass') {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(freq, now);
    flt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // a driver who has waited long enough. near: 0 far .. 1 close
  playHorn(near = 0.6) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime, dur = 0.28 + Math.random() * 0.25, base = 350 + Math.random() * 60;
    const out = this.ctx.createGain(), lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900 + near * 1500;
    out.gain.setValueAtTime(0.0001, now); out.gain.linearRampToValueAtTime(0.02 + 0.07 * near * near, now + 0.02);
    out.gain.setValueAtTime(0.02 + 0.07 * near * near, now + dur); out.gain.linearRampToValueAtTime(0.0001, now + dur + 0.05);
    for (const k of [1, 1.26]) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = base * k; o.connect(lp); o.start(now); o.stop(now + dur + 0.08); }
    lp.connect(out).connect(this.master);
  }

  playFootstep(surface, fast) {
    const freq = surface === 'metal' ? 1150 : surface === 'glass' ? 1500 : 480;
    this._burstNoise(freq + Math.random() * 140, 2.2, 0.055, fast ? 0.16 : 0.09);
  }

  playJump(acrobatic) {
    this._burstNoise(acrobatic ? 860 : 520, 1.2, 0.16, 0.18);
  }

  playLand(surface) {
    this._burstNoise(surface === 'metal' ? 420 : 190, 1.0, 0.12, 0.24, 'lowpass');
  }

  playGrapple() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Metallic latch click + rising cable zip whine
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.26);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1400;
    osc.connect(flt).connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.35);
    this._burstNoise(1900, 3.0, 0.14, 0.18);
  }

  playGrappleBoost() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Iconic Arkham Grapnel Boost turbine surge + kinetic launch boom!
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(1650, now + 0.32);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1100;
    osc.connect(flt).connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.44);
    this._burstNoise(720, 0.8, 0.34, 0.32);
  }

  playSteelHit() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
    this._burstNoise(3200, 3.5, 0.08, 0.22);
  }

  playDraw() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp metallic katana unsheathe "shing!"
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2400, now);
    osc.frequency.exponentialRampToValueAtTime(4200, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.24);
    this._burstNoise(3600, 5.0, 0.12, 0.12, 'bandpass');
  }

  playSlash(comboStep = 0) {
    // Distinct whoosh pitch & blade resonance per combo step (I -> II -> III Spin -> IV Heavy Slam -> Aerial)
    const freqs = [1750, 2050, 1450, 980, 2250];
    const durs = [0.15, 0.14, 0.24, 0.26, 0.15];
    const startPitches = [940, 1120, 780, 540, 1280];
    const idx = comboStep % freqs.length;

    this._burstNoise(freqs[idx], 1.7, durs[idx], idx === 3 ? 0.34 : 0.26, 'bandpass');
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = idx === 3 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(startPitches[idx], now);
    osc.frequency.exponentialRampToValueAtTime(idx === 3 ? 110 : 240, now + durs[idx]);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(idx === 3 ? 0.18 : 0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + durs[idx] + 0.02);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = idx === 3 ? 1200 : 2800;
    osc.connect(flt).connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + durs[idx] + 0.04);
  }

  playShuriken() {
    this._burstNoise(2900, 4.0, 0.09, 0.2);
  }

  playDash() {
    this._burstNoise(640, 0.9, 0.22, 0.28);
  }

  playEnemyTelegraph() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(1960, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playPlayerHit() {
    this._burstNoise(280, 0.9, 0.18, 0.34, 'lowpass');
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playEnemyDefeat() {
    this._burstNoise(920, 1.4, 0.28, 0.28, 'bandpass');
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.26);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}
