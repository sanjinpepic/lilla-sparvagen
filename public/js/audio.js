// Tiny synthesized sound effects. No files needed.
let ctx = null;
let master = null;
let volume = 0.7; // 0..1
try {
  const v = localStorage.getItem("lilla.volume");
  if (v !== null) volume = Math.min(1, Math.max(0, Number(v)));
  else if (localStorage.getItem("lilla.muted") === "1") volume = 0; // older setting
} catch {}
const last = new Map();

export const getVolume = () => volume;
export const isMuted = () => volume <= 0.001;
export function setVolume(v) {
  volume = Math.min(1, Math.max(0, v));
  if (master) master.gain.setTargetAtTime(volume * volume, ctx.currentTime, 0.02); // feels more even to the ear
  try { localStorage.setItem("lilla.volume", String(volume)); } catch {}
}
/** Kept for older callers: mute sets the volume to zero, unmute brings back a sensible level. */
export function setMuted(m) {
  setVolume(m ? 0 : volume > 0 ? volume : 0.6);
}
export function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = volume * volume;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    startMusic();
  } catch {}
}

function tone(freq, start, dur, { type = "sine", vol = 0.08, to = null } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ctx.currentTime + start);
  if (to) o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(master);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.02);
}

function noise(start, dur, vol = 0.08, freq = 800) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(ctx.currentTime + start);
}

const SOUNDS = {
  ding: () => { tone(1318, 0, 0.35, { vol: 0.05 }); tone(1568, 0.14, 0.45, { vol: 0.05 }); },
  coin: () => { tone(988, 0, 0.08, { type: "triangle", vol: 0.05 }); tone(1480, 0.07, 0.16, { type: "triangle", vol: 0.05 }); },
  build: () => { tone(160, 0, 0.12, { type: "triangle", vol: 0.12, to: 90 }); noise(0, 0.08, 0.05, 1200); },
  station: () => { tone(523, 0, 0.12, { type: "triangle", vol: 0.07 }); tone(784, 0.1, 0.2, { type: "triangle", vol: 0.07 }); },
  bulldoze: () => { noise(0, 0.25, 0.12, 500); tone(110, 0, 0.2, { type: "sawtooth", vol: 0.04, to: 60 }); },
  grumpy: () => { tone(220, 0, 0.25, { type: "square", vol: 0.025, to: 140 }); },
  goal: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.3, { type: "triangle", vol: 0.07 })); },
  error: () => { tone(200, 0, 0.12, { type: "square", vol: 0.03 }); tone(150, 0.1, 0.15, { type: "square", vol: 0.03 }); },
  click: () => tone(700, 0, 0.05, { type: "triangle", vol: 0.04 }),
  // the building sites: a springy boing when a building is done, a soft poof as a house flops, and
  // the bulldozer's cheerful toot-toot
  boing: () => { tone(330, 0, 0.18, { type: "triangle", vol: 0.05, to: 660 }); tone(660, 0.12, 0.25, { type: "triangle", vol: 0.04, to: 520 }); },
  poof: () => { noise(0, 0.3, 0.07, 700); tone(140, 0, 0.18, { type: "triangle", vol: 0.05, to: 70 }); },
  // the city at work: a hammer on a building site, the bulldozer chugging, a shop door's bell,
  // and the old town's church bell on the hour
  clink: () => { tone(2093, 0, 0.09, { type: "triangle", vol: 0.018 }); tone(2637, 0.11, 0.07, { type: "triangle", vol: 0.012 }); },
  chug: () => { noise(0, 0.12, 0.025, 260); tone(70, 0, 0.12, { type: "square", vol: 0.012, to: 55 }); },
  shopbell: () => { tone(1568, 0, 0.5, { vol: 0.02 }); tone(1319, 0.18, 0.6, { vol: 0.018 }); },
  churchbell: () => { for (const at of [0, 1.1, 2.2]) { tone(392, at, 1.6, { vol: 0.03 }); tone(784, at, 1.0, { vol: 0.012 }); tone(588, at, 1.2, { vol: 0.008 }); } },
  toot: () => { tone(523, 0, 0.11, { type: "square", vol: 0.022 }); tone(523, 0.16, 0.16, { type: "square", vol: 0.022 }); },
  // vehicles at a stop: a tram's bell, the metro's door chime, a train's two-tone, a bus's polite horn
  bell: () => { for (const at of [0, 0.16]) { tone(1760, at, 0.28, { type: "triangle", vol: 0.045 }); tone(2637, at, 0.18, { vol: 0.018 }); } },
  chime: () => { [880, 740, 587].forEach((f, i) => tone(f, i * 0.18, 0.4, { vol: 0.04 })); },
  train: () => { tone(659, 0, 0.3, { vol: 0.04 }); tone(523, 0.3, 0.42, { vol: 0.04 }); },
  ship: () => { for (const f of [147, 185]) tone(f, 0, 0.9, { type: "sawtooth", vol: 0.016 }); tone(147, 1.05, 0.35, { type: "sawtooth", vol: 0.014 }); },
  horn: () => { tone(330, 0, 0.16, { type: "square", vol: 0.018 }); tone(392, 0, 0.16, { type: "square", vol: 0.014 }); },
  announce: () => { tone(784, 0, 0.35, { vol: 0.045 }); tone(1047, 0.22, 0.5, { vol: 0.045 }); },
  buy: () => { tone(392, 0, 0.1, { type: "triangle", vol: 0.06 }); tone(587, 0.08, 0.1, { type: "triangle", vol: 0.06 }); tone(784, 0.16, 0.25, { type: "triangle", vol: 0.06 }); },
};

