import type { CSSProperties } from 'react';

const TILTS = [-2.2, 1.6, -1, 2, 0.6, -1.7, 1.1];
const FONTS = 6, SCHEMES = 8;

/** Stable hash: the same name always gets the same look, wherever it appears and however big the crowd gets. */
function hash(s: string) {
  let h = 5381;
  for (const c of s.trim().toLowerCase()) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/**
 * Wall name plate, in the style of a die-cut band sign: bold lettering, a thick outline that
 * hugs the letters and a solid extruded edge. Lettering (6) x colours (8) x sticker border (2)
 * x ornament (4) is picked from the name, so almost every guest has a plate of their own.
 */
export default function NamePlate({ name, delay = 0 }: { name: string; delay?: number }) {
  const h = hash(name);
  const f = h % FONTS, c = Math.floor(h / FONTS) % SCHEMES;
  const orn = Math.floor(h / 96) % 4;
  const pre = orn === 1 ? '★ ' : orn === 2 ? '✦ ' : '', post = orn === 1 ? ' ★' : '';
  const size = name.length > 30 ? ' xlong' : name.length > 22 ? ' long' : '';
  const vars = { ['--t' as string]: `${TILTS[Math.floor(h / 384) % TILTS.length]}deg`, ['--d' as string]: `${delay}ms`, ['--k' as string]: Math.round(delay / 40) } as CSSProperties;
  return (
    <div className={`np f${f} c${c}${size}`} style={vars}>
      <span className="np-in" data-t={pre + name + post}>
        {pre && <><i className="o">{pre.trim()}</i>{' '}</>}
        <span className="t">{name}</span>
        {post && <>{' '}<i className="o">{post.trim()}</i></>}
        {orn === 3 && <b className="ul" />}
      </span>
    </div>
  );
}
