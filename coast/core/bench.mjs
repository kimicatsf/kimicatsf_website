// A stationary run in the garage. Use the real throttle, turbo, idle
// governor, open clutch and grid limiter without stepping the parked body.
import { orient } from './alignment.mjs';
import { WHEELBASE } from './formula.mjs';
import { tanRack } from './scalar.mjs';
import { controls, DT, SUBSTEPS } from './step.mjs';
import { MAX_RPM, IDLE, torqueAt, drive, makeEngine } from './power.mjs';
import { TAU, clamp } from './math.mjs';

export function curves(gp = false) {
  const sample = (rpm) => {
    const torque = torqueAt(rpm, gp);
    return { rpm, torque, watts: ((rpm * TAU) / 60) * torque };
  };
  const trace = [];
  let boost = sample(IDLE),
    peak = boost;
  for (let n = IDLE; n <= MAX_RPM; n += 1) {
    const p = sample(n);
    if (p.torque > boost.torque) boost = p;
    if (p.watts > peak.watts) peak = p;
    if (n % 100 === 0 || n === IDLE || n === MAX_RPM) trace.push(p);
  }
  return { trace, boost, peak };
}
export class Standstill {
  constructor(car) {
    this.car = car;
    this.left = 0;
    this.cmd = {};
    this.grace = 0;
  }
  steer(rack, dt = 1) {
    const c = this.car;
    // Use the driver's rate limit and the same upright geometry as on
    // track. A camera cut can jump straight to the new starting angle.
    controls(c, { rack, throttle: c.throttle, brake: c.brake, hand: c.hand }, dt);
    const tangent = tanRack(c.steer);
    for (const wheel of c.wheels) orient(wheel, tangent, WHEELBASE);
  }
  reset() {
    const c = this.car;
    c.staged = false;
    c.engine = makeEngine();
    c.throttle = c.brake = 0;
    this.left = this.grace = 0;
  }
  get gain() {
    return Math.min(this.grace * 0.61, 0.71);
  }
  advance(dt, amount, listen) {
    if (!(amount > 0 || this.grace > 0)) return;
    const c = this.car;
    c.staged = true;
    this.left += clamp(dt, 0, 0.106);
    this.cmd.throttle = amount;
    this.cmd.rack = c.steer;
    while (this.left >= DT) {
      controls(c, this.cmd);
      for (let i = 0; i < SUBSTEPS; i++) drive(c, DT / SUBSTEPS);
      if (listen) listen();
      this.grace = amount > 0 ? 4.25 : Math.max(0, this.grace - DT);
      this.left -= DT;
    }
    if (!this.grace) this.reset();
  }
}
