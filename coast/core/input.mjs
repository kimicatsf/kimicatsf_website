import { brakeGP, driveGP, DRAG_GP, gradientGP, gripGP, rawGP, rearGP } from './gp.mjs';
import { METRICS as CAR, WHEELBASE } from './formula.mjs';
import { atan2, atan, power } from './scalar.mjs';
import { G, approach, clamp, mix, smooth, sat } from './math.mjs';
import { DT, LOCK } from './step.mjs';

const { abs, max, min } = Math;
export const steeringGrip = (v, loose, gp = false) =>
  gp ? gripGP(v, loose) : mix(1.286 + 0.000115 * v * v, 0.682, loose);
export const keyGrip = (v, loose, gp = false) =>
  steeringGrip(v, loose, gp) * (gp ? 1 - 0.205 * smooth(27, 62, v) : 1);
export const keyGain = (v, gp = false) =>
  gp ? 0.53 - 0.343 * smooth(22, 56, v) : 0.65 - 0.31 * smooth(17, 49, v);
export const keyRise = (flowing, fast, gp = false) =>
  gp ? (4.18 - 1.27 * flowing) * (1 - 0.377 * fast) : (3.65 - 1.09 * flowing) * (1 - 0.225 * fast);
export const keyFall = (flowing, fast, gp = false) =>
  gp ? (6.1 - 1.6 * flowing) * (1 - 0.165 * fast) : (5.78 - 1.18 * flowing) * (1 + 0.25 * fast);
export const keyPosition = (x, v, gp = false) => x * mix(keyGain(v, gp), 1, abs(x));

export function deadzone(value, inside = 0.09, outside = 0.98) {
  return Math.sign(value) * sat((abs(value) - inside) / (outside - inside));
}

