// Load test: simulates N players on separate socket connections playing several rounds.
// Usage: node scripts/loadtest.mjs [url] [players] [rounds]
//   e.g. node scripts/loadtest.mjs http://localhost:3001 250 5
// Needs ADMIN_PIN (default 1234567890@). Run it against a fresh game (it resets the game).
// Players join with real employee IDs read from server/employees.csv (or EMPLOYEES_FILE).
import fs from 'node:fs';
import { io } from 'socket.io-client';

const URL = process.argv[2] || 'http://localhost:3001';
const N = Number(process.argv[3] || 250);
const ROUNDS = Number(process.argv[4] || 5);
const PIN = process.env.ADMIN_PIN || '1234567890@';
const EMP_FILE = process.env.EMPLOYEES_FILE || new URL('../server/employees.csv', import.meta.url);
const EMP_IDS = fs.existsSync(EMP_FILE)
  ? fs.readFileSync(EMP_FILE, 'utf8').split(/\r?\n/).slice(1).map((l) => l.split(',')[0].trim()).filter(Boolean)
  : [];
if (EMP_IDS.length && EMP_IDS.length < N) { console.error(`Only ${EMP_IDS.length} employee IDs available for ${N} players.`); process.exit(1); }
const WINDOW = 20;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const call = (s, ev, msg) => new Promise((res) => s.timeout(15000).emit(ev, msg, (err, r) => res(err ? { ok: false, error: 'timeout' } : r)));
const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))] : 0; };

const admin = io(URL, { transports: ['websocket'] });
let state = null;
admin.on('state', (s) => { state = s; });
admin.on('roll', () => {});
await new Promise((r) => admin.on('connect', r));
const auth = await call(admin, 'admin:auth', { pin: PIN });
if (!auth.ok) { console.error('Admin auth failed:', auth.error); process.exit(1); }
await call(admin, 'admin:action', { type: 'reset', payload: { keepPlayers: false } });
await call(admin, 'admin:action', { type: 'settings', payload: { windowSec: WINDOW, timeoutMode: 'skip', winnersNeeded: 5 } });
await wait(500);

console.log(`Connecting ${N} players to ${URL} ...`);
const players = [];
const bytes = new Array(N).fill(0);
const lagSamples = []; // time from a roll ack until another client sees that roll event
const sentAt = new Map();
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  s.onAny((ev, data) => {
    bytes[i] += JSON.stringify(data ?? '').length;
    if (ev === 'roll' && i === 0 && sentAt.has(data.id)) lagSamples.push(Date.now() - sentAt.get(data.id));
  });
  players.push(s);
}
await Promise.all(players.map((s) => (s.connected ? null : new Promise((r) => s.on('connect', r)))));
const joinLat = [];
await Promise.all(players.map(async (s, i) => {
  await wait(Math.random() * 3000);
  const a = Date.now();
  const r = await call(s, 'player:join', { name: `Employee ${String(i + 1).padStart(3, '0')}`, employeeId: EMP_IDS[i] || `LOADTEST-${i + 1}`, code: state.code });
  joinLat.push(Date.now() - a);
  if (!r.ok) console.log('join failed', i, r.error);
}));
console.log(`All joined in ${((Date.now() - t0) / 1000).toFixed(1)}s. Join latency p50=${pct(joinLat, 50)}ms p95=${pct(joinLat, 95)}ms`);

await call(admin, 'admin:action', { type: 'start' });
const rollLat = [];
let errors = 0;
for (let r = 1; r <= ROUNDS && state.status !== 'finished'; r++) {
  bytes.fill(0);
  const open = await call(admin, 'admin:action', { type: 'openRound' });
  if (!open.ok) { console.log('openRound failed:', open.error); break; }
  const rs = Date.now();
  // everyone rolls at a random moment, many within the first few seconds (worst case burst)
  await Promise.all(players.map(async (s) => {
    await wait(Math.random() * 6000);
    const a = Date.now();
    const res = await call(s, 'player:roll');
    const lat = Date.now() - a;
    rollLat.push(lat);
    if (res.ok) sentAt.set(res.roll.id, Date.now() - lat);
    else if (!/finished/.test(res.error)) errors++;
  }));
  await wait(1500);
  const avgKB = bytes.reduce((a, b) => a + b, 0) / N / 1024;
  console.log(`Round ${r}: all rolled in ${((Date.now() - rs) / 1000).toFixed(1)}s, data per player this round ≈ ${avgKB.toFixed(1)} KB`);
}
const h = await fetch(URL + '/api/health').then((x) => x.json()).catch(() => ({}));
console.log('\n===== RESULT =====');
console.log(`Players: ${N}   Rounds: ${ROUNDS}   Errors: ${errors}`);
console.log(`Roll response time: p50=${pct(rollLat, 50)}ms  p95=${pct(rollLat, 95)}ms  max=${Math.max(...rollLat)}ms`);
console.log(`Server memory: ${h.memoryMB ?? '?'} MB`);
players.forEach((s) => s.close());
admin.close();
process.exit(0);
