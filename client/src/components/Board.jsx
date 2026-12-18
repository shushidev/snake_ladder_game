import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BOARD_H, squareCenter, squareRowCol, snakeGeometry, ladderGeometry, ladderPath, snakePath,
  tokenOffsets, startSlot, initials,
} from '../lib/board.js';
import { sfx } from '../lib/sound.js';

const STEP_MS = 170;
const LADDER_MS = 850;
const SNAKE_MS = 1300;
const PAUSE_MS = 260;

const pctX = (x) => `${x}%`;
const pctY = (y) => `${(y / BOARD_H) * 100}%`;

const line = (p, q) => ({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });

function Ladder({ g }) {
  return (
    <g strokeLinecap="round">
      <g stroke="#6B3A12" strokeWidth="1.05">
        {g.rungs.map(([p, q], k) => <line key={k} {...line(p, q)} />)}
      </g>
      <g stroke="#E9A94F" strokeWidth="0.62">
        {g.rungs.map(([p, q], k) => <line key={k} {...line(p, q)} />)}
      </g>
      {g.rails.map(([p, q], k) => (
        <g key={k}>
          <line {...line(p, q)} stroke="#6B3A12" strokeWidth="1.4" />
          <line {...line(p, q)} stroke="#C9812F" strokeWidth="0.95" />
          <line {...line(p, q)} stroke="#F6CF8B" strokeWidth="0.26" transform="translate(-0.16 -0.16)" />
        </g>
      ))}
    </g>
  );
}

function SnakeMark({ m, palette }) {
  const r = m.w;
  return (
    <g transform={`translate(${m.x.toFixed(2)} ${m.y.toFixed(2)}) rotate(${m.angle.toFixed(1)})`} fill={palette.mark}>
      {palette.pattern === 'diamond' && <path d={`M${-r * 0.62},0 L0,${-r * 0.5} L${r * 0.62},0 L0,${r * 0.5} Z`} opacity="0.75" />}
      {palette.pattern === 'dot' && <ellipse rx={r * 0.42} ry={r * 0.36} opacity="0.8" />}
      {palette.pattern === 'band' && <path d={`M${-r * 0.22},${-r * 0.96} Q${r * 0.42},0 ${-r * 0.22},${r * 0.96} L${r * 0.2},${r * 0.94} Q${r * 0.84},0 ${r * 0.2},${-r * 0.94} Z`} opacity="0.7" />}
    </g>
  );
}

// Seen from above, facing right; rotated to point away from the body.
function SnakeHead({ g, i }) {
  const { palette: c } = g;
  return (
    <g transform={`translate(${g.head.x} ${g.head.y}) rotate(${g.headAngle.toFixed(1)})`}>
      <path d="M2.8,0 C3.5,0.25 3.8,-0.2 4.4,0 M4.4,0 L5.1,-0.5 M4.4,0 L5.1,0.5" fill="none" stroke="#E11D48" strokeWidth="0.3" strokeLinecap="round" />
      <path d="M-2.5,-1.15 C-1.7,-2.5 0.3,-2.75 1.6,-2 C2.8,-1.35 3.3,-0.75 3.3,0 C3.3,0.75 2.8,1.35 1.6,2 C0.3,2.75 -1.7,2.5 -2.5,1.15 C-2.85,0.5 -2.85,-0.5 -2.5,-1.15 Z"
        fill={`url(#sh${i})`} stroke={c.dark} strokeWidth="0.28" />
      <path d="M-1.9,0 L-0.9,-0.6 L0.2,0 L-0.9,0.6 Z" fill={c.mark} opacity="0.75" />
      {[-1, 1].map((s) => (
        <g key={s}>
          <circle cx="0.95" cy={s * 1.4} r="0.88" fill="#fff" stroke={c.dark} strokeWidth="0.2" />
          <circle cx="1.22" cy={s * 1.36} r="0.48" fill="#0F172A" />
          <circle cx="1.06" cy={s * 1.36 - 0.18} r="0.16" fill="#fff" />
          <circle cx="2.7" cy={s * 0.38} r="0.14" fill={c.dark} />
        </g>
      ))}
    </g>
  );
}

