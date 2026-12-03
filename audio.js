// Sound for OYEOII Island – everything is made live with the Web Audio API, so there are no audio files to load or license:
//   ambience  – waves on the reef, gusts of wind, birds by day, crickets at night
//   music     – an original, slowly changing island tune (kalimba, soft bass, pad, shaker), generated as it plays
//   effects   – coins, chests, the cat, the hacked door, splashes, bumps, camera swooshes
// A music file can replace the generated tune: set MUSIC_FILE in content.js (e.g. 'audio/music.mp3').
// Browsers only allow sound after a click or tap, so start() is called from the Start button.

const PREF_KEY = 'oyeoii-island-sound';
let ctx = null, master, musicBus, ambBus, sfxBus, noiseBuf = null;
let prefs = { mute: false, music: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch (e) { /* storage off */ }
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* storage off */ } };

let getPhase = () => 'day';            // 'day' | 'sunset' | 'night' | 'sunrise' (from the day/night cycle)
let musicFile = '', fileEl = null;

const now = () => ctx.currentTime;
const rnd = (a, b) => a + Math.random() * (b - a);

function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s;
}
function env(g, t, a, peak, d, end = 0.0001) {     // attack to peak, exponential fall to ~0 after d seconds
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d);
}
function tone(type, f, t, { a = 0.005, d = 0.3, peak = 0.3, to = null, bus = sfxBus, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d);
  env(g, t, a, peak, d); o.connect(g).connect(bus); o.start(t); o.stop(t + a + d + 0.05); return o;
}
function burstNoise(t, { type = 'lowpass', f = 1000, f2 = null, q = 0.7, a = 0.005, d = 0.3, peak = 0.3, bus = sfxBus } = {}) {
  const n = noise(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  env(g, t, a, peak, d); n.connect(fl).connect(g).connect(bus); n.start(t, Math.random()); n.stop(t + a + d + 0.05);
}

// ---------------------------------------------------------------- ambience
function startAmbience() {
  // waves: deep filtered noise that swells and falls like surf on the reef
  const wn = noise(), wf = ctx.createBiquadFilter(), wg = ctx.createGain(); wf.type = 'lowpass'; wf.frequency.value = 420; wg.gain.value = 0.25;
  wn.connect(wf).connect(wg).connect(ambBus); wn.start();
  const swell = () => { const t = now(), dur = rnd(4, 7); wg.gain.cancelScheduledValues(t); wg.gain.setTargetAtTime(rnd(0.35, 0.6), t, dur * 0.25); wg.gain.setTargetAtTime(rnd(0.12, 0.2), t + dur * 0.45, dur * 0.25);
    wf.frequency.setTargetAtTime(rnd(500, 800), t, dur * 0.2); wf.frequency.setTargetAtTime(380, t + dur * 0.45, dur * 0.3); setTimeout(swell, dur * 1000); };
  swell();
  // wind: a breathy band of noise with slow gusts
  const an = noise(), af = ctx.createBiquadFilter(), ag = ctx.createGain(); af.type = 'bandpass'; af.frequency.value = 800; af.Q.value = 0.5; ag.gain.value = 0.04;
  an.connect(af).connect(ag).connect(ambBus); an.start();
  const gust = () => { const t = now(), dur = rnd(5, 11); ag.gain.setTargetAtTime(rnd(0.03, 0.11), t, dur * 0.3); af.frequency.setTargetAtTime(rnd(500, 1300), t, dur * 0.3); setTimeout(gust, dur * 1000); };
  gust();
  // birds by day, crickets at night
  const critters = () => {
    const ph = getPhase(), t = now() + 0.05;
    if (ph === 'night') { for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) tone('sine', 4600 + k * 40, t + k * 0.5 + i * 0.045, { a: 0.004, d: 0.025, peak: 0.025, bus: ambBus }); setTimeout(critters, rnd(1200, 2600)); }
    else { const n = Math.floor(rnd(2, 5)), base = rnd(2400, 3400); for (let i = 0; i < n; i++) tone('sine', base * rnd(0.95, 1.15), t + i * rnd(0.09, 0.16), { a: 0.01, d: 0.07, peak: 0.035, to: base * rnd(1.25, 1.45), bus: ambBus });
      setTimeout(critters, rnd(ph === 'day' ? 3500 : 6000, 11000)); }
  };
  setTimeout(critters, 2500);
}

