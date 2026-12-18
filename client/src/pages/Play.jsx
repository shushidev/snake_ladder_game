import { useCallback, useEffect, useRef, useState } from 'react';
import { call, playerRoundStatus, useCountdown, useGame } from '../lib/game.js';
import Board from '../components/Board.jsx';
import Dice from '../components/Dice.jsx';
import Podium from '../components/Podium.jsx';
import WinnerBanner, { announceWinner } from '../components/WinnerBanner.jsx';
import { toast, rollMessage, snakeBiteToast } from '../components/Toasts.jsx';
import { Avatar, ConnectionDot, CountdownRing, GameStatusBadge, Logo, MuteButton } from '../components/ui.jsx';
import { ordinal } from '../lib/board.js';
import { sfx } from '../lib/sound.js';

function describe(roll) {
  if (!roll) return '';
  if (roll.event === 'missed') return 'You missed this round.';
  const by = roll.auto ? ' (auto-rolled)' : '';
  if (roll.event === 'overshoot') return `You rolled ${roll.value}${by}. You need exactly ${roll.need} to finish, so you stay on ${roll.to}.`;
  if (roll.event === 'ladder') return `You rolled ${roll.value}${by} and climbed a ladder from ${roll.landed} to ${roll.to}!`;
  if (roll.event === 'snake') return `You rolled ${roll.value}${by}. A snake on ${roll.landed} took you down to ${roll.to}.`;
  if (roll.place) return `You rolled ${roll.value}${by} and reached 100!`;
  return `You rolled ${roll.value}${by} and moved to square ${roll.to}.`;
}

