import { WORLD_W, WORLD_H, type GameState, type GameEvent } from './engine';
import { colors } from '../config/event';
import { mix } from '../lib/theme';

// Worked out once, not on every frame.
const BG = [mix(colors.navy, colors.purple, 0.2), mix(colors.night, colors.navy, 0.6), mix(colors.night, '#000000', 0.4)];
const RING = mix(colors.red, '#000000', 0.15), STAR = mix(colors.gold, '#ffffff', 0.25), BULB = mix(colors.gold, '#ffffff', 0.6), BULB_OFF = mix(colors.gold, '#000000', 0.3);
import { JAW_DROP, type Media } from './faces';

type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };

/** Visual-only layer. Uses Math.random freely — it never affects the outcome. */
export function createRenderer(canvas: HTMLCanvasElement, media?: Map<string, Media>) {
  const mouthUntil = new Map<number, number>(); // ship idx -> game time
  const ctx = canvas.getContext('2d')!;
  const particles: Particle[] = [];
  const stars = Array.from({ length: 140 }, () => ({
    x: Math.random() * WORLD_W, y: Math.random() * WORLD_H, r: Math.random() * 1.6 + 0.3, p: Math.random() * 6,
  }));
  let cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 1 };
  let shake = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { clientWidth: w, clientHeight: h } = canvas;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function burst(x: number, y: number, color: string, count: number, power: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * power;
      const max = 0.5 + Math.random() * 0.9;
      particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max,
        color: Math.random() < 0.35 ? '#fff6c8' : color, size: 1 + Math.random() * 2.5,
      });
    }
  }

  function onEvents(events: GameEvent[], time: number) {
    for (const e of events) {
      if (e.type === 'shoot') mouthUntil.set(e.ship, time + 0.3);
      else if (e.type === 'hit') burst(e.x, e.y, e.color, 6, 120);
      else { burst(e.x, e.y, e.color, 40, 260); shake = Math.min(12, shake + 4); }
    }
  }

  function drawShip(x: number, y: number, angle: number, color: string, flash: boolean, scale: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = flash ? '#ffffff' : color;
    ctx.beginPath(); // sleek glam-rocket
    ctx.moveTo(14, 0); ctx.lineTo(-9, -9); ctx.lineTo(-4, 0); ctx.lineTo(-9, 9); ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(10,6,30,0.75)'; // lightning-bolt decal
    ctx.beginPath();
    ctx.moveTo(6, -1.5); ctx.lineTo(-1, -3); ctx.lineTo(1, 0); ctx.lineTo(-5, 1.5); ctx.lineTo(2, 3); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** The saucer a selfie rides in. */
  function drawSaucer(x: number, y: number, r: number, color: string, flash: boolean) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff6a3d'; // thruster flame
    ctx.beginPath();
    ctx.moveTo(x - r * 0.5, y + r * 0.3); ctx.lineTo(x, y + r * (0.9 + Math.random() * 0.4)); ctx.lineTo(x + r * 0.5, y + r * 0.3);
    ctx.fill();
    ctx.fillStyle = flash ? '#ffffff' : color;
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff6c8'; // running lights
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.arc(x + i * r * 0.55, y + r * (0.28 - Math.abs(i) * 0.07), r * 0.09, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function render(state: GameState, dt: number) {
    const W = canvas.width, H = canvas.height;
    const fit = Math.min(W / WORLD_W, H / WORLD_H);

    // camera: zoom on the final few ships
    const alive = state.ships.filter((s) => s.alive);
    let target = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 1 };
    if (alive.length <= 3 && alive.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const s of alive) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y); }
      const bw = maxX - minX + 360, bh = maxY - minY + 260;
      target = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom: Math.min(2.4, Math.min(WORLD_W / bw, WORLD_H / bh)) };
    }
    const lerp = 1 - Math.pow(0.02, dt);
    cam = { x: cam.x + (target.x - cam.x) * lerp, y: cam.y + (target.y - cam.y) * lerp, zoom: cam.zoom + (target.zoom - cam.zoom) * lerp };
    shake *= Math.pow(0.05, dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    bg.addColorStop(0, BG[0]); bg.addColorStop(0.6, BG[1]); bg.addColorStop(1, BG[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const z = fit * cam.zoom;
    const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
    ctx.setTransform(z, 0, 0, z, W / 2 - cam.x * z + sx, H / 2 - cam.y * z + sy);

    // glitter starfield
    const t = state.time;
    for (const s of stars) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + s.p));
      ctx.fillStyle = s.r > 1.3 ? STAR : '#ffffff';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    // stage floor grid
    ctx.strokeStyle = 'rgba(120,90,255,0.07)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= WORLD_W; gx += 80) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, WORLD_H); ctx.stroke(); }
    for (let gy = 0; gy <= WORLD_H; gy += 80) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(WORLD_W, gy); ctx.stroke(); }

    // spotlight ring: darken outside, gold neon edge
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.rect(-2000, -2000, WORLD_W + 4000, WORLD_H + 4000);
    ctx.arc(state.cx, state.cy, state.ringR, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    // marquee ring: red band with chasing bulbs
    ctx.strokeStyle = RING;
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(state.cx, state.cy, state.ringR, 0, Math.PI * 2); ctx.stroke();
    const bulbs = Math.max(24, Math.floor((Math.PI * 2 * state.ringR) / 26));
    const phase = Math.floor(t * 3) % 2;
    for (let i = 0; i < bulbs; i++) {
      const a = (i / bulbs) * Math.PI * 2;
      const lit = (i + phase) % 2 === 0;
      ctx.fillStyle = lit ? BULB : BULB_OFF;
      ctx.shadowColor = colors.gold;
      ctx.shadowBlur = lit ? 14 : 0;
      ctx.beginPath();
      ctx.arc(state.cx + Math.cos(a) * state.ringR, state.cy + Math.sin(a) * state.ringR, lit ? 3.6 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // bullets
    ctx.lineCap = 'round';
    for (const b of state.bullets) {
      ctx.strokeStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03); ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
      ctx.globalAlpha = p.life / p.max;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // ships + labels
    const crowded = alive.length > 40;
    const shipScale = alive.length > 60 ? 0.85 : alive.length > 10 ? 1 : 1.3;
    ctx.textAlign = 'center';
    ctx.font = `${crowded ? 600 : 700} ${crowded ? 10 : alive.length > 10 ? 13 : 16}px Archivo, sans-serif`;
    for (const s of alive) {
      const m = media?.get(s.id);
      const face = (mouthUntil.get(s.idx) ?? 0) > state.time ? m?.open : m?.closed;
      const r = face ? (alive.length > 60 ? 14 : alive.length > 10 ? 21 : 32) : 0;
      if (face) {
        drawSaucer(s.x, s.y + r * 0.7, r, s.color, s.hitFlash > 0);
        // pilot sits in front of the hull so the dropping jaw stays visible
        ctx.drawImage(face, s.x - r, s.y - r * 1.2, r * 2, r * 2 * (1 + JAW_DROP));
      } else drawShip(s.x, s.y, s.angle, s.color, s.hitFlash > 0, shipScale);
      ctx.fillStyle = '#fff';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 4;
      ctx.fillText(crowded ? s.short : s.name, s.x, s.y - (face ? r * 1.2 + 5 : 16 * shipScale));
      ctx.shadowBlur = 0;
      // hp pips
      for (let h = 0; h < 5; h++) {
        ctx.fillStyle = h < s.hp ? s.color : 'rgba(255,255,255,0.15)';
        ctx.fillRect(s.x - 11 + h * 4.6, s.y + (face ? r * 1.35 + 3 : 13 * shipScale), 3.4, 2.5);
      }
    }
  }

  function celebrate(x: number, y: number) {
    for (let i = 0; i < 6; i++) burst(x + (Math.random() - 0.5) * 200, y + (Math.random() - 0.5) * 120, [colors.gold, colors.pink, '#d9e1ee'][i % 3], 50, 320);
  }

  return { resize, render, onEvents, celebrate };
}
