// Preset board layouts. Snakes: head -> tail. Ladders: bottom -> top.
// Every preset has 8 snakes and 8 ladders and is validated on startup.

export const BOARDS = {
  classic: {
    id: 'classic',
    name: 'Classic',
    description: 'Balanced mix of short and long snakes and ladders.',
    ladders: [
      [3, 22], [8, 30], [21, 42], [28, 84], [36, 57], [51, 67], [71, 91], [80, 99],
    ],
    snakes: [
      [17, 7], [54, 34], [62, 19], [64, 60], [87, 24], [93, 73], [95, 75], [98, 79],
    ],
  },
  sprint: {
    id: 'sprint',
    name: 'Corporate Sprint',
    description: 'More early ladders, faster games. Good for short sessions.',
    ladders: [
      [2, 38], [7, 14], [15, 26], [21, 42], [28, 76], [36, 44], [51, 67], [78, 98],
    ],
    snakes: [
      [16, 6], [46, 25], [49, 11], [62, 19], [74, 53], [89, 68], [92, 88], [99, 80],
    ],
  },
  challenge: {
    id: 'challenge',
    name: 'Challenge',
    description: 'Long snakes near the top. Expect comebacks.',
    ladders: [
      [4, 25], [13, 46], [27, 56], [33, 49], [42, 63], [50, 69], [62, 81], [74, 92],
    ],
    snakes: [
      [40, 3], [43, 18], [54, 31], [66, 45], [76, 58], [89, 53], [97, 78], [99, 41],
    ],
  },
};

export function validateBoard(board) {
  const starts = new Map();
  for (const [a, b] of board.ladders) {
    if (!(a < b) || a < 2 || b > 99) throw new Error(`Bad ladder ${a}->${b} in ${board.id}`);
    if (starts.has(a)) throw new Error(`Duplicate start ${a} in ${board.id}`);
    starts.set(a, b);
  }
  for (const [a, b] of board.snakes) {
    if (!(a > b) || a > 99 || b < 1) throw new Error(`Bad snake ${a}->${b} in ${board.id}`);
    if (starts.has(a)) throw new Error(`Duplicate start ${a} in ${board.id}`);
    starts.set(a, b);
  }
  // No chains: an end square must not be the start of another snake/ladder.
  for (const end of starts.values()) {
    if (starts.has(end)) throw new Error(`Chained jump at ${end} in ${board.id}`);
  }
  return true;
}

for (const b of Object.values(BOARDS)) validateBoard(b);

export function jumpMap(board) {
  const m = new Map();
  for (const [a, b] of board.ladders) m.set(a, { to: b, type: 'ladder' });
  for (const [a, b] of board.snakes) m.set(a, { to: b, type: 'snake' });
  return m;
}
