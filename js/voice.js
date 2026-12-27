// Voices. A line is written first and then spoken word for word, so what is heard is always what is read. Where the sound comes from, best first:
// 1. recorded: the story, the Syndicate and the scenes in the streets, made once with tools/build-voices.mjs (assets/voice)
// 2. Gemini, through the game server, for lines written just now: starts after about a third of a second, while the rest is still being made
// 3. the browser's own voices, free and always there
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RATE = 24000, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHE = /zira|aria|jenny|\bava|emma|michelle|\bsara|nancy|amber|ashley|\bcora|elizabeth|monica|\bjane|libby|sonia|natasha|clara|catherine|hazel|susan|linda|samantha|victoria|karen|moira|allison|google us english|female/i, HE = /david|\bmark|\bguy\b|andrew|brian|christopher|\beric|roger|steffan|davis|\btony|jason|\bryan|thomas|william|\bliam|connor|george|james|richard|\balex|daniel|\bfred|\btom\b|\bmale/i, CHILD = /\bana\b|maisie/i, GOOD = /natural|online|neural|premium|enhanced|google/i;
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
// the name under which a recorded line is kept
export const recordOf = (id, text) => (hash(id + '|' + text).toString(36) + hash(text + '|' + id).toString(36)).padStart(12, '0');
// how long somebody needs to read a line, in seconds
export const readTime = (text) => 1.1 + text.length * 0.055;

export class Voice {
  constructor(audio) {
    this.audio = audio; this.on = localStorage.getItem('shadow-of-chicago-voices') !== 'off'; this.server = false; this.lines = new Set(); this.records = new Set(); this.roles = new Map(); this.synth = window.speechSynthesis ?? null; this.list = [];
    if (this.synth) { this._read(); this.synth.addEventListener?.('voiceschanged', () => this._read()); } fetch('./assets/voice/voices.json').then((r) => (r.ok ? r.json() : [])).then((l) => l.forEach((k) => this.records.add(k))).catch(() => {});
  }
  _read() { const all = this.synth.getVoices().filter((v) => /^en/i.test(v.lang) && !CHILD.test(v.name)), us = all.filter((v) => /^en[-_]us/i.test(v.lang)), base = us.length ? us : all, good = base.filter((v) => GOOD.test(v.name)); this.list = good.length > 3 ? good : base; this.roles.clear(); }
  toggle() { this.on = !this.on; localStorage.setItem('shadow-of-chicago-voices', this.on ? 'on' : 'off'); if (!this.on) this.hush(); return this.on; }
  // one line. who: { id, sex, age, foe, deep, radio }. o: { mood, at: () => ({ x, y, z }), vol, started(), ended(finished) }. It loads at once; start() lets it be heard
  line(text, who, o = {}) { const l = new Line(this, text, who, o); this.lines.add(l); return l; }
  hush() { for (const l of [...this.lines]) l.stop(); }
  // voices move with the people they belong to
  update() { for (const l of this.lines) l.follow(); }
  // the browser voice that fits somebody; the same person always gets the same one
  role(who) { let r = this.roles.get(who.id); if (r) return r; const h = hash(who.id), mine = this.list.filter((v) => (SHE.test(v.name) ? 'female' : HE.test(v.name) ? 'male' : '') === who.sex), l = mine.length ? mine : this.list, v = l[h % l.length], k = GOOD.test(v?.name ?? '') ? 0.55 : 1, old = who.age > 54, young = who.age < 26; r = { v, pitch: clamp(1 + ((((h >>> 5) % 9) / 8 - 0.5) * 0.24 + (old ? -0.12 : young ? 0.08 : 0)) * k + (who.foe ? -0.42 : who.deep ? -0.28 : 0), 0.3, 1.6), rate: clamp(1.04 + (((h >>> 9) % 7) / 6 - 0.5) * 0.14 * k + (old ? -0.08 : young ? 0.05 : 0) + (who.foe || who.deep ? -0.08 : 0), 0.7, 1.4) }; this.roles.set(who.id, r); return r; }
}

