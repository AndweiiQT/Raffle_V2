/** Battle sound effects, all synthesized (no files): blaster shots, hits, explosions and the winner moment. */
export function createSfx(ac: AudioContext) {
  const master = ac.createGain();
  master.gain.value = 0.8;
  const comp = ac.createDynamicsCompressor(); // keeps a busy stage from clipping
  comp.threshold.value = -14; comp.ratio.value = 6;
  master.connect(comp).connect(ac.destination);

  const nb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  let voices = 0;
  const last = { shoot: -1, hit: -1, kill: -1 };
  const open = (k: keyof typeof last, gap: number, max: number) => {
    const t = ac.currentTime;
    if (t - last[k] < gap || voices >= max) return false;
    last[k] = t;
    return true;
  };
  const busy = (alive: number) => (alive > 120 ? 0.3 : alive > 60 ? 0.42 : alive > 25 ? 0.6 : alive > 10 ? 0.85 : 1);
  const pan = (p: number) => { const n = ac.createStereoPanner(); n.pan.value = p; return n; };
  const track = (src: AudioScheduledSourceNode) => { voices++; src.onended = () => { voices--; }; };

  function noise(t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, peak: number, out: AudioNode, q = 0.8) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = nb; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    return s;
  }
  function tone(t: number, dur: number, type: OscillatorType, f0: number, f1: number, peak: number, out: AudioNode, attack = 0.004) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(peak * 0.18, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  const dist = (amount: number) => {
    const w = ac.createWaveShaper(), c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; c[i] = Math.tanh(x * amount); }
    w.curve = c; return w;
  };

  return {
    /** Laser blaster: a fast falling "pew" with a sharp click. */
    shoot(alive = 50) {
      if (!open('shoot', alive > 40 ? 0.07 : 0.035, 10)) return;
      const t = ac.currentTime, v = busy(alive), p = pan(Math.random() * 1.4 - 0.7), lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 5200; p.connect(master); lp.connect(p);
      const f0 = 1500 + Math.random() * 900;
      track(tone(t, 0.18, 'sawtooth', f0, 160, 0.8 * v, lp));
      tone(t, 0.1, 'square', f0 * 1.5, 300, 0.3 * v, lp);
      noise(t, 0.03, 'highpass', 4000, 6000, 0.5 * v, p);
    },
    /** A shot landing: crack plus a short thud. */
    hit(alive = 50) {
      if (!open('hit', alive > 40 ? 0.06 : 0.03, 9)) return;
      const t = ac.currentTime, v = busy(alive), p = pan(Math.random() * 1.2 - 0.6); p.connect(master);
      noise(t, 0.09, 'bandpass', 2400, 700, 0.7 * v, p, 1.2);
      track(tone(t, 0.12, 'sine', 240, 70, 0.9 * v, p));
    },
    /** A ship blowing up: boom, rumble and a spray of crackle. */
    kill(alive = 50) {
      if (!open('kill', 0.05, 12)) return;
      const t = ac.currentTime, v = Math.max(0.35, busy(alive)), p = pan(Math.random() * 1.2 - 0.6); p.connect(master);
      noise(t, 0.75, 'lowpass', 4200, 140, 0.7 * v, p, 0.7);
      track(tone(t, 0.7, 'sine', 130, 32, 0.9 * v, p));
      for (let i = 0; i < 4; i++) noise(t + 0.03 + i * 0.05 + Math.random() * 0.03, 0.05, 'highpass', 3000, 5000, 0.18 * v, p);
      tone(t + 0.02, 0.3, 'triangle', 700, 90, 0.18 * v, p);
    },
    /** Winner moment: huge impact, rock chord stabs, crowd roar, glittering bells and claps. */
    victory() {
      const t = ac.currentTime + 0.05, o = ac.createGain(); // own level so the big moment never clips
      o.gain.value = 0.34; o.connect(master);
      // impact + crash
      tone(t, 1.1, 'sine', 95, 26, 1.0, o);
      noise(t, 2.8, 'highpass', 3500, 2000, 0.5, o, 0.5);
      noise(t, 0.5, 'lowpass', 5000, 200, 0.8, o);
      // power-chord stabs (E, G, then a long A)
      const chord = (when: number, root: number, len: number) => {
        const bus = ac.createGain(), d = dist(5), lp = ac.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 3200;
        bus.gain.setValueAtTime(0.0001, when); bus.gain.exponentialRampToValueAtTime(0.32, when + 0.006); bus.gain.exponentialRampToValueAtTime(0.0001, when + len);
        bus.connect(d).connect(lp).connect(o);
        for (const r of [1, 1.5, 2, 3]) for (const det of [-0.005, 0.005]) {
          const x = ac.createOscillator(); x.type = 'sawtooth'; x.frequency.value = root * r * (1 + det); x.connect(bus); x.start(when); x.stop(when + len + 0.05);
        }
        tone(when, len * 0.8, 'sine', root, root * 0.98, 0.5, o);
      };
      chord(t, 82.41, 0.6); chord(t + 0.5, 98, 0.6); chord(t + 1.0, 110, 2.6);
      tone(t + 0.5, 0.35, 'sine', 100, 40, 0.7, o); tone(t + 1.0, 0.6, 'sine', 100, 30, 0.9, o);
      noise(t + 1.0, 2.8, 'highpass', 3500, 2500, 0.4, o, 0.5);
      // crowd roar
      const cr = ac.createGain(); cr.gain.setValueAtTime(0.0001, t + 0.1); cr.gain.exponentialRampToValueAtTime(0.5, t + 0.9); cr.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
      cr.connect(o); noise(t + 0.1, 4.1, 'bandpass', 1200, 1800, 1, cr, 0.6); noise(t + 0.1, 4.1, 'bandpass', 2800, 3600, 0.6, cr, 0.8);
      for (const [w, f] of [[0.5, 900], [1.1, 1100], [1.6, 800], [2.1, 1000]] as const) tone(t + w, 0.55, 'sine', f, f * 1.9, 0.07, o, 0.06);
      // glittering bells
      [1319, 1568, 1976, 2349, 2637, 3136, 3951].forEach((f, k) => tone(t + 0.2 + k * 0.07, 1.4, 'sine', f, f * 0.998, 0.1, o, 0.003));
      // claps
      for (let k = 0; k < 6; k++) noise(t + 1.7 + k * 0.25, 0.08, 'bandpass', 1600, 1200, 0.5, o, 0.9);
    },
  };
}
export type Sfx = ReturnType<typeof createSfx>;
