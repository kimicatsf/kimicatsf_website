import { sat, smooth, TAU } from './core/math.mjs';
import { DT } from './core/step.mjs';

// The large grip motors are slow. Use them for the axle striking a kerb,
// touchdowns, changes of gear and contact. The small motor can carry much
// finer texture. Both handles receive pedal cues on two-motor gamepads.
const { min, max, abs } = Math;
const dual = 'dual-rumble',
  trigger = 'trigger-rumble';
const limit = (k, x) => Math.min(1, k * sat(x));

export class Feedback {
  constructor() {
    this.loads = new Float64Array(4);
    this.device = null;
    this.running = false;
    this.flush();
  }
  flush() {
    this.loads.fill(-1);
    this.strong = this.weak = this.left = this.right = this.absTime = 0;
    this.gear = 0;
  }
  tick(c, race) {
    const engine = c.engine;
    const motion = smooth(0.8, 9, c.speed);
    let knock = 0,
      rise = 0,
      surface = 0,
      scrub = 0,
      grab = 0,
      drive = 0;
    for (let i = 0; i < 4; i++) {
      const w = c.wheels[i],
        g = w.ground;
      const force = w.load;
      const bump = this.loads[i] < 0 ? 0 : force - this.loads[i];
      this.loads[i] = force;
      if (force < 65) continue;
      const weight = sat(force / w.reference);
      const texture = min(1.5, 0.79 * g.gravel * (1 - 0.39 * w.swept) + g.shoulder + 1.26 * g.kerb);
      surface += 0.25 * weight * texture;
      knock = max(knock, abs(bump));
      rise = max(rise, bump);
      // Utilisation is the vector sum relative to available force, so
      // trail braking and simultaneous steering count toward the same cue.
      const rolling = smooth(1.05, 4.15, w.scrub);
      const strain = smooth(0.735, 0.993, w.utilization);
      scrub = max(scrub, weight * strain * rolling);
      const slip = w.slip * Math.sign(w.u || engine.gear);
      grab = max(grab, weight * smooth(0.063 + 0.067 * g.gravel, 0.162 + 0.15 * g.gravel, -slip));
      drive = max(drive, weight * smooth(0.071 + 0.081 * g.gravel, 0.214 + 0.165 * g.gravel, slip));
    }
    const changing = this.gear && this.gear !== engine.gear;
    const engagement = changing ? (0.154 + 0.157 * engine.charge) * motion : 0;
    this.gear = engine.gear;
    const impact = smooth(0.15, 6.25, c.hit) * 0.946;
    const metal = smooth(0.01, 3.8, c.scrape);
    const rebound = 0.622 * smooth(362, 2620, rise);
    const bump = motion * smooth(108, 904, knock);
    const terrain = motion * surface * (0.131 + 0.146 * bump);
    const pulsing = engine.absActive > 0 && c.brake > 0.12;
    // The ABS phase starts with pressure release. Reserve the strongest
    // continuous pedal signal for actual lockup when ABS is disabled.
    const pulse = pulsing ? 0.5 + 0.5 * Math.cos(TAU * 8.4 * this.absTime) : 0;
    this.absTime = pulsing ? this.absTime + DT : 0;
    const arrest = motion * c.brake * (pulsing ? 0.207 + 0.501 * pulse + 0.152 * grab : 0.82 * grab);
    const spin = c.throttle * (0.64 * drive + 0.286 * sat(2.67 * engine.tcCut)) * smooth(0.4, 4.6, c.speed);
    const rev = engine.revCut ? 0.203 * c.throttle : 0;
    const wheel = motion * scrub * (1 - 0.41 * min(1, surface));
    // Peak envelopes sampled at the physics rate retain short impulses
    // even if a display frame spans multiple contacts or gear changes.
    const heave = max(impact, engagement, rebound, 0.266 * metal) + 0.086 * bump + 0.076 * wheel;
    const texture =
      0.25 * pulse +
      0.27 * wheel +
      terrain +
      0.087 * bump +
      0.152 * metal +
      0.5 * impact +
      0.228 * spin +
      rev;
    this.strong = max(this.strong * 0.876, sat(heave));
    this.weak = max(this.weak * 0.688, sat(texture));
    this.left = max(this.left * 0.661, sat(arrest));
    this.right = max(this.right * 0.777, sat(spin + rev));
    if (race?.items) this.pins(race.items.events, race.ticks);
  }

  // The light key of an enamel pickup, the recoil of a launch, then
  // a double tap for a swat that connects. Leave the triggers for tire
  // slip. A clean race never submits any of these effects.
  pins(events, tick) {
    for (let j = events.length - 1; j >= 0; j--) {
      const e = events[j],
        age = tick - e.tick;
      if (age > 21) break;
      if (age < 0 || (e.i && e.who !== 0)) continue;
      if (e.type === 'return' && !e.i && age >= 13 && age < 19) {
        this.weak = max(this.weak, 0.54);
      }
      if (age > 6) continue;
      if (e.type === 'hit') {
        this.strong = max(this.strong, e.i ? 0.21 : 0.54);
        this.weak = max(this.weak, e.i ? 0.31 : 0.29);
      } else if (!e.i) {
        if (e.type === 'take') this.weak = max(this.weak, 0.27);
        if (e.type === 'cast') this.strong = max(this.strong, 0.29);
        if (e.type === 'block' || e.type === 'return') this.weak = max(this.weak, 0.54);
        if (e.type === 'swat') this.weak = max(this.weak, 0.16);
      }
    }
  }
  stop() {
    if (!this.running) return;
    this.running = false;
    try {
      this.device?.reset?.()?.catch?.(() => {});
    } catch {
      // The pad can be disconnected between the input poll and this call.
    }
  }
  clear() {
    this.stop();
    this.flush();
    this.next = 0;
  }
  send(pad, strength, now) {
    const device = pad?.vibrationActuator;
    if (device !== this.device) {
      this.stop();
      this.device = device;
      this.next = 0;
      this.failed = false;
      this.trigger = !!device?.effects?.includes?.(trigger);
    }
    if (!device?.playEffect || this.failed || !(strength > 0)) {
      this.stop();
      return;
    }
    if (now < this.next) return;
    const strong = limit(strength, this.strong);
    const weak = limit(strength, this.weak + (!this.trigger ? 0.234 * this.left + 0.122 * this.right : 0));
    const left = limit(strength, this.left);
    const right = limit(strength, this.right);
    if (max(strong, weak, this.trigger ? left : 0, this.trigger ? right : 0) < 0.024) {
      this.stop();
      return;
    }
    const effect = this.trigger ? trigger : dual;
    const params = { duration: 68, startDelay: 0, strongMagnitude: strong, weakMagnitude: weak };
    if (this.trigger) {
      params.leftTrigger = left;
      params.rightTrigger = right;
    }
    this.next = now + 24;
    // Some browsers expose an actuator but reject a particular effect.
    // Fall back to grip motors. Never loop on a disconnected device.
    const fail = () => {
      if (device !== this.device) return;
      if (effect === trigger) this.trigger = false;
      else this.failed = true;
    };
    try {
      this.running = true;
      device.playEffect(effect, params)?.catch?.(fail);
    } catch {
      fail();
    }
  }
}
