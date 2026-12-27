import * as THREE from 'three';

const $ = (id) => document.getElementById(id);

export class HudSystem {
  constructor(city) {
    this.city = city;
    this.el = { hud: $('hud'), banner: $('district-banner'), tag: document.querySelector('#district-banner .district-tag'), name: $('district-name'), zone: $('minimap-zone'), time: $('atmosphere-pill'), fps: $('fps-pill'), reticle: $('reticle'), lock: $('arkham-lock'), dist: $('grapple-dist'), boost: $('boost-prompt'), boostText: $('boost-text'), state: $('state-badge'), alt: $('hud-alt'), speed: $('hud-speed'), health: $('health-fill'), stamina: $('stamina-fill'), hurt: $('damage-vignette'), combo: $('combo-badge'), kills: $('kills-pill'), bars: $('enemy-bars'), toast: $('toast'), north: document.querySelector('.compass-n') };
    this.v = new THREE.Vector3(); this.pool = new Map(); this.map = $('minimap'); this.ctx = this.map.getContext('2d'); this.last = {}; this.zone = ''; this.bannerT = 0; this.toastT = 0; this.acc = 0; this.frames = 0; this.slow = 0;
    this.base = this._paintMap();
  }
  setVisible(v) { this.el.hud.classList.toggle('hidden', !v); }
  setAtmosphereLabel(label, raining) { this.el.time.textContent = raining && !/RAIN/.test(label) ? `${label} · RAIN` : label; }
  showToast(text, seconds = 2.2) { this.el.toast.textContent = text; this.el.toast.classList.add('visible'); this.toastT = seconds; }
  // only touch the page when a value really changed
  _set(key, value, fn) { if (this.last[key] !== value) { this.last[key] = value; fn(value); } }

