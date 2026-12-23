import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { supabase, musicUrl, BGM_PATH, STING_PATH } from '../lib/supabase';
import { createWallSound, type WallSound } from '../game/wallsound';
import ArrivalBanner, { type Arrival } from '../components/Arrival';
import { useAttendees } from '../hooks/useAttendees';
import { StageBg, Marquee, EventTitle } from '../components/Stage';
import NamePlate from '../components/NamePlate';
import { colors } from '../config/event';
import { useFit } from '../hooks/useFit';

const PER_PAGE = 25;
const PAGE_MS = 10000;

export default function Wall() {
  const [queue, setQueue] = useState<Arrival[]>([]);
  const [now, setNow] = useState<Arrival | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [page, setPage] = useState(0);
  const [fading, setFading] = useState(false);
  const announced = useRef(new Set<string>());
  const sound = useRef<WallSound | null>(null);
  const [armed, setArmed] = useState(false); // false until the page has had a click or key press (browsers block sound before that)
  const [muted, setMuted] = useState(false);
  const fit = useFit(1920, 1080); // the wall is drawn on a 1920x1080 stage and scaled to any screen
  async function announce(a: { id: string; full_name: string }) {
    if (announced.current.has(a.id)) return;
    announced.current.add(a.id);
    // The photo was saved just before the guest was marked as announced.
    const thumb: string | null = (await supabase.rpc('wall_face', { p_attendee: a.id })).data ?? null;
    setQueue((q) => [...q, { id: a.id, name: a.full_name, thumb }]);
  }
  const { attendees: everyone } = useAttendees({
    onAnnounce: announce, // only when the guest presses Save or Skip, however long they take
  });
  const attendees = everyone.filter((a) => a.announced_at); // only guests who finished their selfie
  const crowded = useRef(false);
  crowded.current = queue.length > 2;

  useLayoutEffect(() => { if (!now && queue.length) { setNow(queue[0]); setQueue((q) => q.slice(1)); } }, [now, queue]);
  useEffect(() => {
    if (!now) return;
    let t2: ReturnType<typeof setTimeout>;
    const t = setTimeout(() => {
      setLeaving(true); // let the exit animation play before removing it
      t2 = setTimeout(() => { setNow(null); setLeaving(false); }, 750);
    }, crowded.current ? 3500 : 6500);
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, [now]);
  // Background music and the arrival sound. Files are the ones uploaded in the admin Music tab.
  useEffect(() => {
    const v = Date.now(); // fresh copy of the files on every page load
    const s = createWallSound(`${musicUrl(BGM_PATH)}?v=${v}`, `${musicUrl(STING_PATH)}?v=${v}`);
    sound.current = s;
    s.start().then((ok) => { if (ok) setArmed(true); }); // works without a click only where the browser allows autoplay
    return () => { s.dispose(); sound.current = null; };
  }, []);
  // The first click or key press clears the "click to start" screen and unlocks sound.
  useEffect(() => {
    if (armed) return;
    const go = () => { setArmed(true); void sound.current?.unlock(); };
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
    return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); };
  }, [armed]);
  useEffect(() => { if (now) sound.current?.arrival(); }, [now]); // announce: dip the music, play the arrival sound
  useEffect(() => { // all announcements done: bring the music back (a short pause avoids bouncing between back-to-back arrivals)
    if (now || queue.length) return;
    const t = setTimeout(() => sound.current?.restore(), 800);
    return () => clearTimeout(t);
  }, [now, queue.length]);
  // Press T to rehearse the announcement, M to mute.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 't') setQueue((q) => [...q, { id: 'test' + Date.now(), name: 'Test Guest', thumb: null }]);
      if (key === 'm') setMuted(sound.current?.toggleMute() ?? false);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  // 25 names per page, oldest check-in first, new page every 10 seconds.
  const pages = Math.max(1, Math.ceil(attendees.length / PER_PAGE));
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  useEffect(() => {
    const t = setInterval(() => {
      if (pagesRef.current < 2) return;
      setFading(true);
      setTimeout(() => { setPage((p) => (p + 1) % pagesRef.current); setFading(false); }, 400);
    }, PAGE_MS);
    return () => clearInterval(t);
  }, []);
  const cur = Math.min(page, pages - 1);
  const shown = attendees.slice(cur * PER_PAGE, (cur + 1) * PER_PAGE);
  const url = `${window.location.origin}/checkin`;
  // Make each page of plates as big as it can be while still fitting (long names shrink the whole page a little).
  const namesEl = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = namesEl.current;
    if (!el) return;
    let fs = 46;
    el.style.setProperty('--wfs', fs + 'px');
    while (el.scrollHeight > el.clientHeight + 1 && fs > 24) { fs -= 2; el.style.setProperty('--wfs', fs + 'px'); }
  }, [shown.map((a) => a.id).join()]);

  return (
    <>
      <StageBg />
      {!armed && (
        <div className="sound-gate">
          <div className="chrome" style={{ fontSize: 'clamp(34px, 5vw, 72px)' }}>Click anywhere to start the show</div>
          <div className="muted">Your browser needs one click before it will play sound.</div>
        </div>
      )}
      {muted && <div className="sound-chip">Muted · press M to unmute</div>}
      {now && <ArrivalBanner key={now.id} a={now} leaving={leaving} />}
      <div className="wall-viewport">
      <div className="wall" style={{ transform: `scale(${fit})` }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <EventTitle size={0.6} />
          <div className="kicker" style={{ fontSize: 22 }}>Tonight's guest list</div>
        </div>
        <div ref={namesEl} className={`wall-names${fading ? ' fading' : ''}`}>
          {shown.map((a, j) => <NamePlate key={a.id} name={a.full_name} delay={j * 40} />)}
        </div>
        {pages > 1 && (
          <div className="wall-pager">
            {pages <= 14 && Array.from({ length: pages }, (_, p) => <i key={p} className={p === cur ? 'on' : ''} />)}
            <span className="kicker" style={{ marginLeft: 6, fontSize: 20 }}>Guests {cur * PER_PAGE + 1}–{cur * PER_PAGE + shown.length} of {attendees.length}</span>
          </div>
        )}
      </div>
      <aside style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
        <Marquee>
          <div className="counter">{attendees.length}</div>
          <div className="kicker">checked in</div>
        </Marquee>
        <div className="qr-box"><QRCodeSVG value={url} size={340} fgColor={colors.ink} bgColor={colors.paper} /></div>
        <div className="script" style={{ fontSize: 56 }}>Scan to check in</div>
        <div className="kicker" style={{ fontSize: 30, color: 'var(--paper)', marginTop: -6 }}>and join the raffle!</div>
      </aside>
      </div>
      </div>
    </>
  );
}
