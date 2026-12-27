import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KatanaCombatRig } from './sword.js';
import { HumanRig, fitModel, centreClips } from './rig.js';
import { enhanceAll, overlay, U } from './shade.js';
import { contactGeometry, contactMaterial } from './models.js';
import { PLACES } from './city.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
const RUN = 7.4, SPRINT = 15.2, GRAVITY = 26.5, RADIUS = 0.4, HEIGHT = 1.82;
export const NINJA_HEIGHT = HEIGHT;

// Loads the ninja once. The Syndicate share the same model and clips.
export async function loadNinjaModel(url = './assets/ninja_animated.glb') {
  const [gltf, walk] = await Promise.all([
    new GLTFLoader().loadAsync(url),
    fetch('./assets/lod/ninja_walk.json').then((r) => { if (!r.ok) throw new Error('could not load the walk cycle'); return r.json(); })
  ]);
  const clips = [...gltf.animations.map((c) => { const k = c.clone(); k.name = c.name.toLowerCase(); return k; }), THREE.AnimationClip.parse({ ...walk, name: 'walk' })];
  centreClips(gltf.scene, clips);
  return { scene: gltf.scene, clips };
}

export class NinjaPlayer {
  constructor(scene, city, audio) {
    this.scene = scene; this.city = city; this.world = city.world; this.audio = audio;
    const [x, y, z, yaw] = PLACES.start;
    this.position = new THREE.Vector3(x, y, z);
    this.prevPosition = this.position.clone();
    this.velocity = new THREE.Vector3();
    this.visualY = y;
    this.facingYaw = yaw; // 0 looks south (+z), PI looks north
    this.cameraYaw = yaw - Math.PI;
    this.cameraPitch = 0.16;
    this.cameraDist = 5.0;
    this.cameraPos = new THREE.Vector3(x, y + 3, z + 5);
    this.cameraLook = new THREE.Vector3(x, y + 1.7, z);
    // movement state
    this.grounded = true; this.surface = 'concrete'; this.platform = null; this.airTime = 0; this.coyote = 0;
    this.jumpsUsed = 0; this.flipTimer = 0; this.gliding = false;
    this.wallRunning = false; this.wallSide = 0; this.wallRunTimer = 0; this.wallCooldown = 0; this.wallNormal = new THREE.Vector3();
    this.climb = null; // smooth move onto a ledge
    // grapple
    this.grappleTarget = null; this.grappling = false; this.grapplePhase = 'idle'; this.grappleShootT = 0; this.grappleTimer = 0; this.grappleBoostArmed = false;
    this.grappleAnchor = new THREE.Vector3(); this.grappleLandPoint = new THREE.Vector3(); this.grappleOutNormal = new THREE.Vector3(); this.grappleBody = null; this._scan = 0;
    // combat
    this.health = 100; this.maxHealth = 100; this.regenDelay = 0; this.damageFlash = 0; this.stamina = 100;
    this.dashTimer = 0; this.dashCooldown = 0; this.slashTimer = 0; this.slashCombo = 0; this.hitstopTimer = 0; this.cameraShake = 0;
    this.shurikenCooldown = 0; this.shurikens = []; this.fade = 0; this.fadeTo = 0; this.escape = null;
    this.enemies = null; this.hud = null; this.combatRig = new KatanaCombatRig(scene);
    this.stateLabel = 'ON FOOT'; this.idleClock = 0; this.keys = new Set(); this.pointerLocked = false; this.dragging = false; this.enabled = false;
    this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._sub = new THREE.Vector3(); this._ray = new THREE.Vector3();

    this.root = new THREE.Group(); this.root.position.copy(this.position); scene.add(this.root);
    this.bodyPivot = new THREE.Group(); this.root.add(this.bodyPivot);
    const rim = new THREE.PointLight('#a8c4e8', 1.6, 5.2, 1.6); rim.position.set(0.45, 1.9, -1.15); this.root.add(rim); this.rimLight = rim;
    this.shadowBlob = new THREE.Mesh(contactGeometry(0.42, 0.42), contactMaterial(true)); this.shadowBlob.renderOrder = 26; scene.add(this.shadowBlob);
    this._buildFx(); this._bindEvents();
  }

