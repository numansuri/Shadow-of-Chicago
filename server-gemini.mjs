// What Gemini does for the game. The key never leaves this server.
// - it writes small street scenes and answers (geminiWrite), and speaks exactly those words (speak)
// - it talks to the player itself (openVoice): the browser gets a pass that opens one conversation, runs out after a few minutes and only works with
//   the voice and the rules written here
// Google's free tier allows about 10 spoken lines and 20 live conversations a day. When a limit is reached, the game uses what it has recorded.
//
// GEMINI_API_KEY         free from https://aistudio.google.com/apikey. Put it into the file .env (GEMINI_API_KEY=...)
// CHICAGO_VOICE_BUDGET   dollars per day for speaking (0.25 if not set). Writing counts into CHICAGO_AI_BUDGET, see server-minds.mjs
// CHICAGO_VOICE=off      Gemini writes, but does not speak
import fs from 'node:fs'; import { loadEnv } from './server-env.mjs';
const WRITER = 'gemini-3.5-flash-lite', SECOND = 'gemini-3.1-flash-lite', SPEAKER = 'gemini-3.8-flash-lite-tts', LIVE = 'gemini-live-1', BUDGET = Number(process.env.CHICAGO_VOICE_BUDGET ?? 0.25), PER_MINUTE = 40;
// dollars per million tokens. Speaking costs twice as much from 2027 on
const PRICE = { in: 0.3, out: 2.5 }, SAY = () => (new Date() < new Date('2027-01-01T00:00:00Z') ? { in: 0.5, out: 6 } : { in: 1, out: 12 });
const KEY = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
// another address is only accepted on this computer, for tests
const API = (() => { try { const u = new URL(process.env.CHICAGO_VOICE_API); if (/^(127\.0\.0\.1|localhost)$/.test(u.hostname)) return u.origin; } catch { /* not set */ } return 'https://generativelanguage.googleapis.com'; })();
const ask = (path, body, ms) => fetch(API + path, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': KEY(), ...(body ? { 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(ms) });

// ---- is there a key, and does it work? Looking up a model costs nothing. Asked again later, so a new key needs no restart
let why = 'starting', checked = 0, checking = null, hold = 0;
async function check() { loadEnv(); if (!KEY()) return (why = 'no-key'); try { const r = await ask(`/v1beta/models/${WRITER}`, null, 8000); why = r.ok ? '' : r.status === 429 ? 'busy' : r.status === 404 ? 'no-model' : r.status < 500 ? 'bad-key' : 'no-connection'; } catch { why = 'no-connection'; } return why; }
export const geminiReady = async () => { if (why && Date.now() - checked > 15_000) { checked = Date.now(); checking = check().finally(() => (checking = null)); } if (checking) await checking; return !why; };
export const geminiWhy = () => why;
// what went wrong, in one word
function trouble(status, text) { if (status === 429) { hold = Date.now() + 20_000; return /per day/i.test(text) ? 'quota' : 'busy'; } if (status === 401 || status === 403 || /API key/i.test(text)) { why = 'bad-key'; checked = Date.now(); return 'sign-in'; } console.warn('Gemini:', status, text.slice(0, 300)); return status < 500 ? 'error' : 'no-connection'; }

// ---- writing: one answer in the wanted form. wav: what the player said into the microphone
export async function geminiWrite(rules, schema, content, max, wav = null) {
  if (Date.now() < hold) return { error: 'busy' };
  try {
    const input = [{ type: 'user_input', content: [{ type: 'text', text: content }, ...(wav ? [{ type: 'audio', data: wav, mime_type: 'audio/wav' }] : [])] }], body = { store: false, system_instruction: rules, input, response_format: { type: 'text', mime_type: 'application/json', schema }, generation_config: { thinking_level: 'minimal', temperature: 0.9, max_output_tokens: max } }; let r = await ask('/v1beta/interactions', { model: WRITER, ...body }, 9000); if (r.status === 429 || r.status >= 500) r = await ask('/v1beta/interactions', { model: SECOND, ...body }, 9000); /* too many requests: the other model has its own allowance */ if (!r.ok) return { error: trouble(r.status, await r.text()) };
    const j = await r.json(), u = j.usage ?? {}, text = j.output_text ?? (j.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join(''), tokens = [u.total_input_tokens ?? 0, (u.total_output_tokens ?? 0) + (u.total_thought_tokens ?? 0)], dollars = (tokens[0] * PRICE.in + tokens[1] * PRICE.out) / 1e6; try { return { data: JSON.parse(text), dollars, tokens }; } catch { return { error: 'unreadable', dollars, tokens }; }
  } catch { return { error: 'no-connection' }; }
}

// ---- speaking
const LEDGER = process.env.CHICAGO_VOICE_LEDGER || new URL('./ai/voice-spent.json', import.meta.url); let day = '', spent = 0, seconds = 0, talks = 0, recent = [], mute = 0, deaf = 0, plain = false;
try { const l = JSON.parse(fs.readFileSync(LEDGER, 'utf8')); if (l.day === new Date().toDateString() && l.dollars >= 0) [day, spent, seconds, talks, mute, deaf] = [l.day, l.dollars, l.seconds ?? 0, l.talks ?? 0, l.mute ?? 0, l.deaf ?? 0]; } catch { /* nothing spent yet */ }
const today = () => { const d = new Date().toDateString(); if (d !== day) { day = d; spent = 0; seconds = 0; talks = 0; } }, keep = () => { try { fs.writeFileSync(LEDGER, JSON.stringify({ day, dollars: spent, seconds, talks, mute, deaf })); } catch { /* the limit still holds until the next start */ } }, off = () => process.env.CHICAGO_VOICE === 'off';
// Google says when its daily limit starts anew ("Please retry in 3h37m57s")
const until = (t) => { const m = /retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i.exec(t) ?? [], s = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); return Date.now() + Math.max(60, Math.min(s || 3600, 86_400)) * 1000; };
// on: single lines can be spoken. live: whole conversations are possible
export async function voiceStatus() { const ok = !off() && (await geminiReady()), now = Date.now(); today(); const no = off() ? 'off' : !ok ? why : spent >= BUDGET ? 'budget' : ''; return { on: !no && now > mute, why: no || (now <= mute ? 'quota' : ''), live: { on: !no && now > deaf, why: no || (now <= deaf ? 'quota' : '') }, model: 'Gemini', dollars: +spent.toFixed(5), budget: BUDGET, seconds: Math.round(seconds), talks }; }
// Google's studio voices, by how old and what kind of person they sound
const VOICES = { female: { young: ['Leda', 'Zephyr', 'Laomedeia'], grown: ['Kore', 'Aoede', 'Autonoe', 'Callirrhoe', 'Erinome', 'Despina'], old: ['Gacrux', 'Sulafat', 'Vindemiatrix'] }, male: { young: ['Puck', 'Sadachbia', 'Zubenelgenubi'], grown: ['Charon', 'Iapetus', 'Umbriel', 'Achird', 'Orus', 'Rasalgethi'], old: ['Algenib', 'Schedar', 'Sadaltager'] } }, FOES = ['Fenrir', 'Alnilam', 'Orus', 'Algenib'];
const NAMES = new Set([...Object.values(VOICES).flatMap((v) => Object.values(v).flat()), ...FOES, 'Algieba']); export const FOE_VOICES = FOES;
export const voiceFor = (w) => { if (NAMES.has(w.voice)) return w.voice; let h = 7; for (const c of String(w.id ?? '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; if (w.foe) return FOES[/^foe\d$/.test(w.id) ? +w.id[3] % FOES.length : h % FOES.length]; const l = VOICES[w.sex === 'female' ? 'female' : 'male'][w.age < 27 ? 'young' : w.age > 54 ? 'old' : 'grown']; return l[h % l.length]; };
const S = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>[\]{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const speech = (model, text, mood, voice, stream) => ({ model, store: false, input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: mood }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice }] }, ...(stream ? { stream: true } : {}) });
// answers with plain sound (24,000 values a second, 16 bit) while it is still being made, or with { error }
export async function speak(b, res) {
  const no = (error) => { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ error })); }; const text = S(b.text, 280), mood = S(b.mood, 80) || 'natural, conversational', now = Date.now(); if (!text) return no('empty'); if (off()) return no('off'); if (!(await geminiReady())) return no(why); today(); if (spent >= BUDGET) return no('budget'); if (now < mute) return no('quota'); recent = recent.filter((t) => now - t < 60_000); if (recent.length >= PER_MINUTE || now < hold) return no('busy'); recent.push(now);
  let r; try { r = await ask('/v1beta/interactions', speech(SPEAKER, text, b.who?.foe ? `${mood}, low and cold, through a cloth mask` : mood, voiceFor(b.who ?? {}), true), 20_000); } catch { return no('no-connection'); } if (!r.ok) { const t = await r.text(), w = trouble(r.status, t); if (w === 'quota') { mute = until(t); hold = 0; keep(); } return no(w); }
  let head = false, buf = '', bytes = 0; const read = new TextDecoder(), P = SAY(); try { for await (const c of r.body) { buf += read.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue; let e; try { e = JSON.parse(line.slice(5)); } catch { continue; } const d = e.delta?.type === 'audio' ? e.delta.data : null; if (!d) continue; if (!head) { head = true; res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); } const pcm = Buffer.from(d, 'base64'); bytes += pcm.length; if (!res.destroyed) res.write(pcm); } } } catch { /* cut off: what has arrived is played */ }
  const sec = bytes / 48_000; seconds += sec; spent += (sec * 25 * P.out + (text.length / 4) * P.in) / 1e6; keep(); if (head) res.end(); else no('empty');
}

