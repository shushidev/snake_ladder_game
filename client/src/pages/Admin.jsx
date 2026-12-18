import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { adminAction, call, playerRoundStatus, useCountdown, useGame } from '../lib/game.js';
import Board from '../components/Board.jsx';
import Leaderboard from '../components/Leaderboard.jsx';
import WinnerBanner, { announceWinner } from '../components/WinnerBanner.jsx';
import { toast } from '../components/Toasts.jsx';
import { Avatar, ConnectionDot, CountdownRing, GameStatusBadge, Logo, Modal, MuteButton } from '../components/ui.jsx';
import { ordinal } from '../lib/board.js';

const origin = () => window.location.origin;
const inviteUrl = (code) => `${origin()}/?code=${code}`;

function download(filename, text, type = 'text/csv') {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\n');

async function act(type, payload, okMsg) {
  const res = await adminAction(type, payload);
  if (!res.ok) toast(res.error, 'error');
  else if (okMsg) toast(okMsg, 'info', 2500);
  return res;
}

function copy(text, msg = 'Copied to clipboard') {
  navigator.clipboard?.writeText(text).then(() => toast(msg, 'info', 2000), () => toast('Could not copy. Please copy manually.', 'error'));
}

// ------------------------------------------------------------------ login
function Login({ onAuthed }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const res = await call('admin:auth', { pin });
    if (!res.ok) return setErr(res.error);
    sessionStorage.setItem('snl_admin_pin', pin);
    onAuthed();
  };
  return (
    <div className="grid min-h-full place-items-center bg-[radial-gradient(ellipse_at_top,_#E0E7FF_0%,_#F1F5F9_55%)] p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-8">
        <Logo />
        <h1 className="mt-8 text-xl font-bold">Admin console</h1>
        <p className="mt-1 text-sm text-slate-500">Enter the admin password to control the game.</p>
        <input className="input mt-5 text-center font-mono text-lg tracking-[0.3em]" type="password" autoComplete="current-password" autoFocus
          value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" />
        {err && <p className="mt-3 text-sm font-medium text-rose-600">{err}</p>}
        <button className="btn-primary mt-5 w-full !py-3" disabled={!pin}>Continue</button>
      </form>
    </div>
  );
}