/** Play a sound, at most once per `gap` ms. */
export function play(name, gap = 0) {
  if (!ctx || isMuted()) return;
  const now = performance.now();
  if (gap && now - (last.get(name) ?? -1e9) < gap) return;
  last.set(name, now);
  try { SOUNDS[name]?.(); } catch {}
}

// ---------------------------------------------------------------- music: a soft generative soundtrack
// Warm 7th chords on a pad, a walking bass, and tram-bell melodies picked from the chord.
// By day it moves a little quicker and brighter; at night it slows down and goes dreamy.
let musicGain = null, musicVolume = 0.45, musicTimer = null, reverb = null;
let eraFilter = null, crackleGain = null, musicEra = 4;
const ERA_SOUND = { 1: { cut: 2400, crackle: 0.15 }, 2: { cut: 4800, crackle: 0.06 }, 3: { cut: 9500, crackle: 0 }, 4: { cut: 20000, crackle: 0 } };
/** The music sounds like its era: a gramophone in 1904, a radio in 1950, crisp from 2002. */
export function setMusicEra(era) {
  musicEra = ERA_SOUND[era] ? era : 4;
  if (!ctx || !eraFilter) return;
  eraFilter.frequency.setTargetAtTime(ERA_SOUND[musicEra].cut, ctx.currentTime, 0.8);
  crackleGain.gain.setTargetAtTime(ERA_SOUND[musicEra].crackle, ctx.currentTime, 0.8);
}
let mood = { night: false, rush: false, paused: false };
try {
  const v = localStorage.getItem("lilla.music");
  if (v !== null) musicVolume = Math.min(1, Math.max(0, Number(v)));
} catch {}
export const getMusicVolume = () => musicVolume;
export function setMusicVolume(v) {
  musicVolume = Math.min(1, Math.max(0, v));
  if (musicGain) musicGain.gain.setTargetAtTime(musicVolume * musicVolume * 0.6, ctx.currentTime, 0.2);
  if (crackleGain) crackleGain.gain.setTargetAtTime(ERA_SOUND[musicEra].crackle, ctx.currentTime, 0.2);
  if (musicVolume <= 0.001 && current) { current.src.stop(); current = null; }
  try { localStorage.setItem("lilla.music", String(musicVolume)); } catch {}
  if (musicVolume > 0.001) startMusic();
}
export function setMusicMood(m) { mood = { ...mood, ...m }; }

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// chords as MIDI notes (root first). Day: Cmaj7 Am7 Fmaj7 G6. Night: Am9 Fmaj7 Dm7 Em7.
const DAY_CHORDS = [[48, 52, 55, 59, 64], [45, 52, 55, 60, 64], [41, 53, 57, 60, 64], [43, 55, 59, 62, 64]];
const NIGHT_CHORDS = [[45, 52, 55, 59, 60], [41, 52, 57, 60, 64], [38, 53, 57, 60, 65], [40, 55, 59, 62, 67]];
let beat = 0, nextAt = 0;

