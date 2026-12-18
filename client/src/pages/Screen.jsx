import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { AnimatePresence, motion } from 'framer-motion';
import { useCountdown, useGame } from '../lib/game.js';
import Board from '../components/Board.jsx';
import Dice from '../components/Dice.jsx';
import Leaderboard from '../components/Leaderboard.jsx';
import Podium from '../components/Podium.jsx';
import WinnerBanner, { announceWinner } from '../components/WinnerBanner.jsx';
import { Avatar, CountdownRing, GameStatusBadge, Logo, MuteButton } from '../components/ui.jsx';
import { ordinal } from '../lib/board.js';
import { sfx } from '../lib/sound.js';

function eventLine(r) {
  if (r.place) return `finished ${ordinal(r.place)} place!`;
  if (r.event === 'ladder') return `climbed a ladder ${r.landed} → ${r.to}`;
  if (r.event === 'snake') return `bitten by a snake ${r.landed} → ${r.to}`;
  if (r.event === 'overshoot') return `rolled ${r.value}, needs exactly ${r.need}`;
  return `rolled ${r.value} → square ${r.to}`;
}

export default function Screen() {
  const game = useGame();
  const s = game.state;
  const cd = useCountdown(game);
  const [qr, setQr] = useState('');
  const [feed, setFeed] = useState([]);
  const [latest, setLatest] = useState(null);
  const [showPodium, setShowPodium] = useState(false);
  const lastRound = useRef(null);
  const joinUrl = s ? `${window.location.origin}/?code=${s.code}` : '';

  useEffect(() => {
    if (joinUrl) QRCode.toDataURL(joinUrl, { margin: 1, width: 360, color: { dark: '#0F172A' } }).then(setQr);
  }, [joinUrl]);

  // latest roll for the big dice (shown as soon as it arrives)
  useEffect(() => {
    if (!s) return;
    const last = [...s.recentRolls].reverse().find((r) => r.value != null);
    if (last && (!latest || last.id > latest.id)) setLatest(last);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.recentRolls]);

  useEffect(() => {
    if (!s) return;
    if (s.round.open && lastRound.current !== s.round.number) sfx.open();
    lastRound.current = s.round.number;
  }, [s?.round.number, s?.round.open]);

  useEffect(() => {
    if (s?.status === 'finished') {
      const t = setTimeout(() => setShowPodium(true), 4000);
      return () => clearTimeout(t);
    }
    setShowPodium(false);
    setFeed([]);
  }, [s?.status, s?.gameId]);

  const onRollDone = useCallback((r) => {
    if (r.place) announceWinner(r);
    if (r.event === 'ladder' || r.event === 'snake' || r.place) setFeed((f) => [r, ...f].slice(0, 6));
  }, []);

  if (!s) return null;
  const lobby = s.status === 'lobby';
  const latestPlayer = latest && s.players.find((p) => p.id === latest.playerId);
  const r = s.round;

  return (
    <div className="flex h-full min-h-screen flex-col bg-slate-950 text-white">
      <header className="flex items-center justify-between gap-6 border-b border-white/10 px-8 py-4">
        <Logo dark />
        <div className="flex items-center gap-5">
          <GameStatusBadge state={s} />
          {r.number > 0 && <span className="text-xl font-bold tabular">Round {r.number}</span>}
          {r.open && (
            <span className="text-sm font-semibold text-slate-300 tabular">{r.rolled.length}/{r.eligible.length} rolled</span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Room code</div>
            <div className="font-mono text-2xl font-extrabold tracking-[0.2em] text-brand-200">{s.code}</div>
          </div>
          <MuteButton className="!text-slate-300 hover:!bg-white/10" />
        </div>
      </header>

      <main className="grid flex-1 gap-6 p-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className="flex items-center justify-center">
          <div className="w-full rounded-3xl bg-white p-4 shadow-2xl shadow-black/40" style={{ maxWidth: 'calc((100vh - 140px) * 100 / 109)' }}>
            <Board state={s} onRollDone={onRollDone} soundFilter={(x) => x.event === 'ladder' || x.event === 'snake' || !!x.place} delayMs={900} />
          </div>
        </section>

        <aside className="flex min-h-0 flex-col gap-5">
          {lobby ? (
            <div className="rounded-3xl bg-white/[0.04] p-6 ring-1 ring-white/10">
              <h2 className="text-2xl font-extrabold">Scan to join</h2>
              <p className="mt-1 text-sm text-slate-400">or open <span className="font-mono text-slate-200">{window.location.host}</span> and enter the code</p>
              {qr && <img src={qr} alt="Join QR code" className="mx-auto mt-5 w-60 rounded-2xl bg-white p-3" />}
              <div className="mt-5 text-center font-mono text-5xl font-black tracking-[0.25em] text-brand-200">{s.code}</div>
              <div className="mt-6 text-sm font-semibold text-slate-300">{s.players.length} joined</div>
              <div className="mt-3 flex max-h-56 flex-wrap gap-2 overflow-hidden">
                <AnimatePresence>
                  {s.players.slice(-40).map((p) => (
                    <motion.span key={p.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm">
                      <Avatar name={p.name} color={p.color} size={22} />{p.name}
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-5 rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10">
                {cd.open ? (
                  <CountdownRing fraction={cd.fraction} remainingMs={cd.remainingMs} paused={cd.paused} size={84} stroke={7} dark />
                ) : (
                  <div className="grid h-[84px] w-[84px] place-items-center rounded-full bg-white/5 text-center text-[11px] font-semibold uppercase leading-tight text-slate-400">
                    {s.status === 'finished' ? 'Game\nover' : 'Next roll soon'}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Latest roll</div>
                  {latest ? (
                    <div className="mt-1 flex items-center gap-4">
                      <Dice value={latest.value} rollKey={latest.id} size={64} color={latestPlayer?.color || '#4F46E5'} />
                      <div className="min-w-0">
                        <div className="truncate text-lg font-bold">{latest.playerName}</div>
                        <div className="truncate text-sm text-slate-400">{eventLine(latest)}</div>
                      </div>
                    </div>
                  ) : <div className="mt-2 text-sm text-slate-400">Waiting for the first roll…</div>}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10">
                <Leaderboard state={s} limit={10} dark title="Top 10" />
              </div>

              <div className="rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10">
                <div className="text-[13px] font-semibold uppercase tracking-wide text-slate-400">Highlights</div>
                <ul className="mt-3 space-y-2">
                  <AnimatePresence initial={false}>
                    {feed.map((f) => (
                      <motion.li key={f.id} layout initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                        className="flex items-center gap-3 text-sm">
                        <span className={`h-2 w-2 rounded-full ${f.place ? 'bg-brand-400' : f.event === 'ladder' ? 'bg-amber-400' : 'bg-rose-400'}`} />
                        <span className="font-semibold">{f.playerName}</span>
                        <span className="truncate text-slate-400">{eventLine(f)}</span>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                  {!feed.length && <li className="text-sm text-slate-500">Ladders, snakes and finishes will show up here.</li>}
                </ul>
              </div>
            </>
          )}
        </aside>
      </main>
      <WinnerBanner state={s} big dark />
      {showPodium && <Podium state={s} big onClose={() => setShowPodium(false)} />}
    </div>
  );
}
