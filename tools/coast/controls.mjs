// Repeatable input tests. The harness can see a route to pick upcoming
// corners. The game-side steering adapter cannot. This code only returns
// discrete key states or virtual triggers and an axis, never a pose.
import { isEntry } from './entry.mjs';
import { brakeGP, driveGP, DRAG_GP } from '../../coast/core/gp.mjs';
import { Circuit } from '../../coast/core/ground.mjs';
import { Race } from '../../coast/core/race.mjs';
import {
  Driver,
  BrakeCoach,
  steeringGrip,
  keyGrip,
  keyGain,
  keyRise,
  keyFall,
} from '../../coast/core/input.mjs';
import { METRICS } from '../../coast/core/formula.mjs';
import { Line, pace } from '../../coast/core/line.mjs';
import { RATE, DT } from '../../coast/core/step.mjs';
import { G, clamp, smooth, mix, sat, approach } from '../../coast/core/math.mjs';

export function axisFor(target) {
  let lo = 0,
    hi = 1;
  for (let j = 0; j < 13; j++) {
    const x = 0.5 * (hi + lo);
    if (x * (0.58 + 0.42 * x ** 1.365) < Math.abs(target)) lo = x;
    else hi = x;
  }
  return (lo + hi) * 0.5 * Math.sign(target);
}

export function chooseKey(driver, target, input, v, ticks, gp = false) {
  if (gp) {
    // A half-second held turn can already use most of the available wing
    // load. Account for the steering that will remain after lifting a key.
    const f = smooth(6, 37, v),
      fast = smooth(22, 49, v);
    const rise = keyRise(f, fast, true) * DT,
      fall = keyFall(f, fast, true) * DT;
    let best = 0,
      cost = Infinity;
    for (const action of [0, Math.sign(target), -Math.sign(target)]) {
      let x = driver.key,
        sum = 0;
      for (let i = 0; i < ticks; i++) {
        x = approach(x, action, x * action <= 0 ? fall : rise);
        sum += x * mix(keyGain(v, true), 1, Math.abs(x));
      }
      // Split the request between average and end-of-hold steer. On a
      // rapid release the car can be partway across the road already.
      const end = x * mix(keyGain(v, true), 1, Math.abs(x));
      const score = Math.abs((0.47 * sum) / ticks + 0.53 * end - target);
      if (score < cost) {
        best = action;
        cost = score;
      }
    }
    return best;
  }
  const gain = keyGain(v);
  const t = (2 * target) / (gain + Math.sqrt(gain * gain + 4 * (1 - gain) * Math.abs(target)));
  const flowing = smooth(6, 37, v),
    fast = smooth(22, 49, v);
  const ramp = keyRise(flowing, fast, gp) * ticks * DT;
  const turn = Math.sign(t);
  const active = approach(driver.key, turn, ramp);
  const release = approach(driver.key, 0, keyFall(flowing, fast) * ticks * DT);
  const holding = Math.sign(input.steer) === turn;
  const pull = clamp(1.05 * t - 0.025 * driver.key, -1, 1);
  const aim = turn * (0.55 * pull + 0.45 * t) + 0.04 * (holding ? 1 : -1);
  return turn * Number(aim > turn * (active + release) * 0.5 || (holding && Math.abs(t) > 0.782));
}

// The browser test calls the same observer from outside the game, using
// a read-only snapshot. It has no access to the live car or driver here.
export function previewLine(c, plan, frame, preview, ticks, look, speed) {
  const v = c.speed,
    s = c.frame.s;
  // In the GP car a quarter second on the keys covers up to twenty
  // metres. Look farther down a fast straight to avoid chasing the nose.
  const margin =
    plan.gp && plan.digital && !plan.wet ? smooth(38, 69, v) * Math.max(0, 1.2 * ticks * DT - 0.1) : 0;
  const ahead = clamp(5.2 + v * (preview + margin), 5.5, plan.gp ? 79 : 38);
  plan.line.at(s + ahead / frame.scale, look);
  const yaw = Math.atan2(v > 3 ? c.vz : c.F.z, v > 3 ? c.vx : c.F.x);
  const dx = look.x - c.x,
    dz = look.z - c.z;
  const k = (2 * (dz * Math.cos(yaw) - dx * Math.sin(yaw))) / (dx * dx + dz * dz);
  const maxK = Math.min(
    0.23,
    (G * (plan.digital ? keyGrip : steeringGrip)(v, frame.loose, plan.gp)) / Math.max(21, v * v),
  );
  plan.at(s + ((0.154 + 0.5 * ticks * DT) * v) / frame.scale, speed);
  const demand =
    1.85 * (speed.speed - v) +
    Math.min(0, speed.accel) * 0.71 +
    Math.max(0, speed.accel) * 0.92 +
    G * frame.grade +
    0.15 +
    (plan.gp ? DRAG_GP : 0.000676) * v * v;
  const brake = sat((-demand - 0.6) / (plan.gp ? brakeGP(frame.loose) : mix(17.72, 14.5, frame.loose)));
  const throttle = sat(
    (demand + 0.43) / ((plan.gp ? driveGP(v) : Math.min(12.48, 249 / Math.max(3, v))) + 0.43),
  );

  return { k, maxK, throttle, brake };
}

