import { Marquee } from './Stage';

type Props = { name: string; photo?: string | null; prize?: string; onNext?: () => void; nextLabel?: string };

export default function WinnerReveal({ name, photo, prize, onNext, nextLabel = 'Next prize' }: Props) {
  return (
    <div className="reveal">
      <div className="kicker" style={{ fontSize: 22 }}>Last one standing</div>
      {photo && <img className="winner-photo" src={photo} alt={`Selfie of ${name}`} />}
      <Marquee style={{ maxWidth: '92vw' }}>
        <div className="chrome winner" style={{ padding: '0 10px' }}>{name}</div>
      </Marquee>
      {prize && <div className="script" style={{ fontSize: 'clamp(34px, 4.5vw, 64px)' }}>takes home {prize}</div>}
      {onNext && <button className="btn" style={{ marginTop: 18 }} onClick={onNext}>{nextLabel}</button>}
    </div>
  );
}