function makeReverb() {
  const len = Math.floor(ctx.sampleRate * 2.6);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  const conv = ctx.createConvolver();
  conv.buffer = buf;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  conv.connect(wet).connect(musicGain);
  return conv;
}
function voice(freq, at, dur, { type = "sine", vol = 0.03, attack = 0.02, cutoff = 2400, wet = true } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = type;
  o.frequency.value = freq;
  f.type = "lowpass";
  f.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(f).connect(g);
  g.connect(musicGain);
  if (wet && reverb) g.connect(reverb);
  o.start(at);
  o.stop(at + dur + 0.05);
}
function scheduleBeat(at, spb) {
  const chords = mood.night ? NIGHT_CHORDS : DAY_CHORDS;
  const bar = Math.floor(beat / 4), inBar = beat % 4;
  const chord = chords[Math.floor(bar / 2) % chords.length];
  // pad: a new chord every two bars, slow swell
  if (inBar === 0 && bar % 2 === 0) {
    for (const n of chord.slice(1)) {
      voice(midi(n), at, spb * 8.2, { type: "triangle", vol: 0.016, attack: spb * 1.5, cutoff: mood.night ? 700 : 1100 });
      voice(midi(n) * 1.004, at, spb * 8.2, { type: "sine", vol: 0.012, attack: spb * 1.8, cutoff: 900 });
    }
  }
  // bass on 1 and 3
  if (inBar === 0 || (inBar === 2 && !mood.night)) voice(midi(chord[0] - 12), at, spb * 1.6, { type: "sine", vol: 0.05, attack: 0.01, cutoff: 400, wet: false });
  // bells: sparse notes from the chord, an octave up, on eighth notes
  for (const half of [0, 0.5]) {
    const chance = mood.night ? 0.22 : mood.rush ? 0.5 : 0.38;
    if (Math.random() > chance) continue;
    const n = chord[1 + Math.floor(Math.random() * (chord.length - 1))] + 12 + (Math.random() < 0.25 ? 12 : 0);
    const t = at + half * spb;
    voice(midi(n), t, 1.4, { type: "sine", vol: 0.022, attack: 0.005, cutoff: 5000 });
    voice(midi(n) * 2.76, t, 0.5, { type: "sine", vol: 0.005, attack: 0.003, cutoff: 6000 }); // a bell's bright overtone
  }
  // a soft brush on the off-beats when the city is busy
  if (!mood.night && inBar % 2 === 1) {
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf;
    f.type = "highpass";
    f.frequency.value = 6000;
    g.gain.value = mood.rush ? 0.02 : 0.012;
    src.connect(f).connect(g).connect(musicGain);
    src.start(at);
  }
  beat++;
}
function tick() {
  if (!ctx || musicVolume <= 0.001) return;
  if (tracksOk) { tickTracks(); return; }
  if (mood.paused || ctx.state !== "running") { nextAt = ctx.currentTime + 0.1; return; }
  const bpm = mood.night ? 60 : mood.rush ? 84 : 74;
  const spb = 60 / bpm;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
  while (nextAt < ctx.currentTime + 0.4) { scheduleBeat(nextAt, spb); nextAt += spb; }
}
function startMusic() {
  if (!ctx || musicTimer || musicVolume <= 0.001) return;
  musicGain = ctx.createGain();
  musicGain.gain.value = musicVolume * musicVolume * 0.6;
  eraFilter = ctx.createBiquadFilter();
  eraFilter.type = "lowpass";
  eraFilter.frequency.value = ERA_SOUND[musicEra].cut;
  musicGain.connect(eraFilter).connect(ctx.destination);
  // a faint record crackle in the old eras: a few soft ticks, no hiss
  const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() < 0.00025 ? (Math.random() * 2 - 1) * 0.4 : 0;
  const crackle = ctx.createBufferSource();
  crackle.buffer = buf;
  crackle.loop = true;
  crackleGain = ctx.createGain();
  crackleGain.gain.value = ERA_SOUND[musicEra].crackle;
  const soft = ctx.createBiquadFilter();
  soft.type = "lowpass";
  soft.frequency.value = 2200;
  crackle.connect(soft).connect(crackleGain).connect(musicGain); // follows the music volume
  crackle.start();
  reverb = makeReverb();
  musicTimer = setInterval(tick, 120);
  loadTracks();
}

