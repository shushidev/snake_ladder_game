// Board coordinate system: the 10x10 grid occupies x 0..100, y 0..100.
// A "start" strip sits below the board at y 100..BOARD_H.
export const BOARD_H = 109;
export const START_Y = 104.5;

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

// ---------- cubic bezier helpers ----------
function bez(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}
function bezD(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
}

const SNAKE_PALETTES = [
  { body: ['#BE123C', '#FB7185'], spot: '#881337' },
  { body: ['#B45309', '#F59E0B'], spot: '#78350F' },
  { body: ['#047857', '#34D399'], spot: '#064E3B' },
  { body: ['#6D28D9', '#A78BFA'], spot: '#4C1D95' },
];

export function snakeGeometry(head, tail, index) {
  const p0 = squareCenter(head);
  const p3 = squareCenter(tail);
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const k = Math.min(len * 0.32, 11) * (index % 2 === 0 ? 1 : -1);
  const p1 = { x: p0.x + dx * 0.3 + nx * k, y: p0.y + dy * 0.3 + ny * k };
  const p2 = { x: p0.x + dx * 0.7 - nx * k, y: p0.y + dy * 0.7 - ny * k };

  const N = 48;
  const center = [];
  const left = [];
  const right = [];
  const wMax = 2.1;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = bez(p0, p1, p2, p3, t);
    const d = bezD(p0, p1, p2, p3, t);
    const dl = Math.hypot(d.x, d.y) || 1;
    const ox = -d.y / dl;
    const oy = d.x / dl;
    // width: thick near the head, tapering to a point at the tail
    const w = wMax * (t < 0.08 ? 0.8 + t * 2.5 : 1 - Math.pow((t - 0.08) / 0.92, 1.6) * 0.88);
    center.push(p);
    left.push({ x: p.x + ox * w, y: p.y + oy * w });
    right.push({ x: p.x - ox * w, y: p.y - oy * w });
  }
  const f = (n) => n.toFixed(2);
  const outline =
    'M' + left.map((p) => `${f(p.x)},${f(p.y)}`).join(' L') +
    ' L' + right.reverse().map((p) => `${f(p.x)},${f(p.y)}`).join(' L') + ' Z';
  const spine = 'M' + center.map((p) => `${f(p.x)},${f(p.y)}`).join(' L');
  const d0 = bezD(p0, p1, p2, p3, 0);
  const headAngle = (Math.atan2(d0.y, d0.x) * 180) / Math.PI + 180; // facing away from body
  return { outline, spine, center, head: p0, headAngle, palette: SNAKE_PALETTES[index % SNAKE_PALETTES.length] };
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
  const half = 1.9;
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
  return g.center.filter((_, i) => i % 2 === 0 || i === g.center.length - 1);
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
