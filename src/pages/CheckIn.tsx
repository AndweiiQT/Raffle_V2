import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { cleanName } from '../lib/names';
import { event } from '../config/event';
import SelfieStep from '../components/SelfieStep';
import { StageBg, Marquee, EventTitle } from '../components/Stage';

// Saved on the phone. These names are new for the fresh database, so a phone that tested the old version starts clean.
const KEY = 'glam26-checkin';
const PENDING = 'glam26-pending';
const MEDIA = 'glam26-media';
const DEVICE = 'glam-device';

function deviceId() {
  let id = localStorage.getItem(DEVICE);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(DEVICE, id); }
  return id;
}

const MESSAGES: Record<string, string> = {
  BAD_DEVICE: 'This phone could not be recognised. Please see the organisers at the entrance.',
  BAD_NAME: 'Enter your full name (2 to 80 characters).',
  ALREADY: 'This name is already checked in. If that wasn\'t you, add your middle name or initial, or see the organisers at the entrance.',
};

export default function CheckIn() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  // Two taps to confirm: the first tap on the button only arms it, so a slip of the thumb can't check someone in.
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<string | null>(() => localStorage.getItem(KEY));

  const [folder, setFolder] = useState<string | null>(() => localStorage.getItem(MEDIA));
  // A guest who has checked in but not saved a selfie is sent back to the selfie step, even after a reload.
  const [selfie, setSelfie] = useState(() => !!localStorage.getItem(PENDING) && !!localStorage.getItem(MEDIA));

  // The database decides what this phone has registered, so the page catches up if an admin renamed or removed the guest.
  const submitted = useRef(false);
  useEffect(() => {
    const id = localStorage.getItem(DEVICE);
    if (!id) return;
    supabase.rpc('my_registration', { p_device: id }).then(({ data, error }) => {
      if (error || submitted.current) return; // offline: keep what the phone remembers
      const reg = data as { name: string; folder: string; has_selfie: boolean } | null;
      if (!reg) {
        [KEY, PENDING, MEDIA].forEach((k) => localStorage.removeItem(k));
        setDone(null); setFolder(null); setSelfie(false);
        return;
      }
      localStorage.setItem(MEDIA, reg.folder);
      setFolder(reg.folder);
      if (reg.has_selfie) {
        localStorage.setItem(KEY, reg.name);
        localStorage.removeItem(PENDING);
        setDone(reg.name);
      } else {
        localStorage.setItem(PENDING, reg.name);
        setSelfie(true);
      }
    });
  }, []);

  useEffect(() => { if (!confirm) return; const t = setTimeout(() => setConfirm(false), 8000); return () => clearTimeout(t); }, [confirm]);
  useEffect(() => { setConfirm(false); }, [name]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const full = cleanName(name);
    if (full.length < 2) return setErr(MESSAGES.BAD_NAME);
    if (!confirm) { setErr(''); setConfirm(true); return; } // first tap arms, second tap checks in
    submitted.current = true;
    setBusy(true);
    setErr('');
    const { data, error } = await supabase.rpc('check_in', { p_name: full, p_device: deviceId() });
    setBusy(false);
    setConfirm(false);
    if (error?.code === '23505') return setErr(MESSAGES.ALREADY);
    if (error) return setErr('That didn\'t go through. Try once more. (' + error.message + ')');
    const { status, folder: f, name: other } = data as { status: string; folder?: string; name?: string };
    if (status === 'DEVICE_USED') return setErr(`This phone already checked in ${other}. Sharing a phone? The organisers at the entrance can add you.`);
    if (status !== 'OK' || !f) return setErr(MESSAGES[status] ?? 'Something went wrong.');
    localStorage.setItem(MEDIA, f);
    localStorage.setItem(PENDING, full);
    setFolder(f);
    setSelfie(true);
  }

  if (selfie && folder) {
    const pending = localStorage.getItem(PENDING);
    return (
      <SelfieStep
        folder={folder}
        onCancel={pending ? undefined : () => setSelfie(false)} // required the first time, optional when retaking
        onDone={() => {
          if (pending) { localStorage.setItem(KEY, pending); localStorage.removeItem(PENDING); setDone(pending); }
          setSelfie(false);
        }}
      />
    );
  }

  if (done)
    return (
      <div className="page" style={{ justifyContent: 'center', textAlign: 'center' }}>
        <StageBg />
        <div className="kicker">You're on the guest list</div>
        <div className="ticket">
          <div className="main" style={{ textAlign: 'left' }}>
            <div className="meta">ADMIT ONE · BACKSTAGE</div>
            <div className="name">{done}</div>
            <div className="meta">{[event.name, event.date, event.venue].filter(Boolean).join(' · ')}</div>
            <div className="meta" style={{ marginTop: 8 }}>Raffle entry confirmed</div>
          </div>
          <div className="stub">NO. {String(Math.abs(hash(done)) % 1000).padStart(3, '0')}</div>
        </div>
        <p className="muted" style={{ maxWidth: 340 }}>Keep an eye on the big screen. Your name goes into tonight's battle raffle.</p>
        {folder && <button className="btn" onClick={() => setSelfie(true)}>Add or retake selfie</button>}
      </div>
    );

  return (
    <div className="page checkin">
      <StageBg />
      <EventTitle size={0.95} />
      <Marquee className="checkin-marquee">
        <form onSubmit={submit}>
          <div className="kicker" style={{ textAlign: 'center' }}>Guest list check-in</div>

          <label htmlFor="name">Full name</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80}
            autoComplete="name" autoCapitalize="words" autoCorrect="off" spellCheck={false} placeholder="First and last name" />
          <p className="muted" style={{ fontSize: 13, margin: '6px 0 0' }}>This is how you'll appear on the big screen. Next up: your selfie.</p>
          <button className={`btn block${confirm ? ' confirm' : ''}`} disabled={busy}>{busy ? 'Checking you in…' : confirm ? 'Tap again to confirm' : 'Get on the list'}</button>
          {err && <div className="error">{err}</div>}
        </form>
      </Marquee>
    </div>
  );
}

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
}
