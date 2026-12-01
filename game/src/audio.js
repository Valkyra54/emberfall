// Sound, synthesised: no audio files, no network. A tiny WebAudio synth
// with one helper per sound — chop, pickup, fire crackle, wolf growl, night
// drone, beacon chime. Silent until the first user gesture creates the
// context, and silent in screenshot mode.
let ctx = null;
let master = null;
let crackleTimer = null;

/** Create (or reuse) the audio context after a user gesture. */
export function ensureAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** A short oscillator blip with an exponential decay envelope. */
function blip(freq, dur, type, vol, slideTo) {
  if (!ctx || !master) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // Audio is decoration: never let a synth error break the game.
  }
}

/** Filtered noise burst: the thock of an axe, the rustle of a pickup. */
function noiseBurst(dur, vol, freq) {
  if (!ctx || !master) return;
  try {
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  } catch {
    // Audio is decoration: never let a synth error break the game.
  }
}

export function sfxChop() { noiseBurst(0.09, 0.5, 900); blip(140, 0.08, 'triangle', 0.25, 70); }
export function sfxPickup() { blip(660, 0.09, 'sine', 0.3, 990); }
export function sfxEat() { blip(320, 0.12, 'sine', 0.3, 180); }
export function sfxCraft() { blip(440, 0.12, 'triangle', 0.3, 660); blip(660, 0.16, 'triangle', 0.25, 880); }
export function sfxError() { blip(160, 0.18, 'square', 0.2, 110); }
export function sfxGrowl() { blip(90, 0.5, 'sawtooth', 0.35, 55); noiseBurst(0.4, 0.2, 300); }
export function sfxBite() { noiseBurst(0.12, 0.6, 500); blip(120, 0.15, 'square', 0.3, 60); }
export function sfxBeacon() {
  blip(523, 0.5, 'sine', 0.3);
  setTimeout(() => blip(659, 0.5, 'sine', 0.3), 180);
  setTimeout(() => blip(784, 0.9, 'sine', 0.35), 360);
}
/** The rescue fanfare: a rising major arpeggio over the beacon chime. */
export function sfxWin() {
  sfxBeacon();
  setTimeout(() => blip(1046, 0.7, 'sine', 0.3), 540);
  setTimeout(() => blip(1318, 1.0, 'sine', 0.28), 720);
}
export function sfxNight() { blip(55, 1.2, 'sine', 0.22, 48); }

/** Fire crackle: a slow random patter while the campfire burns. */
export function startCrackle() {
  if (!ctx || crackleTimer !== null) return;
  crackleTimer = window.setInterval(() => {
    if (Math.random() < 0.6) noiseBurst(0.03 + Math.random() * 0.04, 0.12, 2400);
  }, 140);
}
export function stopCrackle() {
  if (crackleTimer !== null) {
    window.clearInterval(crackleTimer);
    crackleTimer = null;
  }
}