// ---------------------------------------------------------------- the soundtrack: looping tracks by moment
// "Tiny Puzzle BGM Loops Vol.1" (CC0, public/music/LICENSE-music.txt). Each loop is seamless.
// The game says what's going on (setMusicScene); the right loop crossfades in.
const TRACKS = {
  tide: "01_tide_pool", gears: "02_quiet_gears", lanterns: "03_paper_lanterns", maze: "04_glass_maze", moss: "05_moss_garden",
  rain: "06_rain_window", stars: "07_star_chart", tea: "08_tea_time", library: "09_deep_library", finale: "10_last_piece",
};
// which loops suit which moment; "day" and "night" rotate with the game day
export const SCENES = {
  menu: ["tide"], day: ["maze", "moss", "tea"], rush: ["gears"], evening: ["stars"], night: ["lanterns", "library"],
  storm: ["rain"], event: ["finale"], shop: ["tea"], finale: ["finale"], cab: ["stars"],
};
const URGENT = new Set(["menu", "shop", "event", "finale"]); // switch straight away; others wait a bit
let tracksOk = false, buffers = new Map(), current = null, scene = "menu", variant = 0, switchedAt = 0;
async function loadTracks() {
  try {
    const one = async (name) => {
      const res = await fetch(`music/${TRACKS[name]}.ogg`);
      if (!res.ok) throw new Error(res.status);
      buffers.set(name, await ctx.decodeAudioData(await res.arrayBuffer()));
    };
    await one("tide"); // the menu loop first, so music starts quickly
    tracksOk = true;
    for (const name of Object.keys(TRACKS)) if (!buffers.has(name)) one(name).catch(() => {});
  } catch {
    tracksOk = false; // this browser can't play them: keep the generated music
  }
}
/** Tell the music what's happening: a key of SCENES, and a number to rotate between its loops. */
export function setMusicScene(name, v = 0) {
  if (!SCENES[name]) return;
  scene = name;
  variant = v;
}
function wantedTrack() {
  const list = SCENES[scene].filter((n) => buffers.has(n));
  return list.length ? list[variant % list.length] : current?.name ?? null;
}
function tickTracks() {
  const want = wantedTrack();
  if (!want || want === current?.name) return;
  const now = ctx.currentTime;
  if (current && !URGENT.has(scene) && now - switchedAt < 14) return; // don't flip-flop at the edges of rush hour
  const fade = current ? 2.5 : 1.2;
  if (current) {
    current.gain.gain.cancelScheduledValues(now);
    current.gain.gain.setValueAtTime(current.gain.gain.value, now);
    current.gain.gain.linearRampToValueAtTime(0, now + fade);
    current.src.stop(now + fade + 0.1);
  }
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buffers.get(want);
  src.loop = true;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(1, now + fade);
  src.connect(g).connect(musicGain);
  src.start(now);
  current = { name: want, src, gain: g };
  switchedAt = now;
}

