import { clamp, delta, randomStream, wrap } from './math.mjs';
import { RATE } from './step.mjs';

// The paper symbols on the bells, HUD and control sheet share these ids.
// Only an explicit button press spends a pickup. One slot per car.
export const EMPTY = 0,
  YARN = 1,
  ZOOM = 2,
  GUARD = 3,
  MILK = 4,
  PULSE = 5,
  LASER = 6;
export const ITEMS = [
  {
    name: 'Swat',
    verb: 'Bat it back',
    color: '#FFF6E5',
    tip: 'Empty paws? Tap just before a yarn ball hits to send it back.',
  },
  {
    name: 'Yarn Ball',
    verb: 'Launch',
    color: '#FF86AC',
    tip: 'Homes in around turns. Swerve late or swat it back.',
  },
  {
    name: 'Zoomies',
    verb: 'Boost',
    color: '#FFC34E',
    tip: 'Extra thrust on the throttle. Lift or brake to save some for the exit.',
  },
  {
    name: 'Bubble',
    verb: 'Shield',
    color: '#7FE5CD',
    tip: 'Block one attack for six seconds. A yarn ball bounces back.',
  },
  {
    name: 'Milk Slick',
    verb: 'Spill',
    color: '#B5DFFF',
    tip: 'Drop a slippery puddle behind you. Place it on the racing line.',
  },
  {
    name: 'Purr Pulse',
    verb: 'Blast',
    color: '#C6A5FF',
    tip: 'Send a wave through a tight pack. It also clears milk and yarn.',
  },
  {
    name: 'Red Dot',
    verb: 'Fire',
    color: '#FF7754',
    tip: 'Sweep your lane for a double hit. Look back to aim this or yarn behind you.',
  },
].map((entry, id) => Object.freeze({ ...entry, id }));
export const SHIELD_TIME = 6 * RATE,
  BOOST_TIME = 4 * RATE,
  IMMUNE = 3 * RATE;
export const PARRY = 54,
  RELOAD = 210;
export const REACH = 44,
  RANGE = 246;
export const seconds = (ticks) => ticks / RATE;
export const raceItems = (mode) => mode === 'prix' || mode === 'sprint';

// Stations in metres from the ink seam. Each gate is after an exit or
// on a section where you can set up a line. Aim for ~10 s between gates.
export const BELLS = Object.freeze([1008, 1605, 2136, 2768, 3335, 3558, 3810, 4036, 101, 511]);
const decks = [
  [YARN, PULSE, ZOOM],
  [ZOOM, LASER, MILK],
  [YARN, GUARD, LASER],
  [PULSE, MILK, ZOOM],
  [GUARD, YARN, MILK],
  [ZOOM, PULSE, YARN],
  [MILK, GUARD, LASER],
  [LASER, ZOOM, GUARD],
  [PULSE, YARN, ZOOM],
  [ZOOM, LASER, YARN],
];

export function gateAt(r, next) {
  const slot = next % BELLS.length,
    lap = Math.floor(next / BELLS.length);
  const s = BELLS[slot],
    { length, start } = r.road;
  const at = lap * length + wrap(s - start, length);
  return { s, at, step: Math.min(4.18, r.road.at(s, 0).half * 0.616) };
}

// Each car sees one choice of three per gate per lap. A leader can't
// starve the rest of the grid by driving through every bell. Deal as the
// previous gate is crossed, so a visible symbol never changes on approach.
function deal(r, i, n) {
  const gate = gateAt(r, n);
  const fields = r.reports;
  const margin = fields[i].distance - r.order[0].distance;
  const rng = randomStream(r.seed + 7919 * (n + 1));
  const offset = n === 0 ? 0 : Math.floor(rng() * 3);
  const cards = decks[n % decks.length];
  const row = Array.from({ length: 3 }, (_, k) => cards[(k + offset) % 3]);
  if (n > 0) {
    // A car several seconds back has a useful recovery option. Each
    // result remains a real pickup, still subject to the driver's choice.
    if (margin < -146 && !row.includes(ZOOM)) row[1] = ZOOM;
    if (margin < -300) {
      const k = row.indexOf(ZOOM);
      [row[k], row[1]] = [row[1], row[k]];
    }
  }
  return { ...gate, row };
}

