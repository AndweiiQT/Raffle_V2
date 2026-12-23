import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { colors } from '../config/event';
import { MOUTH } from '../game/faces';
import { StageBg, Marquee } from './Stage';

export default function SelfieStep({ folder, onDone, onCancel, cancelLabel = 'Cancel', title = "You're checked in. Now your battle face" }: { folder: string; onDone: () => void; onCancel?: () => void; cancelLabel?: string; title?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string; thumb: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (photo) return;
    let stream: MediaStream | undefined, gone = false;
    const fail = () => setErr('Camera not available. Allow camera access for this site (Safari or Chrome), then reload this page.');
    if (!navigator.mediaDevices) { fail(); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }).then((s) => {
      stream = s;
      if (gone) return s.getTracks().forEach((t) => t.stop());
      if (video.current) video.current.srcObject = s;
    }).catch(fail);
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [photo]);

  function snap() {
    const v = video.current!, side = Math.min(v.videoWidth, v.videoHeight);
    if (!side) return;
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    const g = c.getContext('2d')!;
    g.translate(320, 0); g.scale(-1, 1); // mirrored, like the preview
    g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, 320, 320);
    const t = document.createElement('canvas');
    t.width = t.height = 128;
    t.getContext('2d')!.drawImage(c, 0, 0, 128, 128);
    const thumb = t.toDataURL('image/jpeg', 0.7); // what the wall announcement shows
    c.toBlob((blob) => blob && setPhoto({ blob, url: URL.createObjectURL(blob), thumb }), 'image/jpeg', 0.85);
  }

  async function save() {
    setBusy(true);
    setErr('');
    const stamp = Date.now();
    const put = async (name: string, blob: Blob) => {
      const path = `${folder}/${name}`;
      const { error } = await supabase.storage.from('selfies').upload(path, blob, { contentType: blob.type });
      if (error) throw error;
      return path;
    };
    try {
      const face = await put(`face-${stamp}.jpg`, photo!.blob);
      const { error } = await supabase.rpc('save_media', { p_folder: folder, p_face: face, p_sound: null, p_thumb: photo!.thumb });
      if (error) throw error;
      await supabase.rpc('announce_arrival', { p_folder: folder }); // shows them on the wall
      onDone();
    } catch (e) {
      setErr('Upload failed. Please try again. (' + (e as Error).message + ')');
      setBusy(false);
    }
  }

  const square = { width: '100%', aspectRatio: '1', objectFit: 'cover' as const, display: 'block' };
  return (
    <div className="page">
      <StageBg />
      <Marquee style={{ width: '100%', maxWidth: 440, textAlign: 'center' }}>
        <div className="kicker">{title}</div>
        <p className="muted">Fit your face in the circle with your lips on the pink line.</p>
        <div style={{ position: 'relative' }}>
          {photo ? <img src={photo.url} alt="Your selfie" style={square} />
            : <video ref={video} autoPlay playsInline muted style={{ ...square, transform: 'scaleX(-1)' }} />}
          <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0 }} fill="none">
            <circle cx="50" cy="50" r="49" stroke={colors.gold} strokeDasharray="3 3" />
            <path d={`M${50 - MOUTH.w * 50} ${MOUTH.y * 100}h${MOUTH.w * 100}`} stroke={colors.pink} strokeWidth="1.5" />
          </svg>
        </div>
        {!photo ? <button className="btn block" onClick={snap}>Take photo</button> : (
          <>
            <p><button className="btn ghost" onClick={() => setPhoto(null)}>Retake photo</button></p>
            <button className="btn block" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save my rock star'}</button>
          </>
        )}
        {err && <div className="error">{err}</div>}
        <p className="muted" style={{ fontSize: 13 }}>Your photo will be shown on the big screen and at the raffle.</p>
        {onCancel && <button className="btn ghost" onClick={onCancel}>{cancelLabel}</button>}
      </Marquee>
    </div>
  );
}
