import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { sfx } from '../lib/sound.js';

// pip layout on a 3x3 grid (1..9 cells)
const PIPS = {
  1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9],
};
// cube rotation [x, y] that brings a face to the front
const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
// how each face is placed on the cube
const FACE_POS = {
  1: 'rotateY(0deg)', 6: 'rotateY(180deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 5: 'rotateX(90deg)', 2: 'rotateX(-90deg)',
};

function Face({ n, size, color }) {
  const cells = PIPS[n];
  return (
    <div
      className="dice-face"
      style={{
        transform: `${FACE_POS[n]} translateZ(${size / 2}px)`,
        background: `linear-gradient(145deg, #ffffff, #EEF2F7)`,
        boxShadow: `inset 0 0 0 ${Math.max(2, size * 0.035)}px ${color}22, inset 0 -${size * 0.06}px ${size * 0.12}px rgba(15,23,42,.08)`,
      }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex">
          {cells.includes(i + 1) && (
            <span className="pip" style={{ background: n === 1 ? color : '#0F172A', boxShadow: 'inset 0 1px 2px rgba(0,0,0,.35)' }} />
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * 3D dice. Changing `rollKey` triggers a roll animation that lands on `value`.
 * `rolling` = true spins it while waiting for the server.
 */
export default function Dice({ value = 1, rollKey, size = 96, color = '#4F46E5', sound = false, rolling = false }) {
  const turns = useRef(0);
  const [rot, setRot] = useState(() => FACE_ROT[value] || [0, 0]);
  const [duration, setDuration] = useState(0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!value) return;
    turns.current += 2;
    const [fx, fy] = FACE_ROT[value];
    setDuration(1.0);
    setRot([fx + 360 * turns.current, fy + 360 * turns.current]);
    if (sound) sfx.dice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollKey]);

  return (
    <div className="dice-scene" style={{ width: size, height: size }}>
      <motion.div
        className="dice-cube"
        animate={rolling ? { rotateX: [rot[0], rot[0] + 360], rotateY: [rot[1], rot[1] + 360] } : { rotateX: rot[0], rotateY: rot[1] }}
        transition={rolling ? { duration: 0.6, repeat: Infinity, ease: 'linear' } : { duration, ease: [0.2, 0.7, 0.2, 1] }}
      >
        {[1, 2, 3, 4, 5, 6].map((n) => <Face key={n} n={n} size={size} color={color} />)}
      </motion.div>
    </div>
  );
}
