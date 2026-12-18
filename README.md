# Snakes & Ladders: Office Edition

A real-time multiplayer Snakes & Ladders game for office events. Everyone plays on **one shared board** from their own phone or laptop. Each employee rolls **their own dice** inside a time window, and **the admin decides when each round opens**. The game ends when **5 winners** (configurable) reach square 100.

Tested with **250 simultaneous players**: roll response p95 ≈ 15 ms, about 100 MB server memory, zero errors (see *Load testing*).

---

## Features

| Area | What you get |
|---|---|
| Players | Join with name + room code, or with a **personal invite link** (no typing). Own dice with a 3D roll animation, countdown timer, last 5 rolls, live leaderboard. Works on phones (sticky roll bar). |
| Movement | The token moves square by square on its own, **climbs ladders** and **slides down snakes** along the snake's body. Exact roll needed to finish on 100. |
| Admin console (`/admin`) | Start game, **Open next roll**, close round early, pause/resume, reset, remove player, roll-window time (10–120 s), skip or auto-roll on timeout, number of winners, board preset (Classic / Corporate Sprint / Challenge). |
| Fairness | Every roll is made **on the server** with `crypto.randomInt` (secure random), separately for each employee. |
| Winner announcements | When someone reaches 100 mid-game, **every screen** (players, projector, admin) shows a congratulations banner with their name, place and confetti, plus how many winner spots are left. The game keeps going until all winner spots are filled, then the podium appears. |
| Employee check | Players join with **name + employee ID**. The ID must be on the employee list (`server/employees.csv`, columns `Employee Number, Display Name, Employee's Current Status`; only *Working* rows count). IDs ignore case and spaces. One player per employee ID; the same person can log in again on another device by entering the same name. |
| Invites | QR code, invite link with the code pre-filled, ready-to-copy email text, **employee import → personal links CSV** for mail merge. |
| Big screen (`/screen`) | Projector view: board, countdown, latest roll, top 10, highlights feed, join QR in the lobby, winners podium with confetti. |
| Extras | Sound effects with mute, reconnects automatically, game state saved to disk (survives a server restart), demo players for testing. |

---

## Quick start (local)

Requires **Node.js 20.19+** (22 LTS recommended).

```bash
npm install
npm run dev
```

- Player page: http://localhost:5173
- Admin console: http://localhost:5173/admin (password **1234567890@** by default)
- Big screen: http://localhost:5173/screen

Try it alone: open the admin console, press **Add 6 demo players**, **Start game**, then **Open next roll**. Demo players roll by themselves.

### Production mode (one process serves everything)

```bash
npm install
npm run build          # builds the React app into client/dist
ADMIN_PIN=482913 npm start   # serves app + realtime server on port 3001
```

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | HTTP port |
| `ADMIN_PIN` | `1234567890@` | Admin console password. **Change this for the real event.** |
| `EMPLOYEES_FILE` | `server/employees.csv` | Employee list. Only these employee IDs can join. |
| `DATA_FILE` | `server/data/game.json` | Where game state is saved |

---

## Hosting for the event (so the emailed link works for everyone)

The game must run on a **public HTTPS server**. Don't run it on someone's laptop. One small machine is plenty for 250 players: **1 vCPU, 1 GB RAM**.

> ⚠️ Run **exactly one instance** of the server. Game state lives in memory, so don't use multiple replicas, PM2 cluster mode or autoscaling.

### Option A: a cloud VM (AWS Lightsail, DigitalOcean, Azure, your company's server)

```bash
# Ubuntu 22.04/24.04
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
git clone <your repo> snakes && cd snakes      # or upload this folder
npm ci && npm run build
sudo npm i -g pm2
ADMIN_PIN=482913 pm2 start npm --name snakes -- start
pm2 save && pm2 startup
```

Then point a domain such as `game.yourcompany.com` at the server and put **Caddy** in front for automatic HTTPS (WebSockets work out of the box):

```
# /etc/caddy/Caddyfile
game.yourcompany.com {
    reverse_proxy localhost:3001
}
```

If you use Nginx instead, add the WebSocket headers (`proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`).

