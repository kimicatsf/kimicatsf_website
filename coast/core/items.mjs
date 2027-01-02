// Fixed-step pocket, projectile, hazard and counter simulation. All
// distances are road metres, including the wrap at the dirt-to-tar seam.
import { DT, RATE } from './step.mjs';
import { approach, clamp, delta, smooth, wrap, mix } from './math.mjs';
import {
  YARN,
  ZOOM,
  GUARD,
  MILK,
  PULSE,
  LASER,
  EMPTY,
  PARRY,
  RELOAD,
  BOOST_TIME,
  SHIELD_TIME,
  IMMUNE,
  REACH,
  RANGE,
  event,
  racing,
  lock,
  incoming,
  nearest,
} from './pickups.mjs';

const { abs, min, max, sign, hypot } = Math;
const powers = [0, 1.15, 0, 0, 1.64, 0.91, 0.85];
const life = [0, 6, 0, 0, 14, 0.68, 1.05];
const vulnerable = (r, i) => racing(r, i) && r.items.pockets[i].immune <= r.ticks;

function launch(r, i, kind, target = -1, returns = 0, rear = false) {
  const f = r.pack[i].frame;
  const dir = target < 0 ? (rear ? -1 : 1) : sign(delta(f.s, r.pack[target].frame.s, r.road.length)) || 1;
  const e = event(r, 'cast', i, kind, f, target);
  const s = kind === MILK ? wrap(f.s - 3.69, r.road.length) : f.s;
  const a = {
    id: e.id,
    owner: i,
    kind,
    target,
    dir,
    returns,
    from: r.ticks,
    until: r.ticks + Math.round(life[kind] * RATE),
    s,
    d: f.d,
    prev: s,
    side: f.d,
    travel: 0,
    hit: 0,
    strikes: 0,
    speed: 0,
    radius: 0,
    velocity: 0,
  };
  if (kind === YARN) {
    const gap = target >= 0 ? abs(delta(s, r.pack[target].frame.s, r.road.length)) : 0;
    const pace = target >= 0 ? r.pack[target].speed : r.pack[i].speed;
    // Launch slowly enough to read the warning at close range. A backward
    // shot waits above the road before travelling toward a chasing car.
    a.speed = dir === 1 ? min(125, pace + clamp(23 + gap * 0.273, 23, 69)) : min(66, 18 + gap * 0.27);
    a.arm = r.ticks + Math.round(RATE * clamp(0.57 - gap / 114, 0.08, 0.48));
    a.lost = false;
  }
  r.items.objects.push(a);
  return a;
}

function block(r, i, kind, owner, bat = false) {
  const p = r.items.pockets[i];
  p.blocks++;
  if (bat) p.returns++;
  else p.shield = 0;
  p.parry = 0;
  p.immune = r.ticks + RATE;
  event(r, bat ? 'return' : 'block', i, kind, r.pack[i].frame, owner);
}

// A hit adds a temporary opposing force. A slick also softens contact
// shear. No input is inverted or locked, and contact never teleports a car.
function strike(r, a, i) {
  const p = r.items.pockets[i];
  if (i === a.owner || !racing(r, i) || a.hit & (1 << i)) return false;
  a.hit |= 1 << i;
  const bat = a.kind === YARN && p.parry > r.ticks;
  if (bat || p.shield > r.ticks) {
    block(r, i, a.kind, a.owner, bat);
    if (a.kind === YARN && a.returns < 2 && racing(r, a.owner)) launch(r, i, YARN, a.owner, a.returns + 1);
    return true;
  }
  if (!vulnerable(r, i)) return true;
  p.duration = Math.round(powers[a.kind] * RATE);
  p.hurt = r.ticks + p.duration;
  p.kind = a.kind;
  p.immune = p.hurt + IMMUNE;
  p.taken++;
  r.items.pockets[a.owner].hits++;
  const result = event(r, 'hit', i, a.kind, r.pack[i].frame, a.owner);
  result.combo = ++a.strikes;
  return true;
}

export function use(r, i, rear = false) {
  if (!r.live || !racing(r, i)) return false;
  const p = r.items.pockets[i],
    kind = p.held,
    now = r.ticks;
  if (!kind) {
    if (p.cool > now || p.shield > now) return false;
    p.parry = now + PARRY;
    p.cool = now + RELOAD;
    event(r, 'swat', i, EMPTY);
    return true;
  }
  p.held = EMPTY;
  p.usedAt = now;
  p.fired++;
  if (kind === ZOOM) {
    p.energy = BOOST_TIME;
    p.boostAt = now;
    event(r, 'cast', i, kind);
  } else if (kind === GUARD) {
    p.shield = now + SHIELD_TIME;
    p.parry = 0;
    event(r, 'cast', i, kind);
  } else {
    launch(r, i, kind, lock(r, i, kind, rear), 0, rear && (kind === LASER || kind === YARN));
  }
  return true;
}

