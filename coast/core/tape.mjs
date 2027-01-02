import { Race } from './race.mjs';
import { Recorder } from './telemetry.mjs';
import { DT, LOCK, RATE } from './step.mjs';
import { clamp, sat } from './math.mjs';

// One eight-byte command per physics tick. Quantise before the live tick
// too. A replay supplies the identical pedal samples and steering angles
// to the same simulation in the same order, including on the grid.
export const BYTES = 8;
export const INTERVAL = RATE * 3;
const KEEP = 240;
const INPUT_SCALE = 32767 / LOCK;
export const RESET = 128;
const zero = {};
function store(view, at, cmd, aids, recover, armed) {
  const bit =
    (aids.abs ? 1 : 0) |
    (aids.tc ? 2 : 0) |
    (aids.auto ? 4 : 0) |
    (aids.esc ? 8 : 0) |
    (cmd.reverse ? 16 : 0) |
    (cmd.shift > 0 ? 32 : 0) |
    (cmd.shift < 0 ? 64 : 0) |
    (recover ? RESET : 0);
  view.setInt16(at, Math.round(INPUT_SCALE * clamp(cmd.rack || 0, -LOCK, LOCK)), true);
  view.setUint16(at + 2, Math.round(65535 * sat(cmd.throttle || 0)), true);
  view.setUint16(at + 4, Math.round(65535 * sat(cmd.brake || 0)), true);
  // Item races reserve two bits in the handbrake byte for firing and
  // aiming behind. Trial and clean-race inputs keep all eight bits.
  const hand = Math.round((armed ? 63 : 255) * sat(cmd.hand || 0));
  view.setUint8(at + 6, hand | (armed && cmd.fire ? (cmd.rear ? 192 : 128) : 0));
  view.setUint8(at + 7, bit);
}

export function decode(aids, cmd, view, at, armed = false) {
  const bit = view.getUint8(at + 7);
  aids.abs = !!(bit & 1);
  aids.tc = !!(bit & 2);
  aids.auto = !!(bit & 4);
  aids.esc = !!(bit & 8);
  cmd.rack = view.getInt16(at, true) / INPUT_SCALE;
  cmd.throttle = view.getUint16(at + 2, true) / 65535;
  cmd.brake = view.getUint16(at + 4, true) / 65535;
  const hand = view.getUint8(at + 6);
  cmd.fire = !!(armed && hand & 128);
  cmd.rear = cmd.fire && !!(hand & 64);
  cmd.hand = armed ? (hand & 63) / 63 : hand / 255;
  cmd.reverse = !!(bit & 16);
  cmd.shift = bit & 32 ? 1 : bit & 64 ? -1 : 0;
  return bit;
}

function play(r, cmd, view, at) {
  if (decode(r.player.aids, cmd, view, at, r.items) & RESET) r.reset();
  r.tick(cmd);
}

// Save dynamic state only. The road, racing lines, speed profiles, meshes
// and GPU resources are not part of a keyframe. Clone in one pass to keep
// a driver's reference to the car being overtaken pointing into this pack.
function state(r) {
  const { ticks, pack, waiting, ghostUntil, endTick, redirect, firstThrottle, notices } = r;
  const reports = r.reports.map((report) => {
    const item = {};
    for (const key in report) if (key !== 'road' && key !== 'loops') item[key] = report[key];
    return item;
  });
  const drivers = r.drivers.map((driver) => {
    const item = { own: driver.own, info: driver.info, threat: driver.threat };
    for (const key in driver) if (typeof driver[key] !== 'object') item[key] = driver[key];
    return item;
  });
  const order = r.order.map((row) => r.reports.indexOf(row));
  return {
    surface: r.sweep.checkpoint(),
    water: r.sweep.water?.checkpoint(),
    marks: r.transfer.checkpoint(),
    cars: structuredClone({
      ticks,
      pack,
      waiting,
      ghostUntil,
      endTick,
      redirect,
      firstThrottle,
      notices,
      items: r.items,
      flights: r.flights,
      flyby: r.flyby,
      reports,
      order,
      drivers,
    }),
  };
}
function restore(r, stamp) {
  r.sweep.restore(stamp.surface);
  r.sweep.water?.restore(stamp.water);
  r.transfer.restore(stamp.marks);
  const { reports, order, drivers, ...live } = structuredClone(stamp.cars);
  Object.assign(r, live);
  r.player = r.pack[0];
  for (let i = 0; i < r.players.length; i++) {
    Object.assign(r.reports[i], reports[i]);
    Object.assign(r.drivers[i], drivers[i]);
  }
  r.order = order.map((index) => r.reports[index]);
  return r;
}

