import { useEffect } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Avatar } from './ui.jsx';
import { ordinal } from '../lib/board.js';
import { sfx } from '../lib/sound.js';

const HEIGHTS = { 1: 'h-40', 2: 'h-28', 3: 'h-20' };
const MEDAL = { 1: 'from-amber-300 to-amber-500', 2: 'from-slate-200 to-slate-400', 3: 'from-orange-300 to-orange-500' };

export default function Podium({ state, myId, onClose, big = false }) {
  const winners = state.winners.map((id) => state.players.find((p) => p.id === id)).filter(Boolean);

  useEffect(() => {
    sfx.win();
    const end = Date.now() + 2600;
    const colors = ['#4F46E5', '#F59E0B', '#10B981', '#E11D48', '#0EA5E9'];
    let raf;
    const frame = () => {
      confetti({ particleCount: 4, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors });
      confetti({ particleCount: 4, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors });
      if (Date.now() < end) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, []);

  const order = [2, 1, 3].map((pl) => winners[pl - 1] ? { p: winners[pl - 1], place: pl } : null).filter(Boolean);
  const rest = winners.slice(3);
  const myPlace = winners.findIndex((w) => w.id === myId) + 1;

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className={`card w-full overflow-hidden ${big ? 'max-w-4xl' : 'max-w-2xl'}`}
      >
        <div className="bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 px-6 pb-8 pt-7 text-center text-white">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-200">Game over</div>
          <h2 className={`mt-1 font-extrabold tracking-tight ${big ? 'text-4xl' : 'text-3xl'}`}>Congratulations to our winners!</h2>
          {myId && (
            <p className="mt-2 text-sm text-brand-100">
              {myPlace ? `You finished ${ordinal(myPlace)}. Well played!` : 'Thanks for playing. Better luck next time!'}
            </p>
          )}
          <div className="mt-8 flex items-end justify-center gap-3 sm:gap-5">
            {order.map(({ p, place }, i) => (
              <motion.div key={p.id} className="flex w-28 flex-col items-center sm:w-36"
                initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.15 }}>
                <Avatar name={p.name} color={p.color} size={place === 1 ? 64 : 52} />
                <div className="mt-2 w-full truncate text-sm font-bold">{p.name}</div>
                <div className={`mt-2 flex w-full items-start justify-center rounded-t-xl bg-gradient-to-b pt-3 text-2xl font-black text-white/95 shadow-inner ${HEIGHTS[place]} ${MEDAL[place]}`}>
                  {place}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
        {rest.length > 0 && (
          <ul className="divide-y divide-slate-100 px-6 py-3">
            {rest.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <span className="w-10 text-sm font-bold text-slate-400">{ordinal(i + 4)}</span>
                <Avatar name={p.name} color={p.color} size={30} />
                <span className="text-sm font-semibold text-slate-800">{p.name}</span>
              </li>
            ))}
          </ul>
        )}
        {onClose && (
          <div className="flex justify-end border-t border-slate-100 px-6 py-3">
            <button className="btn-secondary" onClick={onClose}>View board</button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
