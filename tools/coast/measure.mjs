// Reproducible measurements through the same controller and fixed steps as
// the browser. All tests start without a warm-up unless a speed is specified.
import { isEntry } from './entry.mjs';
import { makeCar, place, METRICS } from '../../coast/core/rig.mjs';
import { ratioFor } from '../../coast/core/power.mjs';
import { TAU, delta } from '../../coast/core/math.mjs';
import { step, DT } from '../../coast/core/step.mjs';
import { Circuit } from '../../coast/core/ground.mjs';
import { Line, pace } from '../../coast/core/line.mjs';
import { Pilot } from '../../coast/core/pilot.mjs';
import { Sweep } from '../../coast/core/sweep.mjs';
import { Stand } from './stand.mjs';

export function rolling(options = {}, kph = 0, gear = 3) {
  const road = new Stand(options);
  const { station = 0, lane = 0, sweep = null } = options;
  const c = place(makeCar(options.aids, options.gp), road, station, lane, kph / 3.6);
  if (kph > 0) {
    c.engine.gear = gear;
    c.engine.omega = ratioFor(gear, c.gp) * c.wheels[2].spin;
    c.engine.rpm = (c.engine.omega * 60) / TAU;
  }
  const pack = [c],
    cmd = [null];
  return {
    c,
    road,
    tick(input) {
      cmd[0] = input;
      step(pack, road, cmd, true, sweep);
    },
  };
}

export function launch(options) {
  const { c, tick } = rolling(options);
  let hundred = 0,
    sixty = 0,
    terminal = 0;
  const go = { throttle: 1 };
  for (let i = 1; i <= 20 / DT; i++) {
    tick(go);
    if (!hundred && c.u * 3.6 >= 100) hundred = i * DT;
    if (!sixty && c.u * 3.6 >= 160) sixty = i * DT;
    terminal = c.u * 3.6;
  }
  return { hundred, sixty, terminal };
}

export function stop(options, kph = 100) {
  const { c, tick } = rolling(options, kph);
  let front = 0,
    rear = 0,
    yaw = 0,
    locked = 0;
  const brake = { brake: 1 };
  for (let i = 1; i <= 10 / DT; i++) {
    tick(brake);
    front = Math.max(front, c.wheels[0].load + c.wheels[1].load);
    rear = Math.max(rear, c.wheels[2].load + c.wheels[3].load);
    yaw = Math.max(yaw, Math.abs(c.wu));
    if (c.speed > 5 && c.wheels.some((w) => w.spin === 0)) locked++;
    if (c.speed < 0.1)
      return { s: c.x - (options?.station ?? 0), t: i * DT, yaw, locked: locked * DT, front, rear };
  }
  throw Error('Car did not stop');
}

export function benchmark({ laps = 1, amplitude = 0.86, ...settings } = {}) {
  const road = new Circuit(),
    line = new Line(road, amplitude);
  const sweep = new Sweep(road);
  const pilot = new Pilot(pace(line, settings));
  const c = place(makeCar(), road, road.start, 0);
  const pack = [c],
    cmd = [null];
  let peak = 0,
    clearance = Infinity,
    hits = 0,
    mileage = 0,
    previousSpeed = 0,
    airborne = 0;
  let slow = Infinity,
    gravel = 0;
  for (let i = 1; i <= (185 * laps) / DT; i++) {
    const s = c.frame.s;
    cmd[0] = pilot.run(c);
    step(pack, road, cmd, true, sweep);
    const f = c.frame;
    mileage += delta(s, f.s, road.length);
    peak = Math.max(peak, c.speed * 3.6);
    if (mileage > 90) slow = Math.min(slow, c.speed * 3.6);
    clearance = Math.min(clearance, f.half - Math.abs(f.d) - METRICS.width * 0.5);
    hits += c.hit > 0 ? 1 : 0;
    if (c.wheels.every((w) => w.load === 0)) airborne += DT;
    if (c.wheels.every((w) => w.ground.gravel > 0.5)) gravel += DT;
    if (mileage >= road.length * laps) return { time: i * DT, peak, slow, clearance, hits, gravel, airborne };
    previousSpeed = c.speed;
  }
  throw Error('Lap unfinished at ' + mileage + ' metres, ' + previousSpeed + ' m/s');
}

if (isEntry(import.meta)) {
  const rows = [];
  for (const gravel of [0, 1]) {
    const { hundred, sixty, terminal } = launch({ gravel });
    const { s } = stop({ gravel });
    const off = stop({ gravel, aids: { abs: false } });
    rows.push({
      surface: gravel ? 'Gravel' : 'Tarmac',
      '0–100 s': hundred.toFixed(2),
      '0–160 s': sixty.toFixed(2),
      'km/h at 20 s': terminal.toFixed(1),
      '100–0 m': s.toFixed(2),
      'No ABS m': off.s.toFixed(2),
    });
  }
  console.table(rows);
  const sweep = new Sweep(new Circuit());
  const config = { station: 3400, sweep, gravel: 1 };
  const distances = [];
  for (let i = 0; i < 8; i++) distances.push(stop(config).s.toFixed(2));
  console.log('100–0 km/h on successive runs in one gravel lane (m)', distances.join(' '));
  console.log('Fresh adjacent gravel (m)', stop({ ...config, lane: 3.7 }).s.toFixed(2));
  console.log('Unopposed lap from rest', benchmark());
}
