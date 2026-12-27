// Plays the story in chapters.js: small films, places to reach, people to talk to, fights, a train ride, boxes to cut, one big fight and a
// blackout. A chapter is a list of steps; the end of one step starts the next. Progress is remembered in this browser.
import * as THREE from 'three'; import { CAST, CHAPTERS } from './chapters.js'; import { Mesher, PAINT, STEEL, PLASTIC, hardMaterial } from './mesher.js'; import { ATMOSPHERE_PRESETS } from './atmosphere.js'; import { U } from './shade.js'; import { outfit } from './crowd.js';
const $ = (id) => document.getElementById(id), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, ease = (t) => t * t * (3 - 2 * t), KEY = 'shadow-of-chicago-story', wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// a black flight case with an aerial and cables: what the Syndicate puts on roofs
function boxGeometry() {
  const m = new Mesher(), dark = '#15171b', edge = '#6d747e'; m.box(0, 0.42, 0, 0.48, 0.3, 0.32, dark, PLASTIC); for (const x of [-0.47, 0.47]) for (const z of [-0.31, 0.31]) { m.box(x, 0.42, z, 0.025, 0.32, 0.025, edge, STEEL); m.box(x * 0.92, 0.06, z * 0.88, 0.05, 0.06, 0.05, '#0b0c0e', PLASTIC); } for (const y of [0.13, 0.72]) for (const z of [-0.32, 0.32]) m.box(0, y, z, 0.48, 0.018, 0.012, edge, STEEL);
  m.box(0, 0.5, 0.325, 0.3, 0.1, 0.008, '#23272e', PLASTIC); for (let i = 0; i < 5; i++) m.box(-0.22 + i * 0.11, 0.3, 0.327, 0.03, 0.03, 0.01, '#3a4048', STEEL); m.tube([0.3, 0.7, -0.18], [0.3, 2.25, -0.18], 0.022, 0.012, 8, edge, STEEL); for (const [y, l] of [[1.45, 0.34], [1.72, 0.27], [1.98, 0.2]]) m.beam([0.3 - l, y, -0.18], [0.3 + l, y, -0.18], 0.016, 0.016, edge, STEEL); for (const [a, b] of [[[-0.48, 0.3, 0.1], [-0.86, 0.02, 0.36]], [[-0.86, 0.02, 0.36], [-1.5, 0.02, 0.24]], [[0.48, 0.28, 0], [0.95, 0.02, -0.3]], [[0.95, 0.02, -0.3], [1.7, 0.02, -0.12]]]) m.tube(a, b, 0.024, 0.024, 6, '#0c0d10', PLASTIC); return m.geometry();
}