class Line {
  constructor(voice, text, who, o) { Object.assign(this, { voice, text, who, o, buffers: [], sources: new Set(), next: 0, going: false, full: false, over: false, wanted: false }); const v = voice; this.key = recordOf(who.rec ?? who.id, text); this.kind = !v.on ? 'none' : v.records.has(this.key) ? 'record' : v.server && !who.recordedOnly ? 'server' : 'browser'; this.loading = this.kind === 'record' ? this._file() : this.kind === 'server' ? this._stream() : Promise.resolve(false); }
  // ---- fetching
  async _file() { try { const r = await fetch(`./assets/voice/${this.key}.ogg`); if (!r.ok) return false; const c = new OfflineAudioContext(1, 1, 48000); this._add(await c.decodeAudioData(await r.arrayBuffer())); this.full = true; return true; } catch { return false; } }
  async _stream() {
    try {
      const stop = (this.abort = new AbortController()), r = await fetch('ai/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: this.text, mood: this.o.mood, who: { id: this.who.id, sex: this.who.sex, age: this.who.age, foe: !!this.who.foe, voice: this.who.voice } }), signal: stop.signal }); if (!/octet-stream/.test(r.headers.get('content-type') || '')) { const e = (await r.json()).error; if (/quota|budget|off|bad-key|no-key|sign-in|no-model/.test(e)) this.voice.server = false; return false; }
      const read = r.body.getReader(); let rest = null, got = false; for (;;) { const { done, value } = await read.read(); if (done) break; let b = value; if (rest) { b = new Uint8Array(rest.length + value.length); b.set(rest); b.set(value, rest.length); rest = null; } if (b.length & 1) { rest = b.slice(-1); b = b.slice(0, -1); } const n = b.length >> 1; if (!n) continue; const v = new DataView(b.buffer, b.byteOffset, b.byteLength), buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: RATE }), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = v.getInt16(i * 2, true) / 32768; got = true; this._add(buf); this.first?.(); } this.full = true; this._finish(); return got;
    } catch { this.full = true; this._finish(); return this.buffers.length > 0 || this.next > 0; }
  }
  // true as soon as there is something to hear
  async arrived(ms = 2600) { if (this.kind === 'none') return true; if (this.kind === 'browser') return false; if (this.buffers.length) return true; await Promise.race([this.loading, new Promise((r) => (this.first = () => r(true))), wait(ms)]); return this.buffers.length > 0; }
  _add(buf) { if (this.over) return; if (this.going) this._schedule(buf); else this.buffers.push(buf); }
  // ---- being heard
  async start() {
    if (this.over || this.wanted) return; this.wanted = true; const A = this.voice.audio; if (this.kind === 'none') return this._quiet(); if (this.kind !== 'browser' && A.awake) { if (!this.buffers.length) await Promise.race([this.loading, new Promise((r) => (this.first = () => r(true))), wait(3200)]); if (this.over) return; if (this.buffers.length) return this._sound(); this.abort?.abort(); } if (this.over) return; if (!this._browser()) this._quiet();
  }
  _sound() {
    const A = this.voice.audio, c = A.ctx, out = (this.out = c.createGain()), W = this.who; out.gain.value = (this.o.vol ?? 1) * (this.o.at ? 1.9 : 0.95); let end = out; const chain = (n) => { end.connect(n); end = n; };
    if (W.radio) { const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), bend = c.createWaveShaper(); hp.type = 'highpass'; hp.frequency.value = 380; lp.type = 'lowpass'; lp.frequency.value = 3300; bend.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.1) * 0.8); chain(hp); chain(lp); chain(bend); } if (this.o.at) { this.pan = A.place(this.o.at(), 4.5); chain(this.pan); } end.connect(A.near); if (!W.radio) { const e = c.createGain(); e.gain.value = 0.12 * A.canyon; end.connect(e).connect(A.echo); this.echo = e; } this.end = end;
    this.going = true; this.next = c.currentTime + 0.06; const lag = (this.next - c.currentTime) * 1000; setTimeout(() => !this.over && this._begun(), lag); for (const b of this.buffers.splice(0)) this._schedule(b); this._finish();
  }
  _schedule(buf) { const c = this.voice.audio.ctx, s = c.createBufferSource(); s.buffer = buf; s.connect(this.out); if (this.next < c.currentTime + 0.01) this.next = c.currentTime + 0.05; s.start(this.next); this.next += buf.duration; this.sources.add(s); s.onended = () => this.sources.delete(s); }
  _finish() { if (!this.going || !this.full || this.over) return; clearTimeout(this.timer); this.timer = setTimeout(() => this._done(true), Math.max(0, (this.next - this.voice.audio.ctx.currentTime) * 1000)); }
  _browser() {
    const v = this.voice, s = v.synth; if (!s || !v.list.length || !v.audio.on) return false; const at = this.o.at?.(), E = v.audio.ear, vol = at ? clamp(1.18 - Math.hypot(at.x - E[0], at.y - E[1], at.z - E[2]) / 26, 0.12, 1) : 1; if (s.speaking || s.pending) s.cancel(); const u = (this.u = new SpeechSynthesisUtterance(this.text.replace(/['’]L['’]/g, 'el'))), r = v.role(this.who); if (r.v) { u.voice = r.v; u.lang = r.v.lang; } u.pitch = r.pitch; u.rate = r.rate; u.volume = vol; let on = false; const go = () => { if (!on && !this.over) { on = true; this._begun(); } }; u.onstart = go; u.onend = () => this._done(true); u.onerror = () => { if (this.over) return; if (on) this._done(false); else this._quiet(); }; setTimeout(() => !this.over && s.speak(u), 60); this.timer = setTimeout(() => this._done(true), 3500 + this.text.length * 130); /* some browsers forget to say that they are finished */ setTimeout(go, 900); return true;
  }
  _quiet() { this._begun(); clearTimeout(this.timer); this.timer = setTimeout(() => this._done(true), readTime(this.text) * 1000); }
  _begun() { if (this.heard || this.over) return; this.heard = true; if (this.who.radio || this.o.duck) this.voice.audio.duck(true); this.o.started?.(); }
  follow() { if (!this.pan || !this.o.at) return; const p = this.o.at(); if (!p) return; const q = this.pan; if (q.positionX) { q.positionX.value = p.x; q.positionY.value = p.y; q.positionZ.value = p.z; } else q.setPosition(p.x, p.y, p.z); }
  // speech is paused together with the game by stopping it: the line counts as not finished
  stop() { if (this.over) return; this.abort?.abort(); if (this.u && this.voice.synth?.speaking) this.voice.synth.cancel(); const c = this.voice.audio.ctx; if (this.out && c) { this.out.gain.setTargetAtTime(0, c.currentTime, 0.03); setTimeout(() => { for (const s of this.sources) { try { s.stop(); } catch { /* already over */ } } }, 140); } this._done(false); }
  _done(ok) { if (this.over) return; this.over = true; clearTimeout(this.timer); this.voice.lines.delete(this); if (this.who.radio || this.o.duck) this.voice.audio.duck(false); setTimeout(() => { for (const n of [this.out, this.end, this.echo, this.pan]) n?.disconnect(); }, 400); this.o.ended?.(ok); }
}

