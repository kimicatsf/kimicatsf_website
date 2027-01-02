import { brakeGP, driveGP, DRAG_GP, gradientGP, gripGP, rearGP } from './gp.mjs';
import { METRICS as CAR, WHEELBASE } from './formula.mjs';
import { atan2, atan, sin } from './scalar.mjs';
import { G, clamp, hypot, mix, sat, smooth } from './math.mjs';

export class Pilot {
  constructor(plan) {
    this.plan = plan;
    this.here = {};
    this.point = {};
    this.target = {};
    this.cmd = {};
  }

  run(car, offset = 0, limit = Infinity, approach = null) {
    const { plan, here, point, target, cmd } = this;
    const { line } = plan;
    const { s } = car.frame,
      v = car.speed;
    line.at(s, here);
    // Aim along the direction of travel. The slip expected
    // at a loaded rear axle is a feedforward reference for countersteering.
    const preview = clamp(5 + 0.42 * v, 5, 22);
    line.at(s + preview / here.scale, point);
    const dx = point.x - offset * point.fz - car.x,
      dz = point.z + offset * point.fx - car.z;
    const length = hypot(dx, dz);
    const path = atan2(dz, dx);
    const velocity = atan2(car.vz, car.vx);
    const face = atan2(car.F.z, car.F.x);
    const beta = atan2(car.v, Math.max(3, car.u));
    const toward = path - (v > 2 ? velocity : face);
    const requested = (2 * sin(toward)) / Math.max(2, length);
    // Include the high-speed load on the front wing when limiting
    // corrective steering. A constant cap asks the car to run wide
    // even when there is still lateral grip on a fast, tightening bend.
    const grip = car.gp ? 0.933 * gripGP(v, here.loose) : mix(1.086 + 0.00013 * v * v, 0.61, here.loose);
    const limitK = (G * grip) / Math.max(v * v, 25);
    const k = approach ? clamp(requested, -limitK, limitK) : requested;
    const lateral = (v * v * k) / G;
    const fraction = Math.min(1, Math.abs(lateral) / grip);
    const slip =
      CAR.back * k - lateral / (car.gp ? rearGP(v, here.loose, fraction) : 20.57 - 13.59 * here.loose);
    cmd.rack =
      atan(WHEELBASE * k) +
      (car.gp ? gradientGP(v, here.loose, fraction) : 0.018 + 0.016 * here.loose) * lateral +
      (car.gp ? 0.127 - 0.059 * smooth(32, 71, v) : approach ? 0.157 : 0.116) * (v * k + car.wu) +
      0.84 * (beta - slip) * smooth(3, 9, v);
    if (approach) {
      target.speed = approach.speed;
      target.accel = approach.accel;
    } else plan.at(s + (0.155 * v) / here.scale, target);
    const speed = Math.min(target.speed, limit);
    const demand = clamp(
      1.85 * (speed - v) +
        Math.min(0, target.accel) * 0.71 +
        Math.max(0, target.accel) * 0.92 +
        G * here.grade +
        0.15 +
        (car.gp ? DRAG_GP : 0.000676) * v * v,
      car.gp ? -33 : -14,
      car.gp ? 19 : 12,
    );
    const power = car.gp ? driveGP(v) : Math.min(12.48, 249 / Math.max(3, v));
    cmd.throttle = sat((demand + 0.43) / (power + 0.43));
    cmd.brake = sat((-demand - 0.6) / (car.gp ? brakeGP(here.loose) : mix(17.72, 14.5, here.loose)));
    // The driven axle also supplies lateral force. Close the throttle
    // progressively if the rear slip exceeds the expected slip in the turn.
    const drift = Math.abs(beta - slip);
    const sideSlip = smooth(0.047, 0.146, drift) * smooth(6, 13, v);
    cmd.throttle *= 1 - 0.85 * sideSlip;
    if (approach) {
      // Trail off the brakes as the front wheels take a set. A sustained
      // mismatch between yaw rate and target curvature calls for less brake
      // pressure before asking the fronts to catch a slide.
      const betaError = Math.abs(beta - slip);
      const yaw = Math.abs(v * k + car.wu);
      const confidence = 1 - smooth(0.09, 0.325, betaError + 0.17 * yaw);
      const used = Math.min(1, Math.abs(lateral) / (grip * 1.062));
      const reserve = Math.sqrt(Math.max(0.0625, 1 - used * used));
      if (v > 6) {
        cmd.brake = Math.min(cmd.brake, (0.08 + reserve * 0.756) * confidence + 0.027);
        cmd.throttle = Math.min(cmd.throttle, 0.42 + 0.85 * confidence);
      }
    }
    return cmd;
  }
}