### Option B: Render / Railway (no server admin)

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Environment: `ADMIN_PIN=...`
- Use a **paid / always-on** instance. Free tiers sleep and would disconnect players. Set instances to **1**.

### Option C: Docker

```bash
docker build -t snakes .
docker run -d -p 3001:3001 -e ADMIN_PIN=482913 -v snakes-data:/app/server/data --name snakes snakes
```

---

## Sending the game link by email

**Option 1: personal links (recommended for 200+ people).**

1. Admin console → **Import employees** → paste `Name, email` lines (you can copy two columns from Excel).
2. Click **Download personal links** to get a CSV with `Name, Email, Personal link`.
3. Mail-merge it: Outlook via *Word → Mailings → Start Mail Merge → E-mail messages*, or Gmail via a mail-merge add-on such as YAMM or GMass. Put the `Personal link` field in the email body.
4. Each employee clicks their link and is in the game, already logged in under their own name. No typing, no duplicate or fake names.

**Option 2: one common link.** Admin console → **Copy email text**. It includes the invite link with the room code pre-filled, so people only type their name.

Personal links stay valid when you press **Reset game** with "Keep the current players" ticked.

---

## Running the event: checklist

1. A day before: deploy, open `https://your-domain/admin`, import employees, send the emails.
2. Run a test game with demo players, then **Reset game** with players kept.
3. On the day: put `/screen` on the projector (the lobby shows a QR code and who has joined).
4. Press **Start game**, then **Open next roll** for every round. Each round closes on its own when everyone has rolled or time runs out.
5. Use **Pause** for breaks.

---

## Load testing

Simulates N players on separate connections who all roll within a few seconds (worst-case burst):

```bash
# terminal 1
npm run build && npm start
# terminal 2 (resets the current game!)
npm run loadtest -- http://localhost:3001 250 5
```

Result on a small 2-core machine with 250 players over 5 rounds:

```
Players: 250   Rounds: 5   Errors: 0
Roll response time: p50=4ms  p95=7ms  max=30ms
Server memory: 102 MB
Data per player per round ≈ 140 KB
```

Run it against your real server before the event (from a different machine) to confirm.

### Why it stays fast with many players

- Each dice roll is broadcast as one tiny event (about 200 bytes), not the whole game state. Full state is only sent when a round opens or closes and when people join (throttled).
- The browser batches bursts of updates (about 10 renders per second at most) and animates tokens with GPU transforms. Only tokens that move re-render.
- In crowded games, each square shows up to 5 tokens plus a "+N" badge. Your own token is always visible and highlighted.

---

## Project structure

```
├── server/
│   └── src/
│       ├── index.js     Express + Socket.io, admin auth, broadcasting
│       ├── game.js      Game engine: rounds, timers, secure dice, winners, persistence, demo bots
│       └── boards.js    Board presets (8 snakes + 8 ladders each, validated at startup)
├── client/
│   └── src/
│       ├── pages/       Join, Play (player), Admin, Screen (projector)
│       ├── components/  Board (SVG + token animation), Dice (3D), Leaderboard, Podium, Toasts, UI
│       └── lib/         Socket store, board geometry, sound effects
├── scripts/loadtest.mjs
└── Dockerfile
```

### Game rules implemented

- Board 1–100, serpentine numbering (1 bottom-left, 100 top-left). Everyone starts off-board.
- A roll moves you that many squares. Landing on a ladder's foot climbs it, landing on a snake's head slides you down.
- You must land exactly on 100. If the roll would go past it, you stay put.
- One roll per player per round, only while the admin's roll window is open.
- Missed window: **Skip** (turn lost) or **Auto-roll** (server rolls for them), set by the admin.
- Finishers are ranked 1st, 2nd, …, stop rolling, and the game ends when the winner target is reached (or everyone has finished).
- Players who join mid-round roll from the next round.

### Customising

- **Colours / branding**: `client/src/index.css` (`--color-brand-*`) and the `Logo` in `client/src/components/ui.jsx`.
- **Boards**: add a preset in `server/src/boards.js`. It's validated on startup: no square can be both a start and an end.
- **Email text**: `emailText` in `client/src/pages/Admin.jsx`.
