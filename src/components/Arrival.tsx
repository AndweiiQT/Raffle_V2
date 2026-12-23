import { useEffect, useMemo, useState } from 'react';
import { faceSprite } from '../game/faces';

export type Arrival = { id: string; name: string; thumb: string | null };
const LINES = [
  ['Here comes…', 'is in the building!'],
  ['Make some noise for', 'has joined the band!'],
  ['Rock star alert!', 'just hit the stage!'],
  ['Look who just landed', 'is ready to rock!'],
];

/** Full-screen "here comes…" moment with a rocking stickman wearing the guest's face. */
export default function ArrivalBanner({ a, leaving }: { a: Arrival; leaving?: boolean }) {
  const [face, setFace] = useState<{ closed: string; open: string } | null>(null);
  const [top, bottom] = useMemo(() => LINES[Math.floor(Math.random() * LINES.length)], []);

  useEffect(() => {
    if (!a.thumb) return;
    const img = new Image();
    img.onload = () => setFace({ closed: faceSprite(img, false).toDataURL(), open: faceSprite(img, true).toDataURL() });
    img.src = a.thumb;
  }, [a.thumb]);

  const spark: [string, string][] = [['4%', '18%'], ['90%', '12%'], ['-2%', '62%'], ['94%', '58%'], ['16%', '92%'], ['78%', '90%'], ['46%', '-4%'], ['50%', '98%']];
  return (
    <div className={`arrival${leaving ? ' out' : ''}`}>
      <div className="arrival-beams" />
      <div className="kicker arrival-top">{top}</div>
      {face && (
        <div className="star-stage">
          <div className="burst" />
          <div className="ring" />
          <div className="disc" />
          {spark.map(([x, y], i) => <span key={i} className="spk" style={{ ['--x' as string]: x, ['--y' as string]: y, ['--d' as string]: `${i * 0.17}s` }}>✦</span>)}
          <div className="face-wrap">
            <div className="face-beat">
              <img className="sm-closed" src={face.closed} alt="" />
              <img className="sm-open" src={face.open} alt="" />
            </div>
          </div>
        </div>
      )}
      <div className="script arrival-name">{a.name}</div>
      <div className="kicker arrival-bottom">{bottom}</div>
    </div>
  );
}