// The artwork only changes with the layout, so it is not redrawn on every roll.
const BoardArt = memo(function BoardArt({ board }) {
  const jumps = new Map();
  board.snakes.forEach(([h]) => jumps.set(h, 'snake'));
  board.ladders.forEach(([b]) => jumps.set(b, 'ladder'));

  const tiles = [];
  const labels = [];
  for (let n = 1; n <= 100; n++) {
    const { row, col } = squareRowCol(n);
    const x = col * 10;
    const y = row * 10;
    const j = jumps.get(n);
    let fill = (row + col) % 2 === 1 ? '#CFE8E0' : '#FFFAEE';
    if (j) fill = j === 'snake' ? '#FFC9CB' : '#FFE08F';
    if (n === 100) fill = 'url(#finish)';
    tiles.push(<rect key={n} x={x + 0.14} y={y + 0.14} width={9.72} height={9.72} rx={0.9} fill={fill} />);
    labels.push(
      <text key={n} x={x + 0.95} y={y + 2.75} fontSize="2.3" fontWeight="800" fill={n === 100 ? '#78350F' : '#2F5D55'}
        stroke={n === 100 ? 'none' : '#FFFDF7'} strokeWidth="0.7" strokeLinejoin="round" paintOrder="stroke">{n}</text>,
    );
  }

  const snakes = board.snakes.map(([h, t], i) => ({ h, i, g: snakeGeometry(h, t, i) }));

  return (
    <svg viewBox={`0 0 100 ${BOARD_H}`} className="absolute inset-0 h-full w-full select-none overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="frame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F46E5" /><stop offset="1" stopColor="#1E1B4B" />
        </linearGradient>
        <linearGradient id="finish" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FEF3C7" /><stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
        {snakes.map(({ g, i }) => (
          <g key={i}>
            <linearGradient id={`sg${i}`} gradientUnits="userSpaceOnUse" x1={g.head.x} y1={g.head.y} x2={g.tail.x} y2={g.tail.y}>
              <stop offset="0" stopColor={g.palette.base} /><stop offset="1" stopColor={g.palette.light} />
            </linearGradient>
            <radialGradient id={`sh${i}`} cx="0.45" cy="0.5" r="0.65">
              <stop offset="0" stopColor={g.palette.light} /><stop offset="1" stopColor={g.palette.base} />
            </radialGradient>
          </g>
        ))}
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0.35" dy="0.6" stdDeviation="0.4" floodColor="#0F172A" floodOpacity="0.32" />
        </filter>
      </defs>

      {/* frame + tiles */}
      <rect x="-1.1" y="-1.1" width="102.2" height="102.2" rx="2.2" fill="url(#frame)" />
      <rect x="0" y="0" width="100" height="100" rx="1.2" fill="#A9CFC4" />
      {tiles}

      {/* finish: trophy */}
      <g fill="#92400E" transform="translate(5 4.9)">
        <path d="M-1.5,-1.9 H1.5 V-0.6 C1.5,0.5 0.8,1.1 0,1.1 C-0.8,1.1 -1.5,0.5 -1.5,-0.6 Z M-0.25,1 H0.25 V1.7 H1 V2.2 H-1 V1.7 H-0.25 Z" />
        <path d="M-1.5,-1.5 H-2.3 C-2.3,-0.4 -1.9,0.1 -1.3,0.2 M1.5,-1.5 H2.3 C2.3,-0.4 1.9,0.1 1.3,0.2" fill="none" stroke="#92400E" strokeWidth="0.35" />
      </g>
      <text x="5" y="9.1" textAnchor="middle" fontSize="1.75" fontWeight="900" fill="#78350F" letterSpacing="0.15">FINISH</text>

      <g filter="url(#soft)">
        {board.ladders.map(([a, b]) => <Ladder key={a} g={ladderGeometry(a, b)} />)}
      </g>

      <g filter="url(#soft)">
        {snakes.map(({ g, i, h }) => (
          <g key={h}>
            <path d={g.body} fill={`url(#sg${i})`} stroke={g.palette.dark} strokeWidth="0.3" strokeLinejoin="round" />
            {g.marks.map((m, k) => <SnakeMark key={k} m={m} palette={g.palette} />)}
            <path d={g.shade} fill={g.palette.dark} opacity="0.28" />
            <path d={g.shine} fill="#fff" opacity="0.5" />
            <SnakeHead g={g} i={i} />
          </g>
        ))}
      </g>

      {/* numbers go on top so snakes and ladders never hide them */}
      {labels}

      {/* start strip */}
      <rect x="0" y="102.1" width="100" height="6.8" rx="1.6" fill="#EEF2FF" stroke="#C7D2FE" strokeWidth="0.25" />
      <text x="97.5" y="106.2" textAnchor="end" fontSize="2" fontWeight="800" fill="#6366F1" letterSpacing="0.3">START</text>
    </svg>
  );
}, (a, b) => a.board.id === b.board.id);

