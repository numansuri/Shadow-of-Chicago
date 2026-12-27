// Everything you hear. Swords, hits, steps and voices are real recordings (assets/sounds, where they come from is written there); wind, rain,
// thunder, trains and horns are made on the spot. Sounds with a place come from there: left, right, near, far, with an echo between buildings.
const BANK = { slash: 4, spin: 2, heavy: 2, clash: 6, hit: 5, crush: 2, draw: 2, sheathe: 0, step: 4, metal: 4, jump: 2, flip: 2, land: 2, dash: 0, fall: 0, throw: 2, star: 3, latch: 0, hook: 0, 'ninja-go': 5, 'ninja-hurt': 4, 'foe-a-go': 3, 'foe-a-hurt': 3, 'foe-b-go': 3, 'foe-b-hurt': 3, 'foe-c-go': 3, 'foe-c-hurt': 3, 'foe-d-go': 3, 'foe-d-hurt': 3, 'foe-end': 6, 'oof-female': 4, 'oof-male': 3 };
const chance = (p) => Math.random() < p, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// how deep each kind of fighter sounds; four different men lent them their voices
const DEEP = { ronin: 1, enforcer: 0.91, captain: 0.86, boss: 0.8 }, voiceOf = (e) => 'abcd'[e.id % 4];

export class CityAudio {
  constructor() { this.ctx = null; this.unlocked = false; this.on = localStorage.getItem('shadow-of-chicago-sound') !== 'off'; this.bank = new Map(); this.ear = [0, 0, 0]; this.canyon = 1; this.low = 1; this.playing = 0; }

  // fetch and unpack every recording. Needs no click yet; a missing file only stays silent
  async load() {
    const dec = window.OfflineAudioContext ? new OfflineAudioContext(1, 1, 44100) : null; if (!dec) return; const jobs = [];
    for (const [name, n] of Object.entries(BANK)) { const list = []; this.bank.set(name, list); for (let i = 0; i < Math.max(1, n); i++) jobs.push((async () => { const r = await fetch(`./assets/sounds/${n ? `${name}-${i + 1}` : name}.wav`); if (!r.ok) throw new Error(`${name} (${r.status})`); list.push(await dec.decodeAudioData(await r.arrayBuffer())); })()); }
    const bad = (await Promise.allSettled(jobs)).filter((j) => j.status === 'rejected'); if (bad.length) console.warn(`${bad.length} sounds could not be loaded, first: ${bad[0].reason?.message}`);
  }

