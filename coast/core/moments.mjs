import { RATE } from './step.mjs';
import { BYTES, DYNAMICS, FORMULA_77, RESET, decode } from './tape.mjs';
import { clamp } from './math.mjs';

// Positions in the films are zero-based frame numbers at 60 fps. The
// first picture follows two physics ticks, including the starting lights.
// These recordings are finite, versioned build assets. A URL can
// select a recording and a frame, never a path or a set of live commands.
export const MOMENTS = [
  {
    id: 'sprint',
    code: 1,
    title: 'The last pass',
    place: 'Cliff Road',
    mode: 'sprint',
    seed: 77,
    wet: false,
    sky: 'sunrise',
    scheme: 0,
    frame: 7896,
    count: 20991,
    time: 170.9592071022881,
    note: 'One car ahead. Pass Sunny on the gravel and hold the lead to the flag.',
  },
  {
    id: 'wet',
    code: 2,
    title: 'Rain on the headlands',
    place: 'Point Bonita',
    mode: 'sprint',
    seed: 77,
    wet: true,
    sky: 'dusk',
    scheme: 0,
    frame: 5382,
    count: 23613,
    time: 192.81236259172053,
    note: 'Follow the spray out onto gravel. Close the gap before the road drops away.',
  },
  {
    id: 'onboard',
    code: 3,
    title: 'Catch Oscar',
    place: 'Fort Point',
    mode: 'trial',
    seed: 770707,
    wet: false,
    sky: 'fog',
    scheme: 1,
    frame: 840,
    count: 16480,
    time: 133.5301433799802,
    note: 'Watch the boards. Brake under the bridge and chase Oscar’s ghost.',
  },
  {
    id: 'yarn',
    code: 4,
    title: 'Return to sender',
    place: 'Point Bonita',
    mode: 'sprint',
    gp: true,
    items: true,
    level: 1,
    seed: 7788,
    wet: false,
    sky: 'sunrise',
    scheme: 0,
    frame: 3645,
    count: 12975,
    time: 103.93192585582436,
    note: 'Bravo has fired a ball of yarn. Swat it back on the gravel, then chase the podium.',
  },
];
export const atFrame = (f) => Math.round(((f + 1) * RATE) / 60);
export const momentAt = (hash) => {
  const found = /^#drive=([a-z]{3,8})\.(\d{1,5})$/.exec(hash);
  if (!found) return null;
  const reel = MOMENTS.find((m) => m.id === found[1]);
  return reel && +found[2] < Math.ceil(reel.count / (RATE / 60)) + 120 ? { reel, frame: +found[2] } : null;
};
export const filmHeader = (m) => [75, 67, 77, 49, RATE, BYTES, m.gp ? DYNAMICS : FORMULA_77, m.code];
export function filmRange(s, frame) {
  const { from, end } = s.window;
  return clamp(atFrame(frame), from, end);
}

// Run the entire prefix with the normal solver, start logic, opponents,
// surface memory and timing beams. Leave the last half second available to
// the player. The protected run-up takes two seconds, like regular rewind.
export async function screenRun(s, m, bytes, yieldFrame) {
  const { race: r, tape, history, log } = s,
    header = filmHeader(m);
  if (
    !MOMENTS.includes(m) ||
    r.gp !== !!m.gp ||
    !!r.items !== !!m.items ||
    r.mode !== m.mode ||
    r.seed !== m.seed ||
    r.wet !== m.wet ||
    r.level !== (m.level ?? 0) ||
    tape.count ||
    !(bytes instanceof Uint8Array) ||
    bytes.length !== header.length + m.count * BYTES ||
    header.some((v, i) => v !== bytes[i])
  )
    throw Error('Wrong moment recording');
  const view = new DataView(bytes.buffer, bytes.byteOffset + header.length, bytes.byteLength - header.length);
  const stop = m.count - RATE / 2;
  const cmd = {},
    chosen = { ...r.player.aids };
  history.full = true;
  s.moment = m;
  for (let i = 0; i < stop; i++) {
    history.before(s);
    if (decode(r.player.aids, cmd, view, i * BYTES, !!m.items) & RESET) throw Error('Recovery in moment');
    tape.advance(r, cmd);
    log.tick(r);
    if (i % 120 === 119 && yieldFrame) await yieldFrame((i + 1) / stop);
  }
  if (!r.live || !log.now.clean || r.you.penalty || !s.window) throw Error('Moment could not be replayed');
  // The next rewind chooses the player's aids. Every recorded command
  // still uses the original aids until the exact moment of the handover.
  Object.assign(r.player.aids, chosen);
  return s;
}
