import { useEffect, useState } from 'react';
import { initials, ordinal } from '../lib/board.js';
import { isMuted, onMuteChange, setMuted } from '../lib/sound.js';

export function Logo({ dark = false, small = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={`grid place-items-center rounded-xl bg-brand-600 shadow-sm shadow-brand-600/40 ${small ? 'h-8 w-8' : 'h-10 w-10'}`}>
        <svg viewBox="0 0 24 24" className={small ? 'h-4.5 w-4.5' : 'h-5.5 w-5.5'} fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round">
          <path d="M8 3v18M16 3v18M8 7.5h8M8 12h8M8 16.5h8" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className={`font-extrabold tracking-tight ${dark ? 'text-white' : 'text-slate-900'} ${small ? 'text-[15px]' : 'text-lg'}`}>Snakes &amp; Ladders</div>
        <div className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>Office Edition</div>
      </div>
    </div>
  );
}

export function Avatar({ name, color, size = 32, ring = false }) {
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${ring ? 'ring-2 ring-brand-600 ring-offset-2' : ''}`}
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}
    >
      {initials(name)}
    </div>
  );
}

const STATUS_STYLES = {
  rolled: ['Rolled', 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'],
  waiting: ['Waiting', 'bg-amber-50 text-amber-700 ring-amber-600/20'],
  missed: ['Missed', 'bg-rose-50 text-rose-700 ring-rose-600/20'],
  next: ['Next round', 'bg-slate-50 text-slate-500 ring-slate-500/20'],
  idle: ['Ready', 'bg-slate-50 text-slate-500 ring-slate-500/20'],
};

export function StatusPill({ status, place }) {
  if (status === 'finished') {
    return <span className="inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-600/20">{ordinal(place)} place</span>;
  }
  const [label, cls] = STATUS_STYLES[status] || STATUS_STYLES.idle;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${cls}`}>{label}</span>;
}

export function GameStatusBadge({ state }) {
  const map = {
    lobby: ['Lobby', 'bg-slate-100 text-slate-700', 'bg-slate-400'],
    playing: state.round.open ? ['Roll window open', 'bg-emerald-50 text-emerald-700', 'bg-emerald-500 animate-pulse'] : ['Waiting for admin', 'bg-amber-50 text-amber-700', 'bg-amber-500'],
    paused: ['Paused', 'bg-orange-50 text-orange-700', 'bg-orange-500'],
    finished: ['Game over', 'bg-brand-50 text-brand-700', 'bg-brand-600'],
  };
  const [label, cls, dot] = map[state.status] || map.lobby;
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${cls}`}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

export function MuteButton({ className = '' }) {
  const [m, setM] = useState(isMuted());
  useEffect(() => onMuteChange(setM), []);
  return (
    <button className={`btn-ghost !px-2.5 ${className}`} onClick={() => setMuted(!m)} title={m ? 'Unmute sounds' : 'Mute sounds'} aria-label="Toggle sound">
      {m ? (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z" /><path d="m22 9-6 6M16 9l6 6" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /></svg>
      )}
    </button>
  );
}

export function ConnectionDot({ connected }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500" title={connected ? 'Connected' : 'Reconnecting…'}>
      <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse'}`} />
      {connected ? 'Live' : 'Reconnecting'}
    </span>
  );
}

export function CountdownRing({ fraction, remainingMs, size = 64, stroke = 6, paused = false, dark = false }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const secs = Math.ceil(remainingMs / 1000);
  const urgent = secs <= 5 && !paused;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={dark ? "rgba(255,255,255,0.12)" : "#E2E8F0"} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          stroke={paused ? '#F97316' : urgent ? '#E11D48' : '#4F46E5'}
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, fraction)))}
          style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
      </svg>
      <div className={`absolute inset-0 grid place-items-center font-bold tabular ${urgent ? 'text-rose-500' : dark ? 'text-white' : 'text-slate-800'}`} style={{ fontSize: size * 0.3 }}>
        {secs}
      </div>
    </div>
  );
}

export function Modal({ open, title, children, onClose, actions }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        <div className="mt-3 text-sm text-slate-600">{children}</div>
        {actions && <div className="mt-6 flex justify-end gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Empty({ children }) {
  return <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</div>;
}
