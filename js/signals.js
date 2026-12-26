// Traffic lights: one shared clock tells cars, people and the lamps what each street may do.
import * as THREE from 'three';
export const CYCLE = 52, GREEN = 21, YELLOW = 3.4, HALF = CYCLE / 2;
export class Signals {
  constructor(json) { this.n = json.clusters.length; this.on = json.clusters.map((c) => !!c.s); this.offset = json.clusters.map((c) => ((c.x * 0.021 + c.z * 0.013) % 1) * CYCLE + CYCLE); this.time = 0; this.data = new Uint8Array(this.n * 4); this.texture = new THREE.DataTexture(this.data, this.n, 1); this.texture.needsUpdate = true; this.update(0); }
  // 0 red, 1 yellow, 2 green for cars on this axis
  state(c, axis) { const t = (this.time + this.offset[c] + (axis ? HALF : 0)) % CYCLE; return t < GREEN ? 2 : t < GREEN + YELLOW ? 1 : 0; }
  // seconds of green left (0 when not green)
  left(c, axis) { const t = (this.time + this.offset[c] + (axis ? HALF : 0)) % CYCLE; return t < GREEN ? GREEN - t : 0; }
  // seconds since this axis lost its green (large while green)
  sinceGreen(c, axis) { const t = (this.time + this.offset[c] + (axis ? HALF : 0)) % CYCLE; return t < GREEN ? 99 : t - GREEN; }
  // people may step off the curb to cross a street of this axis: its cars are stopped and enough time remains
  walk(c, axis) { if (!this.on[c]) return 1; const t = (this.time + this.offset[c] + (axis ? 0 : HALF)) % CYCLE; return t > 1.2 && t < 9 ? 1 : 0; }
  clearing(c, axis) { const t = (this.time + this.offset[c] + (axis ? 0 : HALF)) % CYCLE; return t >= 9 && t < GREEN + 1 ? 1 : 0; }
  update(dt) { this.time += dt; let dirty = false; const flash = Math.floor(this.time * 2) % 2; for (let i = 0; i < this.n; i++) { if (!this.on[i]) continue; for (let a = 0; a < 2; a++) { const s = this.state(i, a) * 100, w = this.walk(i, a) ? 200 : this.clearing(i, a) && flash ? 0 : 100; const o = i * 4 + a; if (this.data[o] !== s) { this.data[o] = s; dirty = true; } if (this.data[o + 2] !== w) { this.data[o + 2] = w; dirty = true; } } } if (dirty) this.texture.needsUpdate = true; }
}
