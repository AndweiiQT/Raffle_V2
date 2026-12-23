/** Uploaded MP3 playback with fades, plus a synthesized victory fanfare (no asset needed). */
export function createAudio(src: string) {
  const el = new Audio();
  el.src = src;
  el.loop = true;
  el.preload = 'auto';
  el.crossOrigin = 'anonymous';
  let muted = false;
  let fadeId = 0;

  function fadeTo(target: number, ms: number) {
    const id = ++fadeId;
    const start = el.volume, t0 = performance.now();
    const tick = () => {
      if (id !== fadeId) return;
      const k = Math.min(1, (performance.now() - t0) / ms);
      el.volume = Math.max(0, Math.min(1, start + (target - start) * k));
      if (k < 1) requestAnimationFrame(tick);
      else if (target === 0) el.pause();
    };
    tick();
  }

  return {
    async start() {
      el.volume = 0;
      el.currentTime = 0;
      el.muted = muted;
      try { await el.play(); } catch { /* no song uploaded or autoplay blocked */ }
      fadeTo(0.8, 2500);
    },
    swell() { fadeTo(1, 1500); },
    duck() { fadeTo(0.25, 600); },
    stop(ms = 2000) { fadeTo(0, ms); },
    setMuted(m: boolean) { muted = m; el.muted = m; },
    fanfare() {
      if (muted) return;
      const ac = new AudioContext();
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C major power climb
      notes.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sawtooth';
        o.frequency.value = f;
        const t = ac.currentTime + i * 0.14;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.15, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + (i === notes.length - 1 ? 1.6 : 0.35));
        o.connect(g).connect(ac.destination);
        o.start(t); o.stop(t + 1.8);
      });
      setTimeout(() => ac.close(), 2500);
    },
    dispose() { fadeId++; el.pause(); el.src = ''; },
  };
}
export type GameAudio = ReturnType<typeof createAudio>;
