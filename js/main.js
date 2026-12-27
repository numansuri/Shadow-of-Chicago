import * as THREE from 'three';
import { AtmosphereSystem, ATMOSPHERE_PRESETS } from './atmosphere.js';
import { ChicagoCity, PLACES } from './city.js';
import { NinjaPlayer, loadNinjaModel } from './ninja.js';
import { CityLife } from './life.js';
import { EnemySystem } from './enemies.js';
import { CityAudio } from './audio.js';
import { HudSystem } from './hud.js';
import { U } from './shade.js';
import { Minds } from './minds.js';
import { Bubbles, Talk } from './speech.js';
import { Voice } from './voice.js';
import { Stage } from './stage.js';
import { Story } from './story.js';
import { Pace } from './pace.js';

const $ = (id) => document.getElementById(id);
const setProgress = (pct, text) => { performance.mark(text); $('loader-fill').style.width = `${pct}%`; $('loader-status').textContent = text; };
const breathe = () => new Promise((r) => setTimeout(r));

async function boot() {
  const params = new URLSearchParams(location.search); const wanted = Math.max(0, ATMOSPHERE_PRESETS.findIndex((p) => p.id === (params.get('time') || 'live')));
  setProgress(4, 'Setting up the camera...');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.22, 11000);
  const atmosphere = new AtmosphereSystem($('canvas-wrap'), scene, camera);
  const first = ATMOSPHERE_PRESETS[wanted], sky = first.live ? atmosphere.live.weather.refresh() : atmosphere.loadSky(first.sky), model = loadNinjaModel(); sky.catch(() => {}); model.catch(() => {});
  document.fonts?.load?.('700 40px "Bebas Neue"').catch(() => {});

  const city = await ChicagoCity.create(scene, atmosphere, setProgress);
  setProgress(70, 'Bringing in traffic, trains and people...'); await breathe();
  const audio = new CityAudio(), life = new CityLife(scene, city); life.audio = audio; audio.load().catch(() => {}); await life.load();
  setProgress(82, 'Dressing the ninja and the Syndicate...'); await breathe();
  const ninja = new NinjaPlayer(scene, city, audio), rig = await model, enemies = new EnemySystem(scene, city, audio); await enemies.init(rig); ninja.attachModel(rig);
  const hud = new HudSystem(city); ninja.enemies = enemies; ninja.hud = hud; city.safeSpotNear = (p) => life.safeSpot(p, enemies);
  setProgress(86, 'Preparing light and materials...'); await breathe(); await atmosphere.prepare(); setProgress(93, 'Waiting for the light...'); await breathe();
  const light = async (i) => { const p = await atmosphere.applyPreset(i, city); city.landmarks.applyAtmosphere({ ...p, glow: U.uGlow.value }); city.landmarks.capture(atmosphere.renderer, scene); if (!p.live) { city.trees.show(1, 1, 0); life.crowded = life.traffic = 1; } const text = p.live ? atmosphere.live.label : p.label; hud.setAtmosphereLabel(text, atmosphere.isRaining); $('btn-preset').textContent = `TIME: ${p.live && !p.moment ? 'LIVE CHICAGO' : p.label}`; return p; };
  atmosphere.live.onThunder = (flash, delay) => audio.playThunder(flash, delay);
  atmosphere.live.onChange = (L) => { [life.crowded, life.traffic] = L.busy; const c = L.clock, d = c.month * 100 + c.day; city.trees.show(L.leaf.leaf, L.leaf.turn, d >= 1118 || d <= 108 ? Math.max(0, U.uGlow.value - 0.45) * 1.8 : 0); city.landmarks.applyAtmosphere({ glow: U.uGlow.value }); hud.setAtmosphereLabel(L.label, atmosphere.rainOverride === true); };
  await light(wanted);

  let mode = 'title', angle = 0.35; const game = (window.CHICAGO_GAME = { THREE, scene, camera, atmosphere, city, ninja, life, enemies, hud, audio, light, get mode() { return mode; } });
  const voice = (game.voice = new Voice(audio)), speech = (game.speech = new Bubbles(city.world)), stage = (game.stage = new Stage(game, voice, speech)), minds = (game.minds = new Minds(game, stage, voice)), talk = (game.talk = new Talk(game, minds, stage, voice)), story = (game.story = ninja.story = new Story(game, voice)); city.safeSpotNear = (p) => (story.on && story.safe()) || life.safeSpot(p, enemies);
  const WHY = { 'old-server': 'The game server is still the old one. Restart it to connect a model.', 'no-server': 'The game server did not answer.', 'no-sdk': "Anthropic's package is not installed yet.", 'sign-in': 'Not signed in to a Claude Console account.', 'no-credit': 'The Console account has no credit left.', budget: "Today's spending limit is reached.", busy: 'The service is busy, trying again soon.', 'no-connection': 'No connection to the model right now.', off: 'Switched off for this server.', starting: 'Looking for a model...' }, VOICE_WHY = { 'no-key': 'To talk to people with your own voice, add a free Gemini key (see README).', 'bad-key': 'The Gemini key does not work. Conversations use built-in answers.', budget: "Today's limit for live conversations is reached. Conversations go on in writing.", quota: "Google's daily limit for this key is reached. Conversations go on in writing.", 'no-model': 'Gemini Live is not available for this key.' };
  minds.onStatus = (m) => { $('btn-ai').textContent = `PEOPLE: ${m.live ? 'AI MINDS ON' : m.on ? 'AI MINDS OFF' : 'BUILT-IN LINES'}`; $('ai-note').textContent = m.on ? `${m.model} · ${m.dollars < 0.1 ? (m.dollars * 100).toFixed(2) + '¢' : '$' + m.dollars.toFixed(2)} spent today, stops at $${(+m.budget).toFixed(2)}` : WHY[m.why] ?? 'The model is not available right now.'; const v = m.voice; $('voice-note').textContent = v?.live?.on ? `Gemini is on the line when you talk to people · at most ${(v.dollars * 100).toFixed(1)}¢ today, stops at $${(+v.budget).toFixed(2)}` : VOICE_WHY[v?.live?.why ?? v?.why] ?? ''; }; minds.onStatus(minds);
  $('btn-ai').addEventListener('click', async () => { if (minds.on) minds.toggle(); else await minds.refresh(); });
  // one frame. tests call this directly to step through time
  const step = (dt) => {
    if (mode === 'title') { angle += dt * 0.035; const r = 900; camera.fov = 42; camera.position.set(-100 + Math.cos(angle) * r, 235 + Math.sin(angle * 1.7) * 30, -150 + Math.sin(angle) * r); camera.lookAt(-60, 95, -170); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); const f = PLACES.start; life.update(dt, { x: f[0], y: 0, z: f[2] }, camera); life.draw(camera); city.update(dt, camera, camera.position, atmosphere); atmosphere.update(dt, camera.position); return; }
    if (mode !== 'playing') return; life.update(dt, ninja.position, camera, ninja, enemies); ninja.update(dt, camera); enemies.update(dt, ninja, hud); life.resolvePlayerCrowdCollision(ninja); minds.update(dt); talk.update(dt); story.update(dt, camera); camera.updateMatrixWorld(); stage.update(dt); speech.update(dt, camera, hud.lockAt); life.draw(camera); city.update(dt, camera, ninja.position, atmosphere); atmosphere.update(dt, ninja.position); atmosphere.final.uniforms.uFade.value = ninja.fade; audio.updateAmbience(ninja.position.y, Math.hypot(ninja.velocity.x, ninja.velocity.z), atmosphere.live.on && atmosphere.rainOverride === null ? atmosphere.live.state.rain : atmosphere.isRaining, life.closestTrainDist, atmosphere.live.on ? atmosphere.live.state.wind.speed : 4, atmosphere.openSky); audio.listen(camera); hud.update(dt, ninja, life, camera, enemies);
  };
  const draw = () => { const b = city.landmarks.bean.position; if (mode !== 'title' && Math.hypot(b.x - camera.position.x, b.z - camera.position.z) < 60) city.landmarks.capture(atmosphere.renderer, scene, camera.position); atmosphere.render(); };
  Object.assign(game, { step, draw });

  // ---- menus
  const lock = () => Promise.resolve(document.body.requestPointerLock?.()).catch(() => {});
  const calm = (t) => { enemies.blind = Math.max(enemies.blind || 0, t); }; // nobody notices the ninja for a moment
  const play = () => { if (mode === 'title') calm(7); mode = 'playing'; audio.unlock(); ninja.enabled = true; $('title-screen').classList.add('hidden'); $('pause-screen').classList.add('hidden'); hud.setVisible(true); lock(); };
  const tell = (n) => { if (mode === 'title') enemies.blind = 9; play(); story.start(n); };
  // browsers hold the sound back until the first click or key, and sometimes later again
  for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => audio.ctx && audio.ctx.state !== 'running' && audio.unlock(), true);
  const pause = () => { if (mode !== 'playing') return; talk.close(false); stage.stop(); story.quiet(); voice.hush(); minds.refresh(); mode = 'paused'; $('pause-screen').classList.toggle('story', story.on); ninja.enabled = false; ninja.keys.clear(); $('pause-screen').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock?.(); };
  let busy = false; const nextTime = async () => { if (busy) return; busy = true; try { atmosphere.rainOverride = null; hud.showToast('THE LIGHT IS CHANGING...', 1.2); const p = await light(atmosphere.presetIndex + 1); hud.showToast(p.label); } finally { busy = false; } };
  const go = (place, text) => () => { ninja.teleport(...PLACES[place]); stage.stop(); speech.clear(); calm(3); hud.showToast(text); play(); };
  const buttons = () => { const s = story.saved, more = s.open > 0; $('btn-story').textContent = $('btn-pause-story').textContent = s.done && !s.ch ? 'PLAY THE STORY AGAIN' : more ? `CONTINUE · CHAPTER ${s.ch + 1}` : 'PLAY THE STORY'; const c = $('chapters'); c.classList.toggle('hidden', !more); c.textContent = 'CHAPTER'; for (let i = 0; i <= s.open; i++) { const b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1; b.addEventListener('click', () => tell(i)); c.appendChild(b); } }; story.onSaved = buttons; buttons(); const names = () => { $('btn-sound').textContent = `SOUND: ${audio.on ? 'ON' : 'OFF'}`; $('btn-voices').textContent = `VOICES: ${voice.on ? 'ON' : 'OFF'}`; }; names(); $('btn-sound').addEventListener('click', () => { audio.toggle(); names(); }); $('btn-voices').addEventListener('click', () => { voice.toggle(); names(); });
  $('btn-story').addEventListener('click', () => tell(story.saved.ch)); $('btn-pause-story').addEventListener('click', () => tell(story.saved.ch)); $('btn-leave').addEventListener('click', () => { story.leave(); play(); }); $('btn-end-free').addEventListener('click', () => { story.leave(); play(); }); $('btn-end-again').addEventListener('click', () => { lock(); story.start(0); });
  $('btn-play').addEventListener('click', play); $('btn-resume').addEventListener('click', play); $('btn-preset').addEventListener('click', nextTime); $('btn-cycle-time').addEventListener('click', nextTime);
  $('btn-teleport-roof').addEventListener('click', go('willis', 'WILLIS TOWER ROOF — 442 M')); $('btn-teleport-bean').addEventListener('click', go('bean', 'MILLENNIUM PARK — CLOUD GATE')); $('btn-teleport-river').addEventListener('click', go('riverwalk', 'CHICAGO RIVERWALK'));
  addEventListener('keydown', (e) => { if (e.repeat) return; if (e.code === 'Escape' || e.code === 'Tab') { if (mode === 'title') return; e.preventDefault(); if (story.over) return; mode === 'playing' ? pause() : play(); } else if (e.code === 'KeyT' && mode !== 'title' && !story.on) nextTime(); else if (e.code === 'KeyR' && mode === 'playing' && !story.on) { const r = atmosphere.toggleRain(city); hud.setAtmosphereLabel(atmosphere.live.on ? atmosphere.live.label : atmosphere.currentPreset.label, r); hud.showToast(r ? 'RAIN' : 'RAIN STOPPED'); } });
  let locked = false; document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) locked = true; else if (locked) { locked = false; if (!talk.person && !story.over) pause(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // ---- get every shader ready before the first real frame, then pick a picture size this computer can hold at 60 fps
  setProgress(95, 'Final checks...'); await breathe(); life.update(0.016, { x: PLACES.start[0], y: 0, z: PLACES.start[2] }, camera); game.warm = warm; warm(scene, atmosphere, camera, city, life);
  const pace = (game.pace = new Pace(atmosphere)); await firstPace(pace, atmosphere, camera, city, life);
  const resize = () => atmosphere.resize(innerWidth, innerHeight); addEventListener('resize', resize);
  if (params.has('story')) tell(Math.max(0, (+params.get('story') || 1) - 1)); else if (params.has('autostart')) play();
  setProgress(100, 'Ready'); $('loader').classList.add('done'); setTimeout(() => $('loader').remove(), 800);

  let last = performance.now(); const frame = (now) => { requestAnimationFrame(frame); if (game.manual) return; const raw = (now - last) / 1000, dt = Math.min(0.05, Math.max(0.001, raw)); last = now; step(dt); pace.begin(); draw(); pace.end(); pace.frame(raw); }; requestAnimationFrame(frame);
}
// draw one hidden copy of everything that is not on screen yet, so nothing compiles mid-game
function warm(scene, atmosphere, camera, city, life) { const undo = [], m = new THREE.Matrix4().makeTranslation(0, -900, 0); city.scatter.update(camera, camera.position, true); scene.traverse((o) => { if (o.isInstancedMesh && (o.count === 0 || !o.visible)) { const c = o.count, v = o.visible; o.setMatrixAt(0, m); o.instanceMatrix.needsUpdate = true; o.count = 1; o.visible = true; undo.push(() => { o.count = c; o.visible = v; }); } else if ((o.isMesh || o.isSkinnedMesh) && !o.visible) { o.visible = true; undo.push(() => (o.visible = false)); } }); atmosphere.render(); undo.forEach((f) => f()); }
// look down State Street while the first picture size is chosen
async function firstPace(pace, atmosphere, camera, city, life) { const p = camera.position.clone(), q = camera.quaternion.clone(), f = camera.fov, [x, , z] = PLACES.start; camera.fov = 60; camera.position.set(x, 2, z + 5); camera.lookAt(x - 8, 4, z - 80); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); city.scatter.update(camera, camera.position, true); life.draw(camera); atmosphere.update(0.001, camera.position); await pace.start(); camera.position.copy(p); camera.quaternion.copy(q); camera.fov = f; camera.updateProjectionMatrix(); }

boot().catch((err) => { console.error('Shadow of Chicago could not start:', err); $('loader-status').textContent = `Could not start: ${err.message}`; });
