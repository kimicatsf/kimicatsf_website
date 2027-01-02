import { gpCompound } from './gp.mjs';
import { REAR } from './formula.mjs';
import { wetGrip } from './wet.mjs';
import { atan2, power } from './scalar.mjs';
import { clamp, hypot, mix, smooth, softZero } from './math.mjs';

// A compliant, combined-slip brush. Deflections are in metres. At speed a
// tread element relaxes over a distance. At rest it acts like a shear spring,
// so the brakes can hold on a hill without a minimum-speed hack.
// Standalone single-wheel fixtures default to the driven tire.
export const ROLL_RADIUS = REAR.roll;
export const FREE_RADIUS = REAR.free;
export const WHEEL_INERTIA = REAR.inertia;

export function compound(wheel) {
  const { gravel, shoulder, kerb, rut } = wheel.ground;
  const load = wheel.load;
  const reference = wheel.reference ?? 1692;
  // These are design parameters for a fictional, warm mixed-surface tire.
  // The shoulder is softer than the hard-pack. Raised paint is smoother too.
  const sensitivity = clamp(
    power(Math.max(0.24 * reference, load) / reference, -0.093 + 0.043 * gravel),
    0.81,
    1.14,
  );
  const base = sensitivity * (1 - 0.19 * kerb);
  wheel.adhesionX = base * mix(mix(1.292, 0.726 + 0.025 * rut, gravel), 0.5, shoulder);
  wheel.adhesionY =
    base *
    mix(
      mix(wheel.front ? 1.306 : 1.341, (wheel.front ? 0.637 : 0.688) + 0.034 * rut, gravel),
      0.45,
      shoulder,
    );
  const stiffness = clamp(power(Math.max(0.21 * reference, load) / reference, -0.16), 0.76, 1.21);
  wheel.stiffX = stiffness * load * mix(mix(29.8, 10.9, gravel), 6.8, shoulder);
  wheel.stiffY =
    stiffness *
    load *
    mix(mix(wheel.front ? 19.74 : 20.57, wheel.front ? 6.72 : 6.98, gravel), 4.75, shoulder);
  if (wheel.gp) gpCompound(wheel, gravel, shoulder);
  if (wheel.slick) {
    wheel.adhesionX *= 1 - 0.385 * wheel.slick;
    wheel.adhesionY *= 1 - 0.248 * wheel.slick;
    wheel.stiffY *= 1 - 0.197 * wheel.slick;
  }
  wheel.rolling = mix(mix(0.0135, 0.026 - 0.003 * rut, gravel), 0.063, shoulder);
  // On hard ground the rubber compound limits force. On loose ground
  // the strength of the shearing gravel accounts for more of the limit.
  if (wheel.temp) {
    const t = wheel.temp;
    const rubber = 1 - 0.63 * gravel - 0.21 * shoulder;
    const grip = 1 + rubber * (t.grip - 1);
    const elasticity = 1 + rubber * (t.elastic - 1);
    wheel.adhesionX *= grip;
    wheel.adhesionY *= grip;
    wheel.stiffX *= elasticity;
    wheel.stiffY *= elasticity;
    wheel.rolling += 0.0135 * (t.resistance - 1);
  }
  // The gravel already limits shear on loose ground. On returning to
  // pavement, fines under this piece of tread still interrupt contact.
  if (wheel.coating > 0 && gravel < 1 && shoulder < 1) {
    const film = wheel.coating * (1 - gravel) * (1 - shoulder);
    wheel.adhesionX *= 1 - 0.116 * film;
    wheel.adhesionY *= 1 - 0.139 * film;
    wheel.stiffX *= 1 - 0.071 * film;
    wheel.stiffY *= 1 - 0.093 * film;
    wheel.rolling += 0.0019 * film;
  }
  if (wheel.swept > 0) {
    const contact = wheel.swept;
    wheel.adhesionX *= 1 + 0.083 * contact;
    wheel.adhesionY *= 1 + 0.105 * contact;
    wheel.stiffX *= 1 + 0.127 * contact;
    wheel.stiffY *= 1 + 0.159 * contact;
    wheel.rolling *= 1 - 0.177 * contact;
  }
  if (wheel.water > 0 || wheel.damp > 0.000001) wetGrip(wheel);
  else wheel.wetLoss = wheel.lift = 0;
}

export function brushScale(q) {
  return q >= 3 ? 1 / q : 1 - q / 3 + (q * q) / 27;
}

// Resultant force behind the patch centre. Parabolic pressure,
// triangular adhesion region. q is total normalized brush demand.
// For a 138 mm footprint the zero-slip trail is 23 mm. The moment
// disappears in full sliding. Equation 2.12, Hsu, Stanford (2009).
export function pneumatic(q) {
  if (q >= 3) return 0;
  const area = 1 - q / 3;
  return (area * area * area) / brushScale(q);
}