export class Story {
  constructor(game, voice) {
    Object.assign(this, { game, voice, on: false, ch: 0, step: null, i: -1, lines: [], cur: null, film: null, squad: [], marks: [], check: null, time: 0, down: 0, busy: false, dark: 0, darkTo: 0 }); try { this.saved = { ch: 0, open: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { this.saved = { ch: 0, open: 0 }; } this.v = new THREE.Vector3(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3();
    this.el = { goal: $('objective'), title: $('objective-title'), text: $('objective-text'), hint: $('objective-hint'), timer: $('objective-timer'), sub: $('subtitle'), who: $('subtitle-who'), line: $('subtitle-line'), film: $('film'), card: $('chapter-card'), num: $('chapter-num'), name: $('chapter-name'), motto: $('chapter-line'), stats: $('chapter-stats'), done: $('chapter-buttons'), boss: $('boss-bar'), bossName: $('boss-name'), bossFill: $('boss-fill'), marks: $('waypoints') };
    // the boxes wait below the city until they are needed, so nothing has to be built in the middle of a fight
    const geo = boxGeometry(), mat = hardMaterial(), led = new THREE.SphereGeometry(0.045, 10, 8); this.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2418').multiplyScalar(3) }); this.boxes = [0, 1, 2].map(() => { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat), l = new THREE.Mesh(led, this.lamp), l2 = new THREE.Mesh(led, this.lamp); m.castShadow = m.receiveShadow = true; l.position.set(0.3, 2.28, -0.18); l2.position.set(0.18, 0.5, 0.335); l2.scale.setScalar(0.6); g.add(m, l, l2); g.visible = false; g.position.y = -60; game.scene.add(g); return { g, lights: [l, l2], hits: 0, cut: true, solid: { x: 0, z: 0, yaw: 0, hw: 0.5, hd: 0.34, y0: 0, y1: 0.76, dx: 0, dz: 0, dyaw: 0, dy: 0, tag: 'box', surface: 'metal', grapple: false } }; });
    addEventListener('keydown', (e) => { if (!this.on || game.mode !== 'playing' || e.repeat) return; if (this.film && !this.busy && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); this.skip(); } });
  }
  _save(ch) { this.saved = { ch, open: Math.max(this.saved.open, Math.min(ch, CHAPTERS.length - 1)), done: this.saved.done || ch >= CHAPTERS.length }; if (ch >= CHAPTERS.length) this.saved.ch = 0; localStorage.setItem(KEY, JSON.stringify(this.saved)); this.onSaved?.(); }

  // ------------------------------------------------------------------ chapters
  async start(n = this.saved.ch) {
    const g = this.game, C = CHAPTERS[(this.ch = clamp(n, 0, CHAPTERS.length - 1))], turn = (this.turn = {}); this._clear(); this.on = this.busy = true; this.over = false; g.enemies.clear(true); $('hud').classList.add('story'); if (n === 0 || !this.time) { this.time = 0; this.down = 0; this.kills0 = g.enemies.defeatedCount; } g.ninja.enabled = false; g.enemies.blind = 1e9; g.stage.stop(); g.speech.clear(); g.talk.close(false); g.hud.setVisible(false);
    this._card(`CHAPTER ${this.ch + 1}`, C.title, C.line); const shown = performance.now(); await wait(g.manual ? 0 : 750); if (this.turn !== turn) return; await this._light(C.time, C.moon); if (this.turn !== turn) return; this._go(C.start); g.life.crowded = C.people ?? 0.8; g.life.traffic = Math.max(0.6, C.people ?? 1); g.life.populate(g.ninja.position); this._dez(C.dez); g.ninja.health = 100; g.ninja.stamina = 100; if (!g.manual) await wait(Math.max(300, 3300 - (performance.now() - shown))); if (this.turn !== turn) return; this._save(this.ch); this.el.card.classList.remove('on'); this.busy = false; this.i = -1; this._next();
  }
  // back to walking around freely
  leave() { if (!this.on) return; $('hud').classList.remove('story'); this.turn = null; this._clear(); this.on = this.busy = this.over = false; const g = this.game; g.enemies.clear(false); g.hud.goals = []; this._fresh(); g.life.crowded = g.life.traffic = 1; g.enemies.blind = 3; g.ninja.enabled = g.mode === 'playing'; this.el.card.classList.remove('on'); g.hud.setVisible(g.mode !== 'title'); }
  _clear() { const g = this.game; this.lines.length = 0; this.cur = this.ready = null; this.voice.hush(); this._sub(null); this._filmOff(); this.step = null; this.marks.length = 0; this._goal(null); if (this.squad.length) g.enemies.release(this.squad); this.squad = []; this.boss = null; this.el.boss.classList.add('hidden'); for (const b of this.boxes) { b.g.visible = false; b.g.position.y = -60; b.cut = true; } g.life.extra.length = 0; g.life.dismiss(); this.dez = null; this.darkTo = 0; if (this.dark) this._lights(0); this.train = null; }
  _fresh() { this._moon(1); this.lit = null; this.moon = 1; }
  async _light(id, moon = 1) { const g = this.game, A = g.atmosphere, i = ATMOSPHERE_PRESETS.findIndex((p) => p.id === id); A.rainOverride = null; if (A.presetIndex !== i || !this.lit) { await g.light(i); this.lit = { glow: U.uGlow.value, lamp: U.uLamp.value.clone(), sun: A.sun.intensity, env: g.scene.environmentIntensity }; } this._moon(moon); }
  // a brighter moon, so that roofs can be played on
  _moon(k) { const A = this.game.atmosphere, L = this.lit; if (!L || (this.moon ?? 1) === k) return; this.moon = k; A.sun.intensity = A.sunFar.intensity = L.sun * k; this.game.scene.environmentIntensity = L.env * (1 + (k - 1) * 0.42); A.relight(); }
  _go([x, y, z, yaw]) { const n = this.game.ninja; n.teleport(x, y, z, yaw); n.cameraPitch = 0.12; n.keys.clear(); this.check = [x, y, z, yaw]; }
  _dez(d) { if (!d) return; const [x, z] = d.at; this.dez = this.game.life.invite({ kind: 'man_2', x, y: d.y ?? 0.15, z, yaw: d.yaw, pose: d.pose ?? null }); Object.assign(this.dez, outfit('man_2', () => 0.02)); /* always the same brown jacket */ this.dez.mind = { id: 'dez', p: { name: 'Dez', age: 64, job: 'doorman at the Chicago Theatre', mood: 'tired', goal: 'going home', quirk: 'very polite, even when terrified', brave: 0.5, chatty: 0.8, films: false }, saw: [], said: [], speak: 0 }; }
  _card(num, name, motto, stats = '') { const E = this.el; E.num.textContent = num; E.name.textContent = name; E.motto.textContent = motto; E.stats.textContent = stats; E.done.classList.add('hidden'); E.card.classList.add('on'); }

  // ------------------------------------------------------------------ steps
  _next() {
    const g = this.game, C = CHAPTERS[this.ch], old = this.step; if (old?.do === 'scene') { this._filmOff(); g.enemies.blind = 0.6; } if (old?.do === 'boss') { this.el.boss.classList.add('hidden'); } this.i++; const s = (this.step = C.steps[this.i] ?? null); if (this.film) this._filmOff(); this.t = 0; this.marks.length = 0; this.train = null; if (!s) return this._chapterDone(); const P = g.ninja.position; if (g.ninja.grounded && !g.ninja.platform && s.do !== 'ride') this.check = [P.x, P.y, P.z, g.ninja.facingYaw];
    if (s.dez && this.dez) this.dez.story.pose = s.dez; if (s.dark !== undefined) this.darkTo = s.dark && s.do !== 'scene' ? 1 : this.darkTo; this._goal(s.goal ? s : null); if (s.lines && s.do !== 'talk' && s.do !== 'scene') this.say(s.lines); this['_' + s.do + 'On']?.(s);
  }
  async _chapterDone() {
    const g = this.game, turn = this.turn, n = this.ch + 1; this.busy = true; this._save(n); await wait(g.manual ? 0 : 900); if (this.turn !== turn) return; const secs = Math.round(this.time), beaten = g.enemies.defeatedCount - (this.kills0 || 0); if (n < CHAPTERS.length) { this.busy = false; return this.start(n); }
    g.ninja.enabled = false; g.hud.setVisible(false); this._card('THE END', 'LIGHTS OUT', 'Chicago sleeps. Most of it.', `${clock(secs)} minutes · ${beaten} fighters beaten · knocked down ${this.down} ${this.down === 1 ? 'time' : 'times'}`); this.el.done.classList.remove('hidden'); document.exitPointerLock?.(); this.over = true;
  }
  // ---- a small film
  _sceneOn(s) {
    /* what was still to be said belongs to the time before the film */ this.lines.length = 0; this.ready = null; if (this.cur) { const c = this.cur; this.cur = null; c.line.stop(); this._sub(null); } this.rest = 0.25; const g = this.game, L = s.lines ?? [], est = (l) => 0.5 + l[1].length / 12.5, all = L.reduce((a, l) => a + est(l), 0), sum = s.shots.reduce((a, q) => a + q.secs, 0), cue = L.length > 1 && L.length === s.shots.length; this.film = { s, i: 0, t: 0, said: 0, cue, len: s.shots.map((q, i) => (cue ? Math.max(q.secs * 0.6, est(L[i])) : q.secs * clamp(all / sum, 1, 2.2))) }; g.ninja.enabled = false; setTimeout(() => this.film?.s === s && this._room()); g.ninja.keys.clear(); g.enemies.blind = 1e9; g.hud.setVisible(false); this.el.film.classList.add('on'); if (s.put) this._go(s.put); if (s.box) this._box(0, s.box, 1.7); const nx = CHAPTERS[this.ch].steps[this.i + 1]; if ((s.squad || s.boss || nx?.do === 'cut') && nx?.squad && !this.squad.length) this._muster(nx.squad); if (nx?.do === 'cut') nx.boxes.forEach((p, i) => this._box(i, p, nx.hits ? 1.7 : 1)); if (s.lightsOn) this.darkTo = 0; this.say(s.lines);
  }
  _filmOff() { if (!this.film) return; this.film = null; const g = this.game; g.ninja.bodyPivot.visible = true; this.el.film.classList.remove('on'); g.ninja.enabled = g.mode === 'playing'; g.hud.setVisible(true); g.camera.fov = 60; }
  // a line that was cut off by the menu is said again afterwards
  quiet() { const c = this.cur; if (c && !c.over) this.lines.unshift([c.id, c.text, c.mood]); this.cur = this.ready = null; this._sub(null); }
  skip() { this.lines.length = 0; this.cur = this.ready = null; this.voice.hush(); this._sub(null); if (this.film) { if (this.film.s.dark) this.darkTo = 1; this._next(); } }
  // one line for each camera move: the picture changes with the speaker. Otherwise the moves share the time the lines need
  _sceneRun(s, dt) { const F = this.film, shot = s.shots[F.i]; F.t += dt; if (s.dark && F.i === s.shots.length - 1 && F.t > 1.5) this.darkTo = 1; if (F.i < s.shots.length - 1) { if (F.cue ? F.said > F.i + 1 || F.t > F.len[F.i] * 2 + 3 : F.t >= F.len[F.i]) { F.i++; F.t = 0; this._room(); } } else if (!this.cur && !this.lines.length && F.t > shot.secs * 0.6) this._next(); }
  // nobody walks through the picture: at a cut, passers-by near the ninja and the camera are gone
  _room() { const F = this.film, P = this.game.ninja.position, q = F.talk ? null : F.s.shots[F.i], near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r; this.game.life.pedestrians = this.game.life.pedestrians.filter((p) => p.story || !(near(p, P.x, P.z, 7) || (q && (near(p, q.from[0], q.from[2], 4) || near(p, q.to[0], q.to[2], 4))) || (F.talk && near(p, this.dez.x, this.dez.z, 5)))); }
  _talkRun(s, dt) { const F = this.film; if (!F) return; F.t += dt; if (!this.cur && !this.lines.length && F.t > 1) { if (this.dez) this.dez.story.pose = null; this._next(); } }
  // the camera of a film. Runs after the ninja's own
  _camera(camera) {
    const F = this.film, n = this.game.ninja; if (!F) return; const spot = (w, up, o) => (w === 'ninja' ? o.set(n.position.x, n.visualY + (up ?? 1.4), n.position.z) : w === 'boss' && this.boss ? o.set(this.boss.pos.x, this.boss.pos.y + (up ?? 1.5), this.boss.pos.z) : o.fromArray(w)); let fov = 46; if (F.talk) { const q = this.dez, dx = q.x - n.position.x, dz = q.z - n.position.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, k = ease(Math.min(1, F.t / 14)), side = F.side; this.a.set(q.x - fx * lerp(1.75, 1.35, k) + fz * 0.62 * side, q.y + 1.62, q.z - fz * lerp(1.75, 1.35, k) - fx * 0.62 * side); this.b.set(q.x, q.y + 1.52, q.z); fov = 38; } else { const s = F.s.shots[F.i], k = F.t / F.len[F.i], e = k < 1 ? ease(k) * 0.55 + k * 0.45 : 1 + Math.min(0.12, (k - 1) * 0.12), own = (o) => { const c = Math.cos(n.facingYaw), q = Math.sin(n.facingYaw), [r, u, b] = [o.x, o.y, o.z]; return o.set(n.position.x - c * r - q * b, n.visualY + u, n.position.z + q * r - c * b); }; this.a.fromArray(s.from).lerp(this.b.fromArray(s.to), e); if (s.rel) own(this.a); spot(s.at, s.up, this.b); if (s.rel && Array.isArray(s.at)) own(this.b); if (s.at2) this.b.lerp(spot(s.at2, s.up, this.v), clamp(e, 0, 1)); fov = s.fov ?? 48; }
    camera.position.copy(this.a); camera.lookAt(this.b); camera.fov = fov; camera.updateProjectionMatrix(); if (F.talk) n.bodyPivot.visible = Math.hypot(n.position.x - camera.position.x, n.position.z - camera.position.z) > 1.5;
  }
  // ---- reach a place
  _goRun(s) { const P = this.game.ninja.position, d = Math.hypot(P.x - s.at[0], P.z - s.at[2]); this._mark(0, s.at[0], s.at[1] + 1.6, s.at[2]); if (s.climb) { this._mark(0, s.at[0], Math.min(s.at[1] + 3, P.y + 90), s.at[2]); if (this.game.ninja.grounded && P.y > this.check[1] + 30) this.check = [P.x, P.y, P.z, this.game.ninja.facingYaw]; for (const [y, l] of s.say ?? []) if (P.y > y && !(this.said ??= new Set()).has(y)) { this.said.add(y); this.say([l]); } } if (d < s.r && (s.minY === undefined || P.y > s.minY) && (s.maxY === undefined || P.y < s.maxY) && this.game.ninja.grounded) this._next(); }
  // ---- talk to Dez
  canTalk(q) { return this.step?.do === 'talk' && q === this.dez && !this.film; }
  greet() { const g = this.game, s = this.step, q = this.dez, n = g.ninja; if (!this.canTalk(q)) return; this.film = { s, t: 0, talk: true, side: 1 }; const w = g.city.world; for (const side of [1, -1]) { const dx = q.x - n.position.x, dz = q.z - n.position.z, l = Math.hypot(dx, dz) || 1, c = { x: q.x - (dx / l) * 1.75 + (dz / l) * 0.62 * side, y: q.y + 1.62, z: q.z - (dz / l) * 1.75 - (dx / l) * 0.62 * side }, h = w.raycast({ x: q.x, y: q.y + 1.55, z: q.z }, { x: (c.x - q.x) / 1.86, y: 0, z: (c.z - q.z) / 1.86 }, 1.9, { thin: true }); if (!h) { this.film.side = side; break; } } n.facingYaw = Math.atan2(q.x - n.position.x, q.z - n.position.z); n.enabled = false; n.keys.clear(); g.hud.setVisible(false); this.el.film.classList.add('on'); this.dez.story.pose = 'talk'; this._room(); this.say(s.lines); }
  _talkOn() { if (this.dez) this.dez.story.pose = null; }
  // ---- fights
  _muster(list) { const g = this.game, E = g.enemies.enlist(list, g.ninja.position); this.squad.push(...E); const b = E.find((e) => e.boss); if (b) this.boss = b; return E; }
  _fightOn(s) { if (!this.squad.some((e) => e.state !== 'dead')) this._muster(s.squad); this.game.enemies.rouse(this.squad); this.game.enemies.blind = 0; this.total = this.squad.length; }
  _alive() { return this.squad.filter((e) => e.state !== 'dead'); }
  _hunt() { const P = this.game.ninja.position, l = this._alive().map((e) => [e.pos.distanceTo(P), e]).sort((a, b) => a[0] - b[0]); if (l.length && (l[0][0] > 16 || Math.abs(l[0][1].pos.y - P.y) > 4)) this._mark(0, l[0][1].pos.x, l[0][1].pos.y + 1.4, l[0][1].pos.z); return l; }
  _fightRun(s) { const left = this._hunt().length; this._count(this.total - left, this.total); if (!left) { this.squad.length && this._bye(); this._next(); } }
  // fighters who are done go back to their own streets once nobody looks
  _bye() { const gone = this.squad; this.squad = []; setTimeout(() => this.game.enemies.release(gone), this.game.manual ? 0 : 6000); }
  // ---- the big one
  _bossOn(s) { const g = this.game; if (!this.boss) { this._box(0, s.box, 1.7); this._muster(s.squad); } this.boss.boss.onPhase = (n) => { const p = s.phases[n - 1]; if (!p) return; this.say([p.line]); this.flash(); g.enemies.rouse(this._muster(p.help)); }; this.bossHp = 1; this.el.bossName.textContent = this.boss.arch.name; this.el.boss.classList.remove('hidden'); g.enemies.rouse(this.squad); g.enemies.blind = 0; }
  _bossRun() { const b = this.boss, hp = clamp(b.hp / b.maxHp, 0, 1); if (hp !== this.bossHp) { this.bossHp = hp; this.el.bossFill.style.width = `${(hp * 100).toFixed(1)}%`; } if (b.state === 'dead') { this.flash(); for (const e of this._alive()) this.game.enemies.vanish(e, this.game.ninja); this.boss = null; this._bye(); this._next(); } }
  // lightning over the lake
  flash() { this.bolt = 1; this.game.audio.playThunder(1, 0.5); }
  // ---- cut the boxes
  _box(i, [x, y, z], size = 1) { const b = this.boxes[i], g = b.g; g.position.set(x, y, z); g.rotation.y = i * 1.9 + 0.4; g.scale.setScalar(size); g.visible = true; g.updateMatrixWorld(true); b.cut = false; b.hits = 0; for (const l of b.lights) l.visible = true; const s = b.solid; s.x = x; s.z = z; s.yaw = g.rotation.y; s.y0 = y; s.y1 = y + 0.76 * size; s.hw = 0.5 * size; s.hd = 0.34 * size; const X = this.game.life.extra; if (!X.includes(s)) X.push(s); return b; }
  _cutOn(s) { this.game.life.extra.length = 0; s.boxes.forEach((p, i) => this._box(i, p, s.hits ? 1.7 : 1)); this.left = s.secs ?? 0; this.cuts = 0; if (s.squad && !this.squad.length) this._muster(s.squad); this.game.enemies.blind = Math.min(this.game.enemies.blind, 1); }
  _cutRun(s, dt) {
    const n = s.boxes.length; for (let i = 0; i < n; i++) { const b = this.boxes[i]; if (!b.cut) this._mark(i, b.g.position.x, b.g.position.y + 1.5, b.g.position.z); } this._count(this.cuts, n); if (s.secs) { this.left -= dt; this._timer(this.left); if (this.left <= 0) return this._late(s); } if (this.cuts === n && !this.cur && !this.lines.length) { this._bye(); this._next(); }
  }
  // the sword came down at pos: is there a box? true when something was hit
  slashed(pos, yaw) {
    if (this.step?.do !== 'cut' || this.film) return false; const s = this.step; for (let i = 0; i < s.boxes.length; i++) { const b = this.boxes[i], q = b.g.position; if (b.cut || Math.abs(q.y - pos.y) > 2.2) continue; const dx = q.x - pos.x, dz = q.z - pos.z, d = Math.hypot(dx, dz); if (d > 2.7 + (b.g.scale.x - 1) * 0.5 || (d > 0.8 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < 0.2)) continue; const n = this.game.ninja, top = this.v.set(q.x, q.y + 0.6 * b.g.scale.y, q.z); n._spawnSmokeBurst(top, 20, '#ffb84a'); this.game.audio.playGuard(top); if (++b.hits >= (s.hits ?? 1)) { b.cut = true; for (const l of b.lights) l.visible = false; this.game.audio.playSpark(top); n._spawnSmokeBurst(top, 16, '#8fe6ff'); const l = s.after?.[this.cuts++]; if (l?.length) { this.lines.length = 0; this.say(l); } if (s.dark) this.darkTo = 0.35; } return true; } return false;
  }
  async _late(s) { this._again(s.late, 'Once more.'); }
  // the step starts over from its own beginning
  async _again(name, line) { if (this.busy) return; const g = this.game, turn = this.turn, i = this.i; this.busy = true; this.down++; g.ninja.enabled = false; g.enemies.blind = 1e9; this._card('', name, line); await wait(g.manual ? 0 : 2300); if (this.turn !== turn) return; const C = CHAPTERS[this.ch]; g.enemies.release(this.squad); this.squad = []; this.boss = null; this._go(i > 1 && this.check ? this.check : C.start); if (C.steps[i].do === 'cut' && C.steps[i].secs) this._go(C.start); g.ninja.health = 100; this.el.card.classList.remove('on'); this.busy = false; g.ninja.enabled = g.mode === 'playing'; this.i = i - 1; this.step = null; this.lines.length = 0; this.cur = null; this._next(); }
  // ---- the train
  _rideOn(s) { this.ridden = 0; this.boarded = false; this.train = this.game.life.callTrain(s.from[0], s.from[1]); }
  _rideRun(s, dt) { const n = this.game.ninja, on = n.platform?.tag === 'train'; if (on) { if (!this.boarded) { this.boarded = true; this.lines.length = 0; this.say(s.aboard); } this.ridden += dt; } else if (this.train) { const c = this.train.cars, P = n.position; let best = null, bd = 1e9; for (const q of c) { const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd) { bd = d; best = q; } } if (best) this._mark(0, best.x, best.y1 + 1, best.z); if (n.grounded && P.y < 3 && bd > 120) this.train = this.game.life.callTrain(s.from[0], s.from[1]); } if (this.boarded) this._count(Math.floor(this.ridden), s.secs, 's'); if (this.ridden >= s.secs && !this.cur && !this.lines.length) this._next(); }
  // ---- the way home
  async _glideOn(s) { const turn = this.turn; this.lit = null; this.moon = 1; this.busy = true; this._card('', '', ''); await wait(this.game.manual ? 0 : 800); if (this.turn !== turn) return; await this._light(s.time); if (this.turn !== turn) return; this.el.card.classList.remove('on'); this.busy = false; this.game.ninja.enabled = this.game.mode === 'playing'; this._goal(s); this.game.enemies.blind = 1e9; this.high = this.game.ninja.position.y; }
  _glideRun() { const n = this.game.ninja; if (n.grounded && !n.platform && n.position.y < 30) this._next(); }
  _sayRun() { if (!this.cur && !this.lines.length && this.t > 1) this._next(); }

  // ------------------------------------------------------------------ words
  say(list) { for (const l of list ?? []) this.lines.push(l); }
  // the words are on the screen exactly as long as they are heard. The next line is fetched while this one is spoken
  _line([id, text, mood]) { const n = { id, who: CAST[id], text, mood, t: 0, over: false }; n.line = this.voice.line(text, n.who, { mood, started: () => { if (this.cur !== n) return; if (this.film) this.film.said++; this._sub(n.who, text); if (n.who.radio && this.heard !== id) this.game.audio.playRadio(); this.heard = id; }, ended: () => { n.over = true; } }); return n; }
  _sub(who, text) { const E = this.el; E.sub.classList.toggle('on', !!who); if (who) { E.who.textContent = who.name; E.line.textContent = text; } }
  _talk(dt) {
    if (this.game.talk.person) return; const c = this.cur; // in a conversation the radio waits
    if (c) { c.t += dt; if (c.over || c.t > 6 + c.text.length * 0.15) { if (!c.over) c.line.stop(); this.cur = null; this.rest = c.who.radio ? 0.2 : 0.32; this._sub(null); } return; } if (this.rest > 0 && (this.rest -= dt) > 0) return; const l = this.lines.shift(); if (!l) return;
    const n = (this.cur = this.ready?.text === l[1] && !this.ready.over ? this.ready : this._line(l)); this.ready = this.lines[0] ? this._line(this.lines[0]) : null; n.line.start();
  }

  // ------------------------------------------------------------------ on the screen
  _goal(s) { const E = this.el; E.goal.classList.toggle('hidden', !s); if (!s) return; E.title.textContent = `CHAPTER ${this.ch + 1} · ${CHAPTERS[this.ch].title}`; E.text.textContent = s.goal; E.hint.textContent = s.hint ?? ''; E.timer.textContent = ''; E.timer.classList.remove('hurry'); this.shownN = ''; }
  _count(n, of, unit = '') { const t = `${n}${unit} / ${of}${unit}`; if (t === this.shownN) return; this.shownN = t; this.el.text.textContent = `${this.step.goal}  ${t}`; }
  _timer(s) { const t = clock(Math.max(0, Math.ceil(s))); if (t === this.shownT) return; this.shownT = t; this.el.timer.textContent = t; this.el.timer.classList.toggle('hurry', s < 45); }
  _mark(i, x, y, z) { (this.marks[i] ??= { p: new THREE.Vector3() }).p.set(x, y, z); this.marks[i].t = this.game.life.time; }
  _waypoints(camera, dt) {
    const W = innerWidth, H = innerHeight, R = this.el.marks, P = this.game.ninja.position, now = this.game.life.time, hide = !!this.film || this.busy || !!this.game.talk.person; for (let i = 0; i < 3; i++) { let el = R.children[i]; if (!el) { el = document.createElement('div'); el.className = 'waypoint'; el.innerHTML = '<i></i><b></b>'; R.appendChild(el); } const m = this.marks[i], on = !hide && !!m && now - m.t < 0.5, d = on ? P.distanceTo(m.p) : 0, show = on && d > 4.5; if (el.on !== show) { el.on = show; el.classList.toggle('on', show); } if (!show) continue; const v = this.v.copy(m.p).project(camera), back = v.z > 1; let x = v.x, y = v.y; if (back) { x = -x; y = -Math.abs(y) - 0.2; } const k = Math.max(Math.abs(x) / 0.9, (y > 0 ? y / 0.72 : -y / 0.62), back ? 1.001 : 0); if (k > 1) { x /= k; y /= k; } const X = ((x * 0.5 + 0.5) * W).toFixed(1), Y = ((-y * 0.5 + 0.5) * H).toFixed(1); el.style.transform = `translate(${X}px, ${Y}px) translate(-50%, -50%)`; el.classList.toggle('edge', k > 1); const t = `${Math.round(d)} m`; if (el.label !== t) { el.label = t; el.lastChild.textContent = t; } }
    this.game.hud.goals = hide ? [] : this.marks.filter((m) => m && now - m.t < 0.5).map((m) => m.p);
  }

  // ------------------------------------------------------------------ the lights of the city: 0 on, 1 out
  _lights(k) { this.dark = k; const L = this.lit; if (!L) return; U.uGlow.value = L.glow * (1 - k); U.uLamp.value.copy(L.lamp).multiplyScalar(1 - k); }
  _blackout(dt) {
    if (this.dark !== this.darkTo) { const step = dt * (this.darkTo > this.dark ? 1.5 : 0.24); let k = Math.abs(this.darkTo - this.dark) <= step ? this.darkTo : this.dark + Math.sign(this.darkTo - this.dark) * step; const was = Math.round(this.dark * 4); this._lights(k); if (this.darkTo > k && Math.random() < dt * 14) { const q = Math.random() * 0.8; U.uGlow.value = this.lit.glow * q; U.uLamp.value.copy(this.lit.lamp).multiplyScalar(q); } if (Math.round(k * 4) !== was || k === this.darkTo) { this.game.city.landmarks.applyAtmosphere({ glow: U.uGlow.value }); if (k === this.darkTo) this.game.atmosphere.relight?.(); } }
    if (this.bolt > 0) { this.bolt -= dt * 1.6; U.uFlash.value = this.bolt > 0 ? (this.bolt > 0.8 || (this.bolt < 0.62 && this.bolt > 0.44) ? 1 : 0.25) * this.bolt : 0; }
  }
  // where to wake up after being knocked down
  safe() { return this.check ? [...this.check] : null; }

  update(dt, camera) {
    this.game.stage.hold = this.game.minds.talking ? true : this.on && (this.busy || !!this.film || !!this.cur || !!this.lines.length); if (!this.on) return; const g = this.game, n = g.ninja, s = this.step; if (!this.busy && !this.film) this.time += dt; this._blackout(dt); this.lamp.color.setRGB(Math.sin(g.life.time * 7) > -0.2 ? 6 : 0.5, 0.18, 0.1); if (this.film || this.busy) n.enabled = false; if (this.busy) { this._camera(camera); this._waypoints(camera, dt); return; } if (!s) return; this.t += dt; this._talk(dt);
    if (n.escape && !this.fell) { this.fell = true; this.down++; g.enemies.heal(this._alive()); } else if (!n.escape) this.fell = false; if (s.floor && !this.film && n.position.y < s.floor - 6 && (n.grounded || n.position.y < s.floor - 45) && !this.busy) this._back(); this[`_${s.do}Run`]?.(s, dt); if (this.film) this._camera(camera); this._waypoints(camera, dt);
  }
  // fell off the roof: a breath of smoke, and back on it
  async _back() { const g = this.game, turn = this.turn; this.busy = true; this._card('', 'NOT YET', 'Back up.'); this.down++; await wait(g.manual ? 0 : 900); if (this.turn !== turn) return; const c = this.check; this._go(c && c[1] > (this.step?.floor ?? 0) - 6 ? c : CHAPTERS[this.ch].steps.find((q) => q.put).put); g.ninja.health = Math.max(60, g.ninja.health); g.enemies.heal(this._alive()); this.el.card.classList.remove('on'); this.busy = false; g.ninja.enabled = g.mode === 'playing'; }
}
