// Board coordinate system: the 10x10 grid occupies x 0..100, y 0..100.
// A "start" strip sits below the board at y 100..BOARD_H.
export const BOARD_H = 109;
export const START_Y = 105.5;

export function squareRowCol(n) {
  const idx = n - 1;
  const rowFromBottom = Math.floor(idx / 10);
  let col = idx % 10;
  if (rowFromBottom % 2 === 1) col = 9 - col;
  return { row: 9 - rowFromBottom, col };
}

export function squareCenter(n) {
  if (n <= 0) return { x: 4, y: START_Y };
  const { row, col } = squareRowCol(n);
  return { x: col * 10 + 5, y: row * 10 + 5 };
}

const SNAKE_PALETTES = [
  { light: '#FB7185', base: '#E11D48', dark: '#881337', mark: '#FFE4E6', pattern: 'diamond' },
  { light: '#FBBF24', base: '#EA7A0C', dark: '#7C2D12', mark: '#7C2D12', pattern: 'band' },
  { light: '#4ADE80', base: '#15935A', dark: '#064E3B', mark: '#FDE68A', pattern: 'dot' },
  { light: '#A78BFA', base: '#6D3FE0', dark: '#3B1A8F', mark: '#DDD6FE', pattern: 'diamond' },
];

const BODY_W = 1.75; // half of the body's thickness, in board units
const LIGHT = { x: -0.64, y: -0.77 }; // light comes from the top left

// A winding body from head to tail. Returns SVG paths plus the centre line,
// which tokens follow when they slide down.
export function snakeGeometry(head, tail, index) {
  const a = squareCenter(head);
  const b = squareCenter(tail);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const waves = Math.max(1, Math.round(len / 26));
  const amp = Math.min(len * 0.13, 3.5) * (index % 2 === 0 ? 1 : -1);
  const N = Math.min(110, Math.max(48, Math.round(len * 1.4)));

  const center = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    // fade the wave at both ends so head and tail sit exactly on their squares
    const off = amp * Math.sin(2 * Math.PI * waves * t) * Math.sqrt(Math.max(0, Math.sin(Math.PI * t)));
    return { x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off };
  });

  let dist = 0;
  const pts = center.map((p, i) => {
    const q0 = center[Math.max(0, i - 1)];
    const q1 = center[Math.min(N, i + 1)];
    const l = Math.hypot(q1.x - q0.x, q1.y - q0.y) || 1;
    if (i) dist += Math.hypot(p.x - q0.x, p.y - q0.y);
    const t = i / N;
    const neck = 0.72 + 0.28 * Math.min(1, dist / 7);
    const taper = t < 0.5 ? 1 : 1 - Math.pow((t - 0.5) / 0.5, 1.8) * 0.93;
    return {
      ...p, dist, w: BODY_W * neck * taper,
      ox: -(q1.y - q0.y) / l, oy: (q1.x - q0.x) / l,
      angle: (Math.atan2(q1.y - q0.y, q1.x - q0.x) * 180) / Math.PI,
    };
  });

  // A strip along the body. side > 0 moves it towards the light, side < 0 away from it.
  const f = (n) => n.toFixed(2);
  const ribbon = (half, side = 0, from = 0, to = N) => {
    const part = pts.slice(from, to + 1);
    const at = (p, e) => {
      const k = p.w * (side * (p.ox * LIGHT.x + p.oy * LIGHT.y) + e * half);
      return `${f(p.x + p.ox * k)},${f(p.y + p.oy * k)}`;
    };
    return `M${part.map((p) => at(p, 1)).join(' L')} L${part.reverse().map((p) => at(p, -1)).join(' L')} Z`;
  };

  // evenly spaced skin markings, stopping where the tail gets thin
  const marks = [];
  let next = 5;
  for (const p of pts) {
    if (p.dist < next || p.w < 0.55) continue;
    marks.push({ x: p.x, y: p.y, w: p.w, angle: p.angle });
    next = p.dist + 2.9;
  }

  const h = pts[2];
  return {
    center,
    body: ribbon(1),
    shade: ribbon(0.38, -0.6),
    shine: ribbon(0.13, 0.5, 4, Math.round(N * 0.86)),
    marks,
    head: a,
    tail: b,
    headAngle: h.angle + 180, // facing away from the body
    palette: SNAKE_PALETTES[index % SNAKE_PALETTES.length],
  };
}

export function ladderGeometry(bottom, top) {
  const a = squareCenter(bottom);
  const b = squareCenter(top);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const half = 1.75;
  const inset = 1.2;
  const s = { x: a.x - ux * inset, y: a.y - uy * inset };
  const e = { x: b.x + ux * inset, y: b.y + uy * inset };
  const rails = [
    [{ x: s.x + nx * half, y: s.y + ny * half }, { x: e.x + nx * half, y: e.y + ny * half }],
    [{ x: s.x - nx * half, y: s.y - ny * half }, { x: e.x - nx * half, y: e.y - ny * half }],
  ];
  const rungs = [];
  const total = len + inset * 2;
  const count = Math.max(2, Math.floor(total / 3.4));
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const c = { x: s.x + (e.x - s.x) * t, y: s.y + (e.y - s.y) * t };
    rungs.push([{ x: c.x + nx * half, y: c.y + ny * half }, { x: c.x - nx * half, y: c.y - ny * half }]);
  }
  return { rails, rungs, a, b };
}

// Points a token follows when climbing a ladder / sliding down a snake.
export function ladderPath(bottom, top, steps = 10) {
  const a = squareCenter(bottom);
  const b = squareCenter(top);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    pts.push({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e });
  }
  return pts;
}

export function snakePath(board, head) {
  const idx = board.snakes.findIndex(([h]) => h === head);
  if (idx < 0) return [];
  const [, tail] = board.snakes[idx];
  const g = snakeGeometry(head, tail, idx);
  const step = Math.ceil(g.center.length / 30); // ~30 key points are plenty for a smooth slide
  return g.center.filter((_, i) => i % step === 0 || i === g.center.length - 1);
}

// Small offsets so several tokens on one square stay visible.
export function tokenOffsets(count) {
  if (count <= 1) return [{ x: 0, y: 0 }];
  if (count <= 4) {
    const o = 2.1;
    return [
      { x: -o, y: -o }, { x: o, y: -o }, { x: -o, y: o }, { x: o, y: o },
    ].slice(0, count);
  }
  const r = 2.9;
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
}

export function startSlot(i, n) {
  const spacing = Math.min(5.2, 92 / Math.max(1, n));
  return { x: 4 + i * spacing, y: START_Y };
}

export function initials(name = '') {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