  attachModel({ scene: model, clips }) {
    enhanceAll(model, true);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.material.roughness = Math.min(o.material.roughness, 0.86); } if (o.name === 'L_Hand') this.leftHand = o; });
    this.fit = fitModel(model, clips, HEIGHT);
    this.bodyPivot.add(model); this.model = model;
    this.rig = new HumanRig(this.root, model, clips, { height: HEIGHT });
    this.combatRig.bindSkeleton(model, this.bodyPivot);
  }

  // ------------------------------------------------------------------ effects
  _buildFx() {
    // grapple cable: a thin tube so it is visible at any angle
    const g = new THREE.CylinderGeometry(0.018, 0.018, 1, 6, 1, true).translate(0, 0.5, 0);
    this.cable = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.9, roughness: 0.3, emissive: '#5a4a30', emissiveIntensity: 0.5 })); this.cable.visible = false; this.cable.frustumCulled = false; this.cable.castShadow = false; this.scene.add(this.cable);
    // pooled puffs and sparks, drawn in one call
    const N = (this.fxMax = 320), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.fxPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.fxCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); geo.setAttribute('iP', this.fxPos); geo.setAttribute('iC', this.fxCol); geo.instanceCount = 0;
    this.fxMesh = new THREE.Mesh(geo, overlay(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 iP; attribute vec4 iC; varying vec4 vC; varying vec2 vQ; void main() { vC = iC; vQ = position.xy; vec4 p = viewMatrix * vec4( iP.xyz, 1.0 ); p.xy += position.xy * iP.w; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec4 vC; varying vec2 vQ; void main() { float d = dot( vQ, vQ ); if ( d > 1.0 ) discard; float a = 1.0 - d; gl_FragColor = vec4( vC.rgb, vC.a * a * a ); }' }), true)); this.fxMesh.frustumCulled = false; this.fxMesh.renderOrder = 70; this.scene.add(this.fxMesh); this.fx = [];
    this._c = new THREE.Color();
  }
  _spawnSmokeBurst(origin, count, color) { this._c.set(color); const hot = this._c.r > 0.9 && this._c.b < 0.6; for (let i = 0; i < count; i++) { if (this.fx.length >= this.fxMax) this.fx.shift(); const life = 0.35 + Math.random() * 0.3; this.fx.push({ x: origin.x, y: origin.y + 0.05, z: origin.z, vx: (Math.random() - 0.5) * (hot ? 8 : 4), vy: 0.5 + Math.random() * (hot ? 5 : 2.4), vz: (Math.random() - 0.5) * (hot ? 8 : 4), r: hot ? 0.035 + Math.random() * 0.03 : 0.14 + Math.random() * 0.2, life, max: life, hot, c: [this._c.r, this._c.g, this._c.b] }); } }
  _updateFx(dt) { const P = this.fxPos.array, C = this.fxCol.array; let n = 0; for (let i = this.fx.length - 1; i >= 0; i--) { const p = this.fx[i]; p.life -= dt; if (p.life <= 0) { this.fx.splice(i, 1); continue; } const k = Math.pow(0.05, dt); p.vx *= k; p.vz *= k; p.vy = p.hot ? p.vy - 14 * dt : p.vy * k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const a = p.life / p.max; P[n * 4] = p.x; P[n * 4 + 1] = p.y; P[n * 4 + 2] = p.z; P[n * 4 + 3] = p.hot ? p.r : p.r * (1 + (1 - a) * 1.8); const g = p.hot ? 3.2 : 0.75; C[n * 4] = p.c[0] * g; C[n * 4 + 1] = p.c[1] * g; C[n * 4 + 2] = p.c[2] * g; C[n * 4 + 3] = a * (p.hot ? 1 : 0.42); n++; } this.fxMesh.geometry.instanceCount = n; this.fxMesh.visible = n > 0; this.fxPos.needsUpdate = this.fxCol.needsUpdate = true; }

  // ------------------------------------------------------------------ input
  _bindEvents() {
    const lock = () => Promise.resolve(document.body.requestPointerLock?.()).catch(() => {});
    window.addEventListener('keydown', (e) => { if (!this.enabled || this.talking) return; if (e.code === 'Space') e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (e.code === 'Space') this._jump(); else if (e.code === 'KeyF') this._grapple(); else if (e.code === 'KeyC' || e.code === 'KeyQ') this._dash(); else if (e.code === 'KeyE') this._throwShuriken(); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.dragging = false; });
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = !!document.pointerLockElement; });
    window.addEventListener('mousemove', (e) => { if (!this.enabled || this.talking || !(this.pointerLocked || this.dragging)) return; const mx = clamp(e.movementX, -180, 180), my = clamp(e.movementY, -180, 180); this.cameraYaw -= mx * 0.0024; this.cameraPitch = clamp(this.cameraPitch + my * 0.0021, -0.62, 1.2); });
    window.addEventListener('mousedown', (e) => { if (!this.enabled || this.talking || e.target.closest?.('button')) return; if (e.button === 0) { this.dragging = true; if (!this.pointerLocked) lock(); this._slash(); } else if (e.button === 2) this._grapple(); });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.dragging = false; });
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('wheel', (e) => { if (this.enabled) this.cameraDist = clamp(this.cameraDist + e.deltaY * 0.004, 3.0, 9.5); }, { passive: true });
  }

  teleport(x, y, z, yaw = Math.PI) {
    this.position.set(x, y, z); this.prevPosition.copy(this.position); this.visualY = y; this.velocity.set(0, 0, 0); this.facingYaw = yaw; this.cameraYaw = yaw - Math.PI;
    this.grappling = this.wallRunning = this.gliding = false; this.grapplePhase = 'idle'; this.climb = null; this.platform = null; this.grounded = false; this.cable.visible = false; this.airTime = 0;
    this.cameraLook.set(x, y + 1.72, z); this.cameraPos.set(x + Math.sin(this.cameraYaw) * 5, y + 2.6, z + Math.cos(this.cameraYaw) * 5);
  }

  // ------------------------------------------------------------------ actions
  _jump() {
    if (this.climb) return;
    if (this.grappling) { if (!this.grappleBoostArmed) { this.grappleBoostArmed = true; this.audio?.playGrappleBoost(); this._spawnSmokeBurst(this._v.copy(this.position).setY(this.position.y + 1), 7, '#6ce6ff'); } return; }
    if (this.combatRig.isAttacking) this.combatRig.cancelAttack();
    if (this.wallRunning) { this.wallRunning = false; this.wallCooldown = 0.3; this.velocity.set(this.wallNormal.x * 13.5 + Math.sin(this.facingYaw) * 9, 13.2, this.wallNormal.z * 13.5 + Math.cos(this.facingYaw) * 9); this.jumpsUsed = 1; this.flipTimer = 0.55; this._spawnSmokeBurst(this.position, 5, '#d6dee8'); this.audio?.playJump(true); return; }
    if (this.grounded || this.coyote > 0) { this.velocity.y = 11.6; if (this.platform) { const p = this.platform, dt = this._dt || 0.016; this.velocity.x += p.dx / dt; this.velocity.z += p.dz / dt; } this.grounded = false; this.platform = null; this.coyote = 0; this.jumpsUsed = 1; this._spawnSmokeBurst(this.position, 4, '#b8c2ce'); this.audio?.playJump(false); }
    else if (this.jumpsUsed < 2) { this.velocity.y = 11.2; this.jumpsUsed = 2; this.flipTimer = 0.56; this._spawnSmokeBurst(this.position, 6, '#e0e6f0'); this.audio?.playJump(true); }
  }
  _grapple() {
    if (this.climb) return;
    if (this.grappling) { this._endGrapple(); return; }
    if (!this.grappleTarget) return;
    if (this.combatRig.isAttacking) this.combatRig.cancelAttack();
    const t = this.grappleTarget; this.grappling = true; this.grapplePhase = 'shoot'; this.grappleShootT = 0; this.grappleTimer = 0; this.grappleBoostArmed = false; this.gliding = false; this.wallRunning = false; this.grounded = false; this.platform = null; this.jumpsUsed = 0;
    this.grappleAnchor.copy(t.point); this.grappleLandPoint.copy(t.landPoint); this.grappleOutNormal.copy(t.outNormal); this.grappleBody = t.dynamic ? t.box : null; this.grappleTag = t.tag; this.stamina = Math.max(0, this.stamina - 10);
    this.facingYaw = Math.atan2(this.grappleAnchor.x - this.position.x, this.grappleAnchor.z - this.position.z); this.audio?.playGrapple();
  }
  _endGrapple() { this.grappling = false; this.grapplePhase = 'idle'; this.grappleBoostArmed = false; this.grappleBody = null; this.cable.visible = false; }
  _dash() { if (this.dashCooldown > 0 || this.stamina < 18 || this.climb || this.grappling) return; if (this.combatRig.isAttacking) this.combatRig.cancelAttack(); this.dashCooldown = 0.85; this.dashTimer = 0.22; this.stamina = Math.max(0, this.stamina - 22); this.velocity.x = Math.sin(this.facingYaw) * 27; this.velocity.z = Math.cos(this.facingYaw) * 27; if (!this.grounded) this.velocity.y = Math.max(this.velocity.y, 2.2); this._spawnSmokeBurst(this._v.copy(this.position).setY(this.position.y + 1), 10, '#1e2430'); this.audio?.playDash(); }
  _slash() { if (this.grappling || this.climb) return; const l = this.combatRig.requestSlash(this.grounded); if (l) this._launchSlash(l); }
  _launchSlash({ move, moveIndex, wasSheathed }) { this.slashCombo = moveIndex; this.slashTimer = move.duration; let yaw = this.cameraYaw + Math.PI; const e = this.enemies?.nearest(this.position, 4.6); if (e) { const a = Math.atan2(e.pos.x - this.position.x, e.pos.z - this.position.z); if (Math.abs(wrap(a - yaw)) < 1.25) yaw = a; } this.facingYaw = yaw; let sp = this.grounded ? move.lunge : Math.min(6.4, move.lunge); if (e) { const d = Math.hypot(e.pos.x - this.position.x, e.pos.z - this.position.z); if (d < 1.7) sp *= clamp((d - 0.9) / 0.8, 0, 1); } this.velocity.x = Math.sin(yaw) * sp; this.velocity.z = Math.cos(yaw) * sp; if (!this.grounded) this.velocity.y = Math.max(this.velocity.y, 3); if (wasSheathed) this.audio?.playDraw(); this.audio?.playSlash(moveIndex); }
  _throwShuriken() {
    if (this.shurikenCooldown > 0 || this.climb) return; this.shurikenCooldown = 0.24; const dir = new THREE.Vector3(-Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch), -Math.sin(this.cameraPitch) + 0.04, -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)).normalize();
    this._star ??= { g: new THREE.OctahedronGeometry(0.18, 0).scale(1, 0.16, 1), m: new THREE.MeshStandardMaterial({ color: '#e8f0fa', emissive: '#ff8a3d', emissiveIntensity: 0.7, metalness: 0.95, roughness: 0.15 }) }; const star = new THREE.Mesh(this._star.g, this._star.m); star.position.copy(this.position).add(this._v.set(0, 1.45, 0)).addScaledVector(dir, 0.6); this.scene.add(star); this.shurikens.push({ mesh: star, vel: dir.multiplyScalar(58), life: 1.6 }); this.audio?.playShuriken();
  }
  takeDamage(amount, from, hud) {
    if (this.escape) return; if (this.dashTimer > 0) { this._spawnSmokeBurst(this._v.copy(this.position).setY(this.position.y + 1.1), 8, '#58e2ff'); this.audio?.playJump(true); hud?.showToast('SHADOW DODGE!', 1.2); return; }
    this.health = Math.max(0, this.health - amount); this.regenDelay = 3.8; this.damageFlash = 0.45; this.cameraShake = Math.max(this.cameraShake, 0.28); this.audio?.playPlayerHit?.();
    if (from) { const dx = this.position.x - from.x, dz = this.position.z - from.z, d = Math.hypot(dx, dz) || 1; this.velocity.x += (dx / d) * 6.5; this.velocity.z += (dz / d) * 6.5; } this._spawnSmokeBurst(this._v.copy(this.position).setY(this.position.y + 1.15), 8, '#ff3434');
    if (this.health <= 0) { // vanish in smoke and reappear out of reach
      this._spawnSmokeBurst(this._v.copy(this.position).setY(this.position.y + 1), 26, '#cfd6de'); this.escape = { t: 0, to: this.city.safeSpotNear?.(this.position) }; hud?.showToast('SHADOW SUBSTITUTION — BACK ON YOUR FEET', 2.6); }
  }

  // ------------------------------------------------------------------ frame
  update(dt, camera) {
    this._dt = dt; if (this.escape) { const e = this.escape; e.t += dt; this.fade = clamp(e.t < 0.45 ? e.t / 0.35 : 1 - (e.t - 0.6) / 0.5, 0, 1); if (e.t > 0.45 && e.to) { this.teleport(...e.to); this.enemies?.loseTrack(); this.health = this.maxHealth; this.stamina = 100; e.to = null; } if (e.t > 1.1) { this.escape = null; this.fade = 0; } }
    if (this.hitstopTimer > 0) { this.hitstopTimer -= dt; this._updateCamera(dt, camera); this._updateShurikens(dt); this._updateFx(dt); return; }
    this.idleClock += dt; if (this.platform) { const p = this.platform; this.world.carry(p, this.position); if (p.dyaw) this.facingYaw += p.dyaw; } this.prevPosition.copy(this.position); for (const k of ['wallCooldown', 'dashCooldown', 'dashTimer', 'slashTimer', 'damageFlash', 'shurikenCooldown', 'flipTimer', 'coyote']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt); if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6); if (this.regenDelay > 0) this.regenDelay -= dt; else if (this.health < this.maxHealth) this.health = Math.min(this.maxHealth, this.health + 10 * dt);
    this._combat(dt); const drawn = this.combatRig.isDrawn; if (this._drawn && !drawn) this.audio?.playSheathe(); this._drawn = drawn;
    // input relative to the camera
    const K = this.keys, on = this.enabled && !this.escape && !this.talking; const f = on ? (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) : 0, r = on ? (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) : 0; const sprint = on && (K.has('ShiftLeft') || K.has('ShiftRight')), walk = on && (K.has('ControlLeft') || K.has('AltLeft')); const sy = Math.sin(this.cameraYaw), cy = Math.cos(this.cameraYaw); let wx = -sy * f + cy * r, wz = -cy * f - sy * r; const wl = Math.hypot(wx, wz), has = wl > 0.001; if (has) { wx /= wl; wz /= wl; }
    this.input = has; if (this.climb) this._stepClimb(dt); else if (this.grappling) { this._stepGrapple(dt); this._move(dt, has, sprint); } else if (this.wallRunning) { this._stepWallRun(dt, has); this._move(dt, has, sprint); } else { this._stepGround(dt, has, wx, wz, sprint, walk); this._move(dt, has, sprint, wx, wz); }
    const sp = Math.hypot(this.velocity.x, this.velocity.z); if (!this.grappling && !this.wallRunning) this.stateLabel = this.climb ? 'CLIMBING' : this.combatRig.isAttacking ? this.combatRig.activeMoveName : this.dashTimer > 0 ? 'SHADOW DASH' : !this.grounded ? (this.gliding && this.velocity.y < 0 ? 'SHADOW GLIDE' : this.flipTimer > 0 ? 'ACROBATIC FLIP' : 'AIRBORNE') : this.platform?.tag === 'train' ? "RIDING THE 'L'" : this.platform ? 'RIDING' : this.position.y > 16 ? (sp > 10 ? 'ROOFTOP SPRINT' : 'ROOFTOP PERCH') : sp > 10.5 ? 'NINJA SPRINT' : sp > 3 ? 'RUNNING' : sp > 0.4 ? 'WALKING' : this.combatRig.isDrawn ? 'CHUDAN STANCE' : 'SHADOW STANCE';
    this._updateCamera(dt, camera); this._animate(dt); this._cable();
    if (!this.grappling && !this.climb && this.enabled && !this.talking) { this._scan -= dt; if (this._scan <= 0) { this._scan = 0.05; this.grappleTarget = this.city.findArkhamGrappleTarget(camera, this.position, 128); } } else if (!this.enabled || this.talking) this.grappleTarget = null; this._updateShurikens(dt); this._updateFx(dt);
  }

  _combat(dt) {
    const { hitEvent, autoLaunch } = this.combatRig.stepTimers(dt, this.grounded); if (autoLaunch) this._launchSlash(autoLaunch); if (!hitEvent) return; const fin = hitEvent.isFinisher; const res = this.enemies?.applyPlayerSlash(this.position, this.facingYaw, hitEvent.moveIndex, this); if (res?.hits > 0) { this.hitstopTimer = fin ? 0.072 : 0.052; this.cameraShake = Math.max(this.cameraShake, fin ? 0.3 : 0.16); if (res.defeatedName) this.hud?.showToast(`${res.defeatedName} DEFEATED!`, 2); return; } if (this.story?.slashed(this.position, this.facingYaw)) { this.hitstopTimer = 0.06; this.cameraShake = Math.max(this.cameraShake, 0.24); return; }
    const o = this._v.set(this.position.x, this.position.y + 1.15, this.position.z); let best = null; for (const a of [-0.46, 0, 0.46]) { const d = this._v2.set(Math.sin(this.facingYaw + a), 0, Math.cos(this.facingYaw + a)), h = this.world.raycast(o, d, 2.4); if (h && (!best || h.dist < best.dist)) best = h; } if (best) { this._spawnSmokeBurst(best, fin ? 14 : 9, '#ffb84a'); this.audio?.playSteelHit(best); this.hitstopTimer = fin ? 0.068 : 0.046; this.cameraShake = Math.max(this.cameraShake, fin ? 0.26 : 0.14); } else if (fin && this.grounded) { this._spawnSmokeBurst(this._v.set(this.position.x + Math.sin(this.facingYaw) * 1.45, this.position.y + 0.12, this.position.z + Math.cos(this.facingYaw) * 1.45), 12, '#ff8e24'); this.audio?.playLand('metal'); this.cameraShake = Math.max(this.cameraShake, 0.22); }
  }

  _stepGround(dt, has, wx, wz, sprint, walk) {
    const max = walk ? 1.7 : sprint && this.stamina > 2 ? SPRINT : RUN, v = this.velocity, busy = this.combatRig.isAttacking && this.grounded; if (this.dashTimer <= 0) { if (has && !busy) { const k = 1 - Math.exp(-dt * (this.grounded ? 6.5 : 1.9)); v.x += (wx * max - v.x) * k; v.z += (wz * max - v.z) * k; const d = wrap(Math.atan2(wx, wz) - this.facingYaw); this.facingYaw = wrap(this.facingYaw + d * (1 - Math.exp(-dt * 13))); } else if (this.grounded) { const k = Math.exp(-dt * (busy ? 5 : 8.5)); v.x *= k; v.z *= k; if (Math.hypot(v.x, v.z) < 0.12) v.x = v.z = 0; } }
    const glide = !this.grounded && v.y < 0 && this.keys.has('Space') && (this.gliding || this.position.y - this.world.groundAt(this.position.x, this.position.z) > 8); if (glide) { this.gliding = true; v.y = Math.max(v.y - 8.5 * dt, -6.2); if (has) { const k = 1 - Math.exp(-dt * 3.5); v.x += (wx * 16.5 - v.x) * k; v.z += (wz * 16.5 - v.z) * k; } } else v.y = Math.max(v.y - GRAVITY * dt, -52); if (sprint && has && this.grounded) this.stamina = Math.max(0, this.stamina - 6 * dt); else this.stamina = Math.min(100, this.stamina + 20 * dt);
  }
  _stepWallRun(dt, has) { this.wallRunTimer += dt; const n = this.wallNormal; let tx = -n.z, tz = n.x; const s = tx * Math.sin(this.facingYaw) + tz * Math.cos(this.facingYaw) >= 0 ? 1 : -1; tx *= s; tz *= s; this.wallSide = s; this.velocity.set(tx * 15.5 - n.x * 1.6, lerp(3.4, -2.2, this.wallRunTimer / 2.2), tz * 15.5 - n.z * 1.6); this.facingYaw = Math.atan2(tx, tz); this.stamina = Math.max(0, this.stamina - 14 * dt); if (this.wallRunTimer > 2.2 || !has || this.stamina <= 0) { this.wallRunning = false; this.wallCooldown = 0.35; } this.stateLabel = 'WALL-RUN'; }
  _stepGrapple(dt) {
    this.grappleTimer += dt; const b = this.grappleBody; if (b) { this.world.carry(b, this.grappleAnchor); this.world.carry(b, this.grappleLandPoint); } const v = this.velocity; if (this.grapplePhase === 'shoot') { this.grappleShootT = Math.min(1, this.grappleShootT + dt / 0.14); const k = Math.exp(-dt * 10); v.x *= k; v.z *= k; v.y = Math.max(v.y * k, 2.4); if (this.grappleShootT >= 1) { this.grapplePhase = 'pull'; this._spawnSmokeBurst(this.grappleAnchor, 6, '#ffc850'); this.audio?.playHook(this.grappleAnchor); } this.stateLabel = 'GRAPNEL LOCK'; return; }
    const A = this.grappleAnchor, P = this.position, n = this.grappleOutNormal, up = A.y - P.y, flat = Math.hypot(A.x - P.x, A.z - P.z), dist = Math.hypot(up, flat); if (dist < 2.6 || this.grappleTimer > 3.4) { const boost = this.grappleBoostArmed, wall = this.grappleTag === 'wall', late = dist >= 4; const L = this.grappleLandPoint.clone(); const body = this.grappleBody; this._endGrapple(); if (boost) { P.y = Math.max(P.y, A.y + 0.5); v.set(-n.x * 19.5, 21, -n.z * 19.5); this.flipTimer = 0.62; this.gliding = true; this.jumpsUsed = 1; this._spawnSmokeBurst(P, 12, '#9ceeff'); this.audio?.playGrappleBoost(); } else if (wall) { v.set(n.x * 1.5, 9.5, n.z * 1.5); this.jumpsUsed = 0; } else if (!late) this._startClimb(L.x, L.y, L.z, 0.26, body, n); else v.multiplyScalar(0.4); return; }
    const clear = up > 1.8 ? 1.35 : 0; const d = this._v.set(A.x + n.x * clear - P.x, A.y + (up > 1.5 ? 0.6 : 0.2) - P.y, A.z + n.z * clear - P.z); const l = d.length() || 1; d.divideScalar(l); const sp = this.grappleBoostArmed ? 54 : Math.min(46, 28 + this.grappleTimer * 28); v.lerp(d.multiplyScalar(sp), 1 - Math.exp(-dt * 14)); this.facingYaw = Math.atan2(A.x - P.x, A.z - P.z); this.stateLabel = this.grappleBoostArmed ? 'GRAPNEL BOOST!' : 'GRAPNEL PULL';
  }
  // glide smoothly up and over an edge
  _startClimb(x, y, z, time, body = null, n = this.wallNormal) { this.climb = { t: 0, time, from: this.position.clone(), to: new THREE.Vector3(x, y, z), body, n: n.clone() }; this.wallRunning = false; this.velocity.set(0, 0, 0); this.jumpsUsed = 0; this.facingYaw = Math.atan2(-n.x, -n.z); this.audio?.playJump(false); }
  _stepClimb(dt) { const c = this.climb; if (c.body) { this.world.carry(c.body, c.from); this.world.carry(c.body, c.to); } c.t = Math.min(1, c.t + dt / c.time); const u = ease(Math.min(1, c.t * 1.55)), a = ease(clamp((c.t - 0.3) / 0.7, 0, 1)); this.position.set(lerp(c.from.x, c.to.x, a), lerp(c.from.y, c.to.y, u) + Math.sin(c.t * Math.PI) * 0.18, lerp(c.from.z, c.to.z, a)); if (c.t >= 1) { this.position.copy(c.to); this.grounded = true; this.velocity.set(-c.n.x * 3.4, 0, -c.n.z * 3.4); this.climb = null; } }

  _move(dt, has, sprint, wx = 0, wz = 0) {
    const P = this.position, v = this.velocity, was = this.grounded; const n = Math.max(1, Math.min(12, Math.ceil((v.length() * dt) / 0.24))), h = dt / n; let res = null; const snap = was && v.y <= 0.01 ? 0.42 : 0; for (let i = 0; i < n; i++) { this._sub.copy(P); P.addScaledVector(v, h); res = this.city.resolvePhysics(P, this._sub, v, RADIUS, HEIGHT, snap); if (res.grounded && v.y <= 0) break; }
    const drop = this.prevPosition.y - P.y; this.grounded = res.grounded; this.surface = res.surface; this.platform = res.grounded ? res.platform : null; if (this.grounded) { if (!was) { this.landSpeed = this.airTime; if (this.airTime > 0.25) { this._spawnSmokeBurst(P, 5, '#c5cfd8'); this.audio?.playLand(this.surface); this.rig?.act && (this.squash = Math.min(1, this.airTime * 0.8)); } } this.airTime = 0; this.coyote = 0.11; this.jumpsUsed = 0; this.wallRunning = this.gliding = false; if (res.inWater) { v.y = 12.8; this.grounded = false; this.coyote = 0; this._spawnSmokeBurst(P, 14, '#a9d8de'); this.audio?.playJump(false); } } else this.airTime += dt;
    if (this.grappling || this.climb) return; const top = res.wallTopY - P.y; if (res.wallHit && has) { const into = -(wx * res.wallNX + wz * res.wallNZ); const reach = (d) => [P.x - res.wallNX * d, P.z - res.wallNZ * d];
      // step over low things, climb onto ledges, or run along the wall
      if (this.grounded && top > 0.45 && top < 1.45 && into > 0.35 && !this.combatRig.isAttacking && Math.hypot(v.x, v.z) >= 0) { const [x, z] = reach(0.95); const hh = this.world.raycast({ x, y: P.y + top + 1.2, z }, { x: 0, y: -1, z: 0 }, 1.6 + top, { thin: true }); const land = hh ? hh.y : this.world.groundAt(x, z); if (land - P.y < top + 0.3) { v.y = Math.sqrt(2 * GRAVITY * (top + 0.32)); v.x = wx * Math.max(6.2, Math.hypot(wx * RUN, wz * RUN)); v.z = wz * Math.max(6.2, RUN); this.grounded = false; this.coyote = 0; this.jumpsUsed = 1; this.audio?.playJump(false); return; } }
      if (!this.grounded && top > 0.25 && top < 2.1 && (into > 0.2 || this.wallRunning)) { this.wallNormal.copy(res.wallNormal); for (const d of [0.85, 1.25]) { const [x, z] = reach(d), b = this.world.blocker(x, res.wallTopY, z); if (!b) { this._startClimb(x, res.wallTopY, z, 0.3); return; } if (!b.thin) break; } }
      if (!this.grounded && !this.wallRunning && this.wallCooldown <= 0 && this.stamina > 12 && (sprint || this.keys.has('Space')) && Math.hypot(v.x, v.z) > 4.5 && top > 2.5) { this.wallRunning = true; this.wallRunTimer = 0; this.wallNormal.copy(res.wallNormal); this.jumpsUsed = 0; } }
    if (this.wallRunning) { if (!res.wallHit) { this.wallRunning = false; this.wallCooldown = 0.25; } else this.wallNormal.copy(res.wallNormal); }
  }

  // ------------------------------------------------------------------ camera
  _updateCamera(dt, camera) {
    if (!this.enabled) return; const sy = Math.sin(this.cameraYaw), cy = Math.cos(this.cameraYaw), P = this.position, sp = Math.hypot(this.velocity.x, this.velocity.z), k = (r) => 1 - Math.exp(-r * dt); const L = this.cameraLook, want = this._v.set(P.x + cy * 0.42, this.visualY + 1.72, P.z - sy * 0.42); L.x += (want.x - L.x) * k(24); L.z += (want.z - L.z) * k(24); L.y += (want.y - L.y) * k(this.grounded ? 14 : 20); const lag = L.distanceTo(want); if (lag > 1.6) L.lerp(want, 1 - 1.6 / lag);
    const fov = this.grappleBoostArmed ? 80 : this.grappling ? 75 : this.gliding ? 73 : this.wallRunning ? 71 : sp > 11 ? 67 : 60; camera.fov += (fov - camera.fov) * k(6); camera.updateProjectionMatrix();
    const cp = Math.cos(this.cameraPitch), d = this._ray.set(sy * cp, Math.sin(this.cameraPitch) + 0.06, cy * cp).normalize(); let dist = this.cameraDist; // start the test at the head so the camera never looks through a wall
    const o = this._v2.set(P.x, L.y, P.z), side = Math.hypot(L.x - o.x, L.z - o.z); if (side > 0.02) { const h = this.world.raycast(o, { x: (L.x - o.x) / side, y: 0, z: (L.z - o.z) / side }, side + 0.3, { thin: false }); if (h) { const s = Math.max(0, h.dist - 0.3) / side; L.x = o.x + (L.x - o.x) * Math.min(1, s); L.z = o.z + (L.z - o.z) * Math.min(1, s); } } for (const [a, b] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.2]]) { const q = { x: L.x + cy * a, y: L.y + b, z: L.z - sy * a }; const h = this.world.raycast(q, d, dist + 0.35, { thin: false }); if (h && h.dist - 0.35 < dist) dist = Math.max(0.35, h.dist - 0.35); }
    this._dist = this._dist ?? dist; this._dist = dist < this._dist ? dist : this._dist + (dist - this._dist) * k(5); const c = camera.position; c.copy(L).addScaledVector(d, this._dist); const floor = this.world.groundAt(c.x, c.z) + 0.35; if (c.y < floor) c.y = floor; this.cameraPos.copy(c); if (this.cameraShake > 0.001) { const s = this.cameraShake * 0.2, t = this.idleClock * 60; c.x += Math.sin(t * 1.3) * s * 0.5; c.y += Math.sin(t * 1.7 + 1) * s * 0.5; c.z += Math.sin(t * 1.1 + 2) * s * 0.5; } camera.lookAt(L); if (this.model) this.model.visible = this._dist > 0.75;
  }

  // ------------------------------------------------------------------ body
  _animate(dt) {
    const P = this.position; if (this.grounded && !this.climb) { const d = P.y - this.visualY; this.visualY = Math.abs(d) > 0.6 ? P.y : this.visualY + d * (1 - Math.exp(-18 * dt)); } else this.visualY = P.y; this.root.position.set(P.x, this.visualY, P.z); const B = this.bodyPivot, sp = Math.hypot(this.velocity.x, this.velocity.z), k = 1 - Math.exp(-12 * dt); let rel = sp; if (this.platform) rel = sp;
    if (this.flipTimer > 0) { const p = 1 - this.flipTimer / 0.56, a = p * Math.PI * 2; B.rotation.set(a, B.rotation.y, 0); const h = 0.95; B.position.set(0, h - Math.cos(a) * h, -Math.sin(a) * h); } else { if (B.rotation.x > 3) B.rotation.x -= Math.PI * 2; B.position.multiplyScalar(1 - k); const lx = this.wallRunning ? 0.12 : this.grappling ? 0.5 : this.gliding && !this.grounded ? 0.75 : 0, lz = this.wallRunning ? -this.wallSide * 0.42 : 0; B.rotation.x += (lx - B.rotation.x) * k; B.rotation.z += (lz - B.rotation.z) * k; }
    if (this.rimLight) this.rimLight.intensity = 0.25 + 1.35 * U.uDay.value; // in the dark a strong rim light would show up on the pavement
    if (!this.rig) return; const attack = this.combatRig.isAttacking, wall = this.wallRunning; if (!attack) B.rotation.y *= 1 - k; this.rig.update(dt, { speed: wall ? 9.5 : this.grounded ? sp : 0, moveYaw: Math.atan2(this.velocity.x, this.velocity.z), faceYaw: this.facingYaw, legsOnly: false, grounded: (this.grounded || wall) && !this.climb, floating: wall, rising: this.velocity.y > -2 || !!this.climb, airTime: this.airTime, tuck: this.flipTimer > 0 ? Math.sin(clamp(1 - this.flipTimer / 0.56, 0, 1) * Math.PI) : 0, spread: (this._spread = (this._spread || 0) + ((this.gliding && !this.grounded && !this.grappling ? 1 : 0) - (this._spread || 0)) * k), climb: this.climb ? this.climb.t : 0, reach: this.grappling ? this.grappleAnchor : null, y: this.visualY, hop: this.grounded ? Math.max(0, this.combatRig.hipDropOffset) : 0, ground: this.platform || P.y > 0.5 ? null : (x, z, y) => { const g = this.world.groundAt(x, z); return Math.abs(g - y) < 0.35 ? g : y; } }); if (this.rig.stepped && (this.grounded || wall)) this.audio?.playFootstep(wall ? 'metal' : this.surface, sp > 10 || wall);
    if (this.grappling || this.climb || this.flipTimer > 0) this.combatRig.combatBlend *= Math.exp(-dt * 20); this.combatRig.applyAfterMixer(this.root, sp, this.grounded, this.idleClock, this._v.subVectors(P, this.prevPosition)); const g = this.shadowBlob; let y = this.grounded ? this.visualY : -99; if (!this.grounded) { const h = this.world.raycast({ x: P.x, y: P.y + 0.5, z: P.z }, { x: 0, y: -1, z: 0 }, 12, { thin: false }); y = h ? h.y : this.world.groundAt(P.x, P.z); } const up = P.y - y; g.visible = up < 9; g.position.set(P.x, y + 0.015, P.z); g.scale.setScalar(1 + up * 0.12);
  }
  _cable() { const c = this.cable; c.visible = this.grappling; if (!c.visible) return; const a = this._v; if (this.leftHand) a.setFromMatrixPosition(this.leftHand.matrixWorld); else a.copy(this.position).setY(this.position.y + 1.4); const b = this._v2.copy(a).lerp(this.grappleAnchor, this.grapplePhase === 'shoot' ? this.grappleShootT : 1).sub(a), l = b.length(); c.position.copy(a); c.scale.set(1, Math.max(0.01, l), 1); c.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, b.divideScalar(l || 1)); }

  _updateShurikens(dt) { for (let i = this.shurikens.length - 1; i >= 0; i--) { const s = this.shurikens[i], p = s.mesh.position; s.life -= dt; const step = s.vel.length() * dt, d = this._ray.copy(s.vel).normalize(); let hit = null; for (let k = 1; k <= 3 && !hit; k++) hit = this.enemies?.checkShurikenHit(this._v.copy(p).addScaledVector(d, (step * k) / 3), this); const wall = hit ? null : this.world.raycast(p, d, step + 0.1); if (hit || wall || s.life <= 0 || p.y < -7) { if (hit?.defeatedName) this.hud?.showToast(`${hit.defeatedName} DEFEATED!`, 2); else if (wall) { this._spawnSmokeBurst(wall, 5, '#ffb850'); this.audio?.playStar(wall); } this.scene.remove(s.mesh); this.shurikens.splice(i, 1); } else { p.addScaledVector(d, step); s.mesh.rotation.y += dt * 28; } } }
}