export function testLap(
  road,
  {
    ticks = 24,
    keys = true,
    coach = false,
    steering = 'sport',
    grip = coach ? 0.71 : 0.81,
    braking = coach ? 0.66 : 0.67,
    power = coach ? 0.66 : 0.7,
    amp = coach ? 0.73 : 0.77,
    preview = keys ? 0.409 + 1.11 * ticks * DT + (coach ? 0.03 : 0) : 0.595,
    report,
    recording,
    session,
    reaction = 0,
    wet = false,
    gp = false,
  } = {},
) {
  const race = session?.race ?? new Race(road, { mode: 'trial', wet, gp });
  const c = race.player;
  const plan = pace(new Line(road, amp), { gp: race.gp, grip, braking, power, water: race.sweep.water });
  plan.digital = keys;
  plan.wet = race.wet;
  const driver = session?.driver ?? new Driver(),
    mentor = new BrakeCoach(plan);
  let next = Math.round(reaction * RATE),
    beta = 0,
    maxD = 0,
    steers = 0,
    pedals = 0,
    hit = 0,
    off = 0;
  let input = { throttle: 1, brake: 0, steer: 0, keys };
  const frame = {},
    look = {},
    speed = {};
  for (let i = -race.duration; i < (race.wet ? 264 : 218) * RATE && !race.finished; i++) {
    const v = c.speed,
      s = c.frame.s;
    plan.line.at(s, frame);
    if (i >= next) {
      next += ticks;
      const intended = previewLine(c, plan, frame, preview, ticks, look, speed);
      const { k, maxK } = intended;
      // A test driver can see the bend and feel lateral load. Unwind
      // a held key early if part of the turn is already in the rack.
      // Only the key state crosses the boundary into the game.
      const bend = frame.k / maxK;
      const correcting = keys
        ? smooth(8, 27, v) *
          (plan.gp
            ? 0.061 * (driver.stick - bend)
            : 0.27 * (driver.stick - bend) + 0.12 * (c.rightG / steeringGrip(v, frame.loose) - bend))
        : 0;
      const target = clamp(k / maxK - correcting, -1, 1);
      const steer = keys ? chooseKey(driver, target, input, v, ticks, plan.gp) : axisFor(target);
      let brake = coach ? 0 : intended.brake;
      let throttle = coach ? 1 : intended.throttle;
      if (keys) {
        throttle = Number(throttle > 0.413);
        brake = Number(brake > 0.242);
      }
      if (steer !== input.steer) steers++;
      if (throttle !== input.throttle || brake !== input.brake) pedals++;
      input = { steer, throttle, brake, keys };
    }
    if (session) {
      report?.(race, input);
      session.tick(input);
    } else {
      const cmd = driver.sample(c, input, steering);
      if (coach && i >= 0) mentor.assist(c, cmd);
      report?.(race, input, cmd);
      if (recording) recording.advance(race, cmd);
      else race.tick(cmd);
    }
    hit = Math.max(hit, c.hit);
    beta = Math.max(beta, Math.abs(Math.atan2(c.v, Math.max(4, c.u))));
    if (i > 5 * RATE) maxD = Math.max(maxD, Math.abs(c.frame.d - frame.d));
    if (Math.abs(c.frame.d) + METRICS.width * 0.5 > c.frame.half) off += DT;
  }
  return {
    mode: !keys ? 'Stick' : coach ? 'Keys with brake coach' : 'Keys',
    interval: ticks / RATE,
    time: race.you.finish,
    peak: race.you.peak * 3.6,
    hit,
    off,
    beta: (beta * 180) / Math.PI,
    maxD,
    steers,
    pedals,
  };
}

if (isEntry(import.meta)) {
  const road = new Circuit();
  const samples = [
    { keys: false, ticks: 8, grip: 0.93, power: 0.83, braking: 0.76, preview: 0.531 },
    { ticks: 20 },
    { ticks: 24 },
    { ticks: 30 },
    { ticks: 30, coach: true },
    { ticks: 36, coach: true },
  ];
  const result = samples.map((x) => testLap(road, x));
  console.table(
    result.map((x) =>
      Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v])),
    ),
  );
  if (result.some((row) => !row.time || row.hit > 0)) process.exitCode = 1;
}
