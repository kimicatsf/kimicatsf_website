import {
  incoming,
  lock,
  nearest,
  YARN,
  LASER,
  PULSE,
  MILK,
  ZOOM,
  GUARD,
} from '../../../coast/core/pickups.mjs';
import { RATE } from '../../../coast/core/step.mjs';
import { LOCK } from '../../../coast/core/step.mjs';
import { clamp } from '../../../coast/core/math.mjs';
import { Competitor, character } from '../../../coast/core/traffic.mjs';

// This is a test driver, never imported by the playable site. It can
// move an axis, squeeze a trigger or press a button. It cannot change
// a vehicle, a time, a lap count or a rendered pose.
const translate = (x, dead, max) =>
  x === 0 ? 0 : Math.sign(x) * (dead + (max - dead) * Math.min(1, Math.abs(x)));
export class TestPad {
  constructor() {
    this.pad = {
      index: 0,
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
  }
  connect() {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [this.pad], configurable: true });
  }
  move({
    keys = false,
    steer = 0,
    throttle = 0,
    brake = 0,
    hand = 0,
    fire = false,
    reverse = false,
    back = false,
    look = 0,
    shift = 0,
  }) {
    const { axes, buttons } = this.pad;
    axes[0] = keys ? 0 : translate(steer, 0.093, 0.985);
    buttons[14].pressed = keys && steer < 0;
    buttons[15].pressed = keys && steer > 0;
    axes[2] = translate(look, 0.153, 0.963);
    buttons[7].value = translate(throttle, 0.025, 1);
    buttons[6].value = translate(brake, 0.025, 1);
    buttons[7].pressed = throttle > 0.5;
    buttons[6].pressed = brake > 0.5;
    buttons[0].pressed = !!fire;
    buttons[13].pressed = !!hand;
    buttons[1].pressed = back;
    buttons[3].pressed = reverse;
    buttons[4].pressed = shift < 0;
    buttons[5].pressed = shift > 0;
  }
}
export class Wheel {
  constructor(race, { skill = 1, number = 0, wait = 0, modifiers = {} } = {}) {
    this.driver = new Competitor(race.traffic, { ...character(number, skill, race.seed), ...modifiers });
    this.driver.grid = race.player.frame.d;
    this.wait = wait;
    this.race = race;
    this.command = {};
  }
  read() {
    const r = this.race;
    if (r.finished) return {};
    if (!r.live) return { throttle: r.ticks + r.duration >= this.wait ? 1 : 0 };
    const cmd = this.driver.run(r.player, r.pack);
    this.command.steer = clamp(cmd.rack / LOCK, -1, 1);
    this.command.throttle = cmd.throttle;
    this.command.brake = cmd.brake;
    this.command.reverse = !!cmd.reverse;
    this.command.fire = !!r.items && itemButton(r);
    return this.command;
  }
}

// A press/release pair on the emulated controller. Read the same
// warning, crosshair and pack as the player. No control of dealt items.
export function itemButton(r) {
  if (r.ticks % 12 !== 0 || !r.live) return false;
  const c = r.player,
    p = r.items.pockets[0],
    kind = p.held;
  const warning = incoming(r);
  if (!kind) return p.shield <= r.ticks && p.cool <= r.ticks && !!warning && warning.seconds < 0.33;
  const age = (r.ticks - p.since) / RATE;
  const remaining = (p.gate?.at ?? r.road.length * r.laps) - r.you.distance;
  if (age < 0.58) return false;
  if (warning && warning.seconds < 1.33 && (kind === PULSE || kind === GUARD)) return true;
  if (remaining < Math.max(42, c.speed * 1.29)) return true;
  if (age < 0.91) return false;
  if (kind === PULSE) return nearest(r, 0, 1, 38) >= 0 || nearest(r, 0, -1, 33) >= 0;
  if (kind === ZOOM) return c.brake < 0.028 && c.throttle > 0.13 && c.u > 12 && c.engine.gear >= 2;
  if (kind === YARN || kind === LASER) return lock(r, 0) >= 0;
  if (kind === MILK) return age > 1.95 && nearest(r, 0, -1, 172) >= 0;
  return age > 1.78;
}
