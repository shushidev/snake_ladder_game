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

function BoardArt({ board }) {
  const jumps = useMemo(() => {
    const m = new Map();
    board.snakes.forEach(([h]) => m.set(h, 'snake'));
    board.ladders.forEach(([b]) => m.set(b, 'ladder'));
    return m;
  }, [board]);

  const squares = [];
  for (let n = 1; n <= 100; n++) {
    const { row, col } = squareRowCol(n);
    const dark = (row + col) % 2 === 1;
    const j = jumps.get(n);
    let fill = dark ? '#EEF2F7' : '#FFFFFF';
    if (j === 'snake') fill = dark ? '#FFE4E6' : '#FFF1F2';
    if (j === 'ladder') fill = dark ? '#FEF3C7' : '#FFFBEB';
    if (n === 100) fill = '#E0E7FF';
    squares.push(
      <g key={n}>
        <rect x={col * 10} y={row * 10} width={10} height={10} fill={fill} />
        <text x={col * 10 + 1.1} y={row * 10 + 2.9} fontSize="2.25" fontWeight="600"
          fill={n === 100 ? '#4338CA' : '#94A3B8'} style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</text>
      </g>,
    );
  }

  const snakes = board.snakes.map(([h, t], i) => ({ h, t, g: snakeGeometry(h, t, i), i }));
  const ladders = board.ladders.map(([a, b]) => ({ a, b, g: ladderGeometry(a, b) }));

  return (
    <svg viewBox={`0 0 100 ${BOARD_H}`} className="absolute inset-0 h-full w-full select-none" aria-hidden>
      <defs>
        {snakes.map(({ g, i }) => (
          <linearGradient key={i} id={`sg${i}`} gradientUnits="userSpaceOnUse"
            x1={g.head.x} y1={g.head.y} x2={g.center[g.center.length - 1].x} y2={g.center[g.center.length - 1].y}>
            <stop offset="0" stopColor={g.palette.body[0]} />
            <stop offset="1" stopColor={g.palette.body[1]} />
          </linearGradient>
        ))}
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0.25" dy="0.45" stdDeviation="0.35" floodColor="#0F172A" floodOpacity="0.22" />
        </filter>
        <clipPath id="boardClip"><rect x="0" y="0" width="100" height="100" rx="1.6" /></clipPath>
      </defs>

      <g clipPath="url(#boardClip)">{squares}</g>
      {/* grid lines */}
      <g stroke="#E2E8F0" strokeWidth="0.12">
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i}>
            <line x1={(i + 1) * 10} y1="0" x2={(i + 1) * 10} y2="100" />
            <line x1="0" y1={(i + 1) * 10} x2="100" y2={(i + 1) * 10} />
          </g>
        ))}
      </g>
      <text x="5" y="8.6" textAnchor="middle" fontSize="1.9" fontWeight="800" fill="#4338CA" letterSpacing="0.15">FINISH</text>

      {/* ladders */}
      <g filter="url(#soft)">
        {ladders.map(({ a, b, g }) => (
          <g key={`l${a}`} strokeLinecap="round">
            {g.rungs.map(([p, q], k) => (
              <line key={k} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#D97706" strokeWidth="0.55" />
            ))}
            {g.rails.map(([p, q], k) => (
              <line key={k} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#92400E" strokeWidth="0.8" />
            ))}
          </g>
        ))}
      </g>

      {/* snakes */}
      <g filter="url(#soft)">
        {snakes.map(({ g, i, h }) => (
          <g key={`s${h}`}>
            <path d={g.outline} fill={`url(#sg${i})`} stroke={g.palette.spot} strokeWidth="0.22" strokeLinejoin="round" />
            {g.center.map((p, k) => (k > 3 && k < g.center.length - 6 && k % 4 === 0 ? (
              <circle key={k} cx={p.x} cy={p.y} r={0.55 * (1 - k / g.center.length) + 0.18} fill={g.palette.spot} opacity="0.5" />
            ) : null))}
            <g transform={`translate(${g.head.x} ${g.head.y}) rotate(${g.headAngle})`}>
              <path d="M2.2,0 L3.5,0 M3.5,0 L4.1,-0.45 M3.5,0 L4.1,0.45" stroke="#E11D48" strokeWidth="0.22" strokeLinecap="round" />
              <ellipse cx="0.3" cy="0" rx="2.5" ry="2.05" fill={g.palette.body[0]} stroke={g.palette.spot} strokeWidth="0.22" />
              <circle cx="1.15" cy="-0.85" r="0.55" fill="#fff" />
              <circle cx="1.15" cy="0.85" r="0.55" fill="#fff" />
              <circle cx="1.35" cy="-0.85" r="0.27" fill="#0F172A" />
              <circle cx="1.35" cy="0.85" r="0.27" fill="#0F172A" />
            </g>
          </g>
        ))}
      </g>

      {/* start strip */}
      <rect x="0" y="100.9" width="100" height="7.4" rx="1.6" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="0.2" />
      <text x="97.5" y="105.3" textAnchor="end" fontSize="2" fontWeight="700" fill="#94A3B8" letterSpacing="0.3">START</text>
    </svg>
  );
}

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
        zIndex: mine ? 35 : anim ? 30 : 10, opacity: hide ? 0 : dim ? 0.78 : 1, pointerEvents: hide ? 'none' : 'auto', willChange: 'transform',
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
        style={{ background: `radial-gradient(circle at 30% 28%, rgba(255,255,255,.35), transparent 55%), ${color}`, fontSize: `${size * 0.36}cqw`, letterSpacing: '-0.02em' }}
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