export default function Play({ me, onLeave }) {
  const game = useGame();
  const s = game.state;
  const cd = useCountdown(game);
  const mePlayer = s?.players.find((p) => p.id === me);
  const [rolling, setRolling] = useState(false);
  const [revealed, setRevealed] = useState(null); // id of my last roll whose animation finished
  const [showPodium, setShowPodium] = useState(false);
  const roundRef = useRef(s?.round.number);

  // Remember my latest roll record (the shared recent-rolls list scrolls fast in big games)
  const [myLast, setMyLast] = useState(null);
  const [myLastValue, setMyLastValue] = useState(null);
  useEffect(() => {
    if (!s) return;
    const mine = s.recentRolls.filter((r) => r.playerId === me);
    const last = mine[mine.length - 1];
    if (last && (!myLast || last.id > myLast.id)) setMyLast(last);
    const lastV = [...mine].reverse().find((r) => r.value != null);
    if (lastV && (!myLastValue || lastV.id > myLastValue.id)) setMyLastValue(lastV);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.recentRolls, me]);
  useEffect(() => { setMyLast(null); setMyLastValue(null); }, [s?.gameId]);
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

  // round opened -> notify
  useEffect(() => {
    if (!s) return;
    if (s.round.open && roundRef.current !== s.round.number) {
      sfx.open();
      if (mePlayer && !mePlayer.place && s.round.eligible.includes(me)) toast(`Round ${s.round.number} is open. Roll your dice!`, 'info', 3000);
    }
    roundRef.current = s.round.number;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.round.number, s?.round.open]);

  // game finished -> show podium after the last move finishes
  useEffect(() => {
    if (s?.status === 'finished') {
      const t = setTimeout(() => setShowPodium(true), 4500);
      return () => clearTimeout(t);
    }
    setShowPodium(false);
  }, [s?.status, s?.gameId]);

  const roll = useCallback(async () => {
    if (rolling) return;
    setRolling(true);
    const res = await call('player:roll');
    setRolling(false);
    if (!res.ok) toast(res.error, 'error');
  }, [rolling]);

  const status = s && mePlayer ? playerRoundStatus(s, mePlayer) : 'idle';
  const canRoll = s?.status === 'playing' && status === 'waiting' && !rolling;

  // keyboard: space / enter to roll
  useEffect(() => {
    const h = (e) => {
      if ((e.code === 'Space' || e.code === 'Enter') && canRoll && e.target === document.body) {
        e.preventDefault();
        roll();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [canRoll, roll]);

  const onRollDone = useCallback((r) => {
    if (r.place) announceWinner(r); // everyone sees the winner banner
    if (r.playerId === me) {
      setRevealed(r.id);
      const [, kind] = rollMessage(r);
      if (r.event === 'ladder' || r.event === 'snake') toast(describe(r), kind);
      return;
    }
    if (r.place) return;
    if (r.event === 'snake') return snakeBiteToast(r);
    // Ladder climbs are only announced in small games, to avoid flooding
    if (r.event === 'ladder' && s.players.length <= 12) toast(...rollMessage(r));
  }, [me, s?.players.length]);

  if (!s) return null;

  if (!mePlayer) {
    return (
      <div className="grid h-full place-items-center p-4">
        <div className="card max-w-md p-8 text-center">
          <h2 className="text-xl font-bold">You're no longer in this game</h2>
          <p className="mt-2 text-sm text-slate-500">The admin may have removed you or started a fresh game. You can join again.</p>
          <button className="btn-primary mt-6" onClick={onLeave}>Join again</button>
        </div>
      </div>
    );
  }

  let message;
  let tone = 'text-slate-600';
  if (s.status === 'lobby') message = "You're in! The game will start soon.";
  else if (mePlayer.place) { message = `You finished ${ordinal(mePlayer.place)}. Congratulations!`; tone = 'text-brand-700'; }
  else if (s.status === 'finished') message = 'The game is over. Thanks for playing!';
  else if (s.status === 'paused') { message = 'The admin has paused the game.'; tone = 'text-orange-600'; }
  else if (status === 'waiting') { message = 'Your turn! Roll before the timer runs out.'; tone = 'text-emerald-700'; }
  else if (status === 'rolled') message = myLast && revealed === myLast.id ? describe(myLast) : 'Rolling…';
  else if (status === 'missed') { message = 'Time ran out. You missed this round.'; tone = 'text-rose-600'; }
  else if (status === 'next') message = 'You joined mid-round. You can roll in the next round.';
  else message = s.round.number === 0 ? 'Waiting for the admin to open the first roll.' : 'Waiting for the admin to open the next roll.';

  const diceValue = myLastValue?.value || mePlayer.lastRolls[mePlayer.lastRolls.length - 1] || 1;
  const diceKey = myLastValue?.id || 0;

  const rollButton = (big) => (
    <button
      className={`btn-primary w-full ${big ? '!py-4 !text-base' : '!py-3.5'} ${canRoll ? 'pulse-ring' : ''}`}
      disabled={!canRoll}
      onClick={roll}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></svg>
      {rolling ? 'Rolling…' : status === 'rolled' ? 'Rolled' : 'Roll dice'}
    </button>
  );

  return (
    <div className="min-h-full pb-28 lg:pb-0">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <Logo small />
          <div className="hidden items-center gap-3 md:flex">
            <GameStatusBadge state={s} />
            {s.round.number > 0 && <span className="text-sm font-semibold text-slate-600">Round {s.round.number}</span>}
          </div>
          <div className="flex items-center gap-1 sm:gap-3">
            <ConnectionDot connected={game.connected} />
            <MuteButton />
            <div className="hidden items-center gap-2 rounded-full bg-slate-100 py-1 pl-1 pr-3 sm:flex">
              <Avatar name={mePlayer.name} color={mePlayer.color} size={26} />
              <span className="max-w-[140px] truncate text-sm font-semibold text-slate-700">{mePlayer.name}</span>
            </div>
            <button className="btn-ghost !px-2.5 !text-xs" onClick={onLeave} title="Leave this device">Leave</button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:p-6">
        <section className="card p-2.5 sm:p-4">
          <div className="mx-auto" style={{ maxWidth: 'min(100%, calc((100vh - 150px) * 100 / 109))' }}>
            <Board state={s} myId={me} onRollDone={onRollDone} soundFilter={(r) => r.playerId === me || !!r.place} />
          </div>
        </section>

        <aside className="space-y-5">
          <div className="card hidden p-5 lg:block">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-full" style={{ background: mePlayer.color }} />
                <h3 className="card-title">Your dice</h3>
              </div>
              {cd.open && !mePlayer.place && <CountdownRing fraction={cd.fraction} remainingMs={cd.remainingMs} paused={cd.paused} size={52} stroke={5} />}
            </div>
            <div className="mt-4 grid place-items-center rounded-2xl bg-[radial-gradient(circle_at_50%_40%,_#EEF2FF,_#F8FAFC_70%)] py-8 ring-1 ring-inset ring-slate-200/70">
              <Dice value={diceValue} rollKey={diceKey} size={104} color={mePlayer.color} sound={wide} rolling={rolling} />
            </div>
            <p className={`mt-4 min-h-[44px] text-center text-sm font-medium ${tone}`}>{message}</p>
            <div className="mt-3">{rollButton(true)}</div>
            <div className="mt-5 grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50 py-3 text-center ring-1 ring-inset ring-slate-200/70">
              <div><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Square</div><div className="text-xl font-bold tabular">{mePlayer.position}</div></div>
              <div><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">To go</div><div className="text-xl font-bold tabular">{100 - mePlayer.position}</div></div>
              <div><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Round</div><div className="text-xl font-bold tabular">{s.round.number}</div></div>
            </div>
            <div className="mt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Your last rolls</div>
              <div className="mt-2 flex gap-1.5">
                {mePlayer.lastRolls.length === 0 && <span className="text-sm text-slate-400">No rolls yet</span>}
                {mePlayer.lastRolls.map((v, i) => (
                  <span key={i} className="grid h-8 w-8 place-items-center rounded-lg bg-white text-sm font-bold text-slate-700 ring-1 ring-slate-200 tabular">{v}</span>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </main>

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.2)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <Dice value={diceValue} rollKey={diceKey} size={46} color={mePlayer.color} sound={!wide} rolling={rolling} />
          <div className="min-w-0 flex-1">
            <p className={`line-clamp-2 text-xs font-medium ${tone}`}>{message}</p>
            <div className="mt-1.5">{rollButton(false)}</div>
          </div>
          {cd.open && !mePlayer.place && <CountdownRing fraction={cd.fraction} remainingMs={cd.remainingMs} paused={cd.paused} size={48} stroke={4} />}
        </div>
      </div>

      <WinnerBanner state={s} myId={me} />
      {showPodium && <Podium state={s} myId={me} onClose={() => setShowPodium(false)} />}
    </div>
  );
}