function buildAnim(roll, board, endOffset) {
  const pts = [];
  const durs = [];
  const start = squareCenter(roll.from);
  pts.push(start);
  const sounds = [];
  let t = 0;
  if (roll.event === 'overshoot') {
    pts.push({ x: start.x, y: start.y - 2.2 }); durs.push(160);
    pts.push(start); durs.push(160);
    sounds.push([160, 'bump']);
  } else {
    for (let sq = roll.from + 1; sq <= roll.landed; sq++) {
      pts.push(squareCenter(sq));
      durs.push(STEP_MS);
      t += STEP_MS;
      sounds.push([t, 'step']);
    }
  }
  if (roll.event === 'ladder' || roll.event === 'snake') {
    pts.push(squareCenter(roll.landed));
    durs.push(PAUSE_MS);
    t += PAUSE_MS;
    sounds.push([t, roll.event]);
    const path = (roll.event === 'ladder' ? ladderPath(roll.landed, roll.to, 14) : snakePath(board, roll.landed)).slice(1);
    const total = roll.event === 'ladder' ? LADDER_MS : SNAKE_MS;
    path.forEach((p) => { pts.push(p); durs.push(total / path.length); });
  }
  const end = squareCenter(roll.to);
  pts.push({ x: end.x + endOffset.x, y: end.y + endOffset.y });
  durs.push(180);
  const duration = durs.reduce((a, b) => a + b, 0);
  let acc = 0;
  const times = [0, ...durs.map((d) => (acc += d) / duration)];
  if (roll.place) sounds.push([duration, 'win']);
  return { xs: pts.map((p) => p.x), ys: pts.map((p) => p.y), times, duration, sounds };
}

