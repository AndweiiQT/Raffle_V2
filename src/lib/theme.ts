import { colors } from '../config/event.ts';

const rgb = (hex: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`src/config/event.ts: "${hex}" must be a colour like #ffc93c`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
};

/** Blends two colours: 0 = all a, 1 = all b. */
export function mix(a: string, b: string, t: number) {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const W = '#ffffff', K = '#000000';

/** The CSS variables glam.css uses. vite.config.ts puts them in the page head. */
export function themeCss() {
  const c = colors;
  const vars: Record<string, string> = {
    ...c,
    'night-rgb': rgb(c.night).join(', '),
    'purple-rgb': rgb(c.purple).join(', '),
    'gold-rgb': rgb(c.gold).join(', '),
    'gold-pale': mix(c.gold, W, 0.6),
    'gold-light': mix(c.gold, W, 0.15),
    'gold-dark': mix(c.gold, K, 0.36),
    'gold-deep': mix(c.gold, K, 0.52),
    'pink-light': mix(c.pink, W, 0.45),
    'pink-dark': mix(c.pink, K, 0.35),
    'red-light': mix(c.red, W, 0.1),
    'red-dark': mix(c.red, K, 0.3),
    panel: mix(c.night, c.navy, 0.6),
    'stage-low': mix(c.navy, c.purple, 0.15),
  };
  return `:root{${Object.entries(vars).map(([k, v]) => `--${k}:${v}`).join(';')}}`;
}