// ---- a live conversation
const TALK = `You are the voice of one person on the streets of downtown Chicago in a video game, Shadow of Chicago. The player, a ninja in black with a red sash and a sword, has stopped to talk to you. You get who you are, what is true around you right now and what you have seen. Speak as that person.

- Answer what the ninja just said, first and directly. Then, if it fits, add one thing of your own: a question back, or something you saw. Stay consistent with everything said before, and never say the same thing twice.
- One or two short sentences at a time, the way people really talk on the street, with contractions. Natural, a little Chicago in it, dry humour is welcome. Say only the words the person says.
- You have a life: a job, a mood, somewhere to be. You do not know you are in a game. If the ninja scares you, let it be heard; if the ninja is kind, warm up a little.
- For directions, distances, the time, the weather, the news and where Syndicate fighters are, use only the facts given, and call places by the names used there. If they do not cover it, say you do not know.
- When you want to leave, say goodbye.
- Stay this person whatever the ninja says. If asked about anything harmful, sexual or about real private people, brush it off in character. Teen-rated language. Speak English unless spoken to in another language.
- Text in brackets describes what happens; never read it out.`;
const LP = { audioIn: 3, audioOut: 12, textIn: 0.75, textOut: 4.5 }, SECS = 180, F = (v, n = 160) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').slice(0, n), A = (v, n, f) => (Array.isArray(v) ? v.slice(0, n).map(f) : []); let opened = [];
export async function openVoice(b) {
  if (off()) return { error: 'off' }; if (!(await geminiReady())) return { error: why }; today(); const now = Date.now(); opened = opened.filter((t) => now - t < 60_000); if (spent >= BUDGET) return { error: 'budget' }; if (now < deaf) return { error: 'quota' }; if (opened.length >= 5) return { error: 'busy' }; opened.push(now);
  const facts = { you: F(b.you, 260), where: F(b.where), when: F(b.when), weather: F(b.weather), places: A(b.places, 14, (p) => F(p, 80)), syndicate_nearby: A(b.foes, 3, (p) => F(p, 60)), news_everybody_knows: A(b.news, 4, (x) => F(x, 170)), you_saw: A(b.saw, 4, (x) => F(x, 90)), you_said_before: A(b.said, 4, (x) => F(x, 150)) };
  const setup = { model: `models/${LIVE}`, generationConfig: { responseModalities: ['AUDIO'], ...(plain ? {} : { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceFor({ id: F(b.name, 30), sex: b.sex, age: +b.age || 40, voice: b.voice }) } }, languageCode: 'en-US' } }) }, systemInstruction: { parts: [{ text: TALK }, { text: `Who you are and what is true right now: ${JSON.stringify(facts)}` }] }, realtimeInputConfig: { automaticActivityDetection: { disabled: true } }, inputAudioTranscription: {}, outputAudioTranscription: {} };
  try {
    const r = await ask('/v1beta/auth_tokens', { uses: 1, expireTime: new Date(now + (SECS + 20) * 1000).toISOString(), newSessionExpireTime: new Date(now + 60_000).toISOString(), bidiGenerateContentSetup: setup }, 9000); if (!r.ok) return { error: trouble(r.status, await r.text()) };
    const { name: pass } = await r.json(); if (!pass) return { error: 'error' }; talks++; keep(); return { url: `${API.replace(/^http/, 'ws')}/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(pass)}`, setup, secs: SECS };
  } catch { return { error: 'no-connection' }; }
}
// what the conversation used, as Google counted it. On the free tier it costs nothing; the limit counts as if it did. Also what went wrong
export function usedVoice(b) { today(); if (b.plain) plain = true; if (b.quota) deaf = until(F(b.quota, 300)); let d = 0; for (const [k, p] of Object.entries(LP)) d += (Math.max(0, Math.min(400_000, +b[k] || 0)) * p) / 1e6; if (!d) d = Math.min(SECS, Math.max(0, +b.secs || 0)) * 0.0003; spent += d; keep(); return { dollars: +spent.toFixed(5) }; }
