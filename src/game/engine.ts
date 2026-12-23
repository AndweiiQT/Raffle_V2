import { mulberry32 } from './prng';
import { timeline, targetAlive } from './pace';

/**
 * Deterministic battle-royale simulation.
 *
 * FAIRNESS: the winner is decided BEFORE the battle with crypto randomness and saved
 * to the database. The simulation only dramatises it: the pre-chosen ship can never
 * drop below 1 HP; every other ship fights and dies naturally.
 *
 * PACING: eliminations follow the timeline in pace.ts. A brake stops anyone being knocked out ahead of schedule,
 * and a gentle push finishes off the most damaged ship when the field falls behind. Both depend only on the number
 * of entrants and the simulation clock, so the show is deterministic and never changes who wins.
 */

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const DT = 1 / 60;

const MAX_HP = 5;
const SHIP_SPEED = 90;
const BULLET_SPEED = 520;
const BULLET_LIFE = 1.3;
const HIT_R = 13;
const MAX_BULLETS = 400;
const RING_SHRINK_SECONDS = 50; // seconds of shrinking at full rate to reach the minimum ring
const RING_MIN = 110;
const FINAL_N = 3;
// How fast the ring keeps closing: full speed while the crowd is big, slower near the end.
const ringRate = (alive: number) => (alive > 10 ? 1 : alive > FINAL_N ? 0.85 : 0.3);

export const PALETTE = ['#ffc93c', '#ff3ea5', '#d9e1ee', '#a45cff', '#36c8ff', '#ff6a3d', '#f3ead8', '#ff86c8'];

export type Ship = {
  idx: number;
  id: string;
  name: string;
  short: string;
  color: string;
  x: number; y: number; vx: number; vy: number; angle: number;
  hp: number; alive: boolean;
  cooldown: number; target: number; retarget: number;
  orbitDir: number; kills: number;
  hitFlash: number;
};

export type Bullet = { x: number; y: number; vx: number; vy: number; life: number; owner: number; color: string };

export type GameEvent =
  | { type: 'shoot'; ship: number }
  | { type: 'hit'; x: number; y: number; color: string }
  | { type: 'kill'; killer: number | null; victim: number; x: number; y: number; color: string };

export type GameState = {
  ships: Ship[];
  bullets: Bullet[];
  time: number;
  ringR: number;
  ringR0: number;
  cx: number; cy: number;
  aliveCount: number;
  winnerIdx: number;
  finished: boolean;
  ringTick: number;
  ringK: number; // 0..1 shrink progress, advanced by ringRate(aliveCount)
};

export type Entrant = { id: string; name: string };

