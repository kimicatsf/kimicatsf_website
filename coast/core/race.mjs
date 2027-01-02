import { raceItems, paddock, collect } from './pickups.mjs';
import { raceItemsTick, resetPocket } from './items.mjs';
import { bridge, exposed } from './canopy.mjs';
import { callFlight } from './airshow.mjs';
import { CARS } from './field.mjs';
import { course } from './lessons.mjs';
import { clamp, delta, randomStream, sat } from './math.mjs';
import { makeCar, place } from './rig.mjs';
import { resting, reachFor } from './reach.mjs';
import { figurine, rock } from './bobble.mjs';
import { clearScreen, spray } from './visor.mjs';
import { markContact } from './scars.mjs';
import { Transfer } from './transfer.mjs';
import { roosts, disturb } from './roosts.mjs';
import { Sheet } from './sheet.mjs';
import { Sweep } from './sweep.mjs';
import { RATE, DT, step } from './step.mjs';
import { timingLoops, rank, Transponder } from './timing.mjs';
import { Traffic, Competitor, character } from './traffic.mjs';

export const EVENTS = Object.freeze({
  sprint: { name: 'Sprint', laps: 1, count: 6 },
  prix: { name: 'Grand Prix', laps: 3, count: 7 },
  trial: { name: 'Time Trial', laps: 1, count: 1 },
  free: { name: 'Free Drive', laps: Infinity, count: 1 },
  nine: { name: 'Nine Lives', laps: 1, count: 1 },
});
export const LEVELS = ['Rookie', 'Club', 'Pro'];
export const TRIAL_SEED = 770707;
const lightsWait = 39,
  lampStep = 75;
export const startSequence = (seed) =>
  lightsWait + 4 * lampStep + 109 + Math.round(64 * randomStream(seed)());
export function lamps(countdown, elapsed) {
  if (elapsed >= 0) return 0;
  return clamp(1 + Math.floor((elapsed + countdown - lightsWait) / lampStep), 0, 5);
}

// Take the chequered flag before releasing a finished car to the computer.
// Let the rest of the grid race on, avoiding a parked car at the line.
const up = { throttle: 1 },
  zero = {};
function grid(road, players, aids, gp) {
  return players.map((_, index) => {
    const slot = index ? index - 1 : players.length - 1;
    const s = road.start - 5.405 - 6 * slot;
    const lateral = players.length === 1 ? 0 : slot % 2 ? 2.18 : -2.18;
    // The grid straddles a kink. Square the last car toward the open
    // gap up the hill, so both rear boxes have a clean launch. The
    // driver still has to turn at the first bank of pickups.
    const heading = gp && !index && lateral ? (lateral > 0 ? 0.007 : 0.048) : 0;
    const c = place(
      makeCar(index ? { esc: true } : { esc: true, ...aids }, gp),
      road,
      s,
      lateral,
      0,
      heading,
    );
    c.entry = players[index];
    if (!index) {
      c.pane = clearScreen();
      c.movement = resting();
      c.lucky = figurine();
    }
    c.scars = [];
    c.dust = 0;
    c.scuff = 0;
    c.ghost = false;
    c.staged = true;
    return c;
  });
}

function condition(c) {
  let dirt = 0;
  for (const wheel of c.wheels) {
    const g = wheel.ground;
    dirt += Math.min(1.24, g.gravel + g.shoulder * 1.18) * (1 + Math.min(1.2, wheel.scrub * 0.14));
  }
  c.dust = sat(c.dust + DT * Math.min(1, c.speed * 0.042) * (dirt * 0.0041 - 0.00076 * c.dust));
  if (c.hit && !c.ghost) markContact(c, DT);
  c.scuff = sat(c.scuff + Math.max(0, c.hit - 0.63) * 0.032 + c.scrape * 0.002 * DT);
}

function laneIsFree(pack, car, loop, p) {
  for (const other of pack) {
    if (other === car || other.ghost) continue;
    const otherFrame = other.frame;
    const gap = delta(p.s, otherFrame.s, loop);
    if (gap > 7 || gap < -Math.max(7, other.speed * 0.72)) continue;
    if (Math.abs(otherFrame.d - p.d) < 3.35) return false;
  }
  return true;
}

const empty = () => ({});