// Tokens move with GPU-friendly transforms (x/y in pixels) instead of left/top,
// so dozens of tokens can animate at once without layout work every frame.
const Token = memo(function Token({ name, color, position, x, y, hide, anim, mine, dim, size, delayMs, w }) {
  const k = w / 100; // board units -> pixels
  return (
    <motion.div
      title={`${name} · square ${position}`}
      className="absolute left-0 top-0"
      style={{
        width: `${size}%`, aspectRatio: '1', marginLeft: `${-size / 2}%`, marginTop: `${-size / 2}%`,
        // Your own token always stays on top so other tokens can't cover it.
        zIndex: mine ? 35 : anim ? 30 : 10, opacity: hide ? 0 : 1, pointerEvents: hide ? 'none' : 'auto', willChange: 'transform',
      }}
      initial={false}
      animate={anim ? { x: anim.xs.map((v) => v * k), y: anim.ys.map((v) => v * k) } : { x: x * k, y: y * k }}
      transition={anim
        ? { duration: anim.duration / 1000, times: anim.times, ease: 'linear', delay: delayMs / 1000 }
        : { duration: 0.35, ease: 'easeOut' }}
    >
      {mine && (
        <>
          {/* pulsing gold halo + glow so you can spot your token instantly */}
          <span className="pointer-events-none absolute -inset-[45%] animate-ping rounded-full bg-amber-400/50 [animation-duration:1.6s]" />
          <span className="pointer-events-none absolute -inset-[28%] rounded-full bg-amber-300/55 blur-[0.5cqw]" />
          {/* Red "YOU" marker bobbing above the token: easy to find in a crowd of 200 */}
          <span className="pointer-events-none absolute bottom-full left-1/2 mb-[0.6cqw] -translate-x-1/2">
            <span
              className="you-marker flex flex-col items-center drop-shadow-[0_2px_3px_rgba(15,23,42,0.45)]"
            >
              <span
                className="whitespace-nowrap rounded-[0.8cqw] border-[0.3cqw] border-white bg-red-600 px-[1cqw] py-[0.2cqw] font-black uppercase tracking-wider text-white"
                style={{ fontSize: '2cqw', lineHeight: 1.15 }}
              >
                You
              </span>
              <span className="-mt-[0.15cqw] border-x-[0.9cqw] border-t-[1.2cqw] border-x-transparent border-t-red-600" />
            </span>
          </span>
        </>
      )}
      <div
        className={`relative flex h-full w-full items-center justify-center rounded-full font-bold text-white ${mine
          ? 'shadow-[0_0_0_0.45cqw_#fff,0_0_0_0.95cqw_#F59E0B,0_4px_12px_rgba(15,23,42,0.45)]'
          : 'shadow-[0_2px_6px_rgba(15,23,42,0.35)] ring-[0.35cqw] ring-white'}`}
        style={{ background: `radial-gradient(circle at 30% 28%, rgba(255,255,255,.35), transparent 55%), ${dim ? `color-mix(in srgb, ${color} 80%, white)` : color}`, fontSize: `${size * 0.36}cqw`, letterSpacing: '-0.02em' }}
      >
        {initials(name)}
      </div>
    </motion.div>
  );
});

