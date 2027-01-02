// Constant-speed step steer on the flat test pad. The speed regulator
// operates the accelerator. Steering commands go directly to the same
// rate-limited rack used by a wheel, with stability control switched off.
import { isEntry } from './entry.mjs';
import { rolling } from './measure.mjs';
import { DT, RATE } from '../../coast/core/step.mjs';
import { G, clamp, TAU } from '../../coast/core/math.mjs';
import { METRICS } from '../../coast/core/rig.mjs';
import { ratioFor } from '../../coast/core/power.mjs';
import { ROLL_RADIUS } from '../../coast/core/tire.mjs';
import { Driver } from '../../coast/core/input.mjs';
const L = METRICS.front + METRICS.back;
const DEG = 360 / TAU;
const { hypot, atan2, abs, max, min } = Math;
const velocity = (c) => hypot(c.vx, c.vz);
function gearFor(v, gp) {
  let gear = 1;
  while (gear < 6 && (ratioFor(gear, gp) * v * 60) / TAU / ROLL_RADIUS > 5700) gear++;
  return gear;
}

// Average over the last 30% of each step. Measure inertial lateral g
// from the direction change of the ground velocity, independent of body
// roll, the suspension accelerometers and the current tire force values.
export function steps({
  v = 20,
  gravel = 0,
  sign = 1,
  seconds = 2,
  gp = false,
  step = 0.011,
  count = 27,
  sweep = null,
} = {}) {
  const { c, tick } = rolling(
    { gp, gravel, sweep, aids: { esc: false, auto: false } },
    v * 3.6,
    gearFor(v, gp),
  );
  const input = { rack: 0, throttle: 0 },
    rows = [];
  let acceleration = 0.14;
  const ticks = Math.round(RATE * seconds);
  for (let j = 0; j <= count; j++) {
    input.rack = sign * j * step;
    let speed = 0,
      g = 0,
      n = 0,
      yaw = 0,
      beta = 0,
      roll = 0,
      light = 1e6;
    for (let i = 0; i < ticks; i++) {
      const error = v - velocity(c);
      acceleration = clamp(acceleration + error * DT * 0.46, 0, 1);
      input.throttle = clamp(acceleration + 0.61 * error, 0, 1);
      const vx = c.vx,
        vz = c.vz;
      tick(input);
      if (i < ticks * 0.7) continue;
      const u = velocity(c);
      speed += u;
      g += (sign * (vx * c.vz - vz * c.vx)) / (u * DT * G);
      beta += sign * atan2(c.v, c.u);
      yaw -= sign * c.wu;
      roll += sign * c.R.y;
      light = min(light, ...c.wheels.map((w) => w.load));
      n++;
    }
    if (!n) throw Error('Insufficient steering sample');
    const delta = abs(input.rack),
      understeer = (delta - (L * yaw) / speed) * DEG;
    rows.push({
      speed: speed / n,
      g: g / n,
      steer: delta * DEG,
      radius: j === 0 ? Infinity : speed / yaw,
      roll: (roll * DEG) / n,
      beta: (beta * DEG) / n,
      rate: (yaw * DEG) / n,
      understeer,
      light,
    });
    if (abs(beta) / n > 0.34 || abs(v - speed / n) > 2.2) break;
  }
  return rows;
}

// Sustain the same steering command across a change of pedal. A rotating
// car may increase yaw while losing speed and lateral acceleration.
export function transient({
  v = 23,
  gravel = 0,
  angle = 0.051,
  esc = false,
  brake = 0,
  hand = 0,
  gas = 0,
} = {}) {
  const { c, tick } = rolling({ gravel, aids: { esc, auto: false } }, v * 3.6, gearFor(v));
  let acceleration = 0.14;
  const input = { rack: angle, throttle: 0 };
  for (let i = 0; i < 4 * RATE; i++) {
    const error = v - velocity(c);
    acceleration = clamp(acceleration + error * DT * 0.46, 0, 1);
    input.throttle = clamp(acceleration + 0.61 * error, 0, 1);
    tick(input);
  }
  const previous = {
    speed: c.speed,
    yaw: -c.wu * DEG,
    beta: atan2(c.v, c.u) * DEG,
    front: c.wheels[0].load + c.wheels[1].load,
  };
  let yaw = -Infinity,
    rotation = 0,
    maxSlide = 0,
    front = 0,
    outside = 0,
    t = 0;
  const cmd = { rack: angle, throttle: gas, brake, hand };
  for (let i = 0; i < 1.5 * RATE && c.speed > 3; i++) {
    tick(cmd);
    const slip = abs(atan2(c.v, c.u)) * DEG;
    yaw = max(yaw, -c.wu * DEG);
    rotation -= c.wu * DEG * DT;
    maxSlide = max(slip, maxSlide);
    front = max(front, c.wheels[0].load + c.wheels[1].load);
    outside = max(outside, c.wheels[0].load);
    t += DT;
  }
  return { previous, time: t, speed: c.speed, yaw, rotation, maxSlide, front, outside };
}

export function keyTap({ v = 40, ticks = 24, gravel = 0, settle = 1.2, sign = 1 } = {}) {
  const { c, tick } = rolling({ gravel, aids: { esc: true } }, v * 3.6, gearFor(v));
  const driver = new Driver();
  let peak = 0,
    angle = 0,
    deviation = 0,
    settled = 0,
    reverse = 0;
  const key = { keys: true, steer: 0 };
  for (let i = 0; i < ticks + RATE * settle; i++) {
    key.steer = i < ticks ? sign : 0;
    tick(driver.sample(c, key));
    peak = max(peak, c.rightG * sign);
    angle = max(angle, c.steer * DEG * sign);
    deviation = max(deviation, abs(atan2(c.v, c.u)) * DEG);
    reverse = min(reverse, c.rightG * sign);
    if (i >= ticks && abs(c.rightG) > 0.08) settled = (i - ticks) * DT;
  }
  return {
    angle,
    peak,
    reverse,
    settled,
    deviation,
    deflection: sign * c.z,
    heading: sign * atan2(c.vz, c.vx) * DEG,
  };
}

if (isEntry(import.meta)) {
  const round = (r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v]));
  const holds = [],
    inputs = [],
    pedals = [];
  for (const gravel of [0, 1]) {
    for (const v of [16, 20, 30, 40, 50]) {
      const rows = steps({ v, gravel, step: ((L * G) / (v * v) + (gravel ? 0.116 : 0.052)) * 0.102 });
      const top = rows.reduce((a, b) => (b.g > a.g ? b : a));
      const mid = rows.find((r) => r.g > 0.4);
      holds.push(
        round({
          gravel,
          kph: v * 3.6,
          g: top.g,
          radius: top.radius,
          steer: top.steer,
          beta: top.beta,
          roll: top.roll,
          'extra deg at ~0.4g': mid.understeer,
        }),
      );
      const tap = keyTap({ v, ticks: 24, gravel });
      inputs.push(round({ gravel, kph: v * 3.6, ...tap }));
    }
    for (const [label, cmd] of Object.entries({
      lift: {},
      brake: { brake: 0.24 },
      power: { gas: 1 },
      hand: { hand: 1 },
    })) {
      const { previous, ...stats } = transient({ gravel, ...cmd });
      pedals.push(round({ gravel, input: label, initialYaw: previous.yaw, ...stats }));
    }
  }
  console.log('Measured peak in a flat step-steer sweep, SI units and degrees');
  console.table(holds);
  console.log('200 ms steering key, hands off for 1.2 s');
  console.table(inputs);
  console.log('1.5 s pedal step holding 0.051 rad from 23 m/s');
  console.table(pedals);
}
