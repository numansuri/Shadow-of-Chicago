// Who speaks when. Everything said in the streets goes through here: one small scene at a time. The words appear over somebody's head at the moment
// their voice starts, stay until it is over, and only then the next person answers. Speakers stand still and look at whom they talk to.
import * as THREE from 'three'; import { PEOPLE } from './crowd.js'; import { VOICE } from './lines.js';
// small talk makes room for something that has just happened; whoever else is speaking may finish
const RANK = { street: 1, event: 2, foe: 2 }, GAP = 0.16, FAR = 24;
export class Stage {
  constructor(game, voice, bubbles) { Object.assign(this, { game, voice, bubbles, scene: null, hold: false, last: -99, t: 0 }); this.v = new THREE.Vector3(); this.o = new THREE.Vector3(); this.d = new THREE.Vector3(); }
  get busy() { return !!this.scene; }
  // head of a pedestrian or a fighter
  head(who, o = {}) { const foe = !!who.arch, p = foe ? who.pos : who; o.x = p.x; o.y = p.y + (foe ? 1.72 * who.arch.scale : (PEOPLE[who.kind].tall - 0.12) * who.scale); o.z = p.z; return o; }
  // can the player see this person right now?
  sees(who, max = FAR) { const c = this.game.camera, h = this.head(who); this.v.set(h.x, h.y, h.z); const far = this.v.distanceTo(c.position); if (far > max) return false; this.o.copy(c.position); this.d.copy(this.v).sub(this.o).divideScalar(far || 1); this.v.project(c); if (this.v.z > 1 || Math.abs(this.v.x) > 0.93 || Math.abs(this.v.y) > 0.95) return false; return !this.game.city.world.raycast(this.o, this.d, far - 0.5, { thin: false }); }
  who(q) { if (q.arch) return { id: 'foe' + (q.id % 4), sex: 'male', age: 35, foe: true }; const m = this.game.minds.mind(q), v = VOICE[q.kind]; return { id: m.id + m.p.name, rec: v, voice: v, sex: PEOPLE[q.kind].sex, age: m.p.age }; }
  // lines: [{ who, say, mood, act, to }]. False when somebody more important is speaking
  play(lines, kind = 'street', done = null) {
    if (this.hold || !lines.length) return false; if (this.scene) { if (RANK[this.scene.kind] >= RANK[kind]) return false; this.stop(); } const S = (this.scene = { lines, kind, i: -1, cur: null, wait: 0, done, cast: [...new Set(lines.map((l) => l.who))] }); this._load(0); this._load(1); this._next(S); return true;
  }
  // fetch the voice of a line, so that it can start without delay
  prepare(l) { const q = l.who; return (l.voice ??= this.voice.line(l.say, this.who(q), { mood: l.mood, at: () => this.head(q, (l.at ??= {})), started: () => { const S = this.scene; if (S?.cur !== l) return; l.on = true; l.bubble = this.bubbles.show(q, l.say, { name: q.arch ? '' : this.game.minds.mind(q).p.name, foe: !!q.arch }); this._stand(S, l); l.begin?.(); }, ended: () => { const S = this.scene; if (S?.cur !== l) return; this.bubbles.end(l.bubble); S.wait = l.to === 'phone' ? 1.1 : GAP; S.cur = null; } })); }
  _load(i) { const l = this.scene?.lines[i]; if (l) this.prepare(l); }
  _next(S) { S.i++; const l = S.lines[S.i]; if (!l) return this._end(true); this._load(S.i); this._load(S.i + 1); S.cur = l; if (S.kind !== 'foe') this._stand(S, l); l.voice.start(); }
  // the speaker does what fits the words; those who listen look at the speaker
  _stand(S, l) { if (S.kind === 'foe') return; for (const q of S.cast) { if (q.cross || q.fear > 0 || q === this.game.minds.talking) continue; if (q === l.who) { const to = l.to; q.act = { kind: l.act ?? 'talk', t: 30, at: l.act === 'point' && l.at2 ? l.at2 : to && to !== 'ninja' && to !== 'phone' ? [to.x, to.z] : undefined }; } else q.act = { kind: 'stare', t: 30, at: l.to === 'ninja' && l.who.mate !== q ? undefined : [l.who.x, l.who.z] }; } }
  _end(ok) { const S = this.scene; this.scene = null; this.last = this.t; if (S.kind !== 'foe') for (const q of S.cast) if (q.act) q.act.t = Math.min(q.act.t, 0.9 + Math.random() * 1.4); S.done?.(ok); }
  stop() { const S = this.scene; if (!S) return; const l = S.cur; S.cur = null; for (const q of S.lines) q.voice?.stop(); if (l) this.bubbles.end(l.bubble); this._end(false); }
  update(dt) {
    this.t += dt; this.voice.update(); const S = this.scene; if (!S) return; if (this.hold) return this.stop(); if (S.wait > 0) { S.wait -= dt; if (S.wait <= 0) this._next(S); return; } const l = S.cur, q = l?.who; if (!q) return;
    // a scene breaks off when somebody runs, is beaten, or the ninja is long gone
    if (q.arch ? q.state === 'dead' : S.kind !== 'foe' && (!this.game.life.pedestrians.includes(q) || (q.fear > 0 && S.i > 0))) return this.stop(); const h = this.head(q), c = this.game.camera.position; if (Math.hypot(h.x - c.x, h.y - c.y, h.z - c.z) > FAR + 12) this.stop();
  }
}