// ---------------------------------------------------------------- street traffic
// A low engine rumble that swells when the view is full of cars and buses. In 1904 it's the
// clip-clop of hooves instead.
let engine = null, trafficVol = 1;
/** Settings: how loud the street traffic is (1 full, 0.4 quiet, 0 off). */
export function setTrafficVolume(v) { trafficVol = v; }
export function setTraffic(level, era) {
  level *= trafficVol;
  if (!ctx || !master) return;
  if (!engine) {
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; } // brown noise
    seamless(d);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 220;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 48;
    const olp = ctx.createBiquadFilter();
    olp.type = "lowpass";
    olp.frequency.value = 110;
    const og = ctx.createGain();
    og.gain.value = 0.25;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(lp).connect(gain);
    osc.connect(olp).connect(og).connect(gain);
    gain.connect(master);
    src.start();
    osc.start();
    engine = { gain, osc, nextHoof: 0 };
  }
  const horses = era === 1;
  engine.gain.gain.setTargetAtTime(horses ? 0 : level * 0.09, ctx.currentTime, 0.4);
  engine.osc.frequency.setTargetAtTime(era === 3 ? 42 : era === 2 ? 46 : 52, ctx.currentTime, 0.5);
  if (horses && level > 0.03) {
    const now = ctx.currentTime;
    if (engine.nextHoof < now) engine.nextHoof = now;
    while (engine.nextHoof < now + 0.6) {
      tone(360 + Math.random() * 80, engine.nextHoof - now, 0.05, { type: "triangle", vol: 0.018 * level });
      engine.nextHoof += 0.2 + Math.random() * 0.2;
    }
  }
}

// ---------------------------------------------------------------- station announcements
// A chime, then a voice: "Nästa: Slussen". A Swedish voice if the browser has one.
let announceOn = true;
export function setAnnouncements(on) { announceOn = on; }
export function announce(text) {
  if (!ctx || !announceOn || isMuted()) return;
  play("announce");
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    const sv = voices.find((v) => /^sv/i.test(v.lang));
    if (sv) u.voice = sv;
    u.lang = sv?.lang ?? "sv-SE";
    u.rate = 0.95;
    u.volume = Math.min(1, volume * 0.9);
    setTimeout(() => { synth.cancel(); synth.speak(u); }, 650);
  } catch {}
}

// ---------------------------------------------------------------- the city around the view
// Motors humming past, wheels squealing round a curve, doors hissing open, gulls over the water,
// a boat's horn now and then, waves against the quay and birds in the parks.
let scape = null, cityVol = 1;
/** Settings: how loud the city sounds are (1 full, 0.4 quiet, 0 off). */
export function setCityVolume(v) { cityVol = v; }
function brownBuffer(sec = 2, gainK = 3.5) {
  const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * gainK; }
  seamless(d);
  return buf;
}
/** White-ish noise for rain: a hiss with a little crackle of drops in it. */
function rainBuffer(sec = 3) {
  const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5 + (Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 2.2 : 0);
  seamless(d);
  return buf;
}
function looped(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }
function filt(type, freq, q = 1) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; }
function gainNode(v = 0) { const g = ctx.createGain(); g.gain.value = v; return g; }
function makeScape() {
  const out = gainNode(1);
  out.connect(master);
  // electric motor: two detuned saws through a narrow band, rising in pitch with speed
  const whine = gainNode(0);
  const wf = filt("bandpass", 600, 5);
  const w1 = ctx.createOscillator(), w2 = ctx.createOscillator();
  w1.type = w2.type = "sawtooth";
  w1.frequency.value = 220; w2.frequency.value = 331;
  w1.connect(wf); w2.connect(wf); wf.connect(whine).connect(out);
  w1.start(); w2.start();
  // diesel: a lumpy low square and brown noise
  const diesel = gainNode(0);
  const d1 = ctx.createOscillator();
  d1.type = "square"; d1.frequency.value = 38;
  d1.connect(filt("lowpass", 160)).connect(diesel);
  looped(brownBuffer()).connect(filt("lowpass", 300)).connect(diesel);
  diesel.connect(out);
  d1.start();
  // wheel squeal: a thin high tone that wobbles
  const squeal = gainNode(0);
  const sq = ctx.createOscillator(), lfo = ctx.createOscillator(), lfoG = gainNode(60);
  sq.type = "sine"; sq.frequency.value = 3150;
  lfo.frequency.value = 7.5;
  lfo.connect(lfoG).connect(sq.frequency);
  sq.connect(squeal).connect(out);
  sq.start(); lfo.start();
  // water lapping at the quay: soft noise that swells and falls
  const water = gainNode(0), swell = gainNode(0.5), swellLfo = ctx.createOscillator(), swellDepth = gainNode(0.5);
  swellLfo.frequency.value = 0.23;
  swellLfo.connect(swellDepth).connect(swell.gain);
  looped(brownBuffer(3, 4)).connect(filt("bandpass", 520, 0.6)).connect(swell).connect(water).connect(out);
  swellLfo.start();
  // rain: a soft hiss over the city; in the cab, a duller drumming on the roof
  const rain = gainNode(0), roof = gainNode(0);
  const rainSrc = looped(rainBuffer());
  rainSrc.connect(filt("highpass", 900, 0.5)).connect(filt("lowpass", 6500, 0.5)).connect(rain).connect(out);
  rainSrc.connect(filt("bandpass", 1300, 0.9)).connect(roof).connect(out);
  return { out, whine, w1, w2, wf, diesel, d1, squeal, water, rain, roof, nextGull: 0, nextBird: 0, nextHorn: 0 };
}
/** An oscillator gliding through `freqs`, with a quick attack and a decay, into the city mix. */
function chirp(at, dur, freqs, { type = "sine", vol = 0.03, cut = 0 } = {}) {
  const t0 = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freqs[0], t0);
  freqs.slice(1).forEach((f, k) => o.frequency.exponentialRampToValueAtTime(f, t0 + (dur * (k + 1)) / (freqs.length - 1)));
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.03, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (cut) o.connect(filt("lowpass", cut)).connect(g); else o.connect(g);
  g.connect(scape.out);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}
