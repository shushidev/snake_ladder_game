import { io } from 'socket.io-client';
import { useEffect, useState, useSyncExternalStore } from 'react';

export const socket = io({ transports: ['websocket', 'polling'] });

// --- tiny external store for live game state ---
let state = null;
let connected = false;
let receivedAt = 0;
const listeners = new Set();
// Coalesce bursts of updates (e.g. 250 rolls in a few seconds) into ~10 renders/second.
let emitTimer = null;
const emitNow = () => { emitTimer = null; listeners.forEach((l) => l()); };
const emit = () => { if (!emitTimer) emitTimer = setTimeout(emitNow, 80); };

socket.on('state', (s) => {
  state = s;
  receivedAt = Date.now();
  emit();
});

// A single roll (or a "missed" record) pushed by the server. We patch the local
// state instead of downloading the whole game again - this is what keeps big
// games (250+ players) light.
socket.on('roll', (roll) => {
  if (!state) return emit();
  const known = state.recentRolls.length ? state.recentRolls[state.recentRolls.length - 1].id : 0;
  if (roll.id <= known) return emit();
  const r = state.round;
  const round = { ...r };
  if (roll.event === 'missed') {
    round.missed = r.missed.includes(roll.playerId) ? r.missed : [...r.missed, roll.playerId];
  } else {
    round.rolled = r.rolled.includes(roll.playerId) ? r.rolled : [...r.rolled, roll.playerId];
  }
  const players = state.players.map((p) => {
    if (p.id !== roll.playerId || roll.value == null) return p;
    return { ...p, position: roll.to, place: roll.place || p.place, lastRolls: [...p.lastRolls, roll.value].slice(-5) };
  });
  const winners = roll.place && !state.winners.includes(roll.playerId) ? [...state.winners, roll.playerId] : state.winners;
  state = { ...state, round, players, winners, recentRolls: [...state.recentRolls, roll].slice(-60) };
  emit();
});
socket.on('connect', () => {
  connected = true;
  emit();
  // Re-authenticate automatically after a reconnect
  const token = localStorage.getItem('snl_token');
  if (token && window.location.pathname !== '/admin' && window.location.pathname !== '/screen') {
    socket.emit('player:resume', { token }, () => {});
  }
  const pin = sessionStorage.getItem('snl_admin_pin');
  if (pin && window.location.pathname === '/admin') socket.emit('admin:auth', { pin }, () => {});
});
socket.on('disconnect', () => {
  connected = false;
  emit();
});

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let snapshot = { state, connected, receivedAt };
function getSnapshot() {
  if (snapshot.state !== state || snapshot.connected !== connected) {
    snapshot = { state, connected, receivedAt };
  }
  return snapshot;
}

export function useGame() {
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function call(event, payload) {
  return new Promise((resolve) => {
    if (!socket.connected) return resolve({ ok: false, error: 'Not connected to the game server.' });
    socket.timeout(8000).emit(event, payload, (err, res) => {
      if (err) resolve({ ok: false, error: 'Server did not respond. Check your connection.' });
      else resolve(res || { ok: true });
    });
  });
}

export const adminAction = (type, payload) => call('admin:action', { type, payload });

// Live countdown for the current roll window.
export function useCountdown(game) {
  const { state: s, receivedAt: at } = game;
  const [now, setNow] = useState(Date.now());
  const open = s?.round?.open;
  const paused = s?.status === 'paused';
  useEffect(() => {
    if (!open || paused) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [open, paused]);
  if (!open || s.round.remainingMs == null) return { remainingMs: 0, fraction: 0, open: false, paused };
  const remainingMs = paused ? s.round.remainingMs : Math.max(0, s.round.remainingMs - (now - at));
  return { remainingMs, fraction: remainingMs / s.round.totalMs, open: true, paused };
}

export function playerRoundStatus(s, p) {
  if (p.place) return 'finished';
  const r = s.round;
  if (r.rolled.includes(p.id)) return 'rolled';
  if (r.missed.includes(p.id)) return 'missed';
  if (r.open) return r.eligible.includes(p.id) ? 'waiting' : 'next';
  return 'idle';
}
