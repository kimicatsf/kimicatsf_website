import { gradientGP, gripGP } from './gp.mjs';
import { METRICS as CAR, WHEELBASE } from './formula.mjs';
import { atan2, tanRack } from './scalar.mjs';
import { G, clamp, mix, approach, smooth, softZero } from './math.mjs';

// A sport calibration for the single-seater. The actuator is hydraulic
// pressure at an individual caliper. Never rotate, pull, snap or apply a
// stabilising force directly to the chassis. No track queries are made.
export function stability(c, dt) {
  const e = c.engine;
  const v = c.u;
  if (c.hand > 0.045) e.delay = 0.41;
  e.delay = Math.max(0, e.delay - dt);
  if (!c.aids.esc || v < 4.2 || e.delay > 0 || e.gear < 0) {
    e.desired = -c.wu;
    e.correction = e.esc = e.selective = 0;
    return;
  }
  const wheels = c.wheels;
  let dust = 0;
  for (let i = 0; i < 4; i++) {
    const ground = wheels[i].ground;
    dust += 0.25 * Math.min(1, ground.gravel + ground.shoulder);
  }
  const available = c.gp ? gripGP(v, dust) : mix(1.204 + 0.000155 * v * v, 0.629, dust);
  const maxYaw = (G * available) / v;
  const used = Math.min(1, Math.abs(c.rightG) / available);
  const steady =
    (v * tanRack(c.steer)) /
    (WHEELBASE + (v * v * (c.gp ? gradientGP(v, dust, used) : mix(0.018, 0.046, dust))) / G);
  const aim = clamp(steady, -maxYaw, maxYaw);
  e.desired += (aim - e.desired) * Math.min(1, dt / (0.093 + dust * 0.035));
  const yaw = -c.wu;
  const error = e.desired - yaw;
  const back = atan2(c.v + CAR.back * c.wu, v);
  const slip = softZero(back, mix(0.073, 0.125, dust));
  const counter = error * yaw < 0;
  const engage = smooth(5, 10, v);
  // An excess of yaw and a slipping rear axle call for the outside
  // front. If the nose pushes wide, use the inside rear at lower pressure.
  const threshold = c.gp ? (counter ? 0.125 : 0.196) : counter ? 0.062 : 0.144;
  const rotation = softZero(error, threshold + 0.058 * Math.abs(e.desired));
  const demand =
    counter || Math.abs(slip) > 0.042
      ? clamp(2.96 * rotation + slip * 5.56, -1, 1)
      : clamp(0.97 * rotation, -0.32, 0.32) *
        smooth(0.052, 0.136, Math.abs(wheels[0].angle) + Math.abs(wheels[1].angle));
  const next = demand * engage;
  e.correction = approach(e.correction, next, dt * (Math.abs(next) > Math.abs(e.correction) ? 12.2 : 8.6));
  const dir = Math.sign(e.correction);
  const front = dir * yaw <= 0 || dir * slip > 0.022;
  e.selective = (front ? 0 : 2) + (dir < 0 ? 0 : 1);
  e.esc = Math.abs(e.correction);
}