// ---- hearing the player
// with a key: a short recording that goes to the game server, which lets Gemini listen
export class Recorder {
  constructor(audio) { this.audio = audio; this.box = null; this.parts = null; }
  static get able() { return !!navigator.mediaDevices?.getUserMedia && !!window.AudioWorkletNode; }
  // part: gets every piece at once (live). Without it the whole recording is handed over by stop()
  async start(part = null) { this.want = true; this.live = part; if (!this.box) { const c = this.audio.ctx; if (!c) return false; const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); await (this.audio.micReady ??= c.audioWorklet.addModule('js/mic.js')); const node = new AudioWorkletNode(c, 'mic', { numberOfOutputs: 0 }), src = c.createMediaStreamSource(stream); src.connect(node); node.port.onmessage = (e) => { if (e.data === 'end') this.ready?.(); else if (this.live) this.live(new Uint8Array(e.data)); else this.parts?.push(new Int16Array(e.data)); }; this.box = { stream, node, src }; } if (!this.want) return false; this.parts = []; this.box.node.port.postMessage(true); return true; }
  // the recording as a small sound file in text form, '' when nothing was said
  async stop() { this.want = false; if (!this.box || !this.parts) return ''; await new Promise((r) => { this.ready = r; this.box.node.port.postMessage(false); setTimeout(r, 300); }); const p = this.parts; if (this.live) return ''; const n = p.reduce((a, b) => a + b.length, 0); this.parts = null; if (n < 5600) return ''; const b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 2, true); let o = 44; for (const a of p) for (const x of a) { v.setInt16(o, x, true); o += 2; } let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); }
  close() { this.want = false; const b = this.box; this.box = this.parts = null; if (!b) return; b.stream.getTracks().forEach((t) => t.stop()); b.src.disconnect(); b.node.port.onmessage = null; }
}
// without a key: the browser's own speech recognition (Chrome and Edge)
export class Ears {
  constructor() { this.SR = window.SpeechRecognition || window.webkitSpeechRecognition || null; this.rec = null; }
  start(show, done) { this.stop(); const r = (this.rec = new this.SR()); r.lang = 'en-US'; r.interimResults = true; r.continuous = true; let text = '', why = ''; r.onresult = (e) => { text = [...e.results].map((x) => x[0].transcript).join(' ').trim(); show(text); }; r.onerror = (e) => { why = e.error; }; r.onend = () => { if (this.rec === r) this.rec = null; done(text, why); }; try { r.start(); } catch { done('', 'busy'); } }
  stop() { try { this.rec?.stop(); } catch { /* was not running */ } }
}