// ------------------------------------------------------------------ controls
function Controls({ s, game }) {
  const cd = useCountdown(game);
  const [resetOpen, setResetOpen] = useState(false);
  const [keepPlayers, setKeepPlayers] = useState(true);
  const r = s.round;
  const eligible = r.eligible.length;
  const rolled = r.rolled.length;
  const waiting = r.open ? s.players.filter((p) => playerRoundStatus(s, p) === 'waiting') : [];
  const active = s.players.filter((p) => !p.place).length;

  let primary;
  if (s.status === 'lobby') primary = <button className="btn-primary !px-6 !py-3.5 !text-base" onClick={() => act('start', null, 'Game started')} disabled={!s.players.length}>Start game</button>;
  else if (s.status === 'paused') primary = <button className="btn-primary !px-6 !py-3.5 !text-base" onClick={() => act('resume')}>Resume game</button>;
  else if (s.status === 'finished') primary = <button className="btn-primary !px-6 !py-3.5 !text-base" onClick={() => setResetOpen(true)}>Start a new game</button>;
  else if (r.open) primary = <button className="btn-secondary !px-6 !py-3.5 !text-base" onClick={() => act('closeRound', null, 'Round closed')}>Close round now</button>;
  else primary = <button className="btn-primary pulse-ring !px-6 !py-3.5 !text-base" onClick={() => act('openRound')}>Open next roll</button>;

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="card-title">Game control</h2>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-extrabold tracking-tight tabular">Round {r.number}</span>
            <span className="text-sm text-slate-500">{active} active · {s.winners.length}/{s.winnersTarget} winners</span>
          </div>
        </div>
        {cd.open && <CountdownRing fraction={cd.fraction} remainingMs={cd.remainingMs} paused={cd.paused} size={64} />}
      </div>

      {r.open && (
        <div className="mt-4">
          <div className="flex justify-between text-xs font-semibold text-slate-500">
            <span>{rolled} of {eligible} rolled</span>
            <span>{Math.round((rolled / Math.max(1, eligible)) * 100)}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(rolled / Math.max(1, eligible)) * 100}%` }} />
          </div>
          {waiting.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Still to roll:</span>
              {waiting.slice(0, 24).map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />{p.name}
                </span>
              ))}
              {waiting.length > 24 && <span className="text-xs text-slate-500">and {waiting.length - 24} more</span>}
            </div>
          )}
        </div>
      )}
      {!r.open && r.number > 0 && s.status !== 'finished' && r.missed.length > 0 && (
        <p className="mt-3 text-sm text-slate-500">Last round: {r.missed.length} player{r.missed.length > 1 ? 's' : ''} missed their roll.</p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {primary}
        {s.status === 'playing' && <button className="btn-secondary" onClick={() => act('pause', null, 'Game paused')}>Pause</button>}
        {s.status !== 'lobby' && s.status !== 'finished' && <button className="btn-danger" onClick={() => setResetOpen(true)}>Reset game</button>}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        Each round gives every active player {s.settings.windowSec}s to roll. The round closes by itself when everyone has rolled or time runs out.
      </p>

      <Modal open={resetOpen} title="Reset the game?" onClose={() => setResetOpen(false)}
        actions={<>
          <button className="btn-secondary" onClick={() => setResetOpen(false)}>Cancel</button>
          <button className="btn-primary" onClick={async () => { await act('reset', { keepPlayers }, 'New game ready'); setResetOpen(false); }}>Reset game</button>
        </>}>
        This moves everyone back to the start and clears winners.
        <label className="mt-4 flex items-center gap-2 font-medium text-slate-700">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={keepPlayers} onChange={(e) => setKeepPlayers(e.target.checked)} />
          Keep the current players (their invite links keep working)
        </label>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ invite
function Invite({ s }) {
  const [qr, setQr] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const url = inviteUrl(s.code);
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: '#1E1B4B' } }).then(setQr); }, [url]);

  const emailText = `Subject: Join our Snakes & Ladders game!

Hi team,

You're invited to our office Snakes & Ladders game. Everyone plays on the same board, and each of you gets your own dice.

How to play:
1. Open this link on your phone or laptop: ${url}
2. Enter your name and press "Join game".
3. When the organiser opens a round, press "Roll dice" before the timer runs out.

The first 5 people to reach square 100 win.

See you on the board!`;

  const parsed = useMemo(() => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split(/[,;\t]/).map((x) => x.trim());
    const email = parts.find((x) => /@/.test(x)) || '';
    const name = parts.find((x) => x && !/@/.test(x)) || (email ? email.split('@')[0] : '');
    return { name, email };
  }).filter((x) => x.name && !/^name$/i.test(x.name)), [text]);

  const doImport = async () => {
    setBusy(true);
    const res = await act('importPlayers', { list: parsed });
    setBusy(false);
    if (res.ok) {
      toast(`${res.created} employees added${res.skipped.length ? `, ${res.skipped.length} already existed` : ''}`, 'info', 4000);
      setText('');
    }
  };

  const downloadLinks = async () => {
    const res = await adminAction('inviteLinks');
    if (!res.ok) return toast(res.error, 'error');
    if (!res.links.length) return toast('No players to export yet.', 'error');
    const rows = [['Name', 'Employee ID', 'Email', 'Personal link'], ...res.links.map((l) => [l.name, l.employeeId, l.email, `${origin()}/p/${l.token}`])];
    download(`personal-game-links-${s.code}.csv`, toCsv(rows));
  };

  return (
    <div className="card p-5">
      <h2 className="card-title">Invite players</h2>
      <div className="mt-3 flex gap-4">
        {qr && <img src={qr} alt="QR code to join" className="h-28 w-28 rounded-xl ring-1 ring-slate-200" />}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-500">Room code</div>
          <div className="font-mono text-3xl font-extrabold tracking-[0.2em] text-brand-700">{s.code}</div>
          <div className="mt-2 truncate rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-600 ring-1 ring-inset ring-slate-200">{url}</div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="btn-secondary !text-xs" onClick={() => copy(url, 'Invite link copied')}>Copy invite link</button>
        <button className="btn-secondary !text-xs" onClick={() => copy(emailText, 'Email text copied')}>Copy email text</button>
        <button className="btn-secondary !text-xs" onClick={() => setImportOpen(true)}>Import employees</button>
        <button className="btn-secondary !text-xs" onClick={downloadLinks}>Personal links (CSV)</button>
      </div>

      <Modal open={importOpen} title="Import employees" onClose={() => setImportOpen(false)}
        actions={<>
          <button className="btn-secondary" onClick={() => setImportOpen(false)}>Close</button>
          <button className="btn-secondary" onClick={downloadLinks}>Download personal links</button>
          <button className="btn-primary" disabled={!parsed.length || busy} onClick={doImport}>{busy ? 'Adding…' : `Add ${parsed.length || ''} employees`}</button>
        </>}>
        <p>Paste one employee per line as <span className="font-mono text-xs">Name, email</span> (you can paste two columns straight from Excel).
          Each employee gets a <b>personal link</b> that logs them in directly. Use the CSV for a mail merge in Outlook or Gmail.</p>
        <textarea className="input mt-3 h-44 resize-none font-mono !text-xs" value={text} onChange={(e) => setText(e.target.value)}
          placeholder={'Priya Sharma, priya@company.com\nRahul Verma, rahul@company.com'} />
        <p className="mt-2 text-xs text-slate-500">{parsed.length} valid rows detected. Names are limited to 24 characters and must be unique.</p>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ settings
function Settings({ s }) {
  const [win, setWin] = useState(s.settings.windowSec);
  useEffect(() => setWin(s.settings.windowSec), [s.settings.windowSec]);
  const lobby = s.status === 'lobby';
  return (
    <div className="card p-5">
      <h2 className="card-title">Settings</h2>
      <div className="mt-4 space-y-5">
        <div>
          <div className="flex justify-between text-sm font-semibold text-slate-700"><span>Roll time window</span><span className="tabular text-brand-700">{win}s</span></div>
          <input type="range" min="10" max="120" step="5" value={win} className="mt-2 w-full accent-brand-600"
            onChange={(e) => setWin(Number(e.target.value))}
            onMouseUp={() => act('settings', { windowSec: win })} onTouchEnd={() => act('settings', { windowSec: win })} onKeyUp={() => act('settings', { windowSec: win })} />
          <p className="text-xs text-slate-400">Applies from the next round.</p>
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-700">If a player doesn't roll in time</div>
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {[['skip', 'Skip their turn'], ['auto', 'Auto-roll for them']].map(([v, l]) => (
              <button key={v} onClick={() => act('settings', { timeoutMode: v })}
                className={`rounded-lg py-2 text-xs font-semibold transition ${s.settings.timeoutMode === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{l}</button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Winners</span>
          <input type="number" min="1" max="20" disabled={!lobby} defaultValue={s.settings.winnersNeeded} key={`w${s.settings.winnersNeeded}`}
            className="input mt-1.5 !w-28 !py-2 disabled:bg-slate-50 disabled:text-slate-400" onBlur={(e) => act('settings', { winnersNeeded: e.target.value })} />
        </label>
        <div>
          <div className="text-sm font-semibold text-slate-700">Board layout {!lobby && <span className="font-normal text-slate-400">(locked after start)</span>}</div>
          <div className="mt-2 grid gap-2">
            {s.boards.map((b) => (
              <button key={b.id} disabled={!lobby} onClick={() => act('setBoard', { boardId: b.id })}
                className={`rounded-xl px-3 py-2.5 text-left ring-1 transition disabled:cursor-not-allowed ${s.board.id === b.id ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200 hover:bg-slate-50 disabled:opacity-50'}`}>
                <div className="text-sm font-semibold text-slate-800">{b.name}</div>
                <div className="text-xs text-slate-500">{b.description}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ winners
function Winners({ s }) {
  return (
    <div className="card p-5">
      <h2 className="card-title">Winners</h2>
      <ol className="mt-3 space-y-2">
        {Array.from({ length: s.winnersTarget }, (_, i) => {
          const p = s.players.find((x) => x.id === s.winners[i]);
          return (
            <li key={i} className={`flex items-center gap-3 rounded-xl px-3 py-2 ring-1 ${p ? 'bg-amber-50/60 ring-amber-200' : 'ring-dashed ring-slate-200'}`}>
              <span className={`w-9 text-sm font-extrabold ${i === 0 ? 'text-amber-600' : 'text-slate-400'}`}>{ordinal(i + 1)}</span>
              {p ? (<><Avatar name={p.name} color={p.color} size={26} /><span className="text-sm font-semibold">{p.name}</span></>) : <span className="text-sm text-slate-400">Not decided yet</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ------------------------------------------------------------------ page
export default function Admin() {
  const game = useGame();
  const [authed, setAuthed] = useState(false);
  const [removeP, setRemoveP] = useState(null);
  const s = game.state;

  useEffect(() => {
    const pin = sessionStorage.getItem('snl_admin_pin');
    if (pin && game.connected && !authed) call('admin:auth', { pin }).then((r) => { if (r.ok) setAuthed(true); else sessionStorage.removeItem('snl_admin_pin'); });
  }, [game.connected, authed]);

  if (!s) return null;
  if (!authed) return <Login onAuthed={() => setAuthed(true)} />;

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-4">
            <Logo small />
            <span className="hidden rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white sm:inline">Admin</span>
          </div>
          <div className="flex items-center gap-3">
            <GameStatusBadge state={s} />
            <ConnectionDot connected={game.connected} />
            <a className="btn-secondary !py-2 !text-xs" href="/screen" target="_blank" rel="noreferrer">Open big screen ↗</a>
            <MuteButton />
            <button className="btn-ghost !text-xs" onClick={() => { sessionStorage.removeItem('snl_admin_pin'); window.location.reload(); }}>Log out</button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1400px] gap-5 p-4 lg:grid-cols-12 lg:p-6">
        <div className="space-y-5 lg:col-span-7">
          <Controls s={s} game={game} />
          <div className="card p-3 sm:p-4">
            <div className="mx-auto max-w-[680px]">
              <Board state={s} soundFilter={(r) => !!r.place} delayMs={300} onRollDone={announceWinner} />
            </div>
          </div>
        </div>
        <div className="space-y-5 lg:col-span-5">
          <Invite s={s} />
          <Winners s={s} />
          <div className="card p-5">
            <div className="max-h-[420px] overflow-y-auto pr-1 scroll-thin">
              <Leaderboard state={s} title="Players" onRemove={(p) => setRemoveP(p)} />
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-400">Demo players roll by themselves. Handy for a test run.</span>
              <button className="btn-secondary !py-2 !text-xs" onClick={() => act('addDemoPlayers', { count: 6 }, 'Demo players added')}>Add 6 demo players</button>
            </div>
          </div>
          <Settings s={s} />
        </div>
      </main>

      <WinnerBanner state={s} />

      <Modal open={!!removeP} title={`Remove ${removeP?.name}?`} onClose={() => setRemoveP(null)}
        actions={<>
          <button className="btn-secondary" onClick={() => setRemoveP(null)}>Cancel</button>
          <button className="btn-primary !bg-rose-600 hover:!bg-rose-700" onClick={async () => { await act('removePlayer', { playerId: removeP.id }, `${removeP.name} removed`); setRemoveP(null); }}>Remove player</button>
        </>}>
        They will be taken off the board and their personal link will stop working. Their past rolls stay in the log.
      </Modal>
    </div>
  );
}
