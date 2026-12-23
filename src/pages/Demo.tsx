import { useMemo, useState } from 'react';
import BattleCanvas from '../components/BattleCanvas';
import WinnerReveal from '../components/WinnerReveal';
import { faceSprite, type Media } from '../game/faces';
import { secureRandomInt, secureSeed } from '../game/prng';

/** Offline rehearsal: no database, fake names. Visit /demo?n=100 */
export default function Demo() {
  const n = Math.max(2, Math.min(300, Number(new URLSearchParams(location.search).get('n')) || 100));
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);
  const [alive, setAlive] = useState(n);
  const setup = useMemo(() => {
    const entrants = Array.from({ length: n }, (_, i) => ({ id: String(i), name: `Rocker ${i + 1}` }));
    return { entrants, winner: entrants[secureRandomInt(n)], seed: secureSeed() };
  }, [n, round]);

  // Cartoon stand-ins so the talking mouths can be rehearsed offline.
  const cartoon = (i: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = `hsl(${i * 47}, 60%, 70%)`; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#222'; g.fillRect(36, 44, 14, 14); g.fillRect(78, 44, 14, 14); g.fillRect(44, 88, 40, 4);
    return c;
  };
  const media = useMemo(() => new Map<string, Media>(setup.entrants.map((e, i) => {
    const c = cartoon(i);
    return [e.id, { closed: faceSprite(c, false), open: faceSprite(c, true) }];
  })), [setup]);
  const photo = useMemo(() => cartoon(Number(setup.winner.id)).toDataURL(), [setup]);

  return (
    <div className="raffle">
      <BattleCanvas key={round} entrants={setup.entrants} winnerId={setup.winner.id} seed={setup.seed} media={media}
        onKill={() => {}} onAlive={setAlive} onFinalThree={() => {}} onFinish={() => setDone(true)} />
      <div className="hud"><div className="kicker">Rehearsal mode</div><div style={{ textAlign: "right" }}><div className="scoreboard">{alive}</div><div className="kicker">still on stage</div></div></div>
      {done && <WinnerReveal name={setup.winner.name} photo={photo} prize="the rehearsal" nextLabel="Run it again" onNext={() => { setDone(false); setRound((r) => r + 1); }} />}
    </div>
  );
}
