// Step 1: read the OpenStreetMap extract and the City of Chicago footprints, project to local metres.
import fs from 'node:fs';
import { hyp, joinRings, dedupe, bbox, area } from './geo.mjs';
export const LAT0 = 41.8820, LON0 = -87.6278, KX = 83004.6, KY = 111071;
// area that gets full detail, and the smaller area the player can reach
export const BOX = { x0: -1400, x1: 1500, z0: -1580, z1: 1020 };
export const PLAY = { x0: -1010, x1: 1190, z0: -1130, z1: 800 };
export function load(dir) {
  const osm = JSON.parse(fs.readFileSync(dir + '/chicago-osm.json', 'utf8')); const E = osm.elements; const raw = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KY];
  let sx = 0, sy = 0; for (const e of E) if (e.type === 'way' && /^(secondary|tertiary)$/.test(e.tags?.highway || '') && e.geometry) for (let i = 1; i < e.geometry.length; i++) { const a = raw(e.geometry[i - 1].lon, e.geometry[i - 1].lat), b = raw(e.geometry[i].lon, e.geometry[i].lat); if (Math.max(Math.abs(a[0]), Math.abs(a[1])) > 700) continue; const dx = b[0] - a[0], dz = b[1] - a[1], L = hyp(dx, dz), t = 4 * Math.atan2(dz, dx); sx += Math.cos(t) * L; sy += Math.sin(t) * L; }
  const ang = Math.atan2(sy, sx) / 4, c = Math.cos(-ang), s = Math.sin(-ang); const project = (lon, lat) => { const [x, z] = raw(lon, lat); return [x * c - z * s, x * s + z * c]; };
  const ways = [], rels = [], nodes = [];
  for (const e of E) { const t = e.tags || {}; if (e.type === 'node') { nodes.push({ id: e.id, t, p: project(e.lon, e.lat) }); continue; } if (e.type === 'way') { if (e.geometry) ways.push({ id: e.id, t, n: e.nodes, g: e.geometry.map((q) => project(q.lon, q.lat)) }); continue; }
    const pieces = (role) => e.members.filter((m) => m.geometry && (role === 'inner' ? m.role === 'inner' : m.role !== 'inner')).map((m) => m.geometry.filter(Boolean).map((q) => project(q.lon, q.lat))); rels.push({ id: e.id, t, outer: pieces('outer'), inner: pieces('inner') }); }
  const foot = JSON.parse(fs.readFileSync(dir + '/chicago-footprints.json', 'utf8')).features.map((f) => { const g = f.geometry; const ring = (g?.type === 'MultiPolygon' ? g.coordinates[0]?.[0] : g?.coordinates?.[0])?.map(([lo, la]) => project(lo, la)); return ring && { ring, stories: Number(f.properties.stories) || Number(f.properties.no_stories) || 0, year: Number(f.properties.year_built) || 0, name: f.properties.bldg_name1 || '' }; }).filter(Boolean);
  return { ways, rels, nodes, foot, angle: ang, stamp: osm.osm3s?.timestamp_osm_base };
}
export const closed = (w) => w.g.length > 3 && hyp(w.g[0][0] - w.g[w.g.length - 1][0], w.g[0][1] - w.g[w.g.length - 1][1]) < 0.05;
export const ringOf = (w) => dedupe(w.g.slice(0, -1), 0.02);
export const layer = (t) => parseInt(t.layer || '0') || 0;