// ---------------------------------------------------------------- music (an original generated tune)
const MIDI = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [   // Fmaj7 – Dm7 – Bbmaj7 – C7(sus), two bars each, warm and unhurried
  { root: 41, tones: [53, 57, 60, 64] }, { root: 38, tones: [50, 53, 57, 60] },
  { root: 46, tones: [50, 53, 57, 58] }, { root: 36, tones: [52, 55, 58, 60] },
];
const SCALE = [65, 67, 69, 72, 74, 77, 79, 81];      // F major pentatonic for the kalimba
const BPM = 86, BEAT = 60 / BPM, BAR = BEAT * 4;
let musicOn = false, nextBar = 0, barN = 0, melodyIdx = 3, musicTimer = null;
function kalimba(f, t, v = 0.12) {
  tone('sine', f, t, { a: 0.003, d: 1.1, peak: v, bus: musicBus });
  tone('sine', f * 4.02, t, { a: 0.002, d: 0.18, peak: v * 0.35, bus: musicBus });                // the bright tine overtone
  tone('triangle', f * 2, t, { a: 0.003, d: 0.4, peak: v * 0.2, bus: musicBus });
}
function scheduleBar(t) {
  const ch = CHORDS[Math.floor(barN / 2) % CHORDS.length], first = barN % 2 === 0;
  // soft bass on 1 and 3
  for (const b of [0, 2]) tone('triangle', MIDI(ch.root), t + b * BEAT, { a: 0.02, d: BEAT * 1.6, peak: b ? 0.09 : 0.13, bus: musicBus });
  // pad: two detuned voices per chord note, very quiet, only on the first bar of each chord
  if (first) for (const m of ch.tones) for (const det of [-7, 7]) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = MIDI(m); o.detune.value = det;
    f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.012, t + BAR * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + BAR * 2);
    o.connect(f).connect(g).connect(musicBus); o.start(t); o.stop(t + BAR * 2 + 0.1);
  }
  // shaker on the off-beats
  for (let i = 0; i < 8; i++) burstNoise(t + i * BEAT / 2, { type: 'highpass', f: 6500, d: 0.05, peak: i % 2 ? 0.05 : 0.025, bus: musicBus });
  // kalimba melody: a gentle random walk on the pentatonic scale, leaning to chord tones, with rests
  const rhythm = [[0, 1], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 1]];
  for (const [b] of rhythm) {
    if (Math.random() < (barN % 8 === 7 ? 0.55 : 0.25)) continue;               // breathe
    melodyIdx = Math.max(0, Math.min(SCALE.length - 1, melodyIdx + Math.round(rnd(-2, 2))));
    let m = SCALE[melodyIdx]; const near = ch.tones.map((x) => x + 12).reduce((p, q) => (Math.abs(q - m) < Math.abs(p - m) ? q : p));
    if (b % 1 === 0 && Math.random() < 0.5) m = near;
    kalimba(MIDI(m), t + b * BEAT + rnd(0, 0.015), rnd(0.08, 0.12));
  }
  barN++;
}
function musicLoop() {
  if (!musicOn) return;
  while (nextBar < now() + BAR * 1.5) { scheduleBar(nextBar); nextBar += BAR; }
  musicTimer = setTimeout(musicLoop, 400);
}
function setMusic(on) {
  if (musicFile) {
    if (!fileEl) { fileEl = new Audio(musicFile); fileEl.loop = true; fileEl.crossOrigin = 'anonymous'; ctx.createMediaElementSource(fileEl).connect(musicBus); }
    if (on) fileEl.play().catch(() => {}); else fileEl.pause();
    return;
  }
  if (on && !musicOn) { musicOn = true; nextBar = now() + 0.3; musicLoop(); }
  if (!on) { musicOn = false; clearTimeout(musicTimer); }
}