export class Tape {
  constructor(race) {
    if (race.ticks !== -race.duration) throw Error('Recording must start on the grid');
    this.pages = [];
    this.options = {
      mode: race.mode,
      gp: race.gp,
      items: !!race.items,
      wet: race.wet,
      lesson: race.leg?.id,
      level: race.level,
      seed: race.seed,
      aids: { ...race.player.aids },
    };
    this.road = race.road;
    this.count = 0;
    this.first = 0;
    this.command = {};
  }
  get duration() {
    return (this.count - this.first) * DT;
  }
  page(index) {
    return this.pages[Math.floor(index / INTERVAL) - this.first / INTERVAL];
  }
  input(index, cmd, aids) {
    if (!Number.isInteger(index) || index < this.first || index >= this.count)
      throw RangeError('Outside the recording');
    return decode(aids, cmd, this.page(index).view, (index % INTERVAL) * BYTES, this.options.items);
  }
  advance(race, cmd = zero, recover = false) {
    if (race.ticks + race.duration !== this.count) throw Error('The recording is out of sequence');
    const pos = this.count % INTERVAL;
    if (!pos) {
      const view = new DataView(new ArrayBuffer(BYTES * INTERVAL));
      this.pages.push({ view, state: state(race) });
      if (this.pages.length > KEEP) {
        this.pages.shift();
        this.first += INTERVAL;
      }
    }
    const { view } = this.pages.at(-1);
    store(view, pos * BYTES, cmd, race.player.aids, recover, race.items);
    play(race, this.command, view, pos * BYTES);
    this.count++;
  }
  player() {
    return new Playback(this);
  }
  // Only called after an explicit decision to continue a practice run.
  // Restore into the existing race object to preserve the course, timing
  // beams, practice controls and all view/audio hooks. Discard the tail
  // only after replaying to the point just before the new run-up.
  cut(race, count, onStep) {
    if (
      !Number.isInteger(count) ||
      count < this.first ||
      count >= this.count ||
      race.road !== this.road ||
      race.mode !== this.options.mode
    )
      throw RangeError('Invalid cut');
    const page = this.page(count);
    restore(race, page.state);
    for (let i = 0; i < count % INTERVAL; i++) {
      play(race, this.command, page.view, i * BYTES);
      onStep(race);
    }
    this.pages.length = Math.ceil((count - this.first) / INTERVAL);
    this.count = count;
    this.edited = true;
  }
  // Only input bytes are portable. There are no serialised positions, lap
  // times, outcomes or remote URLs to trust when opening another driver's run.
  ghost(count = this.count) {
    if (this.edited) throw Error('Rewound runs are for practice');
    if (this.options.mode !== 'trial') throw Error('Only single-car trials can be ghosts');
    if (!Number.isInteger(count) || count > this.count || count < 0)
      throw RangeError('Outside the recording');
    if (this.first || count > MAX_GHOST) throw Error('Run too long');
    const bytes = new Uint8Array(HEADER + BYTES * count);
    bytes.set(SIGNATURE);
    bytes[7] = this.options.gp ? DYNAMICS : FORMULA_77;
    // Header byte 6 is the surface bit. Each ghost runs on its
    // own surface, with the same model and route as the live car.
    bytes[SURFACE] = Number(this.options.wet);
    let off = HEADER;
    for (const page of this.pages) {
      const n = Math.min(bytes.length - off, page.view.byteLength);
      // Imported recordings use offset views on one shared buffer.
      bytes.set(new Uint8Array(page.view.buffer, page.view.byteOffset, n), off);
      off += n;
    }
    return bytes;
  }
}

