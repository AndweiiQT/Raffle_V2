/**
 * Sound for the guest-list wall: a looping background track that dips under each arrival announcement,
 * plus the arrival sound itself (an uploaded clip, or a built-in guitar chord and crowd cheer if none is uploaded).
 */
const LEVEL = 0.6; // background level
const DUCKED = 0.15; // background level while someone is being announced
const MIN_GAP_MS = 2500; // in a rush of arrivals, don't stack the arrival sound on itself

export function createWallSound(bgmUrl: string, stingUrl: string) {
  const bgm = new Audio();
  bgm.src = bgmUrl;
  bgm.loop = true;
  bgm.preload = 'auto';

  const sting = new Audio();
  sting.src = stingUrl;
  sting.preload = 'auto';
  let stingOk = false; // true once an uploaded clip has loaded; otherwise the built-in sound is used
  sting.addEventListener('canplaythrough', () => { stingOk = true; });
  sting.addEventListener('error', () => { stingOk = false; });

  let muted = false, playing = false, fadeId = 0, lastSting = 0;
  let ctx: AudioContext | null = null;

  function fadeTo(target: number, ms: number) {
    const id = ++fadeId, from = bgm.volume, t0 = performance.now();
    const tick = () => {
      if (id !== fadeId) return;
      const k = Math.min(1, (performance.now() - t0) / ms);
      bgm.volume = Math.max(0, Math.min(1, from + (target - from) * k));
      if (k < 1) requestAnimationFrame(tick);
    };
    tick();
  }

  function audioCtx() {
    ctx ??= new AudioContext();
    void ctx.resume();
    return ctx;
  }

  /** The built-in arrival sound: a power chord with a crowd cheer swelling behind it. */
  function synth() {
    const ac = audioCtx(), t0 = ac.currentTime + 0.02;
    const master = ac.createGain();
    master.gain.value = 0.5;
    master.connect(ac.destination);

    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3200, t0);
    lp.frequency.exponentialRampToValueAtTime(700, t0 + 1.2);
    const chord = ac.createGain();
    chord.gain.setValueAtTime(0, t0);
    chord.gain.linearRampToValueAtTime(0.32, t0 + 0.012);
    chord.gain.exponentialRampToValueAtTime(0.0008, t0 + 1.3);
    [110, 164.81, 220, 329.63].forEach((f, i) => { // A power chord
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = i % 2 ? 7 : -7;
      o.connect(lp);
      o.start(t0);
      o.stop(t0 + 1.4);
    });
    lp.connect(chord).connect(master);

    const len = Math.floor(ac.sampleRate * 1.8), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 0.6;
    const cheer = ac.createGain();
    cheer.gain.setValueAtTime(0.0001, t0 + 0.1);
    cheer.gain.exponentialRampToValueAtTime(0.28, t0 + 0.55);
    cheer.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
    noise.connect(bp).connect(cheer).connect(master);
    noise.start(t0 + 0.1);
    noise.stop(t0 + 1.9);
  }

  /** Tries to start the background track. Resolves true if it is now playing (false: blocked by the browser, or no track uploaded). */
  async function start(): Promise<boolean> {
    if (playing) return true;
    bgm.volume = 0;
    bgm.muted = muted;
    try { await bgm.play(); } catch { return false; }
    playing = true;
    fadeTo(LEVEL, 2500);
    return true;
  }

  return {
    start,
    /** Call from the first click or key press: lets the browser play sound, then starts the background track. */
    async unlock() { audioCtx(); return start(); },
    /** Someone is being announced: dip the music and play the arrival sound. */
    arrival() {
      if (playing) fadeTo(DUCKED, 400);
      const t = performance.now();
      if (muted || t - lastSting < MIN_GAP_MS) return;
      lastSting = t;
      if (stingOk) {
        sting.currentTime = 0;
        sting.volume = 0.9;
        sting.play().catch(synth);
      } else synth();
    },
    /** The announcements are over: bring the music back up. */
    restore() { if (playing) fadeTo(LEVEL, 1500); },
    toggleMute(): boolean {
      muted = !muted;
      bgm.muted = muted;
      return muted;
    },
    dispose() {
      fadeId++;
      bgm.pause(); bgm.src = '';
      sting.pause(); sting.src = '';
      void ctx?.close();
    },
  };
}
export type WallSound = ReturnType<typeof createWallSound>;