const shortName = (n: string) => {
  const parts = n.trim().split(/\s+/);
  const first = parts[0].length > 9 ? parts[0].slice(0, 8) + '…' : parts[0];
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0]}.` : first;
};

export function createGame(entrants: Entrant[], winnerId: string, seed: number) {
  const rand = mulberry32(seed);
  const n = entrants.length;
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  const ringR0 = Math.hypot(WORLD_W, WORLD_H) / 2 + 20;

  const ships: Ship[] = entrants.map((e, i) => {
    // spread ships on a jittered spiral so nobody spawns on top of each other
    const a = i * 2.39996 + rand() * 0.3;
    const r = Math.sqrt((i + 0.5) / n) * Math.min(WORLD_W, WORLD_H) * 0.46;
    const x = cx + Math.cos(a) * r * (WORLD_W / WORLD_H) * 0.9;
    const y = cy + Math.sin(a) * r;
    return {
      idx: i, id: e.id, name: e.name, short: shortName(e.name),
      color: PALETTE[i % PALETTE.length],
      x, y, vx: 0, vy: 0, angle: rand() * Math.PI * 2,
      hp: MAX_HP, alive: true,
      cooldown: 0.6 + rand() * 1.8, target: -1, retarget: rand() * 0.5,
      orbitDir: rand() < 0.5 ? -1 : 1, kills: 0, hitFlash: 0,
    };
  });

  const winnerIdx = entrants.findIndex((e) => e.id === winnerId);
  if (winnerIdx < 0) throw new Error('Winner is not among entrants');

  const state: GameState = {
    ships, bullets: [], time: 0, ringR: ringR0, ringR0, cx, cy,
    aliveCount: n, winnerIdx, finished: n <= 1, ringTick: 0, ringK: 0,
  };
  const plan = timeline(n); // eliminations are paced to this (see pace.ts)
  const suddenAt = plan[plan.length - 1][0] + 6; // backstop: if the show somehow overruns, everyone but the winner starts to bleed
  let pushCooldown = 0;

  function damage(s: Ship, killer: number | null, events: GameEvent[]) {
    if (!s.alive) return;
    // A knock-out is refused (the ship hangs on at 1 HP) if it is the destined winner, or if it would put the field ahead of the timeline.
    if (s.hp <= 1 && (s.idx === winnerIdx || state.aliveCount - 1 < targetAlive(plan, state.time))) { s.hitFlash = 0.15; return; }
    s.hp -= 1;
    s.hitFlash = 0.15;
    if (s.hp <= 0) {
      s.alive = false;
      state.aliveCount--;
      if (killer !== null) ships[killer].kills++;
      events.push({ type: 'kill', killer, victim: s.idx, x: s.x, y: s.y, color: s.color });
      if (state.aliveCount <= 1) state.finished = true;
    } else {
      events.push({ type: 'hit', x: s.x, y: s.y, color: s.color });
    }
  }

  function nearestEnemy(s: Ship): number {
    let best = -1, bd = Infinity;
    for (const o of ships) {
      if (!o.alive || o === s) continue;
      const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2 * (0.7 + rand() * 0.6);
      if (d < bd) { bd = d; best = o.idx; }
    }
    return best;
  }

  /** Advance one fixed timestep. Returns events for the renderer (explosions, kill feed). */
  function step(): GameEvent[] {
    const events: GameEvent[] = [];
    if (state.finished) return events;
    state.time += DT;
    const t = state.time;

    // shrinking spotlight: only scenery and crowding now; progress follows the number of ships left
    state.ringK = Math.min(1, state.ringK + (DT / RING_SHRINK_SECONDS) * ringRate(state.aliveCount));
    const k = state.ringK;
    state.ringR = RING_MIN + (ringR0 - RING_MIN) * (1 - k * k * (3 - 2 * k)) ;

    // ring / sudden-death damage once per second
    state.ringTick += DT;
    const tick = state.ringTick >= 1;
    if (tick) state.ringTick -= 1;

    for (const s of ships) {
      if (!s.alive) continue;
      s.hitFlash = Math.max(0, s.hitFlash - DT);

      s.retarget -= DT;
      if (s.retarget <= 0 || s.target < 0 || !ships[s.target].alive) {
        s.target = nearestEnemy(s);
        s.retarget = 0.4 + rand() * 0.6;
      }

      // steering: orbit target at a preferred range + stay inside ring
      let ax = 0, ay = 0;
      if (s.target >= 0) {
        const tg = ships[s.target];
        const dx = tg.x - s.x, dy = tg.y - s.y;
        const d = Math.hypot(dx, dy) || 1;
        const pref = 140;
        const radial = (d - pref) / pref;
        ax += (dx / d) * radial * 1.2 + (-dy / d) * s.orbitDir * 0.8;
        ay += (dy / d) * radial * 1.2 + (dx / d) * s.orbitDir * 0.8;
        s.angle = Math.atan2(dy, dx);

        s.cooldown -= DT;
        if (s.cooldown <= 0 && d < 420 && state.bullets.length < MAX_BULLETS) {
          const spread = (rand() - 0.5) * 0.7;
          const a = s.angle + spread;
          state.bullets.push({
            x: s.x + Math.cos(a) * 14, y: s.y + Math.sin(a) * 14,
            vx: Math.cos(a) * BULLET_SPEED, vy: Math.sin(a) * BULLET_SPEED,
            life: BULLET_LIFE, owner: s.idx, color: s.color,
          });
          events.push({ type: 'shoot', ship: s.idx });
          s.cooldown = 1.4 + rand() * 1.8;
        }
      }
      const dcx = state.cx - s.x, dcy = state.cy - s.y;
      const dc = Math.hypot(dcx, dcy) || 1;
      if (dc > state.ringR * 0.8) {
        const pull = (dc - state.ringR * 0.8) / 40;
        ax += (dcx / dc) * pull;
        ay += (dcy / dc) * pull;
      }
      // separation so ships don't stack
      for (const o of ships) {
        if (!o.alive || o === s) continue;
        const ox = s.x - o.x, oy = s.y - o.y;
        const od2 = ox * ox + oy * oy;
        if (od2 < 900 && od2 > 0.01) { const od = Math.sqrt(od2); ax += (ox / od) * 1.5; ay += (oy / od) * 1.5; }
      }

      s.vx = s.vx * 0.92 + ax * SHIP_SPEED * 0.08 * 4;
      s.vy = s.vy * 0.92 + ay * SHIP_SPEED * 0.08 * 4;
      const sp = Math.hypot(s.vx, s.vy);
      if (sp > SHIP_SPEED) { s.vx *= SHIP_SPEED / sp; s.vy *= SHIP_SPEED / sp; }
      s.x = Math.max(10, Math.min(WORLD_W - 10, s.x + s.vx * DT));
      s.y = Math.max(10, Math.min(WORLD_H - 10, s.y + s.vy * DT));

      if (tick) {
        if (dc > state.ringR) damage(s, null, events);
        else if (t > suddenAt && s.idx !== winnerIdx && rand() < 0.5) damage(s, null, events);
      }
      if (state.finished) break;
    }

    // Behind the timeline: hit the most damaged ship once every 0.1 s until the field is back on schedule.
    // Only ships that have already taken damage qualify, so healthy ships are never struck out of nowhere.
    if (!state.finished && state.aliveCount > targetAlive(plan, t) + (state.aliveCount > 10 ? 1 + Math.floor(state.aliveCount * 0.03) : 0)) {
      pushCooldown -= DT;
      if (pushCooldown <= 0) {
        pushCooldown = 0.1;
        let weakest: Ship | null = null;
        for (const s of ships) if (s.alive && s.idx !== winnerIdx && s.hp < MAX_HP && (!weakest || s.hp < weakest.hp)) weakest = s;
        if (weakest) damage(weakest, null, events);
      }
    }

    // bullets
    if (!state.finished) {
      const next: Bullet[] = [];
      for (const b of state.bullets) {
        b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT;
        if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD_W || b.y > WORLD_H) continue;
        let hit = false;
        for (const s of ships) {
          if (!s.alive || s.idx === b.owner) continue;
          if (Math.abs(s.x - b.x) < HIT_R && Math.abs(s.y - b.y) < HIT_R) {
            damage(s, b.owner, events);
            hit = true;
            break;
          }
        }
        if (!hit) next.push(b);
        if (state.finished) break;
      }
      state.bullets = state.finished ? [] : next;
    }
    return events;
  }

  return { state, step };
}
