import { raceItems } from './pickups.mjs';

// Independent of the graphics context. A driver can change graphics
// settings or read the controls before the first world finishes loading.
export const SEATS = ['chase', 'low', 'driver', 'hood', 'bumper'];
export const CAMERA_NAMES = ['Chase', 'Close', 'Cockpit', 'T-cam', 'Nose'];
export const LOOKS = ['Outside', 'Front wing', 'Rear wing', 'Helmet', 'Cockpit', 'Co-driver'];
export const NOSE = LOOKS.indexOf('Front wing');
export const LID = LOOKS.indexOf('Helmet');
export const COCKPIT = LOOKS.indexOf('Cockpit');
export const KITTEN = LOOKS.indexOf('Co-driver');
export const steers = (look) => look === NOSE || look === COCKPIT;
export const turns = (look) => look === 0 || look === LID;
export const QUALITIES = ['auto', 'ultra', 'sport', 'lite'];
export const WEATHER = ['fog', 'sunrise', 'day', 'dusk'];
export const RIVALS = [1, 2, 7, 'best', 'solo'];
export const cycles = {
  seat: SEATS,
  quality: QUALITIES,
  sky: WEATHER,
  steering: ['sport', 'direct', 'wheel'],
  level: [0, 1, 2],
  hud: ['full', 'grip', 'slim', 'off'],
  touch: ['auto', 'on', 'off'],
  lesson: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  rival: RIVALS,
};
export const detailed = (p) => p.hud === 'full' || p.hud === 'grip';

export function advance(list, key, sign = 1) {
  const n = list.length,
    at = list.indexOf(key);
  return list[at < 0 ? 0 : (((at + sign) % n) + n) % n];
}

export const defaults = Object.freeze({
  sky: 'fog',
  wet: false,
  seat: 'chase',
  quality: 'auto',
  level: 0,
  items: true,
  rival: 1,
  lesson: 0,
  steering: 'sport',
  tc: true,
  abs: true,
  esc: true,
  auto: true,
  braking: false,
  guide: true,
  imperial: true,
  reduced: false,
  blur: 0.76,
  touch: 'auto',
  vibration: 0.68,
  hud: 'full',
  volume: 0.77,
  engine: 1,
  effects: 1,
  ambient: 1,
  muted: false,
});

export function preferences(data, reduced = false) {
  const result = { ...defaults, reduced };
  for (const [k, def] of Object.entries(defaults)) {
    const value = data?.[k];
    if (cycles[k]) {
      if (cycles[k].includes(value)) result[k] = value;
    } else if (typeof def === 'boolean') {
      if (typeof value === 'boolean') result[k] = value;
    } else if (Number.isFinite(value) && value >= 0 && value <= 1) result[k] = value;
  }
  return result;
}

export function setup(mode, p, scheme) {
  const { level, steering, braking, tc, abs, esc, auto, lesson } = p;
  const weather = p.wet ? { wet: true } : {};
  return {
    mode,
    gp: true,
    items: raceItems(mode) && p.items,
    scheme,
    level,
    steering,
    braking,
    lesson,
    ...weather,
    aids: { tc, abs, esc, auto },
  };
}

// Let changes take effect while paused. The same commands and aid bits
// still go to the tape. A rolling run has a reference-driven lead-in,
// so keep the new aid settings for the handover, out of its inputs.
export const driving = ['steering', 'auto', 'braking', 'abs', 'tc', 'esc', 'guide'];
export const vision = ['seat', 'quality', 'hud', 'imperial', 'touch', 'blur', 'reduced'];
export const mix = ['volume', 'engine', 'effects', 'ambient', 'vibration'];

export function tune(session, p, key) {
  if (!session || session.replay || session.race.finished) return;
  const { race: r } = session;
  if (key === 'steering') session.steering = p.steering;
  if (key === 'braking') {
    session.braking = p.braking;
    if (r.ticks <= 0) session.usedCoach = p.braking;
  }
  if (['auto', 'abs', 'tc', 'esc'].includes(key)) {
    const next = session.runUp?.chosen ?? (r.rolling && r.ticks <= 0 ? session.practice.aids : r.player.aids);
    next[key] = p[key];
  }
}