// The string follows a moving target around the cheek stripes. A sphere
// can be intercepted by a closer car. Guidance falls away in the final
// metres so a committed dodge or a swat can beat the shot.
function yarn(r, a) {
  const { length } = r.road,
    car = r.pack[a.owner];
  if (r.ticks < a.arm) {
    const frame = car.frame;
    // Carry the ball above the launcher until release. Starting it on the
    // road would let it be overtaken before the countdown had run out.
    a.d = frame.d;
    a.s = frame.s;
    return;
  }
  if (!a.lost && !racing(r, a.target)) a.target = nearest(r, a.owner, a.dir, 300);
  if (a.target >= 0) {
    const other = r.pack[a.target],
      f = other.frame;
    const gap = a.dir * delta(a.s, f.s, length);
    if (gap > 0) {
      const rate = clamp(20 + gap * 0.3, 21, 67);
      a.speed = approach(a.speed, clamp(a.dir * other.u + rate, 23, 130), DT * 96);
      const chase = clamp((f.d - a.d) * 5.1, -22, 22);
      if (gap > 10) a.velocity = approach(a.velocity, chase, DT * 112);
      else a.velocity = approach(a.velocity, 0, DT * 95);
    } else {
      a.target = -1;
      a.lost = true;
    }
  }
  if (a.target < 0) a.velocity = approach(a.velocity, 0, DT * 60);
  const ds = a.speed * DT;
  a.s = wrap(a.s + ds * a.dir, length);
  a.travel += ds;
  a.d = clamp(a.d + a.velocity * DT, -5.63, 5.63);
  for (let i = 0; i < r.pack.length; i++) {
    if (i === a.owner || !racing(r, i)) continue;
    const f = r.pack[i].frame;
    if (abs(delta(a.s, f.s, length)) <= 2.78 && abs(f.d - a.d) < 1.69 && strike(r, a, i)) {
      a.dead = true;
      return;
    }
  }
  if (a.travel > 515) a.dead = true;
}

// Use one volume for graphics and collision. Pulses travel both ways.
// The dot travels down the driver's lane and can rake across an opponent
// when the firing car changes lane during the sweep.
export function reach(a, tick) {
  const age = (tick - a.from) * DT;
  if (a.kind === MILK) return 1.56 * smooth(0.065, 0.44, age);
  if (a.kind === LASER) return RANGE * smooth(0, 0.36, age);
  return REACH * (1 - (1 - clamp(age / 0.68, 0, 1)) ** 2);
}
function wave(r, a) {
  const f = r.pack[a.owner].frame;
  if (a.kind === LASER) {
    a.s = f.s;
    a.d = f.d;
  }
  a.radius = reach(a, r.ticks);
  const inside = (p, w) => {
    const dist = delta(a.s, p.s, r.road.length) * a.dir;
    if (a.kind === PULSE) return hypot(dist, p.d - a.d) <= a.radius + w;
    return dist >= 1.8 && dist <= a.radius + w && abs(p.d - a.d) < w + 0.975;
  };
  for (let i = 0; i < r.pack.length; i++) if (inside(r.pack[i].frame, 0.965)) strike(r, a, i);
  for (const hazard of r.items.objects) {
    if (hazard.owner === a.owner || hazard.dead || !(hazard.kind === YARN || hazard.kind === MILK)) continue;
    if (!inside(hazard, hazard.kind === YARN ? 0.63 : 1.41)) continue;
    hazard.dead = true;
    event(r, 'clear', a.owner, hazard.kind, hazard, hazard.owner);
  }
}
function spill(r, a) {
  const radius = (a.radius = reach(a, r.ticks));
  if (!radius) return;
  for (let i = 0; i < r.pack.length; i++) {
    const f = r.pack[i].frame;
    if (abs(delta(a.s, f.s, r.road.length)) > 2.6 * radius || abs(f.d - a.d) > radius + 0.79) continue;
    if (strike(r, a, i)) {
      a.dead = true;
      break;
    }
  }
}