/** A short burst of filtered noise into the city mix: hiss, rumble or clack. */
function burst(at, dur, vol, type, freq, q = 1) {
  const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(filt(type, freq, q)).connect(gainNode(vol)).connect(scape.out);
  src.start(ctx.currentTime + at);
}
// a herring gull: "kyow-kyow-kyow", each cry swooping up then sliding down
function gull(vol) {
  const base = 1050 + Math.random() * 450, n = 2 + Math.floor(Math.random() * 3);
  let at = 0;
  for (let k = 0; k < n; k++) {
    const dur = 0.22 + Math.random() * 0.12;
    chirp(at, dur, [base * 0.85, base * 1.45, base * 0.7], { type: "triangle", vol: vol * 0.05 });
    chirp(at, dur, [base * 1.7, base * 2.9, base * 1.4], { vol: vol * 0.012 }); // the raspy overtone
    at += dur + 0.06 + Math.random() * 0.12;
  }
}
// a small bird: a run of quick high tweets
function birdsong(vol) {
  const base = 3200 + Math.random() * 1800, n = 3 + Math.floor(Math.random() * 5);
  let at = 0;
  for (let k = 0; k < n; k++) {
    const up = Math.random() < 0.5;
    chirp(at, 0.07, up ? [base, base * 1.35] : [base * 1.3, base * 0.9], { vol: vol * 0.018 });
    at += 0.09 + Math.random() * 0.05;
  }
}
// a boat's horn far off across the water
function shipHorn(vol) {
  for (const f of [110, 138]) chirp(0, 1.8, [f, f * 0.99], { type: "sawtooth", vol: vol * 0.03, cut: 520 });
}
/**
 * Called a few times a second with what's around the view (from the renderer), or null to
 * fade everything out (paused, a menu open).
 */
