import { useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

let toasts = [];
let nextId = 1;
const subs = new Set();
const notify = () => subs.forEach((f) => f());
const MAX = 4;

/** kind: ladder | snake | win | info | error | missed */
export function toast(text, kind = 'info', ms = 3800) {
  const id = nextId++;
  toasts = [...toasts, { id, text, kind }].slice(-MAX);
  notify();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    notify();
  }, ms);
}

const ICONS = {
  ladder: ['bg-amber-100 text-amber-700', <path key="l" d="M8 3v18M16 3v18M8 7.5h8M8 12h8M8 16.5h8" />],
  snake: ['bg-rose-100 text-rose-700', <path key="s" d="M4 18c3 0 3-4 6-4s3 4 6 4 3-6 0-8-6 1-6-3 3-4 6-4" />],
  win: ['bg-brand-100 text-brand-700', <path key="w" d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" />],
  info: ['bg-slate-100 text-slate-600', <path key="i" d="M12 16v-4M12 8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" />],
  error: ['bg-rose-100 text-rose-700', <path key="e" d="M12 8v4M12 16h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" />],
  missed: ['bg-orange-100 text-orange-700', <path key="m" d="M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" />],
};

export default function Toasts({ position = 'top-right' }) {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => toasts);
  const pos = position === 'top-right' ? 'top-4 right-4 items-end' : 'bottom-4 left-1/2 -translate-x-1/2 items-center';
  return (
    <div className={`pointer-events-none fixed z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 ${pos}`}>
      <AnimatePresence initial={false} mode="popLayout">
        {list.map((t) => {
          const [cls, icon] = ICONS[t.kind] || ICONS.info;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className="pointer-events-auto flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-3 shadow-lg shadow-slate-900/10 backdrop-blur"
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${cls}`}>
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
              </span>
              <span className="text-sm font-medium text-slate-800">{t.text}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// Tells players when someone else is bitten by a snake. The first bite shows at once;
// bites in the next few seconds are combined, so 200 players can't flood the screen.
const BITE_GROUP_MS = 3000;
const BITE_SHOW_MS = 2600; // shorter than the group time: one message at a time, so the timer stays visible
let bites = [];
let biteTimer = null;

function showBites() {
  biteTimer = null;
  if (!bites.length) return;
  const names = bites.map((r) => r.playerName);
  if (bites.length === 1) toast(...rollMessage(bites[0]), BITE_SHOW_MS);
  else if (bites.length === 2) toast(`${names[0]} and ${names[1]} were bitten by snakes!`, 'snake', BITE_SHOW_MS);
  else toast(`${names[0]}, ${names[1]} and ${names.length - 2} more were bitten by snakes!`, 'snake', BITE_SHOW_MS);
  bites = [];
  biteTimer = setTimeout(showBites, BITE_GROUP_MS);
}

export function snakeBiteToast(roll) {
  bites.push(roll);
  if (!biteTimer) showBites();
}

export function rollMessage(roll) {
  const n = roll.playerName;
  if (roll.event === 'ladder') return [`${n} climbed a ladder ${roll.landed} → ${roll.to}!`, 'ladder'];
  if (roll.event === 'snake') return [`${n} was bitten by a snake ${roll.landed} → ${roll.to}!`, 'snake'];
  if (roll.event === 'overshoot') return [`${n} rolled ${roll.value}. Needs exactly ${roll.need} to finish.`, 'info'];
  return [`${n} rolled ${roll.value} → square ${roll.to}`, 'info'];
}