export class Race {
  constructor(road, options = {}) {
    this.road = road;
    this.sweep = new Sweep(road);
    this.transfer = new Transfer(road);
    this.mode = options.mode ?? 'sprint';
    const event = EVENTS[this.mode];
    if (!event) throw Error('Unknown event');
    this.laps = event.laps;
    this.level = options.level ?? 1;
    this.leg = this.mode === 'nine' ? course(road, options.lesson ?? 0) : null;
    this.rolling = !!this.leg?.id;
    this.seed = this.mode === 'trial' || this.leg ? TRIAL_SEED : (options.seed ?? TRIAL_SEED);
    this.players = CARS.slice(0, event.count);
    this.gp = !!(options.gp ?? options.items);
    this.wet = !!options.wet;
    this.sweep.water = this.wet ? new Sheet(road, this.gp) : null;
    this.canopy = this.wet ? bridge(road) : null;
    this.traffic = new Traffic(road, this.sweep.water, this.gp);
    this.drivers = this.players.map(
      (id, i) => new Competitor(this.traffic, character(id, i ? this.level : 1, this.seed)),
    );
    this.pack = grid(road, this.players, options.aids, this.gp);
    this.player = this.pack[0];
    for (let i = 1; i < this.drivers.length; i++) this.drivers[i].grid = this.pack[i].frame.d;
    this.loops = this.leg
      ? [{ s: this.leg.to, at: this.leg.length, name: this.leg.name, code: 'FLAG' }]
      : timingLoops(road);
    this.duration = this.rolling ? RATE * 2 : this.mode === 'free' ? 0 : startSequence(this.seed);
    this.ticks = -this.duration;
    this.reports = this.players.map(
      (id, i) => new Transponder(road, this.loops, i || event.count, id, this.pack[i], event.laps),
    );
    this.you = this.reports[0];
    this.order = this.reports.slice();
    rank(this.order);
    this.items = this.gp && options.items && raceItems(this.mode) ? paddock(this) : null;
    if (this.items) for (let i = 1; i < this.drivers.length; i++) this.drivers[i].prepareChase(this.level);
    this.notices = [];
    this.flyby = Infinity;
    this.flights = new Float64Array(roosts.length).fill(Infinity);
    this.inputs = this.pack.map(empty);
    this.waiting = new Float64Array(event.count);
    this.ghostUntil = new Float64Array(event.count);
    this.endTick = Infinity;
    this.redirect = 0;
    this.startBox = {};
    this.hold = {};
    this.firstThrottle = this.rolling;
    if (this.mode === 'free') this.player.staged = false;
  }
  get time() {
    return this.ticks * DT;
  }
  get live() {
    return this.ticks >= 0 && !this.you.finish;
  }
  get finished() {
    return this.you.finish > 0;
  }
  get lights() {
    return this.rolling ? 0 : lamps(this.duration, this.ticks);
  }
  get phase() {
    return this.finished ? 'finish' : this.ticks < 0 ? 'start' : 'run';
  }
  get cooldown() {
    return Math.max(0, this.ticks - this.endTick) * DT;
  }
  get recovering() {
    return Math.max(0, this.waiting[0] - Math.max(0, this.ticks)) * DT;
  }
  reset(i = 0) {
    if (!this.live || this.waiting[i] > this.ticks || this.reports[i].finish) return false;
    const c = this.pack[i],
      r = this.reports[i];
    const s = c.frame.s - 2.5;
    const p = this.startBox;
    for (const d of [0, -3.25, 3.25, -1.7, 1.7]) {
      p.s = s;
      p.d = d;
      if (laneIsFree(this.pack, c, this.road.length, p)) break;
    }
    if (this.items) resetPocket(this, i);
    const before = c.wheels;
    place(c, this.road, s, p.d);
    if (!i) {
      c.movement = resting();
      c.lucky = figurine();
    }
    // A short tow does not replace the hot brakes or the tires.
    for (let j = 0; j < 4; j++) c.wheels[j].temp = before[j].temp;
    r.replace(c.frame.s);
    c.staged = true;
    c.brake = 1;
    c.ghost = true;
    this.waiting[i] = this.ticks + Math.round(RATE * 1.23);
    this.ghostUntil[i] = this.waiting[i] + RATE * 2;
    this.drivers[i].reset();
    this.notices.push({ kind: 'recovery', i, tick: this.ticks });
    if (!i) this.redirect++;
    return true;
  }
  command(i, control) {
    const c = this.pack[i],
      driver = this.drivers[i],
      report = this.reports[i];
    const now = this.ticks;
    if (c.ghost && now >= this.ghostUntil[i] && laneIsFree(this.pack, c, this.road.length, c.frame))
      c.ghost = false;
    if (this.rolling && now < 0) {
      c.staged = false;
      return control;
    }
    c.staged = now < (i ? driver.spec.launch : 0) || now < this.waiting[i];
    if (!i && !report.finish) {
      if (now >= 0 && (control.throttle > 0.02 || control.reverse)) this.firstThrottle = true;
      // Hold the grid brake on the downhill until the driver takes the
      // first pedal or requests reverse. Never reapply it during a lap.
      if (!this.firstThrottle && this.mode !== 'free') c.staged = true;
      if (c.staged) {
        this.hold.throttle = control.throttle;
        this.hold.steer = control.steer;
        this.hold.keys = control.keys;
        this.hold.rack = control.rack;
        return this.hold;
      }
      return control;
    }
    if (c.staged) return now < -RATE * 1.54 ? zero : up;
    if (report.finish) {
      c.aids.auto = true;
      c.aids.abs = true;
      c.aids.tc = true;
    }
    if (i && report.stalled > 6.15 * RATE && !report.finish) this.reset(i);
    return driver.run(c, this.pack, this.items ? this.you.distance - report.distance : 0);
  }
  tick(control = zero) {
    const { pack, reports, inputs } = this;
    const lights = this.lights;
    if (this.items) raceItemsTick(this, control.fire, control.rear);
    for (let i = 0; i < pack.length; i++) inputs[i] = this.command(i, control);
    step(pack, this.road, inputs, true, this.sweep);
    const tick = ++this.ticks;
    disturb(this.flights, pack, this.time);
    this.flyby = callFlight(this.player.frame.s, this.time, this.flyby);
    if (lights !== this.lights) this.notices.push({ kind: 'light', tick, count: this.lights });
    for (let i = 0; i < pack.length; i++) {
      const c = pack[i];
      condition(c);
      if (!i) {
        const rain = this.wet ? exposed((this.canopy ??= bridge(this.road)), c.x, c.z, c.frame.s) : null;
        spray(c.pane, c, DT, rain);
        reachFor(c.movement, c, DT);
        rock(c.lucky, c, DT);
      }
      if (!c.staged && !c.ghost) for (const wheel of c.wheels) this.transfer.contact(wheel);
      const before = reports[i].distance;
      const split = reports[i].sample(c, tick);
      if (this.items && this.live) collect(this, i, before);
      if (!split) continue;
      const finish = !!reports[i].finish;
      this.notices.push({ kind: finish ? 'finish' : 'split', i, tick, split });
      if (!i && finish) this.endTick = tick;
    }
    rank(this.order);
    return this;
  }
}