// ---------------------------------------------------------------- sound effects
const FX = {
  coin() { const t = now(); tone('square', 988, t, { d: 0.08, peak: 0.08 }); tone('square', 1319, t + 0.08, { d: 0.35, peak: 0.08 }); tone('sine', 2637, t + 0.08, { d: 0.3, peak: 0.04 }); },
  chest() { const t = now();
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(90, t + 0.45);
    f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 4; env(g, t, 0.05, 0.12, 0.45); o.connect(f).connect(g).connect(sfxBus); o.start(t); o.stop(t + 0.6);   // wooden creak
    for (let i = 0; i < 6; i++) tone('sine', rnd(1800, 3200), t + 0.35 + i * 0.06, { d: 0.25, peak: 0.05 });  // sparkle
  },
  meow(happy = true) { const t = now(), dur = happy ? 0.65 : 0.35;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const p0 = happy ? 520 : 700; o.frequency.setValueAtTime(p0, t); o.frequency.linearRampToValueAtTime(p0 * 1.45, t + dur * 0.35); o.frequency.linearRampToValueAtTime(p0 * 0.8, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.06); g.gain.setValueAtTime(0.09, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 8;
    f1.frequency.setValueAtTime(700, t); f1.frequency.linearRampToValueAtTime(1100, t + dur * 0.4); f1.frequency.linearRampToValueAtTime(800, t + dur);   // "mi-a-ow"
    f2.frequency.setValueAtTime(2200, t); f2.frequency.linearRampToValueAtTime(1600, t + dur);
    o.connect(g); g.connect(f1).connect(sfxBus); g.connect(f2).connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
  },
  hiss() { burstNoise(now(), { type: 'highpass', f: 3000, a: 0.02, d: 0.35, peak: 0.12 }); },
  door() { const t = now(); burstNoise(t, { type: 'lowpass', f: 250, f2: 900, a: 0.1, d: 1.4, peak: 0.16 }); tone('sine', 90, t + 1.45, { d: 0.25, peak: 0.25, to: 55 }); },
  granted() { const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, t + i * 0.09, { d: 0.35, peak: 0.12 })); },
  denied() { const t = now(); tone('square', 180, t, { d: 0.14, peak: 0.07 }); tone('square', 150, t + 0.17, { d: 0.22, peak: 0.07 }); },
  alarm() { const t = now(); for (let i = 0; i < 6; i++) tone('square', i % 2 ? 660 : 880, t + i * 0.16, { d: 0.13, peak: 0.05 }); },
  key() { burstNoise(now(), { type: 'highpass', f: rnd(2500, 4500), d: 0.025, peak: 0.08 }); },
  splash() { const t = now(); burstNoise(t, { type: 'lowpass', f: 1800, f2: 300, a: 0.01, d: 0.7, peak: 0.3 }); for (let i = 0; i < 4; i++) tone('sine', rnd(400, 900), t + 0.1 + i * rnd(0.05, 0.12), { d: 0.06, peak: 0.04, to: rnd(900, 1500) }); },
  thud() { const t = now(); tone('sine', 190, t, { d: 0.16, peak: 0.2, to: 95 }); burstNoise(t, { type: 'bandpass', f: 900, q: 1.2, d: 0.09, peak: 0.16 }); },
  // furniture going over: a hollow wooden clack, a rattle, and a smaller bounce. size 1 = a table, ~0.6 = a chair
  woodfall(size = 1) { const t = now(), p = 1 + (1 - size) * 0.5, v = 0.6 + 0.4 * size;
    tone('triangle', 300 * p, t, { d: 0.14, peak: 0.22 * v, to: 220 * p }); tone('sine', 160 * p, t, { d: 0.2, peak: 0.18 * v, to: 110 * p });
    burstNoise(t, { type: 'bandpass', f: 1100 * p, q: 1.5, d: 0.12, peak: 0.3 * v });
    for (let i = 0; i < 3; i++) burstNoise(t + 0.05 + i * 0.035, { type: 'bandpass', f: rnd(1400, 2600), q: 3, d: 0.03, peak: 0.08 * v });     // legs rattling
    tone('triangle', 330 * p, t + 0.16, { d: 0.09, peak: 0.1 * v, to: 250 * p }); burstNoise(t + 0.16, { type: 'bandpass', f: 1200 * p, q: 1.5, d: 0.07, peak: 0.12 * v });   // bounce
  },
  knock(size = 1) { const t = now(); tone('triangle', rnd(340, 420) / Math.max(0.6, size), t, { d: 0.07, peak: 0.12 }); burstNoise(t, { type: 'bandpass', f: rnd(1000, 1500), q: 2, d: 0.05, peak: 0.12 }); },
  scrape() { const t = now(); burstNoise(t, { type: 'bandpass', f: rnd(900, 1500), q: 2.5, a: 0.03, d: 0.22, peak: 0.07 }); burstNoise(t, { type: 'bandpass', f: rnd(2800, 3600), q: 4, a: 0.02, d: 0.18, peak: 0.03 }); },
  clink() { const t = now(); tone('sine', 2480, t, { d: 0.5, peak: 0.06 }); tone('sine', 3710, t, { d: 0.35, peak: 0.04 }); tone('sine', 5230, t + 0.01, { d: 0.2, peak: 0.025 }); },
  // the camera gliding to a sign or photo: an airy swoosh that rises and settles over the whole move, with a dry, slightly
  // gritty texture on top (like something sliding with a little friction). size 0..1 = how far the camera travels
  pan(dur = 1.3, size = 1) {
    const t = now(), d = Math.max(0.5, dur), pk = 0.14 + 0.14 * size;
    const n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 0.6;
    bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(1500 + 700 * size, t + d * 0.45); bp.frequency.exponentialRampToValueAtTime(420, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + d * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;                     // sweeps across the speakers as it passes
    if (pan) { pan.pan.setValueAtTime(-0.4, t); pan.pan.linearRampToValueAtTime(0.4, t + d); n.connect(bp).connect(g).connect(pan).connect(sfxBus); } else n.connect(bp).connect(g).connect(sfxBus);
    n.start(t, Math.random()); n.stop(t + d + 0.05);
    // friction: high noise, chopped by a fast flutter, quiet
    const fn = noise(), hp = ctx.createBiquadFilter(), fg = ctx.createGain(), am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 2600; lfo.type = 'sawtooth'; lfo.frequency.setValueAtTime(22, t); lfo.frequency.linearRampToValueAtTime(38, t + d * 0.5); lfo.frequency.linearRampToValueAtTime(18, t + d);
    lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg).connect(am.gain);
    fg.gain.setValueAtTime(0.0001, t); fg.gain.exponentialRampToValueAtTime(pk * 0.35, t + d * 0.45); fg.gain.exponentialRampToValueAtTime(0.0001, t + d);
    fn.connect(hp).connect(am).connect(fg).connect(sfxBus); fn.start(t, Math.random()); fn.stop(t + d + 0.05); lfo.start(t); lfo.stop(t + d + 0.05);
    // a soft low "air push" at the start
    tone('sine', 110, t, { a: 0.08, d: d * 0.5, peak: 0.05 * size, to: 70 });
  },
  whoosh() { burstNoise(now(), { type: 'bandpass', f: 400, f2: 1600, q: 1.2, a: 0.15, d: 0.45, peak: 0.07 }); },
  unlock() { const t = now(); [660, 990, 1320].forEach((f, i) => tone('sine', f, t + i * 0.07, { d: 0.6, peak: 0.08 })); },
  click() { tone('sine', 1200, now(), { d: 0.04, peak: 0.04 }); },
  ouch() { FX.meow(false); },
};