  // the whole map once, from the same data the city is built from: 1 pixel per metre
  _paintMap() {
    const w = this.city.world, W = w.fw, H = w.fh, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data;
    for (let i = 0; i < W * H; i++) { let r, g, b; if (w.low[i] > 0) [r, g, b] = [74, 82, 88]; else if (w.water[i] <= 0) [r, g, b] = [19, 66, 82]; else if (w.curb[i] <= 0) [r, g, b] = [52, 61, 78]; else if (w.grass[i] > 128) [r, g, b] = [34, 66, 44]; else if (w.plaza[i] > 128) [r, g, b] = [44, 48, 56]; else [r, g, b] = [24, 30, 41]; const o = i * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; } x.putImageData(im, 0, 0); x.translate(-w.fx, -w.fz);
    for (const s of w.prisms) { if (s.y0 > 3 || s.tag !== 'building') continue; const l = Math.min(96, 48 + s.y1 * 0.2); x.fillStyle = `rgb(${l},${l + 7},${l + 17})`; x.beginPath(); for (const r of s.rings) { x.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) x.lineTo(r[i], r[i + 1]); x.closePath(); } x.fill('evenodd'); }
    x.strokeStyle = 'rgba(255,140,60,.75)'; x.lineWidth = 3; for (const t of this.city.rail.tracks) { x.beginPath(); t.P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); }
    const cg = this.city.json.arts.find((a) => a.n === 'Cloud Gate'); if (cg) { x.fillStyle = '#d4f2ff'; x.beginPath(); x.ellipse(cg.x, cg.z, 7, 11, 0, 0, 7); x.fill(); } return c;
  }

  update(dt, ninja, life, camera, enemies) {
    const E = this.el, W = window.innerWidth, H = window.innerHeight, P = ninja.position; this.acc += dt; this.frames++; if (this.acc >= 0.5) { this._set('fps', `${Math.round(this.frames / this.acc)} FPS`, (t) => (E.fps.textContent = t)); this.acc = 0; this.frames = 0; }
    this.slow -= dt; if (this.slow <= 0) { this.slow = 0.35; const z = this.city.getDistrict(P.x, P.y, P.z); const st = P.y < 6 ? this.city.streetAt(P.x, P.z) : ''; this._set('zone', st ? st.toUpperCase().replace(/^(NORTH|SOUTH|EAST|WEST) /, (m) => m[0] + ' ') : z, (t) => (E.zone.textContent = t)); if (z !== this.zone) { this.zone = z; E.tag.textContent = st ? st.toUpperCase() : 'CHICAGO, ILLINOIS'; E.name.textContent = z; E.banner.classList.add('visible'); this.bannerT = 3; } }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) E.banner.classList.remove('visible'); if (this.toastT > 0 && (this.toastT -= dt) <= 0) E.toast.classList.remove('visible');
    const T = ninja.grappleTarget, on = T && !ninja.grappling; this.lockAt = null; if (on) { this.v.copy(T.point).project(camera); this.lockAt = [(this.v.x * 0.5 + 0.5) * W, (-this.v.y * 0.5 + 0.5) * H + 44, 170, 84]; E.lock.style.transform = `translate(${((this.v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-this.v.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, -50%)`; const n = { train: "'L' TRAIN", track: "'L' TRACK", platform: 'STATION', canopy: 'STATION ROOF', wall: 'WALL', car: 'ROOF', bus: 'BUS', bridge: 'BRIDGE', marquee: 'MARQUEE', lamp: 'LAMP' }[T.tag] || 'LEDGE'; this._set('gd', `${n} ${Math.round(T.dist)}M`, (t) => (E.dist.textContent = t)); } this._set('lock', !!on, (v) => { E.lock.classList.toggle('hidden', !v); E.reticle.classList.toggle('locked', v); });
    this._set('boost', ninja.grappling ? (ninja.grappleBoostArmed ? 2 : 1) : 0, (v) => { E.boost.classList.toggle('hidden', !v); E.boost.classList.toggle('armed', v === 2); E.boostText.textContent = v === 2 ? 'GRAPNEL BOOST ARMED!' : 'PRESS SPACE — GRAPNEL BOOST'; });
    this._set('alt', Math.max(0, Math.round(P.y)), (v) => (E.alt.textContent = v)); this._set('spd', Math.round(Math.hypot(ninja.velocity.x, ninja.velocity.z) * 3.6), (v) => (E.speed.textContent = v)); this._set('st', ninja.stateLabel, (v) => (E.state.textContent = v)); this._set('hp', Math.round(ninja.health), (v) => (E.health.style.width = `${v}%`)); this._set('sta', Math.round(ninja.stamina), (v) => (E.stamina.style.width = `${v}%`)); this._set('hurt', ninja.damageFlash > 0 ? Math.min(0.85, ninja.damageFlash * 1.9).toFixed(2) : '0', (v) => (E.hurt.style.opacity = v));
    if (enemies) { this._set('kills', enemies.defeatedCount, (v) => (E.kills.textContent = `SYNDICATE: ${v}`)); this._set('combo', enemies.comboCount, (v) => { E.combo.classList.toggle('hidden', v < 2); if (v >= 2) E.combo.textContent = `x${v} COMBO`; }); this._bars(enemies, ninja, camera, W, H); }
    const a = ninja.cameraYaw - Math.PI / 2; E.north.style.left = `${(105 + Math.cos(a) * 90).toFixed(1)}px`; E.north.style.top = `${(105 + Math.sin(a) * 90).toFixed(1)}px`; E.north.style.transform = 'translate(-50%, -50%)'; this._radar(ninja, life, enemies);
  }

  _bars(enemies, ninja, camera, W, H) {
    for (const e of enemies.enemies) {
      let b = this.pool.get(e.id); if (!b) { const el = document.createElement('div'); el.className = 'enemy-bar-wrap hidden'; el.innerHTML = `<div class="enemy-alert hidden">!</div><div class="enemy-name">${e.arch.name}</div><div class="enemy-hp-track"><div class="enemy-hp-fill"></div></div>`; this.el.bars.appendChild(el); b = { el, fill: el.querySelector('.enemy-hp-fill'), alert: el.querySelector('.enemy-alert'), label: el.querySelector('.enemy-name'), name: e.arch.name, on: false }; this.pool.set(e.id, b); }
      if (b.name !== e.arch.name) b.label.textContent = b.name = e.arch.name; if (b.solo !== !!e.boss) b.el.classList.toggle('solo', (b.solo = !!e.boss)); let show = e.state !== 'dead' && e.root.visible && e.pos.distanceTo(ninja.position) < 30 && e.sees !== false; if (show) { this.v.set(e.pos.x, e.pos.y + 2.12 * e.arch.scale, e.pos.z).project(camera); show = this.v.z < 1 && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.05; } if (show !== b.on) { b.on = show; b.el.classList.toggle('hidden', !show); } if (!show) continue; b.el.style.left = `${((this.v.x * 0.5 + 0.5) * W).toFixed(1)}px`; b.el.style.top = `${((-this.v.y * 0.5 + 0.5) * H).toFixed(1)}px`; const hp = Math.round((e.hp / e.maxHp) * 100); if (b.hp !== hp) { b.hp = hp; b.fill.style.width = `${hp}%`; } const al = e.state === 'windup'; if (b.al !== al) { b.al = al; b.alert.classList.toggle('hidden', !al); }
    }
  }
  _radar(ninja, life, enemies) {
    const c = this.ctx, W = this.map.width, H = this.map.height, k = 0.62, P = ninja.position, w = this.city.world; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#12384a'; c.fillRect(0, 0, W, H); c.translate(W / 2, H / 2); c.rotate(ninja.cameraYaw); c.scale(k, k); c.translate(-P.x, -P.z); const R = 250, sx = Math.max(0, P.x - R - w.fx), sy = Math.max(0, P.z - R - w.fz), ex = Math.min(this.base.width, P.x + R - w.fx), ey = Math.min(this.base.height, P.z + R - w.fz); if (ex > sx && ey > sy) c.drawImage(this.base, sx, sy, ex - sx, ey - sy, sx + w.fx, sy + w.fz, ex - sx, ey - sy);
    c.fillStyle = 'rgba(255,225,130,.7)'; for (const v of life.vehicles) c.fillRect(v.x - 2, v.z - 2, 4, 4); c.fillStyle = '#ff6a2b'; for (const t of life.trains) for (const q of t.cars) { c.save(); c.translate(q.x, q.z); c.rotate(-q.yaw); c.fillRect(-2.6, -5.2, 5.2, 10.4); c.restore(); } for (const e of enemies?.enemies ?? []) { if (e.state === 'dead') continue; c.fillStyle = e.type === 'captain' ? '#ffcc33' : '#ff2938'; c.beginPath(); c.arc(e.pos.x, e.pos.z, e.type === 'captain' ? 6 : 4.6, 0, 7); c.fill(); }
    for (const g of this.goals ?? []) { let gx = g.x - P.x, gz = g.z - P.z; const l = Math.hypot(gx, gz), far = 92 / k; if (l > far) { gx *= far / l; gz *= far / l; } c.save(); c.translate(P.x + gx, P.z + gz); c.rotate(-ninja.cameraYaw + Math.PI / 4); c.fillStyle = '#ffd24a'; c.strokeStyle = '#14100a'; c.lineWidth = 3; c.beginPath(); c.rect(-7, -7, 14, 14); c.fill(); c.stroke(); c.restore(); }
    c.setTransform(1, 0, 0, 1, W / 2, H / 2); c.fillStyle = 'rgba(255,140,62,.16)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 44, -Math.PI * 0.72, -Math.PI * 0.28); c.closePath(); c.fill(); c.rotate(ninja.cameraYaw - ninja.facingYaw + Math.PI); c.fillStyle = '#ff7b38'; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 7); c.lineTo(0, 4); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke();
  }
}