// ---- a live conversation: Gemini listens and answers in its own words. The written words are those Google heard itself say, and they appear as they
// are spoken. The key stays on the game server; the browser only gets a pass for one conversation
const text64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s); };
export class LiveVoice {
  // on: { ready(), heard(text), begin(), said(text so far), complete(text), finished(), lost(why) }
  constructor(audio, on) { this.audio = audio; this.on = on; this.ws = null; this.state = 'off'; this.mic = new Recorder(audio); this.playing = new Set(); }
  _post(url, body) { return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).then((r) => r.json()).catch(() => ({ error: 'no-server' })); }
  // facts: who speaks and what is true around them. at: where they stand
  async open(facts, at) {
    this.close(); const me = (this.me = {}); this.state = 'connecting'; this.use = { audioIn: 0, audioOut: 0, textIn: 0, textOut: 0 }; this.since = performance.now(); this.wait = []; this.turn = null; const r = await this._post('ai/voice', facts); if (this.me !== me) return; if (!r.url) { this.state = 'off'; return this.on.lost(r.error || 'error'); }
    const c = this.audio.ctx; if (c) { this.out = c.createGain(); this.out.gain.value = 1.7; this.spot = this.audio.place(at, 5); const e = (this.echo = c.createGain()); e.gain.value = 0.1; this.out.connect(this.spot).connect(this.audio.near); this.spot.connect(e).connect(this.audio.echo); }
    const ws = (this.ws = new WebSocket(r.url)); ws.binaryType = 'arraybuffer'; const read = new TextDecoder(); this.end = setTimeout(() => this.me === me && this._lose('time'), (r.secs ?? 180) * 1000); this.slow = setTimeout(() => this.me === me && this.state !== 'ready' && this._lose('no-connection'), 7000);
    ws.onopen = () => ws.send(JSON.stringify({ setup: r.setup })); ws.onmessage = (e) => { if (this.me !== me) return; let m; try { m = JSON.parse(typeof e.data === 'string' ? e.data : read.decode(e.data)); } catch { return; } this._take(m); };
    ws.onclose = (e) => { if (this.me !== me) return; console.warn('Live voice ended:', e.code, e.reason || ''); if (/quota|limit|exceed/i.test(e.reason)) this.use.quota = e.reason; else if (this.state !== 'ready') this.use.plain = true; this._lose(this.use.quota ? 'quota' : this.state === 'ready' ? 'closed' : 'refused'); };
  }
  _lose(why) { this.close(); this.on.lost(why); }
  _now() { return this.audio.awake ? this.audio.ctx.currentTime : performance.now() / 1000; }
  _take(m) {
    if (m.setupComplete) { this.state = 'ready'; clearTimeout(this.slow); this.on.ready?.(); for (const w of this.wait.splice(0)) this._send(w); } const u = m.usageMetadata; if (u) { const add = (list, a, t, all) => { let au = 0; for (const d of list ?? []) if (d.modality === 'AUDIO') au += d.tokenCount || 0; this.use[a] += au; this.use[t] += Math.max(0, (all || 0) - au); }; add(u.promptTokensDetails, 'audioIn', 'textIn', u.promptTokenCount); add(u.responseTokensDetails, 'audioOut', 'textOut', u.responseTokenCount); }
    const s = m.serverContent; if (!s) return; if (s.inputTranscription?.text) { this.mine = (this.mine ?? '') + s.inputTranscription.text; this.on.heard?.(this.mine.trim()); } if (this.skip) { if (s.interrupted || s.turnComplete || s.generationComplete) this.skip = false; return; } const parts = (s.modelTurn?.parts ?? []).filter((p) => p.inlineData?.data); let T = this.turn; if (!T && (parts.length || s.outputTranscription?.text)) T = this.turn = { text: '', t0: 0, t1: 0, n: 0, open: true }; /* the first words can arrive before the first sound */ if (!T) return; for (const p of parts) this._play(T, p.inlineData); if (s.outputTranscription?.text && !T.closed) T.text += s.outputTranscription.text; if ((s.generationComplete || s.turnComplete) && T.t0 && T.open) { T.open = false; T.made = this._now(); } if (s.turnComplete) T.closed = !T.open;
  }
  _play(T, { data, mimeType }) {
    const raw = atob(data), n = raw.length >> 1, rate = +(/rate=(\d+)/.exec(mimeType || '')?.[1] ?? RATE), now = this._now(); if (!n) return; const at = Math.max(T.t1, now + (T.t0 ? 0.02 : 0.09)); if (!T.t0) T.t0 = at; T.t1 = at + n / rate; if (!this.audio.awake || !this.out) return;
    const c = this.audio.ctx, b = c.createBuffer(1, n, rate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8); d[i] = (v > 32767 ? v - 65536 : v) / 32768; } const s = c.createBufferSource(); s.buffer = b; s.connect(this.out); s.start(at); this.playing.add(s); s.onended = () => this.playing.delete(s);
  }
  // called every frame: shows as many words as have been heard by now
  update() {
    const T = this.turn; if (!T?.t0 || T.over) return; const now = this._now(), heard = now - T.t0, all = T.t1 - T.t0; if (heard < 0) return; if (!T.begun) { T.begun = true; this.audio.duck(true); this.mine = ''; this.on.begin(); } const L = T.text.length, n = !T.open ? (heard >= all ? L : Math.ceil((L * heard) / all)) : Math.min(L, Math.ceil(heard * 14)); if (n > T.n) { T.n = n; const k = n >= L ? L : T.text.lastIndexOf(' ', n); if (k > 0) this.on.said(T.text.slice(0, k).trim()); }
    if (!T.open && !T.told && (T.closed || now - T.made > 0.35)) { T.told = true; this.on.complete(T.text.trim()); } if (!T.open && heard >= all && T.told) { T.over = T.closed = true; this.audio.duck(false); this.on.said(T.text.trim()); this.on.finished(); }
  }
  // the ninja speaks: whoever is talking stops
  _quiet() { for (const s of this.playing) { try { s.stop(); } catch { /* already over */ } } this.playing.clear(); const T = this.turn; if (T && !T.over) { this.skip = T.open; T.over = T.closed = true; if (T.begun) this.audio.duck(false); } this.turn = null; }
  _send(m) { if (this.state !== 'ready') this.wait.push(m); else if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  tell(text) { this._quiet(); this._send({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } }); }
  // hold to speak. False when the microphone is not allowed
  async listen(on) { if (on) { this._quiet(); this.mine = ''; this.asked = false; try { const ok = await this.mic.start((u) => { if (!this.asked) { this.asked = true; this._send({ realtimeInput: { activityStart: {} } }); } this._send({ realtimeInput: { audio: { data: text64(u), mimeType: 'audio/pcm;rate=16000' } } }); }); return ok !== false || !this.mic.want; } catch { return false; } } await this.mic.stop(); if (this.asked) this._send({ realtimeInput: { activityEnd: {} } }); return this.asked; }
  close() {
    const ws = this.ws; this.me = this.ws = null; clearTimeout(this.end); clearTimeout(this.slow); this.mic.close(); this._quiet(); this.skip = false; if (ws) { ws.onclose = null; try { ws.close(1000); } catch { /* already gone */ } this._post('ai/voice/used', { ...this.use, secs: Math.round((performance.now() - this.since) / 1000) }); } const l = [this.out, this.spot, this.echo]; this.out = this.spot = this.echo = null; setTimeout(() => l.forEach((n) => n?.disconnect()), 200); this.state = 'off';
  }
}
