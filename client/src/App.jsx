import { useEffect, useState } from 'react';
import { call, useGame } from './lib/game.js';
import Join from './pages/Join.jsx';
import Play from './pages/Play.jsx';
import Admin from './pages/Admin.jsx';
import Screen from './pages/Screen.jsx';
import Toasts from './components/Toasts.jsx';

function Loading({ text = 'Connecting to game…' }) {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex flex-col items-center gap-3 text-slate-500">
        <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-slate-200 border-t-brand-600" />
        <span className="text-sm font-medium">{text}</span>
      </div>
    </div>
  );
}

function PlayerApp() {
  const game = useGame();
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState('');

  // Personal invite links look like /p/<token>
  useEffect(() => {
    const m = window.location.pathname.match(/^\/p\/([a-f0-9]{16,64})\/?$/i);
    if (m) {
      localStorage.setItem('snl_token', m[1]);
      window.history.replaceState(null, '', '/');
    }
  }, []);

  useEffect(() => {
    if (!game.connected || me) return;
    const token = localStorage.getItem('snl_token');
    if (!token) { setChecking(false); return; }
    call('player:resume', { token }).then((res) => {
      if (res.ok) setMe(res.playerId);
      else {
        localStorage.removeItem('snl_token');
        setNotice('Your invite link is no longer valid for this game. Please join with your name.');
      }
      setChecking(false);
    });
  }, [game.connected, me]);

  if (!game.state || (checking && !me)) return <Loading />;
  if (!me) {
    return (
      <Join
        state={game.state}
        notice={notice}
        onJoined={(id, token) => { localStorage.setItem('snl_token', token); setMe(id); }}
      />
    );
  }
  return (
    <Play
      me={me}
      onLeave={() => {
        call('player:leave');
        localStorage.removeItem('snl_token');
        setMe(null);
      }}
    />
  );
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  let page;
  if (path === '/admin') page = <Admin />;
  else if (path === '/screen') page = <Screen />;
  else page = <PlayerApp />;
  return (
    <>
      {page}
      <Toasts position={path === '/screen' ? 'top-right' : 'top-right'} />
    </>
  );
}
