import { useMemo, useState } from 'react';
import { Avatar, StatusPill } from './ui.jsx';
import { playerRoundStatus } from '../lib/game.js';

export function rankPlayers(players) {
  return [...players].sort((a, b) => {
    if (a.place && b.place) return a.place - b.place;
    if (a.place) return -1;
    if (b.place) return 1;
    return b.position - a.position || a.name.localeCompare(b.name);
  });
}

export default function Leaderboard({ state, myId, limit, dark = false, title = 'Leaderboard', className = '', onRemove }) {
  const [q, setQ] = useState('');
  const ranked = useMemo(() => rankPlayers(state.players), [state.players]);
  const filtered = q ? ranked.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())) : ranked;
  const rows = limit ? filtered.slice(0, limit) : filtered;
  const meIdx = ranked.findIndex((p) => p.id === myId);
  const meHidden = limit && meIdx >= limit && !q;

  const row = (p) => {
    const rank = ranked.indexOf(p) + 1;
    const me = p.id === myId;
    return (
      <li key={p.id} className={`flex items-center gap-3 rounded-xl px-2.5 py-2 ${me ? (dark ? 'bg-brand-600/25' : 'bg-brand-50 ring-1 ring-brand-200') : ''}`}>
        <span className={`w-6 text-right text-xs font-bold tabular ${dark ? 'text-slate-400' : 'text-slate-400'}`}>{rank}</span>
        <div className="relative">
          <Avatar name={p.name} color={p.color} size={30} />
          {!p.connected && !p.isBot && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-300" title="Offline" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-sm font-semibold ${dark ? 'text-white' : 'text-slate-800'}`}>
            {p.name}{me && <span className="ml-1.5 text-xs font-medium text-brand-600">(You)</span>}
          </div>
          <div className={`text-xs tabular ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            {p.position === 0 ? 'At start' : `Square ${p.position}`}
          </div>
        </div>
        {state.status !== 'lobby' && <StatusPill status={playerRoundStatus(state, p)} place={p.place} />}
        {onRemove && (
          <button className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title={`Remove ${p.name}`} onClick={() => onRemove(p)}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        )}
      </li>
    );
  };

  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className={dark ? 'text-[13px] font-semibold uppercase tracking-wide text-slate-400' : 'card-title'}>{title}</h3>
        <span className={`text-xs font-medium ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{state.players.length} players</span>
      </div>
      {!limit && state.players.length > 10 && (
        <input className="input !mb-2 !py-2 !text-sm" placeholder="Search player…" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      <ul className="space-y-0.5">
        {rows.map(row)}
        {meHidden && (
          <>
            <li className={`px-3 text-center text-xs ${dark ? 'text-slate-500' : 'text-slate-400'}`}>···</li>
            {row(ranked[meIdx])}
          </>
        )}
      </ul>
      {!rows.length && <p className="py-6 text-center text-sm text-slate-400">No players yet.</p>}
    </div>
  );
}