  unlock() {
    if (this.unlocked) { if (this.ctx?.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = (this.ctx = new AC()), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
      // many sounds at once are held together instead of cracking
      const hold = c.createDynamicsCompressor(); hold.threshold.value = -9; hold.ratio.value = 9; hold.attack.value = 0.002; hold.release.value = 0.16; hold.connect(c.destination);
      this.master = gain(this.on ? 0.5 : 0, hold); this.near = gain(1, this.master); this.amb = gain(0.84, this.master);
      // the echo of a street: a few hard answers from the walls, then a dull tail
      const n = Math.round(c.sampleRate * 1.25), ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let q = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, soft = 0.55 - 0.42 * Math.min(1, t * 1.6); q += ((Math.random() * 2 - 1) - q) * soft; d[i] = t < 0.028 ? 0 : q * Math.exp(-t * 5.2) * 0.32; } for (const [t, v] of [[0.043, 0.5], [0.067, -0.36], [0.094, 0.3], [0.131, -0.22], [0.187, 0.17], [0.262, -0.1]]) { const k = Math.round((t + ch * 0.0031) * c.sampleRate); for (let j = 0; j < 24; j++) d[k + j] += v * Math.exp(-j / 7); } }
      const room = c.createConvolver(); room.normalize = false; room.buffer = ir; const dull = c.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 3400; this.echo = gain(0.5); this.echo.connect(dull).connect(room).connect(this.near);

      // two seconds of noise: the raw material for wind, rain, trains and thunder
      const len = c.sampleRate * 2; this.noiseBuf = c.createBuffer(1, len, c.sampleRate); const data = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const layer = (type, freq, q, vol) => { const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; const g = gain(vol, this.amb); s.connect(f).connect(g); s.start(); return [f, g]; };
      [, this.cityGain] = layer('lowpass', 180, 1, 0.2); [this.windFilter, this.windGain] = layer('bandpass', 420, 1.4, 0.04); [, this.rainGain] = layer('highpass', 1600, 1, 0);
      this.unlocked = true;
    } catch { /* no sound on this computer */ }
  }
  toggle() { this.on = !this.on; localStorage.setItem('shadow-of-chicago-sound', this.on ? 'on' : 'off'); this._level(); return this.on; }
  // while somebody tells the story the rest steps back
  duck(quiet) { this.low = quiet ? 0.5 : 1; this._level(); }
  _level() { if (this.unlocked) this.master.gain.setTargetAtTime(this.on ? 0.5 * this.low : 0, this.ctx.currentTime, 0.12); }

  // ------------------------------------------------------------------ recordings
  // name: which sound. at: where in the city (without: right at the ninja). g: loudness, rate: speed and pitch, delay in seconds
  play(name, { at = null, g = 1, rate = 1, wide = 0.05, delay = 0, echo = 0.3, near = 6, out = this.near } = {}) {
    const c = this.ctx, v = this.bank.get(name); if (!this.awake || !v?.length || this.playing > 48) return null; if (at && Math.hypot(at.x - this.ear[0], at.y - this.ear[1], at.z - this.ear[2]) > 95) return null;
    let i = Math.floor(Math.random() * v.length); if (v.length > 1 && v[i] === v.last) i = (i + 1) % v.length; v.last = v[i]; // never the same take twice in a row
    const s = c.createBufferSource(), a = c.createGain(); s.buffer = v[i]; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * wide); a.gain.value = g * (0.88 + Math.random() * 0.22); s.connect(a); let end = a;
    if (at) { end = this.place(at, near); a.connect(end); } end.connect(out); let e = null; if (echo * this.canyon > 0.02) { e = c.createGain(); e.gain.value = echo * this.canyon; end.connect(e).connect(this.echo); }
    this.playing++; s.onended = () => { this.playing--; for (const x of [s, a, end, e]) x?.disconnect(); }; s.start(c.currentTime + delay); return s;
  }
  // while the browser holds the sound back nothing is started, or everything would come out at once later
  get awake() { return this.unlocked && this.ctx.state === 'running'; }
  // a spot in the city that sound comes from
  place(at, near = 6) { const p = this.ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = near; p.rolloffFactor = 1.15; p.maxDistance = 200; if (p.positionX) { p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; } else p.setPosition(at.x, at.y, at.z); return p; }
  // the ears sit in the camera
  listen(camera) {
    if (!this.unlocked) return; const now = this.ctx.currentTime; if (now - (this.lastEar ?? -1) < 0.03) return; this.lastEar = now; const l = this.ctx.listener, p = camera.position, m = camera.matrixWorld.elements; this.ear[0] = p.x; this.ear[1] = p.y; this.ear[2] = p.z;
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = -m[8]; l.forwardY.value = -m[9]; l.forwardZ.value = -m[10]; l.upX.value = m[4]; l.upY.value = m[5]; l.upZ.value = m[6]; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6]); }
  }

  // ---- the ninja
  playSlash(step = 0) { const k = step % 5; this.play(k === 2 ? 'spin' : k === 3 ? 'heavy' : 'slash', { g: k === 3 ? 0.85 : 0.62, rate: k === 4 ? 1.12 : 1 }); if (chance([0.35, 0.35, 0.65, 1, 0.7][k])) this.play('ninja-go', { g: k === 3 ? 0.5 : 0.36, rate: k === 3 ? 0.92 : 1, delay: k === 3 ? 0.1 : 0.02, echo: 0.2 }); }
  playDraw() { this.play('draw', { g: 0.5 }); }
  playSheathe() { this.play('sheathe', { g: 0.32 }); }
  playFootstep(surface, fast) { const hard = surface === 'metal' || surface === 'glass'; this.play(hard ? 'metal' : 'step', { g: (fast ? 0.34 : 0.17) * (hard ? 0.7 : surface === 'grass' ? 0.55 : 1), rate: surface === 'wood' ? 0.86 : surface === 'grass' ? 0.8 : 1, wide: 0.09, echo: 0.12 }); }
  playJump(acrobatic) { this.play(acrobatic ? 'flip' : 'jump', { g: acrobatic ? 0.5 : 0.36, echo: 0.15 }); if (acrobatic && chance(0.3)) this.play('ninja-go', { g: 0.24, echo: 0.15 }); }
  playLand(surface) { this.play('land', { g: 0.5 }); if (surface === 'metal') this.play('metal', { g: 0.5, rate: 0.8 }); }
  playDash() { this.play('dash', { g: 0.72 }); }
  playShuriken() { this.play('throw', { g: 0.6, wide: 0.1 }); }
  playPlayerHit() { this.play('hit', { g: 0.85 }); this.play('ninja-hurt', { g: 0.5, delay: 0.03 }); }
  playGrapple() { this.play('latch', { g: 0.8 }); this._tone(280, 1180, 0.26, 0.05, 1400); this._burstNoise(1900, 3, 0.2, 0.07); }
  playHook(at) { this.play('hook', { at, g: 0.8, near: 14 }); }
  playGrappleBoost() { this.play('dash', { g: 0.9, rate: 0.8 }); this._tone(190, 1650, 0.32, 0.09, 1100); this._burstNoise(720, 0.8, 0.34, 0.16); }
  // ---- steel and fighters. e: who is hit
  playSteelHit(at = null) { this.play('clash', { at, g: 0.5, echo: 0.45 }); }
  playStar(at) { this.play('star', { at, g: 0.7, near: 9 }); }
  playGuard(at) { this.play('clash', { at, g: 0.85, rate: 0.92, echo: 0.5 }); }
  playHit(e, heavy, dead) {
    const at = e.pos, V = voiceOf(e), deep = (DEEP[e.voice ?? e.type] ?? 1) * (0.97 + ((e.id * 7) % 10) * 0.006); this.play(heavy ? 'crush' : 'hit', { at, g: heavy ? 1 : 0.9 }); if (chance(0.35)) this.play('clash', { at, g: 0.14, rate: 1.1 });
    if (dead) { this.play('foe-end', { at, g: 0.75, rate: deep, delay: 0.04 }); this.play('fall', { at, g: 0.75, delay: 0.62 }); } else if (chance(0.7)) this.play(`foe-${V}-hurt`, { at, g: 0.6, rate: deep, delay: 0.03 });
  }
  // the warning before a blow: a short ring of the blade, and mostly his shout
  playEnemyTelegraph(e) { this._tone(1480, 1960, 0.14, 0.05); this.play('star', { at: e?.pos, g: 0.35, rate: 1.35 }); if (e && chance(0.75) && !(e.speaking > 0)) this.play(`foe-${voiceOf(e)}-go`, { at: e.pos, g: 0.72, rate: DEEP[e.voice ?? e.type] ?? 1, delay: 0.1 }); }
  playEnemySlash(e) { this.play('slash', { at: e.pos, g: 0.8, rate: 0.9 }); }
  playEnemyStep(e, fast) { this.play('step', { at: e.pos, g: fast ? 0.55 : 0.3, rate: 0.88, wide: 0.08, near: 4, echo: 0.15 }); }
  // somebody gets pushed out of the way
  playOof(at, sex) { this.play(`oof-${sex}`, { at, g: 0.5, near: 5 }); }

  // a click and a breath of static before somebody speaks over the radio; a cable that gives up
  playRadio() { this._burstNoise(2600, 0.7, 0.07, 0.07); this._tone(1250, 1240, 0.05, 0.018); }
  playSpark(at) { for (let i = 0; i < 7; i++) this.play('star', { at, g: 0.3 + Math.random() * 0.3, rate: 1.5 + Math.random() * 0.7, delay: 0.05 + i * 0.06 + Math.random() * 0.05 }); this._tone(120, 38, 0.7, 0.16); }

  // ------------------------------------------------------------------ made on the spot
  _tone(from, to, sec, vol, band = 0) { if (!this.awake) return; const c = this.ctx, now = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = band ? 'sawtooth' : 'triangle'; o.frequency.setValueAtTime(from, now); o.frequency.exponentialRampToValueAtTime(to, now + sec); g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + sec + 0.08); let n = o; if (band) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = band; n = o.connect(f); } n.connect(g).connect(this.near); o.start(now); o.stop(now + sec + 0.1); }
  _burstNoise(freq, q, dur, vol, type = 'bandpass') { if (!this.awake) return; const c = this.ctx, now = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, now); f.Q.value = q; g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur); s.connect(f).connect(g).connect(this.near); s.start(now, Math.random()); s.stop(now + dur + 0.02); }
  // rolling thunder: a low rumble that arrives after the flash and fades slowly
  playThunder(strength = 0.7, delay = 1.5) {
    if (!this.unlocked) return; const at = this.ctx.currentTime + delay, len = 2.6 + strength * 3, src = this.ctx.createBufferSource(), lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); src.buffer = this.noiseBuf; src.loop = true; lp.type = 'lowpass'; lp.frequency.setValueAtTime(420 - delay * 40, at); lp.frequency.exponentialRampToValueAtTime(70, at + len);
    g.gain.setValueAtTime(0.0001, at); let t = at; for (let i = 0; i < 6; i++) { t += 0.05 + Math.random() * 0.4; g.gain.linearRampToValueAtTime(0.55 * strength * (1 - i / 8) * (0.5 + Math.random() * 0.5), t); } g.gain.exponentialRampToValueAtTime(0.0001, at + len); src.connect(lp).connect(g).connect(this.amb); src.start(at); src.stop(at + len + 0.1);
  }
  // a driver who has waited long enough. near: 0 far .. 1 close
  playHorn(near = 0.6) {
    if (!this.unlocked) return; const c = this.ctx, now = c.currentTime, dur = 0.28 + Math.random() * 0.25, base = 350 + Math.random() * 60, out = c.createGain(), lp = c.createBiquadFilter(), v = 0.02 + 0.07 * near * near; lp.type = 'lowpass'; lp.frequency.value = 900 + near * 1500; out.gain.setValueAtTime(0.0001, now); out.gain.linearRampToValueAtTime(v, now + 0.02); out.gain.setValueAtTime(v, now + dur); out.gain.linearRampToValueAtTime(0.0001, now + dur + 0.05);
    for (const k of [1, 1.26]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = base * k; o.connect(lp); o.start(now); o.stop(now + dur + 0.08); } lp.connect(out).connect(this.amb);
  }
  // rain: true / false or an amount 0..1; wind: metres per second at street level; open: how much sky there is, 0 narrow street .. 1 lake
  updateAmbience(altitude, speed, isRaining, trainDist = 999, wind = 4, open = 0.4) {
    if (!this.unlocked) return; const now = this.ctx.currentTime; if (now - (this.lastAmbience ?? -1) < 0.09) return; this.lastAmbience = now; // the sound engine keeps every change in a list, so ten updates a second are plenty
    const alt = clamp(altitude / 95, 0, 1), fast = Math.min(1, speed / 35); this.canyon = clamp(1.15 - open, 0.12, 1); this.windGain.gain.setTargetAtTime(Math.min(0.5, 0.012 + 0.0045 * wind + alt * (0.12 + 0.03 * Math.min(wind, 9)) + fast * 0.16), now, 0.12); this.windFilter.frequency.setTargetAtTime(340 + alt * 420 + fast * 380, now, 0.12);
    this.cityGain.gain.setTargetAtTime(0.16 * (1 - alt * 0.4) + (trainDist < 45 ? (1 - trainDist / 45) * 0.28 : 0), now, 0.15); this.rainGain.gain.setTargetAtTime(isRaining === true ? 0.12 : 0.16 * Math.min(1, Number(isRaining) || 0), now, 0.25);
  }
}