// ---------------------------------------------------------------- public API
const lastPlayed = {};
export const sound = {
  get started() { return !!ctx; },
  get prefs() { return { ...prefs }; },
  start({ phase, file } = {}) {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    if (phase) getPhase = phase;
    musicFile = file || '';
    master = ctx.createGain(); master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; musicBus = ctx.createGain(); musicBus.gain.value = 0.75; ambBus = ctx.createGain(); ambBus.gain.value = 0.55;
    for (const b of [sfxBus, musicBus, ambBus]) b.connect(comp); comp.connect(master);
    master.gain.value = prefs.mute ? 0 : 1;
    startAmbience();
    setMusic(prefs.music);
    document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
  },
  play(name, ...args) { if (!ctx || prefs.mute || ctx.state !== 'running' || !FX[name]) return;
    const gap = { knock: 0.12, scrape: 0.18, key: 0.02 }[name];                    // busy sounds never pile up
    if (gap) { const t = now(); if (t - (lastPlayed[name] || -9) < gap) return; lastPlayed[name] = t; } try { FX[name](...args); } catch (e) { /* never let a sound break the game */ } },
  setMute(m) { prefs.mute = m; savePrefs(); if (ctx) master.gain.setTargetAtTime(m ? 0 : 1, now(), 0.05); },
  setMusicOn(on) { prefs.music = on; savePrefs(); if (ctx) setMusic(on); },
};
