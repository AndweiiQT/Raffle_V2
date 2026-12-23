import { useEffect, useRef } from 'react';
import { createGame, DT, type Entrant } from '../game/engine';
import { createRenderer } from '../game/renderer';
import type { Media } from '../game/faces';

type Props = {
  entrants: Entrant[];
  winnerId: string;
  seed: number;
  onKill: (killer: string | null, victim: string) => void;
  onAlive: (n: number) => void;
  onFinalThree: () => void;
  onFinish: () => void;
  media?: Map<string, Media>;
  onSfx?: (kind: 'shoot' | 'hit' | 'kill', alive: number) => void;
};

/** Runs the simulation at a fixed timestep and renders every animation frame.
 *  Normal speed: the engine itself follows the raffle timeline in pace.ts. */
export default function BattleCanvas({ entrants, winnerId, seed, onKill, onAlive, onFinalThree, onFinish, media, onSfx }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cb = useRef({ onKill, onAlive, onFinalThree, onFinish, onSfx });
  cb.current = { onKill, onAlive, onFinalThree, onFinish, onSfx };

  useEffect(() => {
    const canvas = ref.current!;
    const game = createGame(entrants, winnerId, seed);
    const r = createRenderer(canvas, media);
    r.resize();
    window.addEventListener('resize', r.resize);

    let raf = 0, last = performance.now(), acc = 0, finalThree = false, done = false, endTimer = 0;
    cb.current.onAlive(game.state.aliveCount);

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= DT) {
        acc -= DT;
        const events = game.step();
        if (events.length) {
          r.onEvents(events, game.state.time);
          for (const e of events) {
            cb.current.onSfx?.(e.type, game.state.aliveCount);
            if (e.type === 'kill') {
              cb.current.onKill(e.killer === null ? null : game.state.ships[e.killer].name, game.state.ships[e.victim].name);
              cb.current.onAlive(game.state.aliveCount);
            }
          }
        }
      }
      if (!finalThree && game.state.aliveCount <= 3) { finalThree = true; cb.current.onFinalThree(); }
      if (game.state.finished && !done) {
        done = true;
        const w = game.state.ships[game.state.winnerIdx];
        r.celebrate(w.x, w.y);
        endTimer = window.setTimeout(() => cb.current.onFinish(), 1800); // let the explosion breathe
      }
      r.render(game.state, dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); clearTimeout(endTimer); window.removeEventListener('resize', r.resize); };
  }, [entrants, winnerId, seed, media]);

  return <canvas ref={ref} />;
}
