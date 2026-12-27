// Holds 60 frames per second by choosing how many pixels the game draws; the upscaler (upscale.js) fills up the rest of the screen.
// A check at startup alone is not enough: right after loading the graphics chip has to share its power with the processor and looks much slower
// than it is. So its own clock keeps being read during play. Between the two limits nothing changes, because every change takes a moment.
const EASY = 12.8, HEAVY = 15.4, AIM = 14, LEAST = 0.6;
export class Pace {
  constructor(atmosphere) { this.a = atmosphere; this.gl = atmosphere.renderer.getContext(); this.clock = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.top = Math.min(devicePixelRatio || 1, 1.5); this.open = []; this.times = []; this.n = 0; this.late = 0; this.last = 0; this.lowered = -1e9; this.ms = 0; }
  // before and after a frame is drawn. One in six is timed
  begin() { this.q = null; if (this.clock && this.n++ % 6 === 0 && this.open.length < 8) { this.q = this.gl.createQuery(); this.gl.beginQuery(this.clock.TIME_ELAPSED_EXT, this.q); } }
  end() { const gl = this.gl; if (this.q) { gl.endQuery(this.clock.TIME_ELAPSED_EXT); this.open.push(this.q); } while (this.open.length && gl.getQueryParameter(this.open[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.open.shift(); if (!gl.getParameter(this.clock.GPU_DISJOINT_EXT)) { this.times.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); if (this.times.length > 11) this.times.shift(); } gl.deleteQuery(q); } }
  // A first guess from a street view: a fifth of the time is only the slow start. The first frames do not count, the chip is still
  // busy putting away the pictures that have just been loaded.
  async start() { let skip = 8; for (const t = performance.now(); performance.now() - t < 1200 && this.times.length < 9; ) { if (skip && this.times.length) { skip -= this.times.length; this.times.length = 0; if (skip < 0) skip = 0; } this.n = 0; this.begin(); this.a.render(); this.end(); this.gl.flush(); await new Promise((r) => setTimeout(r, 1)); } const ms = this._middle() || 14; this.times.length = 0; this.first = +ms.toFixed(1); this._set(Math.min(1.25, this._fit(ms * 0.8, this.a.scale))); this.last = performance.now(); }
  _middle() { const t = this.times.slice().sort((a, b) => a - b); return t.length ? t[t.length >> 1] : 0; }
  // half of the time does not depend on the size of the picture
  _fit(ms, s) { return s * Math.sqrt(Math.max(0.2, (AIM - ms * 0.5) / (ms * 0.5))); }
  _set(s) { const k = Math.max(LEAST, Math.min(this.top, s)); if (Math.abs(k - this.a.scale) < 0.015) return false; this.a.setScale(k); this.times.length = 0; this.late = 0; this.last = performance.now(); return true; }
  // after every frame. raw: seconds since the one before
  frame(raw) {
    if (raw > 0.0215 && raw < 0.2) this.late += 1; else this.late = Math.max(0, this.late - 0.35); const now = performance.now(), s = this.a.scale, since = now - this.last; if (!this.clock) { if (this.late > 70) { this.late = 0; this._set(s * 0.88); } return; }
    if (since < 1500 || this.times.length < 11) return; const ms = (this.ms = this._middle());
    if (ms > HEAVY || (this.late > 60 && ms > EASY)) { if (this._set(Math.max(s * 0.8, Math.min(s * 0.94, this._fit(ms, s))))) this.lowered = now; } else if (ms < EASY && s < this.top && since > 3000 && now - this.lowered > 20000) this._set(s * 1.07);
  }
}
