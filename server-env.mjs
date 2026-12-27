// Settings from the file .env next to this one (NAME=value, one per line). What is already set in the terminal wins. The server never hands
// this file out, and git ignores it. Can be read again while the server runs, so a key that is added later works without a restart.
import fs from 'node:fs';
const mine = new Set();
export function loadEnv() {
  try {
    for (const line of fs.readFileSync(new URL('./.env', import.meta.url), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) { const m = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/.exec(line); if (!m) continue; const v = /^(["']).*\1$/.test(m[2]) ? m[2].slice(1, -1) : m[2].replace(/\s+#.*$/, ''); if (v && (process.env[m[1]] === undefined || mine.has(m[1]))) { process.env[m[1]] = v; mine.add(m[1]); } }
  } catch { /* there is none */ }
}
loadEnv();