function pocket(r, i) {
  return {
    next: 0,
    gate: deal(r, i, 0),
    held: EMPTY,
    since: -Infinity,
    shield: 0,
    parry: 0,
    cool: 0,
    energy: 0,
    boostAt: -Infinity,
    immune: 0,
    hurt: 0,
    duration: 0,
    kind: EMPTY,
    collected: 0,
    fired: 0,
    hits: 0,
    blocks: 0,
    returns: 0,
    taken: 0,
    found: 0,
    decision: 0,
    reaction: 0,
    aggression: 0,
    usedAt: -Infinity,
  };
}

// Plain data: one clone in a tape keyframe preserves the whole duel.
// No RNG callbacks, renderer handles or wall clock timestamps.
export function paddock(r) {
  return { pockets: r.pack.map((_, i) => pocket(r, i)), objects: [], events: [], serial: 0 };
}
export function event(r, type, i, kind, at = r.pack[i].frame, who = -1) {
  const items = r.items;
  const e = { id: ++items.serial, type, i, kind, who, s: at.s, d: at.d, tick: r.ticks };
  items.events.push(e);
  return e;
}

export function collect(r, i, before) {
  const p = r.items.pockets[i],
    gate = p.gate,
    c = r.pack[i],
    t = r.reports[i];
  if (!gate || t.distance < gate.at || t.distance <= before) return;
  const lane = clamp(Math.round(c.frame.d / gate.step), -1, 1);
  const d = lane * gate.step;
  if (
    !p.held &&
    !c.ghost &&
    !c.staged &&
    !t.finish &&
    c.u > 1 &&
    before <= gate.at &&
    Math.abs(c.frame.d - d) <= gate.step * 0.511
  ) {
    p.held = gate.row[lane + 1];
    p.since = r.ticks;
    p.collected++;
    p.found |= 1 << (p.held - 1);
    const rng = randomStream(r.seed + i * 307 + p.next * 14011);
    p.reaction = rng();
    p.aggression = rng();
    // Give the player a moment to see the first choice and the field
    // room to spread out. Faster opponents commit a little earlier.
    p.decision = r.ticks + Math.round((1.37 + 1.83 * rng() - 0.23 * r.level) * RATE);
    event(r, 'take', i, p.held, { s: gate.s, d });
  }
  p.next++;
  p.gate = p.next >= r.laps * BELLS.length ? null : deal(r, i, p.next);
}

export const racing = (r, i) => i >= 0 && !r.reports[i].finish && !r.pack[i].ghost && !r.pack[i].staged;
export function nearest(r, i, sign = 1, range = Infinity, lane = Infinity) {
  let found = -1;
  const a = r.pack[i].frame;
  for (let j = 0; j < r.pack.length; j++) {
    if (i === j || !racing(r, j)) continue;
    const b = r.pack[j].frame;
    const gap = sign * delta(a.s, b.s, r.road.length);
    if (gap > 0 && gap < range && Math.abs(a.d - b.d) < lane) {
      range = gap;
      found = j;
    }
  }
  return found;
}
export function lock(r, i, kind = r.items.pockets[i].held, rear = false) {
  if (kind !== YARN && kind !== LASER) return -1;
  // Front takes priority, then the rear when leading. A beam is aimed
  // with the steering, so show only cars it would reach in this lane.
  const range = kind === YARN ? 342 : RANGE,
    lane = kind === YARN ? Infinity : 1.94;
  if (rear) return nearest(r, i, -1, range, lane);
  const ahead = nearest(r, i, 1, range, lane);
  return ahead < 0 ? nearest(r, i, -1, range, lane) : ahead;
}
export function incoming(r, i = 0) {
  let soon = Infinity,
    threat = null;
  const car = r.pack[i];
  for (const a of r.items.objects) {
    if (a.kind !== YARN || a.owner === i || a.target !== i) continue;
    const gap = a.dir * delta(a.s, car.frame.s, r.road.length);
    const closing = a.speed - a.dir * car.u;
    const delay = Math.max(0, a.arm - r.ticks) / RATE;
    const eta = delay + Math.max(0, gap - 2.5) / Math.max(1, closing);
    if (gap >= 0 && eta < soon) {
      threat = a;
      soon = eta;
    }
  }
  return threat ? { shot: threat, seconds: soon } : null;
}
