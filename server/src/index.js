import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { Game } from './game.js';
import { loadEmployees } from './employees.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const DEFAULT_ADMIN_PIN = '1234567890@';
const ADMIN_PIN = String(process.env.ADMIN_PIN || DEFAULT_ADMIN_PIN);
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'game.json');
const CLIENT_DIST = path.join(__dirname, '..', '..', 'client', 'dist');
const EMPLOYEES_FILE = process.env.EMPLOYEES_FILE || path.join(__dirname, '..', 'employees.csv');
const employees = loadEmployees(EMPLOYEES_FILE);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true },
  perMessageDeflate: false, // most messages are tiny; skip compression CPU cost
  pingInterval: 25000,
  pingTimeout: 30000,
});

// Full-state broadcasts are throttled (presence changes even more), while each
// dice roll is pushed immediately as a tiny 'roll' event. This keeps bandwidth low
// with 250+ players: a roll costs ~200 bytes per client instead of the whole state.
const THROTTLE_MS = 300;
const PRESENCE_THROTTLE_MS = 2000;
let pendingTimer = null;
let pendingAt = 0;
function flush() {
  pendingTimer = null;
  pendingAt = 0;
  io.emit('state', game.publicState());
}
function broadcast(kind) {
  const delay = kind === 'presence' ? PRESENCE_THROTTLE_MS : THROTTLE_MS;
  const due = Date.now() + delay;
  if (pendingTimer && pendingAt <= due) return;
  clearTimeout(pendingTimer);
  pendingAt = due;
  pendingTimer = setTimeout(flush, delay);
}
function broadcastRoll(rec) {
  io.emit('roll', rec);
}

const game = new Game({ dataFile: DATA_FILE, onChange: broadcast, onRoll: broadcastRoll, employees });

app.get('/api/health', (_req, res) => res.json({
  ok: true,
  players: game.s.players.length,
  employeesOnList: employees.size,
  connections: io.engine.clientsCount,
  status: game.s.status,
  memoryMB: Math.round(process.memoryUsage().rss / 1048576),
}));

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!socket\.io|api).*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
}

const ADMIN_ACTIONS = {
  start: () => game.start(),
  openRound: () => game.openRound(),
  closeRound: () => game.closeRound(),
  pause: () => game.pause(),
  resume: () => game.resume(),
  reset: (p) => game.reset({ keepPlayers: p?.keepPlayers !== false }),
  newRoomCode: () => game.newRoomCode(),
  removePlayer: (p) => game.removePlayer(p?.playerId),
  setBoard: (p) => game.setBoard(p?.boardId),
  settings: (p) => game.updateSettings(p || {}),
  addDemoPlayers: (p) => game.addDemoPlayers(p?.count || 6),
  importPlayers: (p) => game.importPlayers(p?.list || []),
  inviteLinks: () => game.inviteLinks(),
};

io.on('connection', (socket) => {
  socket.data.playerId = null;
  socket.data.admin = false;
  socket.emit('state', game.publicState());

  const bindPlayer = (player) => {
    if (socket.data.playerId === player.id) return;
    if (socket.data.playerId) game.setConnected(socket.data.playerId, -1);
    socket.data.playerId = player.id;
    game.setConnected(player.id, +1);
  };

  socket.on('player:join', (msg, ack) => {
    const res = game.join(msg?.name, msg?.code, msg?.token, msg?.employeeId);
    if (res.ok) {
      bindPlayer(res.player);
      socket.emit('state', game.publicState()); // joiner sees themselves right away
      ack?.({ ok: true, playerId: res.player.id, token: res.player.token });
    } else ack?.(res);
  });

  socket.on('player:resume', (msg, ack) => {
    const res = game.resumePlayer(msg?.token);
    if (res.ok) {
      bindPlayer(res.player);
      socket.emit('state', game.publicState()); // joiner sees themselves right away
      ack?.({ ok: true, playerId: res.player.id, token: res.player.token });
    } else ack?.(res);
  });

  socket.on('player:leave', (_msg, ack) => {
    if (socket.data.playerId) game.setConnected(socket.data.playerId, -1);
    socket.data.playerId = null;
    ack?.({ ok: true });
  });

  socket.on('player:roll', (_msg, ack) => {
    if (!socket.data.playerId) return ack?.({ ok: false, error: 'Please join the game first.' });
    ack?.(game.roll(socket.data.playerId));
  });

  socket.on('admin:auth', (msg, ack) => {
    if (String(msg?.pin || '') !== ADMIN_PIN) return ack?.({ ok: false, error: 'Wrong admin PIN.' });
    socket.data.admin = true;
    socket.join('admin');
    ack?.({ ok: true });
  });

  socket.on('admin:action', (msg, ack) => {
    if (!socket.data.admin) return ack?.({ ok: false, error: 'Not authorised.' });
    const fn = ADMIN_ACTIONS[msg?.type];
    if (!fn) return ack?.({ ok: false, error: 'Unknown action.' });
    try {
      ack?.(fn(msg.payload) || { ok: true });
    } catch (e) {
      console.error(e);
      ack?.({ ok: false, error: 'Something went wrong.' });
    }
  });

  socket.on('disconnect', () => {
    if (socket.data.playerId) game.setConnected(socket.data.playerId, -1);
  });
});

server.listen(PORT, () => {
  console.log(`\n  Snakes & Ladders server running on http://localhost:${PORT}`);
  console.log(`  Room code: ${game.s.code}   Admin PIN: ${ADMIN_PIN === DEFAULT_ADMIN_PIN ? `${DEFAULT_ADMIN_PIN} (default - set ADMIN_PIN to change)` : '(from ADMIN_PIN)'}`);
  console.log(`  Employee list: ${employees.size ? `${employees.size} employee IDs allowed (${EMPLOYEES_FILE})` : 'not loaded - employee IDs are not checked'}\n`);
});
