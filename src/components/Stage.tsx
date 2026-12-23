import { useMemo, type ReactNode, type CSSProperties } from 'react';
import { event } from '../config/event';

/** Concert backdrop: dark stage, swaying spotlight beams, crowd silhouette. */
export function StageBg({ crowd = true }: { crowd?: boolean }) {
  return (
    <div className="stage-bg" aria-hidden>
      <div className="truss" />
      <div className="ball"><i /></div>
      <div className="glitter" />
      <div className="glitter g2" />
      {[
        { l: '8%', r: -22, c: 'rgba(170,110,255,.55)', d: 0 },
        { l: '22%', r: -10, c: 'rgba(255,255,255,.45)', d: 1.2 },
        { l: '38%', r: 6, c: 'rgba(80,190,255,.5)', d: 0.6 },
        { l: '62%', r: -6, c: 'rgba(255,255,255,.45)', d: 1.8 },
        { l: '78%', r: 12, c: 'rgba(170,110,255,.55)', d: 0.3 },
        { l: '92%', r: 22, c: 'rgba(80,190,255,.5)', d: 1.5 },
      ].map((b, i) => (
        <div key={i} className="beam" style={{ left: b.l, ['--r' as string]: `${b.r}deg`, ['--c' as string]: b.c, animationDelay: `-${b.d * 3}s` } as CSSProperties} />
      ))}
      {crowd && <Crowd />}
    </div>
  );
}

function Crowd() {
  // Deterministic silhouette: heads, shoulders and the odd raised arm.
  const shapes = useMemo(() => {
    const out: ReactNode[] = [];
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let x = -10; x < 1610; x += 26 + r() * 14) {
      const h = 40 + r() * 40;
      out.push(<ellipse key={`h${x}`} cx={x} cy={200 - h} rx={11} ry={13} />);
      out.push(<rect key={`b${x}`} x={x - 22} y={200 - h + 10} width={44} height={h} rx={16} />);
      if (r() < 0.28) {
        const lean = (r() - 0.5) * 30;
        out.push(<path key={`a${x}`} d={`M${x + 10} ${200 - h + 18} L${x + 18 + lean} ${200 - h - 50} L${x + 26 + lean} ${200 - h - 48} L${x + 20} ${200 - h + 22}Z`} />);
        if (r() < 0.5) out.push(<path key={`f${x}`} d={`M${x + 14 + lean} ${200 - h - 50} l-3 -14 l5 0 l2 10 l3 -12 l5 0 l-2 16z`} />);
      }
    }
    return out;
  }, []);
  return (
    <svg className="crowd" viewBox="0 0 1600 200" preserveAspectRatio="xMidYMax slice">
      <g fill="#05030d">{shapes}</g>
    </svg>
  );
}

/** Red theatre marquee frame with chasing bulbs. */
export function Marquee({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`marquee ${className}`} style={style}>
      <div className="marquee-inner">{children}</div>
    </div>
  );
}

/** The event name, date and venue from src/config/event.ts. Long names are set smaller and wrap. */
export function EventTitle({ size = 1 }: { size?: number }) {
  const { name, date, venue } = event;
  return (
    <div className="lockup" style={{ fontSize: `${size}rem` }}>
      <div className="chrome big" style={{ fontSize: `${3.4 * Math.max(0.55, Math.min(1, 18 / name.length))}em` }}>{name}</div>
      {date && <div className="brush"><span>{date}</span></div>}
      {venue && <div className="gold-script">{venue}</div>}
    </div>
  );
}