export class Playback {
  constructor(tape) {
    this.tape = tape;
    this.race = new Race(tape.road, tape.options);
    this.at = 0;
    this.cmd = {};
    // Short seeks can stay inside page zero. Give it the same recorded
    // starting pose and surface as any subsequent page.
    if (tape.count) {
      this.at = tape.first;
      restore(this.race, tape.page(this.at).state);
    }
  }
  // Index is an integer count of steps since the beginning of the grid.
  // Rewind to a nearby keyframe when seeking. A consumer can request a
  // short preroll for exhaust, camera springs and gravel particles.
  seek(index, step = null, preroll = 0) {
    const t = this.tape;
    const end = clamp(Math.floor(index), t.first, t.count);
    const want = Math.max(t.first, end - preroll);
    if (!t.count) return this.race;
    if (this.at > want || this.at < t.first || want - this.at >= INTERVAL) {
      const start = Math.floor(Math.min(want, t.count - 1) / INTERVAL) * INTERVAL;
      restore(this.race, t.page(start).state);
      this.at = start;
    }
    while (this.at < end) {
      const current = this.at++;
      const page = t.page(current);
      play(this.race, this.cmd, page.view, BYTES * (current % INTERVAL));
      if (step) step(this.race, this.at);
    }
    return this.race;
  }
}

// Rev the dynamics byte and regenerate the bundled command streams
// whenever a physics change makes old inputs describe a different run.
export const FORMULA_77 = 8;
export const DYNAMICS = 9;
export const compatible = (version) => version === DYNAMICS || version === FORMULA_77;
const SIGNATURE = [75, 67, 67, 49, 120, 8, 0, DYNAMICS];
const HEADER = SIGNATURE.length;
const SURFACE = 6;
export const MAX_GHOST = RATE * 600;
export const GHOST_BYTES = MAX_GHOST * BYTES + HEADER;

export class Ghost {
  constructor(road, bytes) {
    if (
      !(bytes instanceof Uint8Array) ||
      bytes.length > GHOST_BYTES ||
      bytes.length < HEADER + 8 ||
      (bytes.length - HEADER) % 8 ||
      SIGNATURE.some((v, i) =>
        i === SURFACE ? bytes[i] > 1 : i === 7 ? !compatible(bytes[i]) : bytes[i] !== v,
      )
    )
      throw Error('Wrong recording format');
    const view = new DataView(bytes.buffer, bytes.byteOffset + HEADER, bytes.byteLength - HEADER);
    this.count = view.byteLength / BYTES;
    this.view = view;
    for (let i = 0; i < this.count; i++) {
      const bit = view.getUint8(i * BYTES + 7);
      if (bit & RESET || (bit & 96) === 96 || view.getInt16(i * BYTES, true) < -32767)
        throw Error('Invalid trial command');
    }
    this.race = new Race(road, { mode: 'trial', gp: bytes[7] === DYNAMICS, wet: !!bytes[SURFACE] });
    this.cmd = {};
    this.at = 0;
  }
  advance() {
    if (this.at >= this.count || this.race.finished) return false;
    play(this.race, this.cmd, this.view, BYTES * this.at++);
    return true;
  }
}

// Run the entire trial through the physics model before showing a target
// time. The input file contains no lap certificate or embedded script.
// Compare the first time each driver reached a station. Opponents can
// be at very different speeds when one has already entered a turn.
export async function challenge(road, bytes, yieldFrame) {
  const ghost = new Ghost(road, bytes);
  const r = ghost.race;
  const tape = new Tape(r);
  const log = new Recorder(r);
  while (ghost.at < ghost.count && !r.finished) {
    const offset = ghost.at * BYTES;
    const view = new DataView(
      bytes.buffer,
      bytes.byteOffset + HEADER + offset,
      Math.min(INTERVAL, ghost.count - ghost.at) * BYTES,
    );
    tape.pages.push({ view, state: state(r) });
    const last = Math.min(ghost.count, ghost.at + INTERVAL);
    while (ghost.at < last && !r.finished) {
      ghost.advance();
      log.tick(r);
    }
    if (yieldFrame) await yieldFrame(ghost.at / ghost.count);
  }
  if (!r.finished || r.you.penalty || !Number.isFinite(r.you.finish))
    throw Error('This recording has no valid finish');
  tape.count = ghost.at;
  const cursor = tape.player(),
    trace = log.now;
  return {
    tape,
    trace,
    duration: r.you.finish,
    splits: r.you.splits,
    timeAt: (distance) => trace.timeAt(distance),
    at(tick) {
      if (tick >= r.endTick) return null;
      return cursor.seek(tick + r.duration).player;
    },
  };
}
