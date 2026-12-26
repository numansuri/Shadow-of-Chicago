// Small geometry helpers shared by the city build steps. All coordinates are metres, x = east, z = south.
export const EPS = 1e-9;
export const hyp = Math.hypot;
export const area = (r) => { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
export const centroid = (r) => { let a = 0, x = 0, z = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; z += (p[1] + q[1]) * c; } return Math.abs(a) < 1e-6 ? [r[0][0], r[0][1]] : [x / (3 * a), z / (3 * a)]; };
export const bbox = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of r) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };
export const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
export const inRings = (x, z, rs) => { let c = false; for (const r of rs) if (inRing(x, z, r)) c = !c; return c; };
export const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; let t = l > 0 ? ((x - ax) * dx + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return hyp(x - ax - dx * t, z - az - dz * t); };
export const ringDist = (x, z, r) => { let m = Infinity; for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n], d = segDist(x, z, a[0], a[1], b[0], b[1]); if (d < m) m = d; } return m; };
export const lineLen = (l) => { let s = 0; for (let i = 1; i < l.length; i++) s += hyp(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
// point and unit heading at distance s along a polyline
export const at = (l, s) => { if (s <= 0) { const h = head(l[0], l[1]); return [l[0][0] + h[0] * s, l[0][1] + h[1] * s, h[0], h[1]]; } for (let i = 1; i < l.length; i++) { const d = hyp(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (s <= d || i === l.length - 1) { const h = head(l[i - 1], l[i]); return [l[i - 1][0] + h[0] * s, l[i - 1][1] + h[1] * s, h[0], h[1]]; } s -= d; } };
export const head = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz) || 1; return [dx / l, dz / l]; };
export const cut = (l, s0, s1) => { const out = [at(l, s0).slice(0, 2)]; let s = 0; for (let i = 1; i < l.length; i++) { s += hyp(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (s > s0 + 0.01 && s < s1 - 0.01) out.push(l[i]); } out.push(at(l, s1).slice(0, 2)); return out; };
// offset polyline to the right of travel by d, mitred
export const offset = (l, d) => l.map((p, i) => { const a = i > 0 ? head(l[i - 1], p) : head(p, l[i + 1]); const b = i < l.length - 1 ? head(p, l[i + 1]) : a; let nx = -(a[1] + b[1]), nz = a[0] + b[0]; const n = hyp(nx, nz) || 1; nx /= n; nz /= n; const c = Math.max(0.5, nx * -b[1] + nz * b[0]); return [p[0] + (nx * d) / c, p[1] + (nz * d) / c]; });
export const dedupe = (l, e = 0.05) => l.filter((p, i) => i === 0 || hyp(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > e);
export function simplify(pts, eps, closed) {
  if (pts.length < 4) return pts;
  const dp = (a) => { const keep = new Uint8Array(a.length); keep[0] = keep[a.length - 1] = 1; const st = [[0, a.length - 1]]; while (st.length) { const [i, j] = st.pop(); let m = 0, k = -1; for (let q = i + 1; q < j; q++) { const d = segDist(a[q][0], a[q][1], a[i][0], a[i][1], a[j][0], a[j][1]); if (d > m) { m = d; k = q; } } if (m > eps) { keep[k] = 1; st.push([i, k], [k, j]); } } return a.filter((_, q) => keep[q]); };
  if (!closed) return dp(pts);
  let far = 0, md = -1; for (let i = 1; i < pts.length; i++) { const d = hyp(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > md) { md = d; far = i; } }
  const a = dp(pts.slice(0, far + 1)), b = dp([...pts.slice(far), pts[0]]); const r = [...a.slice(0, -1), ...b.slice(0, -1)];
  if (r.length > 4) { const p = r[r.length - 1], q = r[1]; if (segDist(r[0][0], r[0][1], p[0], p[1], q[0], q[1]) < eps) r.shift(); } return r;
}
// join way pieces into closed rings by matching end points
export function joinRings(pieces) {
  const k = (p) => p[0].toFixed(2) + ',' + p[1].toFixed(2); const left = pieces.filter((p) => p.length > 1).map((p) => p.slice()); const rings = [];
  while (left.length) { let r = left.pop(); let grow = true; while (grow && k(r[0]) !== k(r[r.length - 1])) { grow = false; for (let i = 0; i < left.length; i++) { const q = left[i], e = k(r[r.length - 1]); if (k(q[0]) === e) { r = r.concat(q.slice(1)); left.splice(i, 1); grow = true; break; } if (k(q[q.length - 1]) === e) { r = r.concat(q.slice().reverse().slice(1)); left.splice(i, 1); grow = true; break; } } } if (r.length > 3 && k(r[0]) === k(r[r.length - 1])) rings.push(r.slice(0, -1)); else rings.open = (rings.open || 0) + 1; }
  return rings;
}
// regular grid of numbers over a box
export class Grid {
  constructor(x0, z0, w, h, step, T = Float32Array, fill = 0) { this.x0 = x0; this.z0 = z0; this.w = w; this.h = h; this.step = step; this.a = new T(w * h); if (fill) this.a.fill(fill); }
  ix(x) { return (x - this.x0) / this.step; } iz(z) { return (z - this.z0) / this.step; }
  get(x, z) { const fx = this.ix(x), fz = this.iz(z); const i = Math.max(0, Math.min(this.w - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.h - 2, Math.floor(fz))); const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), a = this.a, o = j * this.w + i; return (a[o] * (1 - u) + a[o + 1] * u) * (1 - v) + (a[o + this.w] * (1 - u) + a[o + this.w + 1] * u) * v; }
}
// closed contours of {value > level}; outer rings have positive area, holes negative
export function contours(g, level = 0) {
  const { w, h, a, x0, z0, step } = g; const next = new Map(); const V = (i, j) => (i <= 0 || j <= 0 || i >= w - 1 || j >= h - 1 ? -1 : a[j * w + i] - level); const lerp = (p, q) => p / (p - q);
  // each cell edge gets one id: horizontal (i,j)->(i+1,j) = 2*(j*w+i), vertical (i,j)->(i,j+1) = 2*(j*w+i)+1
  const pt = (id) => { const c = id >> 1, i = c % w, j = (c - i) / w; const p = V(i, j); return id & 1 ? [x0 + i * step, z0 + (j + lerp(p, V(i, j + 1))) * step] : [x0 + (i + lerp(p, V(i + 1, j))) * step, z0 + j * step]; };
  const link = (p, q) => { const l = next.get(p); if (l === undefined) next.set(p, q); else next.set(p, Array.isArray(l) ? [...l, q] : [l, q]); };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const tl = V(i, j) > 0, tr = V(i + 1, j) > 0, br = V(i + 1, j + 1) > 0, bl = V(i, j + 1) > 0; const c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0); if (c === 0 || c === 15) continue;
    const T = 2 * (j * w + i), B = 2 * ((j + 1) * w + i), L = 2 * (j * w + i) + 1, R = 2 * (j * w + i + 1) + 1;
    // directed so that the inside is on the same side everywhere
    switch (c) { case 8: link(L, T); break; case 4: link(T, R); break; case 2: link(R, B); break; case 1: link(B, L); break; case 12: link(L, R); break; case 6: link(T, B); break; case 3: link(R, L); break; case 9: link(B, T); break; case 14: link(L, B); break; case 7: link(T, L); break; case 11: link(R, T); break; case 13: link(B, R); break; case 10: link(L, T); link(R, B); break; case 5: link(T, R); link(B, L); break; }
  }
  const out = []; for (const start of [...next.keys()]) { if (!next.has(start)) continue; const ring = []; let p = start; while (next.has(p)) { ring.push(pt(p)); const n = next.get(p); if (Array.isArray(n)) { const q = n.pop(); if (n.length === 1) next.set(p, n[0]); p = q; } else { next.delete(p); p = n; } if (p === start) break; } if (ring.length > 2) out.push(ring.reverse()); }
  return out;
}
// group contour rings into polygons with holes
export function polygons(rings) {
  const outer = [], holes = []; for (const r of rings) (area(r) > 0 ? outer : holes).push(r); const ps = outer.map((r) => ({ r, b: bbox(r), a: area(r), holes: [] })).sort((p, q) => p.a - q.a);
  for (const h of holes) { const [x, z] = h[0]; for (const p of ps) if (x >= p.b[0] && x <= p.b[2] && z >= p.b[1] && z <= p.b[3] && inRing(x, z, p.r)) { p.holes.push(h); break; } } return ps;
}
// exact-ish distance (in cells * step) from every cell to the nearest cell where mask is set
export function distanceTo(mask, w, h, step) {
  const INF = 1e12, f = new Float64Array(Math.max(w, h)), d = new Float64Array(w * h), v = new Int32Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1);
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? 0 : INF;
  const pass = (n, get, set) => { for (let q = 0; q < n; q++) f[q] = get(q); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - (f[r] + r * r)) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; set(q, (q - r) * (q - r) + f[r]); } };
  for (let i = 0; i < w; i++) pass(h, (q) => d[q * w + i], (q, x) => { d[q * w + i] = x; }); for (let j = 0; j < h; j++) pass(w, (q) => d[j * w + q], (q, x) => { d[j * w + q] = x; });
  const out = new Float32Array(w * h); for (let i = 0; i < w * h; i++) out[i] = Math.sqrt(d[i]) * step; return out;
}
// even-odd fill of rings into a mask grid
export function fillMask(mask, w, h, x0, z0, step, rings, value = 1) {
  let z1 = Infinity, z2 = -Infinity; for (const r of rings) for (const p of r) { if (p[1] < z1) z1 = p[1]; if (p[1] > z2) z2 = p[1]; }
  for (let j = Math.max(0, Math.ceil((z1 - z0) / step)); j <= Math.min(h - 1, Math.floor((z2 - z0) / step)); j++) { const z = z0 + j * step + 1e-4, xs = []; for (const r of rings) for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); } xs.sort((p, q) => p - q); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / step)); i <= Math.min(w - 1, Math.floor((xs[k + 1] - x0) / step)); i++) mask[j * w + i] = value; }
}
