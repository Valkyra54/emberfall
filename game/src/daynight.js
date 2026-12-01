// The clock: day 100 s, dusk 20 s, night 30 s, five days to the rescue.
// Weather is particles only — rain, fog and falling embers change the mood,
// never the rules.
import { DAY_LENGTH, DAY_PARTS, DAYS_TO_WIN } from './config.js';

/** Fresh clock: morning of Day 1. */
export function createClock() {
  return { day: 1, time: 0, phase: 'day', phaseT: 0, totalDays: DAYS_TO_WIN };
}

/** Advance the clock one step; returns 'dusk' / 'night' / 'dawn' on change. */
export function stepClock(clock, dt) {
  clock.time += dt;
  if (clock.time >= DAY_LENGTH) {
    clock.time -= DAY_LENGTH;
    clock.day += 1;
    clock.phase = 'day';
    clock.phaseT = 0;
    return 'dawn';
  }
  const phase = clock.time < DAY_PARTS.day ? 'day'
    : clock.time < DAY_PARTS.day + DAY_PARTS.dusk ? 'dusk' : 'night';
  if (phase !== clock.phase) {
    clock.phase = phase;
    clock.phaseT = 0;
    return phase === 'dusk' ? 'dusk' : 'night';
  }
  clock.phaseT += dt;
  return null;
}

/** 0 = full daylight, 1 = deepest night. Dusk ramps in, night ramps out. */
export function darknessLevel(clock) {
  if (clock.phase === 'day') return 0;
  if (clock.phase === 'dusk') return Math.min(1, clock.phaseT / DAY_PARTS.dusk) * 0.55;
  const intoNight = clock.phaseT / DAY_PARTS.night;
  if (intoNight < 0.15) return 0.55 + (intoNight / 0.15) * 0.45;
  if (intoNight > 0.85) return 1 - ((intoNight - 0.85) / 0.15) * 0.45;
  return 1;
}

/** Fraction of the current day that has passed, for the sun–moon dial. */
export function dayProgress(clock) {
  return clock.time / DAY_LENGTH;
}

/** True after dark: dusk or night, when the dark starts to bite. */
export function isNight(clock) {
  return clock.phase === 'dusk' || clock.phase === 'night';
}
