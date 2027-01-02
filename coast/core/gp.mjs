// The GP package changes hardware, not time or track scale. Tag each
// chassis so that a saved Formula 77 lap can still run beside the new car.
// These are game calibration values, not a particular team's telemetry.
import { mix, smooth } from './math.mjs';

export const GP = Object.freeze({
  final: 43 / 15, // 43-tooth crown wheel
  torque: 2.38, // multiplier on the full-load curve
  clutch: 1180, // N m
  brake: 4260, // N m per side at full pressure
  drag: 0.887, // Cd·A, m²
  downforce: 4.16,
  balance: 0.457,
});

// Firmer heave support for the floor. Keep compliance over the loose return.
export function fit(w) {
  w.gp = true;
  const stiffness = w.stiffness * 1.34;
  w.rest += w.reference * (1 / w.stiffness - 1 / stiffness);
  w.stiffness = stiffness;
  w.damping *= 1.14;
  w.rate *= 2.08;
  w.bar *= 1.62;
  w.bump *= 1.4;
  w.rebound *= 1.44;
  return w;
}

// A wider working range and more lateral stiffness. Keep the lower shear
// strength, longer relaxation length and visible ruts on the dirt. The
// shoulder still gives very little support if you miss the exit.
export function gpCompound(w, gravel, shoulder) {
  const pad = 1 - shoulder;
  const side = w.front ? 0.69 : 0.715;
  w.adhesionX *= 1 + mix(0.551, 0.625, gravel) * pad;
  w.adhesionY *= 1 + mix(side, 0.814, gravel) * pad;
  w.stiffX *= 1 + mix(0.537, 0.625, gravel) * pad;
  w.stiffY *= 1 + mix(w.front ? 0.896 : 0.91, 1.15, gravel) * pad;
}

// Useful lateral acceleration (g) and expected steer per g (radians) for
// the input rack and stability controller. The input adapter sees only
// chassis data and contact patches. It never reads the racing line.
export const gripGP = (v, loose) => mix(2.115 + 0.000445 * v * v, 1.182 + 0.000258 * v * v, loose);
// Fit from a series of constant-speed step steers. The outside tires
// stiffen under wing load. The slip needed per g falls at speed but
// rises again as the rear tires run out of lateral force.
export const rearGP = (v, loose, fraction) =>
  ((1 + 0.000302 * v * v) * mix(41.8, 15.62, loose)) / (1 + 0.652 * fraction * fraction);
export const gradientGP = (v, loose, fraction = 0.65) =>
  (mix(0.00265, 0.0077, loose) + mix(0.0149, 0.043, loose) * fraction ** 3) / (1 + 0.000349 * v * v);
export const rawGP = (v) => 59.7 / (63 + v * v) + 0.059 + 0.043 * (1 - smooth(9, 30, v));

// Approximate accelerations for a human-input test driver, coach and
// opponents. These estimates are never applied as forces.
export const driveGP = (v) => Math.min(18.9, 605 / Math.max(3, v));
export const brakeGP = (loose) => mix(35.2, 26.8, loose);
export const DRAG_GP = 0.000778;
