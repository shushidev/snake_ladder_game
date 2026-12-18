import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BOARDS, jumpMap } from './boards.js';
import { normalizeEmployeeId } from './employees.js';

const COLORS = [
  '#2563EB', '#DC2626', '#059669', '#D97706', '#7C3AED', '#DB2777',
  '#0891B2', '#65A30D', '#EA580C', '#4F46E5', '#0D9488', '#9333EA',
  '#E11D48', '#0284C7', '#CA8A04', '#16A34A',
];
const BOT_NAMES = ['Aarav (demo)', 'Diya (demo)', 'Kabir (demo)', 'Meera (demo)', 'Rohan (demo)', 'Sara (demo)',
  'Vikram (demo)', 'Isha (demo)', 'Arjun (demo)', 'Naina (demo)'];

const FINAL_SQUARE = 100;
const RECENT_ROLLS = 30;
const MAX_PLAYERS = 300;

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += letters[crypto.randomInt(letters.length)];
  return s;
}

function hslColor(i) {
  const hue = Math.round((i * 137.508) % 360);
  return `hsl(${hue} 65% 42%)`;
}

function freshState(prev = {}) {
  return {
    gameId: crypto.randomUUID(),
    code: newCode(),
    status: 'lobby', // lobby | playing | paused | finished
    boardId: prev.boardId || 'classic',
    settings: {
      windowSec: prev.settings?.windowSec ?? 30,
      timeoutMode: prev.settings?.timeoutMode ?? 'skip', // skip | auto
      winnersNeeded: prev.settings?.winnersNeeded ?? 5,
      repeatThreshold: prev.settings?.repeatThreshold ?? 3,
    },
    round: { number: 0, open: false, endsAt: null, pausedRemainingMs: null, eligible: [], rolled: {}, missed: [] },
    players: [],
    winners: [],
    rolls: [],
    nextRollId: 1,
    colorCounter: 0,
    createdAt: Date.now(),
    finishedAt: null,
  };
}

export class Game {
  constructor({ dataFile, onChange, onRoll, employees }) {
    this.dataFile = dataFile;
    this.employees = employees || new Map(); // allowed employee IDs (normalized) -> name
    this.onChange = onChange || (() => {});
    this.onRoll = onRoll || (() => {});
    this.roundTimer = null;
    this.botTimers = new Map();
    this.saveTimer = null;
    this.connected = new Map(); // playerId -> socket count
    this.s = this.load() || freshState();
    this.restoreTimers();
  }

  // ---------- persistence ----------
  load() {
    try {
      if (this.dataFile && fs.existsSync(this.dataFile)) {
        const data = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
        if (data && data.gameId && Array.isArray(data.players)) return data;
      }
    } catch (e) {
      console.warn('Could not load saved game, starting fresh:', e.message);
    }
    return null;
  }

