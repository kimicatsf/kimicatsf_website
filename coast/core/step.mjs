import { atan, atan2, power } from './scalar.mjs';
import { clamp, approach, mix, smooth, sat } from './math.mjs';
import { rawGP } from './gp.mjs';
import { METRICS } from './formula.mjs';
import { integrate, synchronize } from './rig.mjs';
import { walls, cars, skidPlate } from './collision.mjs';
import { slipstream } from './wake.mjs';
import { reverse, shift } from './power.mjs';

export const RATE = 120;
export const DT = 1 / RATE;
export const SUBSTEPS = 3;
export const LOCK = METRICS.rack;

// An input rack, independent of the map, the racing line and the camera.
// A key can be feathered. A stick uses a softer centre. In direct mode the
// driver supplies an actual road-wheel angle, with only a mechanical slew.
export function controls(c, cmd, dt = DT) {
  if (cmd.reverse) reverse(c);
  if (cmd.shift) shift(c, cmd.shift);
  const gas = sat(cmd.throttle || 0),
    brake = c.staged ? 1 : sat(cmd.brake || 0);
  c.throttle = approach(c.throttle, gas, dt * (gas > c.throttle ? 7.2 : 11.8));
  c.brake = approach(c.brake, brake, dt * (brake > c.brake ? 10.8 : 13.5));
  c.hand = approach(c.hand, sat(cmd.hand || 0), dt * 15);
  if (cmd.rack !== undefined) {
    c.steer = approach(c.steer, clamp(cmd.rack, -LOCK, LOCK), 2.75 * dt);
    return;
  }
  const stick = clamp(cmd.steer || 0, -1, 1),
    v = Math.abs(c.u);
  const scale = cmd.keys ? 1 : 0.35 + 0.65 * power(Math.abs(stick), 0.62);
  const beta = atan2(c.v, Math.max(4, v));
  const counter = beta * stick * Math.sign(c.u) > 0 ? smooth(0.045, 0.44, Math.abs(beta)) : 0;
  const range = Math.min(
    LOCK,
    (c.gp ? rawGP(v) : atan(34.2 / (44 + v * v)) + 0.046 + 0.037 * (1 - smooth(8, 30, v))) + 0.46 * counter,
  );
  const target = stick * scale * range;
  const releasing = target * c.steer <= 0 || Math.abs(target) < Math.abs(c.steer);
  const slew = Math.min(2.75, range * mix(3.85, 2.35, smooth(6, 37, v)) + 0.042);
  const speed = cmd.keys ? slew * (releasing ? 1.82 : 1) : 1.9;
  c.steer = approach(c.steer, target, dt * Math.min(2.75, speed + 0.95 * counter));
}

// Driver commands are sampled at 120 Hz. The substeps are fixed even on
// slow screens. Never pass a variable display frame length to the suspension.
export function step(pack, road, commands, solid = true, sweep = null) {
  const n = pack.length;
  slipstream(pack, solid, DT);
  for (let i = 0; i < n; i++) {
    const c = pack[i];
    c.hit = c.wallHit = c.scrape = 0;
    controls(c, commands[i]);
  }
  for (let j = 0; j < SUBSTEPS; j++) {
    for (let i = 0; i < n; i++) integrate(pack[i], road, DT / SUBSTEPS, sweep);
    let again = false;
    if (solid) {
      for (let i = 0; i < n - 1; i++)
        for (let k = i + 1; k < n; k++) {
          if (!pack[i].ghost && !pack[k].ghost && cars(pack[i], pack[k])) again = true;
        }
    }
    for (let i = 0; i < n; i++) {
      walls(pack[i], road);
      skidPlate(pack[i], road);
    }
    if (again) {
      for (let i = n - 1; i > 0; i--)
        for (let k = i - 1; k >= 0; k--) if (!pack[i].ghost && !pack[k].ghost) cars(pack[i], pack[k]);
      for (let i = 0; i < n; i++) {
        walls(pack[i], road);
        skidPlate(pack[i], road);
      }
    }
  }
  // Every axle reads the same settled surface during a tick. Deposit
  // after all cars have integrated so iteration order cannot help a car.
  for (let i = 0; i < n; i++) {
    const c = pack[i];
    synchronize(c, road);
    if (sweep && !c.ghost)
      for (const wheel of c.wheels) {
        sweep.contact(wheel, DT);
        if (sweep.water) sweep.water.wipe(wheel, DT);
      }
  }
  if (sweep?.water) sweep.water.time += DT;
}
