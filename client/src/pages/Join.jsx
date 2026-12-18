import { useState } from 'react';
import { call } from '../lib/game.js';
import { Logo } from '../components/ui.jsx';

export default function Join({ state, onJoined, notice }) {
  const params = new URLSearchParams(window.location.search);
  const [name, setName] = useState(localStorage.getItem('snl_name') || '');
  const [employeeId, setEmployeeId] = useState(localStorage.getItem('snl_empid') || '');
  const [code, setCode] = useState((params.get('code') || '').toUpperCase());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const codeFromLink = !!params.get('code');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const res = await call('player:join', { name, code, employeeId });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    localStorage.setItem('snl_name', name.trim());
    localStorage.setItem('snl_empid', employeeId.trim().toUpperCase());
    onJoined(res.playerId, res.token);
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-[radial-gradient(ellipse_at_top,_#E0E7FF_0%,_#F1F5F9_55%)] p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-xl shadow-slate-900/10 ring-1 ring-slate-200 md:grid-cols-2">
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 p-10 text-white md:flex">
          <Logo dark />
          <div className="relative z-10">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">Roll, climb, and race your colleagues to 100.</h1>
            <ul className="mt-6 space-y-3 text-sm text-brand-100">
              {['Everyone plays on one shared board, live', 'You get your own dice and your own turn window', 'Top 5 finishers win'].map((t) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white/15">
                    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3"><path d="m5 12 5 5 9-10" /></svg>
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="text-xs text-brand-200">{state.players.length} {state.players.length === 1 ? 'player has' : 'players have'} joined</div>
          <svg className="pointer-events-none absolute -bottom-16 -right-16 h-72 w-72 text-white/[0.06]" viewBox="0 0 100 100">
            {Array.from({ length: 25 }, (_, i) => (
              <rect key={i} x={(i % 5) * 20} y={Math.floor(i / 5) * 20} width="20" height="20" fill={(i + Math.floor(i / 5)) % 2 ? 'currentColor' : 'none'} />
            ))}
          </svg>
        </div>

        <form onSubmit={submit} className="flex flex-col justify-center p-8 sm:p-10">
          <div className="md:hidden"><Logo /></div>
          <h2 className="mt-6 text-2xl font-bold tracking-tight text-slate-900 md:mt-0">Join the game</h2>
          <p className="mt-1 text-sm text-slate-500">Enter your name and your employee ID. Only employees on the company list can join.</p>
          {notice && <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">{notice}</div>}

          <label className="mt-6 block text-sm font-semibold text-slate-700" htmlFor="name">Your name</label>
          <input id="name" className="input mt-1.5" placeholder="e.g. Priya Sharma" value={name} maxLength={24}
            onChange={(e) => setName(e.target.value)} autoFocus autoComplete="name" />

          <label className="mt-4 block text-sm font-semibold text-slate-700" htmlFor="empid">Employee ID</label>
          <input id="empid" className="input mt-1.5 font-mono uppercase tracking-wider" placeholder="e.g. B-539 or 2245" value={employeeId} maxLength={20}
            onChange={(e) => setEmployeeId(e.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" spellCheck={false} />

          {!codeFromLink && (
            <>
              <label className="mt-4 block text-sm font-semibold text-slate-700" htmlFor="code">Room code</label>
              <input id="code" className="input mt-1.5 font-mono uppercase tracking-[0.3em]" placeholder="ABCDE" value={code} maxLength={5}
                onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" />
            </>
          )}

          {error && <div className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-200">{error}</div>}

          <button className="btn-primary mt-6 w-full !py-3.5 !text-base" disabled={busy || !name.trim() || !employeeId.trim() || code.length < 5}>
            {busy ? 'Joining…' : 'Join game'}
          </button>
          <p className="mt-6 text-center text-xs text-slate-400">
            Organiser? <a className="font-semibold text-brand-600 hover:underline" href="/admin">Admin console</a>
            <span className="mx-2">·</span>
            <a className="font-semibold text-brand-600 hover:underline" href="/screen">Big screen view</a>
          </p>
        </form>
      </div>
    </div>
  );
}