// One signed wheel. Solve the wheel inertia and the contact shear together.
// Starting with the locked solution chooses the brake direction even through
// zero speed. No brake can spin a stationary wheel backwards.
export function tire(w, dt) {
  compound(w);
  const R = w.radius ?? ROLL_RADIUS;
  const dtJ = dt / (w.inertia ?? WHEEL_INERTIA),
    load = w.load;
  const brake = (w.brakeTorque + R * load * w.rolling) * dtJ;
  const free = w.spin + w.driveTorque * dtJ;
  const speed = Math.abs(w.u);
  if (load < 3) {
    w.spin = softZero(free, brake);
    w.thrust = w.align = w.trail = 0;
    w.fx = w.fy = w.ex = w.ey = w.slip = w.angle = w.utilization = w.scrub = w.heat = 0;
    return;
  }
  const xPeak = load * w.adhesionX,
    yPeak = load * w.adhesionY;
  const loose = w.ground.gravel,
    lx = 0.25 + 0.11 * loose,
    ly = 0.39 + 0.1 * loose;
  const flow = Math.max(speed, 0.35 * Math.abs(w.spin * R));
  const ax = 1 / (1 + (dt * flow) / lx),
    ay = 1 / (1 + (dt * flow) / ly);
  const kx = w.stiffX / lx,
    ky = w.stiffY / ly;
  const viscous = (1 - smooth(0.5, 4, flow)) * Math.min(1, load / 1730);
  const bx = kx * dt * ax + 9340 * viscous;
  const by = ky * dt * ay + 6640 * viscous;
  const zeroX = (kx * ax * w.ex - bx * w.u) / xPeak;
  // Camber thrust builds only while rolling. A locked or motionless
  // wheel cannot generate it. Use the same distance relaxation and
  // force budget as the rest of the lateral brush. Keep its moment
  // separate as camber force acts slightly ahead of the axle.
  const run = Math.min(speed, Math.abs(w.spin * R));
  const roll = smooth(0.6, 4.8, run);
  const curl = clamp(w.inclination || 0, -0.211, 0.211) * (0.102 - 0.039 * loose) * run * roll;
  const thrust = ((w.thrust || 0) + dt * curl) * ay;
  const demandY = (ky * (ay * w.ey + thrust) - by * w.v) / yPeak;
  const gain = (bx * R) / xPeak,
    react = R * dtJ * xPeak;
  let factor = 1,
    omega = 0,
    demandX = 0,
    q = 0;
  // A scalar reduction of the brush stiffness enforces a friction ellipse.
  // For fixed factor, the implicit longitudinal solve is linear on each
  // side of the disk brake's static interval.
  for (let i = 0; i < 4; i++) {
    omega = softZero(free - react * factor * zeroX, brake) / (1 + react * factor * gain);
    demandX = zeroX + gain * omega;
    q = hypot(demandX, demandY);
    const kinetic =
      hypot((w.stiffX * (R * omega - w.u)) / xPeak, (w.stiffY * w.v) / yPeak) / Math.max(speed, 0.65);
    factor =
      brushScale(q) * (1 - (0.158 - 0.086 * loose) * smooth(2.45, 6.55, kinetic) * smooth(1.55, 2.5, q));
  }
  let x = demandX * factor,
    y = demandY * factor;
  const dv = R * omega - w.u;
  const slide = hypot(dv, w.v);
  if (q > 2.25 && slide > 0.55) {
    // Locked or spinning tread tends towards kinetic friction opposite the
    // patch velocity. Weight by the two coefficients on loose ground.
    const v = softZero(omega * R, 0.0001) - w.u;
    const mag = hypot(x, y) / Math.max(0.05, hypot(v * xPeak, w.v * yPeak));
    const t = smooth(2.25, 5.25, q) * smooth(0.55, 2.35, slide);
    x = mix(x, mag * v * xPeak, t);
    y = mix(y, -mag * w.v * yPeak, t);
  }
  w.fx = x * xPeak;
  w.fy = y * yPeak;
  const patch = clamp(Math.sqrt(load / ((w.reference ?? 1692) * (w.temp?.rate || 1))), 0.51, 1.52);
  w.trail = 0.023 * patch * pneumatic(q) * roll * Math.sign(w.u);
  w.align = w.trail * (w.fy - 1.29 * ky * thrust * factor * (1 - smooth(1.64, 3, q)));
  w.spin = softZero(free - R * dtJ * w.fx, brake);
  // Project the internal spring back after sustained sliding, so unloading
  // the brake releases an actual wheel, not a store of unbounded strain.
  const plastic = Math.min(1, (1.24 + 1.95 * smooth(0.4, 3.2, flow)) / Math.max(0.0001, q));
  w.ex = (w.ex + dt * (R * w.spin - w.u)) * ax * plastic;
  w.ey = (w.ey - dt * w.v) * ay * plastic;
  w.thrust = thrust * plastic;
  w.slip = (R * w.spin - w.u) / Math.max(2, speed);
  w.angle = atan2(w.v, Math.max(0.35, speed));
  w.utilization = hypot(x, y);
  w.scrub = hypot(R * w.spin - w.u, w.v);
  w.heat = Math.max(0, (R * w.spin - w.u) * w.fx - w.v * w.fy);
}
