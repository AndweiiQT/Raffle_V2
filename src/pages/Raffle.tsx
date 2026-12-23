import { useEffect, useMemo, useRef, useState } from 'react';
import BattleCanvas from '../components/BattleCanvas';
import WinnerReveal from '../components/WinnerReveal';
import { useAttendees, useDraws } from '../hooks/useAttendees';
import { supabase, songUrl, type Prize } from '../lib/supabase';
import { createAudio, type GameAudio } from '../game/audio';
import { createSfx, type Sfx } from '../game/sfx';
import { loadMedia, type Media } from '../game/faces';
import type { Entrant } from '../game/engine';
import { StageBg, Marquee, EventTitle } from '../components/Stage';
import { Dropdown } from '../components/Dropdown';
import { useUnit } from '../hooks/useFit';

type Run = { entrants: Entrant[]; winner: Entrant; seed: number; prize?: Prize; media: Map<string, Media> };
type DrawResult =
  | { status: 'OK'; winner_id: string; seed: number; entrants: Entrant[]; face_path: string; thumb: string | null }
  | { status: 'EMPTY' | 'PRIZE_UNAVAILABLE' };
type Phase = 'lobby' | 'battle' | 'reveal';

export default function Raffle() {
  useUnit(); // bigger text and buttons on big TVs
  const { attendees, refresh: refreshAttendees } = useAttendees();
  // Only guests with a selfie who are marked raffle_eligible can be drawn.
  const [faceIds, setFaceIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    supabase.from('attendee_media').select('attendee_id').not('face_path', 'is', null)
      .then(({ data }) => setFaceIds(new Set((data ?? []).map((r) => r.attendee_id))));
  }, [attendees]);
  const { draws, refresh: refreshDraws } = useDraws();
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [prizeId, setPrizeId] = useState<string>('');
  const [phase, setPhase] = useState<Phase>('lobby');
  const [run, setRun] = useState<Run | null>(null);
  const [photo, setPhoto] = useState<string | null>(null); // the winner's selfie
  const [feed, setFeed] = useState<{ k: number; text: string }[]>([]);
  const [alive, setAlive] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const audio = useRef<GameAudio | null>(null);
  const feedKey = useRef(0);
  const winnerRef = useRef(''); // whose selfie the screen is waiting for
  const sfx = useRef<Sfx | null>(null);
  const acRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    supabase.from('prizes').select('*').order('sort_order').then(({ data }) => setPrizes(data ?? []));
    audio.current = createAudio(songUrl() + '?v=' + Date.now());
    return () => audio.current?.dispose();
  }, []);

  const wonIds = useMemo(() => new Set(draws.map((d) => d.winner_id)), [draws]);
  const drawnPrizeIds = useMemo(() => new Set(draws.map((d) => d.prize_id)), [draws]);
  const eligible = attendees.filter((a) => a.raffle_eligible && faceIds.has(a.id) && !wonIds.has(a.id));
  const remainingPrizes = prizes.filter((p) => !drawnPrizeIds.has(p.id));

  useEffect(() => {
    if (!remainingPrizes.some((p) => p.id === prizeId)) setPrizeId(remainingPrizes[0]?.id ?? '');
  }, [remainingPrizes, prizeId]);

  async function start() {
    setErr('');
    setBusy(true);
    if (!sfx.current) { // created on the click so the browser allows sound
      acRef.current = new AudioContext();
      sfx.current = createSfx(acRef.current);
    }
    void acRef.current?.resume();
    // The database picks the winner at random and saves it BEFORE any animation: the battle only reveals it.
    const prize = prizes.find((p) => p.id === prizeId);
    const { data, error } = await supabase.rpc('draw_winner', { p_prize: prize?.id ?? null });
    if (error) { setBusy(false); return setErr('Could not record the draw: ' + error.message); }
    const draw = data as DrawResult;
    if (draw.status !== 'OK') {
      setBusy(false);
      refreshDraws();
      return setErr(draw.status === 'EMPTY' ? 'No eligible rock stars left!' : 'That prize was already drawn or deleted. Pick another one.');
    }
    const { entrants, seed } = draw;
    const winner = entrants.find((e) => e.id === draw.winner_id)!;

    // Winner's selfie: the small copy is ready at once, the full-size one replaces it when it arrives.
    winnerRef.current = winner.id;
    setPhoto(draw.thumb);
    supabase.storage.from('selfies').download(draw.face_path).then(({ data: file }) => { if (file && winnerRef.current === winner.id) setPhoto(URL.createObjectURL(file)); });

    // Faces are decoration: never hold the show for more than 8 seconds.
    const media = await Promise.race([
      loadMedia(entrants.map((e) => e.id), acRef.current!).catch(() => new Map<string, Media>()),
      new Promise<Map<string, Media>>((done) => setTimeout(() => done(new Map()), 8000)),
    ]);
    setBusy(false);

    setRun({ entrants, winner, seed, prize, media });
    setFeed([]);
    if (entrants.length === 1) { finish(); return; }
    setPhase('battle');
    audio.current?.start();
  }

  function finish() {
    audio.current?.duck();
    sfx.current?.victory();
    setTimeout(() => audio.current?.stop(4000), 4000);
    setPhase('reveal');
  }

  function next() {
    setPhase('lobby');
    setRun(null);
    if (photo?.startsWith('blob:')) URL.revokeObjectURL(photo);
    setPhoto(null);
    winnerRef.current = '';
    refreshAttendees();
    refreshDraws();
  }

  const onKill = (killer: string | null, victim: string) => {
    const text = killer ? `${killer} knocked out ${victim}` : `${victim} wandered off the stage`;
    setFeed((f) => [{ k: ++feedKey.current, text }, ...f].slice(0, 6));
  };

  return (
    <div className="raffle">
      {run && phase !== 'lobby' && run.entrants.length > 1 && (
        <BattleCanvas
          entrants={run.entrants}
          winnerId={run.winner.id}
          seed={run.seed}
          onKill={onKill}
          onAlive={setAlive}
          onFinalThree={() => audio.current?.swell()}
          onFinish={finish}
          media={run.media}
          onSfx={(kind, alive) => sfx.current?.[kind](alive)}
        />
      )}

      {phase === 'battle' && (
        <>
          <div className="hud">
            <div>
              <div className="kicker">Battle of the bands</div>
              {run?.prize && <div className="script" style={{ fontSize: 40 }}>for {run.prize.name}</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="scoreboard">{alive}</div>
              <div className="kicker">still on stage</div>
            </div>
          </div>
          <div className="killfeed">{feed.map((f) => <div key={f.k}>{f.text}</div>)}</div>
        </>
      )}

      {phase === 'reveal' && run && (
        <WinnerReveal name={run.winner.name} photo={photo} prize={run.prize?.name} onNext={next} />
      )}

      {phase === 'lobby' && (
        <div className="lobby">
          <StageBg />
          <EventTitle size={0.85} />
          <Marquee style={{ width: '100%', maxWidth: 520, textAlign: 'center' }}>
            <div className="kicker">The battle raffle</div>
            <div className="counter" style={{ fontSize: 80, marginTop: 6 }}>{eligible.length}</div>
            <div className="kicker" style={{ color: '#d9e1ee' }}>in the running</div>
            {prizes.length > 0 ? (
              remainingPrizes.length > 0 ? (
                <>
                  <label>Prize up for grabs</label>
                  <Dropdown value={prizeId} onChange={setPrizeId} options={remainingPrizes.map((p) => ({ value: p.id, label: p.name }))} />
                </>
              ) : <p className="muted">All prizes have been drawn. You can still run a bonus round.</p>
            ) : <p className="muted">No prizes set up. Add them in /admin, or run a bonus round.</p>}
            <button className="btn block" style={{ fontSize: 26 }} disabled={busy || eligible.length === 0} onClick={start}>
              {busy ? 'Plugging in…' : remainingPrizes.length ? 'Start the show' : 'Bonus round'}
            </button>
            {err && <div className="error">{err}</div>}
          </Marquee>
        </div>
      )}
    </div>
  );
}
