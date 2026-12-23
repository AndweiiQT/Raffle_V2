import { supabase } from '../lib/supabase';

/** Where the mouth sits in the square selfie. The camera guide uses the same numbers. */
export const MOUTH = { y: 0.7, w: 0.36 };
export type Media = { closed?: HTMLCanvasElement; open?: HTMLCanvasElement; sound?: AudioBuffer };

/** Extra room under the face for the dropped jaw, as a share of face size. */
export const JAW_DROP = 0.18;

/** Pre-renders a round face. Open = cut along the mouth line, the whole lower piece slides down. */
export function faceSprite(img: CanvasImageSource, open: boolean) {
  const S = 128, c = document.createElement('canvas');
  c.width = S;
  c.height = Math.round(S * (1 + JAW_DROP));
  const g = c.getContext('2d')!;
  const cut = Math.round(S * MOUTH.y), drop = open ? Math.round(S * JAW_DROP) : 0; // whole pixels, or a hairline shows at the cut
  const piece = (from: number, height: number, shift: number) => {
    g.save();
    g.translate(0, shift);
    g.beginPath(); g.rect(0, from, S, height); g.clip();
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip();
    g.drawImage(img, 0, 0, S, S);
    g.restore();
  };
  if (open) { // dark inside of the mouth
    g.fillStyle = '#2a0610';
    g.fillRect(S * (1 - MOUTH.w) / 2, cut - 1, S * MOUTH.w, drop + 2);
  }
  if (!open) piece(0, S, 0); // closed mouth is one uncut picture, so no seam
  else { piece(0, cut, 0); piece(cut, S - cut, drop); }
  return c;
}

/** Admin only. Anything that fails to load just falls back to the rocket / silence. */
export async function loadMedia(ids: string[], ac: AudioContext) {
  const out = new Map<string, Media>();
  const wanted = new Set(ids);
  const { data } = await supabase.from('attendee_media').select('attendee_id, face_path, sound_path');
  const file = async (path: string) => (await supabase.storage.from('selfies').download(path)).data;
  await Promise.all((data ?? []).filter((r) => wanted.has(r.attendee_id) && r.face_path).map(async (r) => {
    try {
      const m: Media = {};
      out.set(r.attendee_id, m);
      const face = await file(r.face_path);
      if (face) {
        const bmp = await createImageBitmap(face);
        m.closed = faceSprite(bmp, false);
        m.open = faceSprite(bmp, true);
      }
      const snd = r.sound_path && (await file(r.sound_path));
      if (snd) m.sound = await ac.decodeAudioData(await snd.arrayBuffer());
    } catch { /* skip this one */ }
  }));
  return out;
}

/** Limits overlap so a crowded stage doesn't become noise. */
export function createShotPlayer(ac: AudioContext) {
  let playing = 0, last = 0;
  return (buf: AudioBuffer) => {
    if (playing >= 4 || ac.currentTime - last < 0.12) return;
    last = ac.currentTime;
    playing++;
    const src = ac.createBufferSource(), gain = ac.createGain();
    src.buffer = buf;
    gain.gain.value = 0.9;
    src.connect(gain).connect(ac.destination);
    src.onended = () => { playing--; };
    src.start();
  };
}
