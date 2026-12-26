// Step 2: surface streets, curb lines (from a signed distance field), water and the land outline.
import { hyp, head, segDist, Grid, contours, polygons, simplify, distanceTo, fillMask, joinRings, bbox, area, inRings, lineLen, at, dedupe } from './geo.mjs';
import { BOX, closed, ringOf, layer } from './source.mjs';
const DRIVE = /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|primary_link|secondary_link|tertiary_link)$/;
export function streets(src, buildings) {
  let W = src.ways.filter((w) => DRIVE.test(w.t.highway || '') && !w.t.tunnel && layer(w.t) >= 0 && !/Lower/.test(w.t.name || '') && w.t.area !== 'yes' && w.t.covered !== 'yes');
  const node = new Map(); for (const w of src.ways) if (w.t.highway) w.n?.forEach((id, i) => node.set(id, w.g[i])); const patch = (a, b, t) => W.push({ id: 'patch' + W.length, t: { highway: 'secondary', oneway: 'yes', ...t }, n: [a, b], g: [node.get(a), node.get(b)] });
  patch(7025610933, 740365209, { name: 'North Columbus Drive', lanes: '3' }); patch(740365208, 7025610934, { name: 'North Columbus Drive', lanes: '3' });
  patch(619011820, 930257373, { name: 'North Columbus Drive', lanes: '3' }); patch(930257363, 619011824, { name: 'North Columbus Drive', lanes: '3' });
  // where decks are stacked, keep only the top one
  const near = (p, h, b) => { for (let i = 1; i < b.g.length; i++) { const q = b.g[i - 1], r = b.g[i], k = head(q, r), L = hyp(r[0] - q[0], r[1] - q[1]), t = (p[0] - q[0]) * k[0] + (p[1] - q[1]) * k[1]; if (t > 0.6 && t < L - 0.6 && Math.abs((p[0] - q[0]) * k[1] - (p[1] - q[1]) * k[0]) < 7) { if (Math.abs(k[0] * h[0] + k[1] * h[1]) > 0.9) return true; } } return false; };
  for (const w of W) w.b = bbox(w.g); const hit = (a, b) => a[0] - 9 < b[2] && a[2] + 9 > b[0] && a[1] - 9 < b[3] && a[3] + 9 > b[1];
  W = W.filter((w) => { const L = lineLen(w.g); if (L < 1) return true; const n = Math.max(3, Math.ceil(L / 6)); for (const o of W) { if (o === w || layer(o.t) <= layer(w.t) || !hit(w.b, o.b)) continue; let c = 0; for (let i = 0; i <= n; i++) { const p = at(w.g, (L * i) / n); if (near(p, [p[2], p[3]], o)) c++; } if (c / (n + 1) > 0.5) return false; } return true; });
  return W;
}
// how far the building line is from the street centre on each side
export function clearance(w, foot) { const L = lineLen(w.g), out = []; for (let s = 6; s < L - 4; s += 7) { const p = at(w.g, s); for (const side of [-1, 1]) { const nx = -p[3] * side, nz = p[2] * side; let d = 2; for (; d < 30; d += 0.5) if (foot.get(p[0] + nx * d, p[1] + nz * d) > 0.5) break; if (d < 30) out.push(d); } } out.sort((a, b) => a - b); return out.length > 2 ? out[Math.floor(out.length * 0.2)] : 30; }
export function widths(W, foot) {
  // same street, same lane count -> same width, so curbs run straight
  const group = {}; for (const w of W) { const one = w.t.oneway === 'yes' || w.t.oneway === '-1'; let n = parseInt(w.t.lanes) || (/residential|unclassified|living/.test(w.t.highway) ? 2 : one ? 2 : 2); n = Math.min(n, one ? 5 : 7); w.lanes = n; w.one = one; w.clear = clearance(w, foot); const k = [w.t.name || w.id, n, one].join('|'); (group[k] ??= []).push(w); }
  for (const ws of Object.values(group)) { const cs = []; for (const w of ws) if (w.clear < 30) for (let i = 0; i < Math.ceil(lineLen(w.g) / 20); i++) cs.push(w.clear); cs.sort((a, b) => a - b); const c = cs.length ? cs[Math.floor(cs.length * 0.3)] : 14; const w0 = ws[0]; const drive = w0.lanes * 3.3; let half = drive / 2 + 0.6; w0.park = false; const room = c - 3.4; if (room > half + 2.0 && !/trunk/.test(w0.t.highway)) { half = Math.min(half + 2.3, room); w0.park = half - drive / 2 > 2.4; } half = Math.max(3.4, Math.min(half, Math.max(3.4, c - 2.6))); for (const w of ws) { w.hw = Math.round(half * 10) / 10; w.park = w0.park; } }
}
export function buildWater(src, g) {
  const mask = new Uint8Array(g.w * g.h); const all = []; const put = (rings, v = 1) => { all.push(...rings); const m = new Uint8Array(g.w * g.h); fillMask(m, g.w, g.h, g.x0, g.z0, g.step, rings); for (let i = 0; i < m.length; i++) if (m[i]) mask[i] = v; };
  for (const r of src.rels) if (r.t.natural === 'water' && /river|lake|harbour|^$/.test(r.t.water || '') && r.t.name !== 'Crown Fountain') { const o = joinRings(r.outer), i = joinRings(r.inner); const big = [...o, ...i].filter((x) => { const b = bbox(x); return b[0] < BOX.x1 && b[2] > BOX.x0 && b[1] < BOX.z1 && b[3] > BOX.z0; }); if (big.length) put(big); console.log('  water:', r.t.name || r.t.water, 'rings', o.length, 'islands', i.length, 'unclosed', o.open || 0); }
  for (const w of src.ways) if (w.t.natural === 'water' && /river|harbour|canal/.test(w.t.water || '') && closed(w)) put([ringOf(w)]);
  return { mask, rings: all };
}
// exact distance to the shoreline close to it, so quay walls come out straight instead of stepped
export function refineShore(sd, mask, rings, g, reach = 12) {
  const best = new Float32Array(sd.length).fill(1e9); const wet = (x, z) => { const i = Math.round(g.ix(x)), j = Math.round(g.iz(z)); return i >= 0 && j >= 0 && i < g.w && j < g.h && mask[j * g.w + i]; };
  for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (Math.max(a[0], b[0]) < g.x0 - reach || Math.min(a[0], b[0]) > g.x0 + g.w + reach || Math.max(a[1], b[1]) < g.z0 - reach || Math.min(a[1], b[1]) > g.z0 + g.h + reach) continue; const L = hyp(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue; const h = head(a, b); const mx = Math.max(g.x0 + 3, Math.min(g.x0 + g.w - 4, (a[0] + b[0]) / 2)), mz = Math.max(g.z0 + 3, Math.min(g.z0 + g.h - 4, (a[1] + b[1]) / 2)); if (L > 3 && wet(mx - h[1] * 1.6, mz + h[0] * 1.6) && wet(mx + h[1] * 1.6, mz - h[0] * 1.6)) continue;
    const i0 = Math.max(0, Math.floor(g.ix(Math.min(a[0], b[0]) - reach))), i1 = Math.min(g.w - 1, Math.ceil(g.ix(Math.max(a[0], b[0]) + reach))), j0 = Math.max(0, Math.floor(g.iz(Math.min(a[1], b[1]) - reach))), j1 = Math.min(g.h - 1, Math.ceil(g.iz(Math.max(a[1], b[1]) + reach))); for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { const o = j * g.w + q; if (Math.abs(sd[o]) > reach) continue; const d = segDist(g.x0 + q, g.z0 + j, a[0], a[1], b[0], b[1]); if (d < best[o]) best[o] = d; } }
  for (let o = 0; o < sd.length; o++) if (best[o] < reach && Math.abs(best[o] - Math.abs(sd[o])) < 2.5) sd[o] = mask[o] ? -best[o] : best[o]; return sd;
}
export const signed = (mask, w, h, step) => { const inv = new Uint8Array(mask.length); for (let i = 0; i < mask.length; i++) inv[i] = mask[i] ? 0 : 1; const a = distanceTo(mask, w, h, step), b = distanceTo(inv, w, h, step); const o = new Float32Array(mask.length); for (let i = 0; i < o.length; i++) o[i] = mask[i] ? -(b[i] - step / 2) : a[i] - step / 2; return o; };
// distance to the nearest road edge (negative on the road); corners between crossing streets are rounded
export function curbField(W, g, reach = 16, k = 6) {
  const n = g.w * g.h, bins = [0, 1, 2, 3].map(() => new Float32Array(n).fill(99));
  for (const w of W) for (let i = 1; i < w.g.length; i++) { const a = w.g[i - 1], b = w.g[i], R = w.hw + reach; const t = Math.atan2(b[1] - a[1], b[0] - a[0]); const bin = bins[((Math.round((t / Math.PI) * 4) % 4) + 4) % 4]; const i0 = Math.max(0, Math.floor(g.ix(Math.min(a[0], b[0]) - R))), i1 = Math.min(g.w - 1, Math.ceil(g.ix(Math.max(a[0], b[0]) + R))), j0 = Math.max(0, Math.floor(g.iz(Math.min(a[1], b[1]) - R))), j1 = Math.min(g.h - 1, Math.ceil(g.iz(Math.max(a[1], b[1]) + R))); for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { const d = segDist(g.x0 + q * g.step, g.z0 + j * g.step, a[0], a[1], b[0], b[1]) - w.hw; const o = j * g.w + q; if (d < bin[o]) bin[o] = d; } }
  const smin = (a, b) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const F = new Float32Array(n); for (let o = 0; o < n; o++) F[o] = Math.min(smin(bins[0][o], bins[2][o]), smin(bins[1][o], bins[3][o]), reach); return F;
}
// drop slivers of sidewalk that are too thin to stand on, and fill pinholes
export function cleanSlabs(H, g, minHalf = 0.75, minArea = 14) {
  const seen = new Uint8Array(H.length), st = []; let dropped = 0; for (let s = 0; s < H.length; s++) { if (seen[s] || H[s] <= 0) continue; const cells = []; let mx = 0; st.push(s); seen[s] = 1; while (st.length) { const o = st.pop(); cells.push(o); if (H[o] > mx) mx = H[o]; const x = o % g.w; for (const q of [x > 0 ? o - 1 : -1, x < g.w - 1 ? o + 1 : -1, o - g.w, o + g.w]) if (q >= 0 && q < H.length && !seen[q] && H[q] > 0) { seen[q] = 1; st.push(q); } } if (mx < minHalf || cells.length * g.step * g.step < minArea) { dropped++; for (const o of cells) H[o] = -0.4; } } return dropped;
}
export const trace = (g, level, eps) => polygons(contours(g, level)).map((p) => ({ r: simplify(p.r, eps, true), holes: p.holes.map((h) => simplify(h, eps, true)).filter((h) => h.length > 2), a: p.a })).filter((p) => p.r.length > 2);
