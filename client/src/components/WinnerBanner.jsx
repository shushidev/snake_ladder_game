import { useEffect, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Avatar } from './ui.jsx';
import { ordinal } from '../lib/board.js';

// Mid-game winner announcements, shown to everyone when a player reaches 100.
// Several players can finish in the same round, so announcements are queued and
// shown one after another. The banner never blocks the page: players can keep rolling.

const SHOW_MS = 5500;
let queue = [];
const seen = new Set();
const subs = new Set();
const notify = () => subs.forEach((f) => f());

export function announceWinner(roll) {
  if (!roll?.place || seen.has(roll.id)) return;
  seen.add(roll.id);
  queue = [...queue, roll];
  notify();
}

function dismiss(id) {
  queue = queue.filter((r) => r.id !== id);
  notify();
}

function clearQueue() {
  if (!queue.length) return;
  queue = [];
  notify();
}

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default function WinnerBanner({ state, myId, big = false, dark = false }) {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => queue);
  const finished = state?.status === 'finished';
  const current = finished ? null : list[0];

  // The end-of-game podium takes over once the winner list is full.
  useEffect(() => { if (finished) clearQueue(); }, [finished]);
  // New game: roll ids may start again from 1, so forget the old ones too.
  useEffect(() => { seen.clear(); clearQueue(); }, [state?.gameId]);

  useEffect(() => {
    if (!current) return;
    const colors = ['#4F46E5', '#F59E0B', '#10B981', '#E11D48', '#0EA5E9'];
    confetti({ particleCount: big ? 140 : 90, spread: 80, startVelocity: 45, origin: { x: 0.5, y: 0.15 }, colors });
    const t = setTimeout(() => dismiss(current.id), SHOW_MS);
    return () => clearTimeout(t);
  }, [current?.id, big]);

  const player = current && state?.players.find((p) => p.id === current.playerId);
  const isMe = current && myId && current.playerId === myId;
  const filled = current?.place ?? 0;
  const target = state?.winnersTarget ?? 0;
  const left = Math.max(0, target - filled);

  return (
    <div className={`pointer-events-none fixed inset-x-0 z-[45] flex justify-center px-4 ${big ? 'top-24' : 'top-16 sm:top-20'}`}>
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: -24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            role="status"
            aria-live="polite"
            className={`pointer-events-auto relative w-full overflow-hidden rounded-2xl text-center shadow-2xl ${big ? 'max-w-2xl' : 'max-w-md'} ${dark ? 'shadow-black/50 ring-1 ring-white/15' : 'shadow-brand-900/25 ring-1 ring-brand-900/10'}`}
          >
            <div className={`bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 text-white ${big ? 'px-10 py-8' : 'px-5 py-5'}`}>
              <button
                onClick={() => dismiss(current.id)}
                className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full text-brand-100 hover:bg-white/15"
                aria-label="Close"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
              <div className={`font-semibold uppercase tracking-[0.2em] text-brand-200 ${big ? 'text-sm' : 'text-[11px]'}`}>
                {MEDAL[current.place] || '🏆'} We have a winner!
              </div>
              <div className="mt-3 flex items-center justify-center gap-3">
                <Avatar name={current.playerName} color={player?.color || '#F59E0B'} size={big ? 60 : 44} />
                <div className="min-w-0 text-left">
                  <div className={`truncate font-extrabold tracking-tight ${big ? 'text-4xl' : 'text-2xl'}`}>
                    {isMe ? 'You did it!' : current.playerName}
                  </div>
                  <div className={`font-semibold text-amber-300 ${big ? 'text-xl' : 'text-base'}`}>
                    Finished {ordinal(current.place)} place
                  </div>
                </div>
              </div>
              <p className={`mt-3 text-brand-100 ${big ? 'text-lg' : 'text-sm'}`}>
                {isMe
                  ? `Congratulations, ${current.playerName}! You finished ${ordinal(current.place)}.`
                  : `Congratulations, ${current.playerName}!`}
              </p>
              {left > 0 && (
                <div className={`mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 font-medium text-white/90 ${big ? 'text-base' : 'text-xs'}`}>
                  <span className="tabular">{filled} of {target}</span> winners · {left} {left === 1 ? 'spot' : 'spots'} left. The game continues!
                </div>
              )}
              {list.length > 1 && (
                <div className={`mt-2 text-brand-200 ${big ? 'text-sm' : 'text-[11px]'}`}>+{list.length - 1} more finished this round</div>
              )}
            </div>
            <motion.div
              key={`bar-${current.id}`}
              className="h-1 origin-left bg-amber-400"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: SHOW_MS / 1000, ease: 'linear' }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