export function setSoundscape(s, era = 4) {
  if (!ctx || !master) return;
  if (!scape) scape = makeScape();
  const now = ctx.currentTime, k = isMuted() ? 0 : cityVol;
  const set = (node, v, tc = 0.25) => node.gain.setTargetAtTime(v, now, tc);
  if (!s || !k) { for (const n of [scape.whine, scape.diesel, scape.squeal, scape.water, scape.rain, scape.roof]) set(n, 0); return; }
  // motors: older electric motors growl lower; in the cab you sit right on top of it
  const cab = s.cab ? 1.4 : 1;
  const base = era === 1 ? 140 : era === 2 ? 180 : era === 3 ? 220 : 260;
  const f = base + s.pitch * base * 2.2;
  scape.w1.frequency.setTargetAtTime(f, now, 0.3);
  scape.w2.frequency.setTargetAtTime(f * 1.5, now, 0.3);
  scape.wf.frequency.setTargetAtTime(f * 2.4, now, 0.3);
  set(scape.whine, k * s.whine * 0.022 * cab);
  set(scape.diesel, k * s.diesel * 0.07 * cab);
  scape.d1.frequency.setTargetAtTime(34 + s.diesel * 14, now, 0.4);
  set(scape.squeal, k * s.squeal * 0.012, s.squeal > 0 ? 0.08 : 0.2);
  // the harbour: waves, gulls by day, a boat's horn now and then
  set(scape.water, k * Math.min(1, s.water * 1.6) * 0.05, 0.8);
  const wet = s.rain ?? 0;
  set(scape.rain, k * wet * (s.cab ? 0.018 : 0.05), 1.2);
  set(scape.roof, k * wet * (s.cab ? 0.07 : 0), 0.6);
  const day = s.night < 0.5;
  if (s.water > 0.15 && day && wet < 0.4 && now > scape.nextGull) {
    if (scape.nextGull) gull(k * Math.min(1, s.water * 1.8));
    scape.nextGull = now + 3 + (Math.random() * 9) / Math.min(1, s.water * 2);
  }
  if (s.water > 0.3 && now > scape.nextHorn) {
    if (scape.nextHorn) shipHorn(k * Math.min(1, s.water));
    scape.nextHorn = now + 40 + Math.random() * 60;
  }
  // parks and courtyards: birds by day, in spring most, none in the snow
  const birds = ({ spring: 1, summer: 0.8, autumn: 0.35, winter: 0 }[s.season] ?? 0.5) * (wet > 0.3 ? 0 : 1); // and none in the rain
  if (s.green > 0.08 && day && birds && now > scape.nextBird) {
    if (scape.nextBird) birdsong(k * Math.min(1, s.green * 2.5));
    scape.nextBird = now + (2 + Math.random() * 6) / birds;
  }
  // doors near the view
  for (const d of s.doors ?? []) doorSound(d, k);
}
/**
 * Doors: a hiss and a thud as power doors open; a warning beep, then a hiss and a thud as they
 * shut. The old trams' doors just clack.
 */
function doorSound(d, k) {
  const v = k * Math.min(1, d.vol);
  if (v < 0.02) return;
  if (d.manual) {
    burst(0, 0.05, v * 0.08, "highpass", 1800);
    chirp(0, 0.08, [220, 150], { type: "triangle", vol: v * 0.03 });
    return;
  }
  if (d.open) {
    burst(0, 0.4, v * 0.07, "bandpass", 2600, 0.8); // the air
    burst(0.05, 0.35, v * 0.05, "lowpass", 380); // the doors rolling
    chirp(0.36, 0.09, [150, 95], { type: "triangle", vol: v * 0.03 });
    if (d.kind === "bus") burst(0, 0.25, v * 0.05, "bandpass", 4200, 1.5); // the bus kneels: pssht
    return;
  }
  // closing: a warning first
  const beeps = d.kind === "metro" || d.kind === "train" ? [1900, 1900, 1900] : d.kind === "tram" ? [1500, 1500] : [880];
  beeps.forEach((f, i) => chirp(i * 0.16, 0.1, [f, f * 1.001], { type: "square", vol: v * 0.012, cut: 4000 }));
  const at = beeps.length * 0.16 + 0.05;
  burst(at, 0.3, v * 0.06, "bandpass", 2400, 0.8);
  burst(at + 0.04, 0.3, v * 0.05, "lowpass", 380);
  chirp(at + 0.3, 0.1, [130, 80], { type: "triangle", vol: v * 0.045 });
}
/** Tilt a noise loop so its end meets its start: no click each time it wraps round. */
function seamless(d) {
  const n = d.length, step = d[n - 1] - d[0];
  for (let i = 0; i < n; i++) d[i] -= step * (i / (n - 1));
}