// Rivals race for the same visible gates. They can track approaching
// threats, nearby cars and their own planned braking point. No access
// to the player's inputs. Stagger decisions to avoid simultaneous fire.
function decide(r, i, p) {
  if ((r.ticks + i * 3) % 13 !== 0 || !racing(r, i)) return;
  const a = p.held,
    warning = incoming(r, i);
  if (warning && warning.seconds < 0.66) {
    if (a === GUARD || a === PULSE) {
      use(r, i);
      return;
    }
    if (!a && p.reaction < 0.076 + 0.147 * r.level && warning.seconds < 0.319) use(r, i);
  }
  if (!a || p.decision > r.ticks || p.hurt > r.ticks) return;
  const age = (r.ticks - p.since) * DT;
  const c = r.pack[i],
    f = c.frame;
  const closing = p.gate ? p.gate.at - r.reports[i].distance : Infinity;
  const late = closing < max(18, c.speed * 1.34) || r.laps * r.road.length - r.reports[i].distance < 120;
  // Don't carry a short-range weapon all lap when stranded off the back.
  // Spend it near the next gate, just as a player can make room for a pin.
  if (late && a !== ZOOM && age > 2.27 && r.order[0].distance - r.reports[i].distance > 130) {
    use(r, i);
    return;
  }
  if (a === GUARD) {
    if (age > 4.85 || late) use(r, i);
    return;
  }
  if (a === ZOOM) {
    const plan = r.drivers[i].plan;
    const flow = plan.at(f.s + max(28, c.speed * 1.59));
    if (c.u > 8 && c.brake < 0.045 && c.throttle > 0.09 && flow.speed > c.speed * 0.945 && !p.energy)
      use(r, i);
    return;
  }
  if (a === MILK) {
    if (nearest(r, i, -1, 165) >= 0 && (age > 2.46 || late)) use(r, i);
    return;
  }
  const target = lock(r, i, a);
  if (a === PULSE) {
    if (nearest(r, i, 1, REACH * 0.85) >= 0 || nearest(r, i, -1, REACH * 0.89) >= 0) use(r, i);
  } else if (target >= 0 && vulnerable(r, target)) {
    // Let an opponent finish a recovery. Delay a rearward shot so a
    // pursuing car has an opportunity to get alongside.
    const gap = delta(f.s, r.pack[target].frame.s, r.road.length);
    if (gap < 0 && !late && age < 4 + p.aggression * 1.9) return;
    if (!target && r.level === 0 && r.time < 10) return;
    if (gap > 0 || gap < -17) use(r, i);
  }
}

function power(c, p, now) {
  const dt = p.hurt - now;
  c.snag = dt > 0 ? smooth(0, 11, p.duration - dt) * smooth(0, p.duration * 0.56, dt) : 0;
  c.slick = p.kind === MILK ? c.snag : 0;
  if (c.slick) c.snag *= 0.46;
  const pedal = c.throttle * (1 - c.brake) * (1 - c.hand);
  c.jet = p.energy > 0 ? smooth(0, 16, now - p.boostAt) * smooth(0, 38, p.energy) * (1 - c.snag) : 0;
  if (p.energy > 0) p.energy = max(0, p.energy - mix(0.231, 1, pedal));
}
export function resetPocket(r, i) {
  const c = r.pack[i],
    p = r.items.pockets[i];
  p.shield = p.parry = p.energy = p.hurt = 0;
  p.held = EMPTY;
  c.jet = c.snag = c.slick = 0;
}
export function raceItemsTick(r, fire, rear = false) {
  const items = r.items,
    now = r.ticks;
  const { pockets, objects, events } = items;
  while (events.length && events[0].tick < now - 2.5 * RATE) events.shift();
  if (now < 0) return;
  if (!r.live) {
    for (let i = 0; i < pockets.length; i++) resetPocket(r, i);
    objects.length = 0;
    return;
  }
  if (fire) use(r, 0, rear);
  for (let i = 1; i < pockets.length; i++) decide(r, i, pockets[i]);
  // Apply pulse and beam interception before a projectile can land.
  const n = objects.length;
  for (let k = 0; k < n; k++) {
    const a = objects[k];
    a.prev = a.s;
    a.side = a.d;
    if (now >= a.until) a.dead = true;
    if (!a.dead && (a.kind === PULSE || a.kind === LASER)) wave(r, a);
  }
  for (let k = 0; k < n; k++) {
    const a = objects[k];
    if (a.dead) continue;
    if (a.kind === YARN) yarn(r, a);
    if (a.kind === MILK) spill(r, a);
  }
  for (let k = objects.length - 1; k >= 0; k--) if (objects[k].dead) objects.splice(k, 1);
  for (let i = 0; i < pockets.length; i++) {
    if (r.reports[i].finish) resetPocket(r, i);
    else power(r.pack[i], pockets[i], now);
  }
}