// Translate a thumb or two binary keys to the finite steering range of
// a rack. An angle command still has to pass the rack's rate limit. This
// layer can see the moving car and tires but has no map, racing line,
// checkpoint, desired heading, camera or opponent information.
export class Driver {
  constructor() {
    this.command = {};
    this.clear();
  }
  clear() {
    this.stick = 0;
    this.key = 0;
    this.digital = false;
    this.loose = 0;
    this.filter = 0;
  }
  sample(c, input, mode = 'sport') {
    const cmd = this.command;
    const axis = clamp(input.steer || 0, -1, 1);
    cmd.throttle = sat(input.throttle || 0);
    cmd.brake = sat(input.brake || 0);
    cmd.hand = sat(input.hand || 0);
    cmd.shift = clamp(Math.round(input.shift || 0), -1, 1);
    cmd.reverse = !!input.reverse;
    cmd.fire = !!input.fire;
    cmd.rear = cmd.fire && !!input.back;
    if (mode === 'wheel' || input.wheel) {
      this.key = this.filter = 0;
      if (c.gp) this.digital = false;
      this.stick = axis;
      cmd.rack = axis * LOCK;
      return cmd;
    }
    const v = abs(c.u);
    const flowing = smooth(6, 37, v);
    const fast = smooth(22, 49, v);
    const beta = atan2(c.v, max(4, v));
    const correcting = smooth(0.039, 0.32, abs(beta)) * (beta * axis > 0 ? 1 : 0);
    const releasing = axis * this.stick <= 0 || abs(axis) < abs(this.stick);
    // A key-up event leaves no steering key held. Keep the keyboard
    // release curve until neutral instead of switching halfway to a
    // thumbstick's faster return. An explicit new deflection takes over.
    // In the GP car the yaw filter can still be unwinding when the rack
    // input reaches zero. Keep the last active grip curve for that tail.
    if (axis || (!c.gp && !this.stick)) this.digital = !!input.keys;
    if (this.digital) {
      // On fast straights the first part of the key travel is finer.
      // Release faster than turn-in. Keep the full lock and give back
      // the rate for deliberate countersteer.
      const rise = keyRise(flowing, fast, c.gp);
      const fall = keyFall(flowing, fast, c.gp);
      this.key = approach(this.key, axis, DT * ((releasing ? fall : rise) + 3.2 * correcting));
      this.stick = keyPosition(this.key, v, c.gp);
    } else {
      const target = axis * (0.58 + 0.42 * power(abs(axis), 1.365));
      this.stick = approach(this.stick, target, DT * ((releasing ? 8.48 : 6.48) + correcting * 4));
      this.key = this.stick;
    }
    const raw = c.gp ? rawGP(v) : atan(34.2 / (44 + v * v)) + 0.046 + 0.037 * (1 - smooth(8, 30, v));
    if (mode === 'direct' || c.u < 0) {
      cmd.rack = this.stick * min(LOCK, raw + 0.46 * correcting);
      return cmd;
    }
    let loose = 0,
      wet = 0;
    for (const w of c.wheels) {
      loose += 0.25 * min(1, w.ground.gravel + w.ground.shoulder);
      if (c.gp) wet += 0.25 * w.wetLoss;
    }
    this.loose += (loose - this.loose) * 0.104;
    // Use speed, available tire adhesion and the wheelbase to make the
    // first few degrees precise at speed. Low-speed lock is unchanged.
    const limit = (this.digital ? keyGrip : steeringGrip)(v, this.loose, c.gp) * (1 - 0.78 * wet);
    const curve = min(0.239, (limit * G) / max(21, v * v)) * this.stick;
    const expected = clamp(curve * v, c.gp ? -1.78 : -1.35, c.gp ? 1.78 : 1.35);
    this.filter += (expected - this.filter) * (c.gp ? 0.32 - 0.154 * fast : 0.154);
    const bend = c.gp ? this.filter / max(4, v) : curve;
    const lateral = (v * v * bend) / G,
      used = min(1, abs(lateral) / limit);
    const rack =
      atan(WHEELBASE * bend) +
      lateral * (c.gp ? gradientGP(v, this.loose, used) : mix(0.025, 0.048, this.loose));
    const neutral =
      CAR.back * bend - lateral / (c.gp ? rearGP(v, this.loose, used) : mix(20.57, 6.98, this.loose));
    // Use the faster response to small corrections only near the
    // expected slip. Do not amplify a large slide after a sudden lift.
    const excess = max(abs(beta) - mix(0.064, 0.129, this.loose), 0);
    const weight = mix(1.04, 0.81, smooth(0, 0.088, excess));
    const adjust = clamp(
      (beta - neutral) * weight * (c.gp ? 0.79 : 1) +
        (c.gp ? 0.115 - 0.048 * fast : 0.101 + 0.044 * fast) * (this.filter + c.wu),
      -0.45,
      0.45,
    );
    const response = smooth(5, 11, v) * (1 - 0.74 * c.hand);
    const output = mix(this.stick * min(LOCK, raw + 0.46 * correcting), rack + adjust, response);
    cmd.rack = clamp(output, -LOCK, LOCK);
    return cmd;
  }
}

// An optional teaching aid. It only adds brake pressure and lifts the
// throttle. It never adds acceleration or steering. Kept separate from
// Driver so it cannot affect unassisted play.
export class BrakeCoach {
  constructor(profile) {
    this.plan = profile;
    this.here = {};
    this.target = {};
    this.value = 0;
    this.pedal = 1;
  }
  advise(c) {
    const s = c.frame.s,
      v = c.u;
    const f = this.plan.line.at(s, this.here);
    const point = this.plan.at(s + max(0, 0.36 * v) / f.scale, this.target);
    const needed =
      1.88 * (v - point.speed) -
      min(0, point.accel) * 0.83 -
      max(0, point.accel) * 0.87 -
      G * f.grade -
      0.15 -
      (c.gp ? DRAG_GP : 0.000676) * v * v;
    const allowance = sat((0.43 - needed) / (0.43 + (c.gp ? driveGP(v) : min(12.48, 249 / max(3, v)))));
    this.pedal = mix(1, allowance, smooth(9, 16, v));
    this.value =
      clamp(needed / (c.gp ? 0.925 * brakeGP(f.loose) : mix(16.2, 12.8, f.loose)), 0, 0.916) *
      smooth(6, 11, v);
    return this.value;
  }
  assist(c, cmd) {
    const brake = this.advise(c);
    if (c.engine.gear > 0 && cmd.hand < 0.1) {
      cmd.brake = max(cmd.brake, brake);
      cmd.throttle = brake > 0.003 ? 0 : min(this.pedal, cmd.throttle);
    }
    return cmd;
  }
}