  save() {
    if (!this.dataFile) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
        const tmp = this.dataFile + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(this.s));
        fs.renameSync(tmp, this.dataFile);
      } catch (e) {
        console.error('Save failed:', e.message);
      }
    }, 250);
  }

  changed(kind = 'state') {
    this.save();
    this.onChange(kind);
  }

  pushRoll(rec) {
    this.s.rolls.push(rec);
    this.onRoll(rec);
  }

  restoreTimers() {
    const r = this.s.round;
    if (r.open && this.s.status === 'playing') {
      const remaining = r.endsAt - Date.now();
      if (remaining <= 0) this.closeRound();
      else {
        this.scheduleRoundEnd(remaining);
        this.scheduleBots();
      }
    }
  }

  // ---------- helpers ----------
  get board() {
    return BOARDS[this.s.boardId] || BOARDS.classic;
  }

  player(id) {
    return this.s.players.find((p) => p.id === id);
  }

  activePlayers() {
    return this.s.players.filter((p) => !p.place);
  }

  winnersTarget() {
    return Math.max(1, Math.min(this.s.settings.winnersNeeded, this.s.players.length));
  }

  nextColor() {
    const i = this.s.colorCounter++;
    return i < COLORS.length ? COLORS[i] : hslColor(i);
  }

  // ---------- players ----------
  join(name, code, token, employeeId) {
    if (token) {
      const p = this.s.players.find((x) => x.token === token);
      if (p) return { ok: true, player: p };
    }
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!name) return { ok: false, error: 'Please enter your name.' };
    const empId = normalizeEmployeeId(employeeId);
    if (!empId) return { ok: false, error: 'Please enter your employee ID.' };
    if (this.employees.size && !this.employees.has(empId)) {
      return { ok: false, error: 'This employee ID is not on the employee list. Check it and try again, or contact the organiser.' };
    }
    if (String(code || '').trim().toUpperCase() !== this.s.code) return { ok: false, error: 'Room code is not correct.' };
    // One player per employee ID. The same person can log in again (e.g. on another
    // device) by entering the same name they used the first time.
    const mine = this.s.players.find((p) => p.employeeId === empId);
    if (mine) {
      if (mine.name.toLowerCase() === name.toLowerCase()) return { ok: true, player: mine };
      return { ok: false, error: 'This employee ID has already joined with a different name. Enter the same name you used before, or contact the organiser.' };
    }
    if (this.s.status === 'finished') return { ok: false, error: 'This game has finished. Ask the admin to start a new one.' };
    if (this.s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'That name is already taken. Add your surname or initial.' };
    }
    if (this.s.players.length >= MAX_PLAYERS) return { ok: false, error: 'Room is full.' };
    const p = {
      id: crypto.randomUUID().slice(0, 8),
      token: crypto.randomBytes(16).toString('hex'),
      name,
      employeeId: empId,
      color: this.nextColor(),
      position: 0,
      place: null,
      isBot: false,
      joinedAt: Date.now(),
    };
    this.s.players.push(p);
    this.changed('presence');
    return { ok: true, player: p };
  }

  // Admin imports an employee list -> each gets a personal link (token).
  importPlayers(list = []) {
    const created = [];
    const skipped = [];
    for (const raw of list.slice(0, MAX_PLAYERS)) {
      const name = String(raw?.name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      const email = String(raw?.email || '').trim().slice(0, 120);
      if (!name) continue;
      const existing = this.s.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        if (email && !existing.email) existing.email = email;
        skipped.push(name);
        continue;
      }
      if (this.s.players.length >= MAX_PLAYERS) { skipped.push(name); continue; }
      const p = {
        id: crypto.randomUUID().slice(0, 8),
        token: crypto.randomBytes(16).toString('hex'),
        name, email,
        color: this.nextColor(),
        position: 0, place: null, isBot: false, invited: true,
        joinedAt: Date.now(),
      };
      this.s.players.push(p);
      created.push(name);
    }
    this.changed();
    return { ok: true, created: created.length, skipped };
  }

  inviteLinks() {
    return {
      ok: true,
      links: this.s.players.filter((p) => !p.isBot).map((p) => ({ name: p.name, employeeId: p.employeeId || '', email: p.email || '', token: p.token })),
    };
  }

  resumePlayer(token) {
    const p = this.s.players.find((x) => x.token === token);
    return p ? { ok: true, player: p } : { ok: false, error: 'Session expired. Please join again.' };
  }

  setConnected(playerId, delta) {
    const n = (this.connected.get(playerId) || 0) + delta;
    if (n <= 0) this.connected.delete(playerId);
    else this.connected.set(playerId, n);
    this.onChange('presence');
  }

  addDemoPlayers(count = 6) {
    let added = 0;
    for (const n of BOT_NAMES) {
      if (added >= count) break;
      if (this.s.players.some((p) => p.name === n)) continue;
      this.s.players.push({
        id: crypto.randomUUID().slice(0, 8),
        token: crypto.randomBytes(16).toString('hex'),
        name: n,
        color: this.nextColor(),
        position: 0,
        place: null,
        isBot: true,
        joinedAt: Date.now(),
      });
      added++;
    }
    if (this.s.round.open) this.scheduleBots();
    this.changed();
    return { ok: true, added };
  }

  removePlayer(id) {
    const i = this.s.players.findIndex((p) => p.id === id);
    if (i < 0) return { ok: false, error: 'Player not found.' };
    const [p] = this.s.players.splice(i, 1);
    this.s.round.eligible = this.s.round.eligible.filter((x) => x !== id);
    this.s.winners = this.s.winners.filter((x) => x !== id);
    // re-number places
    this.s.winners.forEach((wid, idx) => { const w = this.player(wid); if (w) w.place = idx + 1; });
    clearTimeout(this.botTimers.get(id));
    this.botTimers.delete(id);
    this.checkRoundComplete();
    this.changed();
    return { ok: true, removed: p.name };
  }

  // ---------- admin controls ----------
  setBoard(boardId) {
    if (this.s.status !== 'lobby') return { ok: false, error: 'Board can only be changed before the game starts.' };
    if (!BOARDS[boardId]) return { ok: false, error: 'Unknown board.' };
    this.s.boardId = boardId;
    this.changed();
    return { ok: true };
  }

  updateSettings(patch = {}) {
    const st = this.s.settings;
    if (patch.windowSec != null) st.windowSec = Math.min(120, Math.max(10, Math.round(Number(patch.windowSec) || 30)));
    if (patch.timeoutMode != null) st.timeoutMode = patch.timeoutMode === 'auto' ? 'auto' : 'skip';
    if (patch.winnersNeeded != null) {
      if (this.s.status !== 'lobby') return { ok: false, error: 'Winners count can only be changed before the game starts.' };
      st.winnersNeeded = Math.min(20, Math.max(1, Math.round(Number(patch.winnersNeeded) || 5)));
    }
    if (patch.repeatThreshold != null) st.repeatThreshold = Math.min(10, Math.max(2, Math.round(Number(patch.repeatThreshold) || 3)));
    this.changed();
    return { ok: true };
  }

  start() {
    if (this.s.status !== 'lobby') return { ok: false, error: 'Game already started.' };
    if (this.s.players.length < 1) return { ok: false, error: 'At least one player must join first.' };
    this.s.status = 'playing';
    this.changed();
    return { ok: true };
  }

  openRound() {
    if (this.s.status === 'paused') return { ok: false, error: 'Game is paused. Resume first.' };
    if (this.s.status !== 'playing') return { ok: false, error: 'Start the game first.' };
    if (this.s.round.open) return { ok: false, error: 'A roll window is already open.' };
    const eligible = this.activePlayers().map((p) => p.id);
    if (!eligible.length) return { ok: false, error: 'No active players.' };
    const ms = this.s.settings.windowSec * 1000;
    this.s.round = {
      number: this.s.round.number + 1,
      open: true,
      endsAt: Date.now() + ms,
      pausedRemainingMs: null,
      eligible,
      rolled: {},
      missed: [],
    };
    this.scheduleRoundEnd(ms);
    this.scheduleBots();
    this.changed();
    return { ok: true };
  }

  scheduleRoundEnd(ms) {
    clearTimeout(this.roundTimer);
    this.roundTimer = setTimeout(() => this.closeRound(), ms);
  }

  scheduleBots() {
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    const r = this.s.round;
    if (!r.open || this.s.status !== 'playing') return;
    const remaining = Math.max(0, r.endsAt - Date.now());
    for (const id of r.eligible) {
      const p = this.player(id);
      if (!p || !p.isBot || r.rolled[id]) continue;
      const max = Math.min(remaining * 0.6, 9000);
      const delay = 1200 + Math.random() * Math.max(0, max - 1200);
      this.botTimers.set(id, setTimeout(() => this.roll(id), delay));
    }
  }

  closeRound() {
    clearTimeout(this.roundTimer);
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    const r = this.s.round;
    if (!r.open) return { ok: false, error: 'No roll window is open.' };
    for (const id of [...r.eligible]) {
      if (r.rolled[id]) continue;
      const p = this.player(id);
      if (!p || p.place) continue;
      if (this.s.settings.timeoutMode === 'auto') {
        this.doRoll(p, true);
      } else {
        r.missed.push(id);
        this.pushRoll({
          id: this.s.nextRollId++, round: r.number, playerId: p.id, playerName: p.name,
          value: null, from: p.position, landed: p.position, to: p.position,
          event: 'missed', ts: Date.now(), auto: false, streak: 0, flagged: false,
        });
      }
      if (this.s.status === 'finished') break;
    }
    r.open = false;
    r.endsAt = null;
    r.pausedRemainingMs = null;
    this.changed();
    return { ok: true };
  }

  pause() {
    if (this.s.status !== 'playing') return { ok: false, error: 'Game is not running.' };
    this.s.status = 'paused';
    const r = this.s.round;
    if (r.open) {
      r.pausedRemainingMs = Math.max(0, r.endsAt - Date.now());
      clearTimeout(this.roundTimer);
      for (const t of this.botTimers.values()) clearTimeout(t);
      this.botTimers.clear();
    }
    this.changed();
    return { ok: true };
  }

  resume() {
    if (this.s.status !== 'paused') return { ok: false, error: 'Game is not paused.' };
    this.s.status = 'playing';
    const r = this.s.round;
    if (r.open) {
      const ms = r.pausedRemainingMs ?? 0;
      r.endsAt = Date.now() + ms;
      r.pausedRemainingMs = null;
      this.scheduleRoundEnd(ms);
      this.scheduleBots();
    }
    this.changed();
    return { ok: true };
  }

  reset({ keepPlayers = true } = {}) {
    clearTimeout(this.roundTimer);
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    const prev = this.s;
    const next = freshState(prev);
    next.code = prev.code; // keep room code so people can stay on the page
    if (keepPlayers) {
      next.players = prev.players.map((p) => ({ ...p, position: 0, place: null }));
      next.colorCounter = prev.colorCounter;
    }
    this.s = next;
    this.changed();
    return { ok: true };
  }

  newRoomCode() {
    this.s.code = newCode();
    this.changed();
    return { ok: true };
  }

  // ---------- rolling ----------
  roll(playerId) {
    const p = this.player(playerId);
    const r = this.s.round;
    if (!p) return { ok: false, error: 'Player not found.' };
    if (p.place) return { ok: false, error: 'You have already finished.' };
    if (this.s.status === 'paused') return { ok: false, error: 'Game is paused by the admin.' };
    if (this.s.status !== 'playing') return { ok: false, error: 'Game is not running.' };
    if (!r.open) return { ok: false, error: 'Wait for the admin to open the next roll.' };
    if (!r.eligible.includes(p.id)) return { ok: false, error: 'You joined after this round opened. You can roll in the next round.' };
    if (r.rolled[p.id]) return { ok: false, error: 'You already rolled this round.' };
    if (p.place) return { ok: false, error: 'You have already finished.' };
    if (Date.now() > r.endsAt) return { ok: false, error: 'Time is up for this round.' };
    const rec = this.doRoll(p, false);
    const before = this.s.status;
    this.checkRoundComplete(); // may close the round -> full state broadcast
    if (this.s.status !== before || this.s.status === 'finished') this.changed();
    else this.save(); // the roll itself was already sent as a small 'roll' event
    return { ok: true, roll: rec };
  }

  doRoll(p, auto) {
    const r = this.s.round;
    // Cryptographically secure, independent roll for this player only.
    const value = crypto.randomInt(1, 7);
    const from = p.position;
    let landed = from + value;
    let to;
    let event = null;
    let need = null;
    if (landed > FINAL_SQUARE) {
      landed = from;
      to = from;
      event = 'overshoot';
      need = FINAL_SQUARE - from;
    } else {
      const j = jumpMap(this.board).get(landed);
      to = j ? j.to : landed;
      if (j) event = j.type;
    }
    p.position = to;
    r.rolled[p.id] = true;

    // streak = consecutive identical values for this player (missed rounds don't break it)
    const prevRolls = this.s.rolls.filter((x) => x.playerId === p.id && x.value != null);
    const last = prevRolls[prevRolls.length - 1];
    const streak = last && last.value === value ? (last.streak || 1) + 1 : 1;

    let place = null;
    if (to === FINAL_SQUARE) {
      this.s.winners.push(p.id);
      place = this.s.winners.length;
      p.place = place;
      if (!event) event = 'finish';
    }
    const rec = {
      id: this.s.nextRollId++,
      round: r.number,
      playerId: p.id,
      playerName: p.name,
      value, from, landed, to, event, need, place,
      ts: Date.now(),
      auto,
      streak,
      flagged: streak >= this.s.settings.repeatThreshold,
    };
    this.pushRoll(rec);

    if (place && (this.s.winners.length >= this.winnersTarget() || this.activePlayers().length === 0)) {
      this.finish();
    }
    return rec;
  }

  checkRoundComplete() {
    const r = this.s.round;
    if (!r.open) return;
    const pending = r.eligible.filter((id) => {
      const p = this.player(id);
      return p && !p.place && !r.rolled[id];
    });
    if (pending.length === 0) this.closeRound();
  }

  finish() {
    this.s.status = 'finished';
    this.s.finishedAt = Date.now();
    clearTimeout(this.roundTimer);
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    this.s.round.open = false;
    this.s.round.endsAt = null;
  }

  // ---------- views ----------
  publicState() {
    const s = this.s;
    const r = s.round;
    const lastByPlayer = new Map();
    for (const roll of s.rolls) {
      if (roll.value == null) continue;
      const arr = lastByPlayer.get(roll.playerId) || [];
      arr.push(roll.value);
      if (arr.length > 5) arr.shift();
      lastByPlayer.set(roll.playerId, arr);
    }
    const remainingMs = r.open
      ? (s.status === 'paused' ? r.pausedRemainingMs : Math.max(0, r.endsAt - Date.now()))
      : null;
    return {
      gameId: s.gameId,
      code: s.code,
      status: s.status,
      board: { id: this.board.id, name: this.board.name, snakes: this.board.snakes, ladders: this.board.ladders },
      boards: Object.values(BOARDS).map((b) => ({ id: b.id, name: b.name, description: b.description })),
      settings: s.settings,
      winnersTarget: this.winnersTarget(),
      round: {
        number: r.number,
        open: r.open,
        remainingMs,
        totalMs: s.settings.windowSec * 1000,
        eligible: r.eligible,
        rolled: Object.keys(r.rolled),
        missed: r.missed,
      },
      players: s.players.map((p) => ({
        id: p.id, name: p.name, color: p.color, position: p.position, place: p.place,
        isBot: p.isBot, connected: p.isBot || this.connected.has(p.id),
        lastRolls: lastByPlayer.get(p.id) || [],
      })),
      winners: s.winners,
      recentRolls: s.rolls.slice(-RECENT_ROLLS),
      serverNow: Date.now(),
    };
  }
}