export default function Board({ state, myId, onRollDone, soundFilter, delayMs = 1100, className = '' }) {
  const { board, players, recentRolls: rolls, gameId } = state;
  const maxId = rolls.length ? rolls[rolls.length - 1].id : 0;

  const [disp, setDisp] = useState(() => Object.fromEntries(players.map((p) => [p.id, p.position])));
  const [anims, setAnims] = useState({});
  const seen = useRef({ gameId, id: maxId });
  const animating = useRef(new Map());
  const timers = useRef(new Set());
  const cbRef = useRef({ onRollDone, soundFilter });
  cbRef.current = { onRollDone, soundFilter };

  const later = (fn, ms) => {
    const t = setTimeout(() => { timers.current.delete(t); fn(); }, ms);
    timers.current.add(t);
    return t;
  };

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (seen.current.gameId !== gameId) {
      timers.current.forEach(clearTimeout);
      timers.current.clear();
      animating.current.clear();
      setAnims({});
      setDisp(Object.fromEntries(players.map((p) => [p.id, p.position])));
      seen.current = { gameId, id: maxId };
      return;
    }
    const fresh = rolls.filter((r) => r.id > seen.current.id && r.value != null);
    seen.current.id = Math.max(seen.current.id, maxId);

    for (const roll of fresh) {
      const pid = roll.playerId;
      const prev = animating.current.get(pid);
      if (prev) prev.timers.forEach(clearTimeout);
      const others = players.filter((p) => p.id !== pid && !animating.current.has(p.id) && p.position === roll.to).length;
      const endOffset = roll.to > 0 ? tokenOffsets(others + 1)[others] : { x: 0, y: 0 };
      const a = buildAnim(roll, board, endOffset);
      const playSound = cbRef.current.soundFilter ? cbRef.current.soundFilter(roll) : false;
      const myTimers = [];
      if (playSound) {
        for (const [at, name] of a.sounds) {
          if (name === 'step' && roll.playerId !== myId) continue;
          myTimers.push(later(() => sfx[name]?.(), delayMs + at));
        }
      }
      myTimers.push(later(() => {
        animating.current.delete(pid);
        setDisp((d) => ({ ...d, [pid]: roll.to }));
        setAnims((m) => { const n = { ...m }; delete n[pid]; return n; });
        cbRef.current.onRollDone?.(roll);
      }, delayMs + a.duration + 30));
      animating.current.set(pid, { timers: myTimers });
      setAnims((m) => ({ ...m, [pid]: { ...a, key: roll.id } }));
    }

    setDisp((d) => {
      let changed = false;
      const next = {};
      for (const p of players) {
        const v = animating.current.has(p.id) ? (d[p.id] ?? p.position) : p.position;
        next[p.id] = v;
        if (d[p.id] !== v) changed = true;
      }
      if (Object.keys(d).length !== players.length) changed = true;
      return changed ? next : d;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Resting positions with offsets so tokens on the same square don't hide each other.
  // In big games only a few tokens per square are drawn (yours always), plus a "+N" badge.
  const { rest, badges } = useMemo(() => {
    const groups = new Map();
    for (const p of players) {
      const sq = disp[p.id] ?? p.position;
      if (!groups.has(sq)) groups.set(sq, []);
      groups.get(sq).push(p.id);
    }
    const out = {};
    const badgeList = [];
    for (const [sq, all] of groups) {
      const ids = myId && all.includes(myId) ? [myId, ...all.filter((x) => x !== myId)] : all;
      const cap = sq <= 0 ? 16 : 5;
      const shown = ids.slice(0, cap);
      if (sq <= 0) {
        shown.forEach((id, i) => { out[id] = startSlot(i, shown.length); });
      } else {
        const c = squareCenter(sq);
        const offs = tokenOffsets(shown.length);
        shown.forEach((id, i) => { out[id] = { x: c.x + offs[i].x, y: c.y + offs[i].y }; });
      }
      const hidden = ids.length - shown.length;
      if (hidden > 0) {
        const c = sq <= 0 ? { x: 88, y: squareCenter(0).y } : squareCenter(sq);
        ids.slice(cap).forEach((id) => { out[id] = { ...(sq <= 0 ? c : c), hidden: true }; });
        badgeList.push({ sq, n: hidden, x: sq <= 0 ? 88 : c.x + 3, y: sq <= 0 ? c.y : c.y + 3.4 });
      }
    }
    return { rest: out, badges: badgeList };
  }, [players, disp, myId]);

  const crowded = players.length > 16;

  // track the board's pixel width for transform-based token positions
  const wrapRef = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className={`relative w-full @container ${className}`} style={{ aspectRatio: `100 / ${BOARD_H}` }}>
      <BoardArt board={board} />
      <div className="absolute inset-0">
        {w > 0 && players.map((p) => {
          const r = rest[p.id] || squareCenter(p.position);
          return (
            <Token key={p.id} id={p.id} name={p.name} color={p.color} position={p.position}
              x={r.x} y={r.y} hide={!!r.hidden && !anims[p.id]} anim={anims[p.id]}
              mine={p.id === myId} dim={!!myId && p.id !== myId}
              size={p.id === myId ? 6.4 : players.length > 60 ? 3.8 : crowded ? 4.4 : 5} delayMs={delayMs} w={w} />
          );
        })}
        {badges.map((b) => (
          <div key={`b${b.sq}`} className="absolute z-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-800/90 px-[0.7cqw] py-[0.15cqw] font-bold text-white shadow"
            style={{ left: pctX(b.x), top: pctY(b.y), fontSize: '1.5cqw' }} title={`${b.n} more players here`}>
            +{b.n}
          </div>
        ))}
      </div>
    </div>
  );
}
