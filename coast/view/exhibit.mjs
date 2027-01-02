import { Session } from '../session.mjs';
import { Spring } from './camera.mjs';
import { clamp } from '../core/math.mjs';
import { place } from '../core/rig.mjs';
import { Standstill } from '../core/bench.mjs';
import { rock } from '../core/bobble.mjs';
import { RATE, DT } from '../core/step.mjs';
import { beauty } from './framing.mjs';
import { helmetView, detailView, sparkle } from './gallery.mjs';
import { COCKPIT, KITTEN, LID, LOOKS, steers } from '../core/options.mjs';
export { LOOKS };

const { sin } = Math;
const heroAngle = -0.893;

const names = ['angle', 'rise', 'ratio', 'bias', 'slant', 'pan', 'pivot', 'high', 'zoom'];

export class Exhibit {
  constructor(road, scheme = 0) {
    this.session = new Session(road, { mode: 'free', scheme, gp: true });
    this.scheme = scheme;
    this.look = 0;
    this.garage = false;
    this.springs = Object.fromEntries(names.map((x) => [x, new Spring()]));
    this.seconds = 0;
    this.cursorX = 0;
    this.cursorY = 0;
    this.reset();
    this.resetStand();
    const r = this.session.race;
    const c = place(r.player, road, 1780.6, 1.12, 0, 0.997);
    this.test = new Standstill(c);
    r.you.replace(c.frame.s);
    this.rack = 0;
    this.test.steer(0.143);
    // Let the spring settle on the banked surface before the first photograph.
    for (let step = 0; step < 2 * RATE; step++) rock(c.lucky, c, DT);
    this.sway = 0;
    this.balance = 0;
    this.tick(0);
  }
  get inside() {
    return this.look === COCKPIT || this.look === KITTEN;
  }
  resetStand() {
    this.turn = 0.365;
    this.tilt = 0.068;
    this.macro = 0.957;
  }
  reset() {
    if (this.look === LID) return this.resetStand();
    this.orbit = -1.31;
    this.lift = 0.953;
    this.zoom = 1;
  }
  // The pit's still photograph uses the preview livery and fresh camera
  // springs, leaving the visitor's garage view and steering angle alone.
  workbench() {
    return Object.assign(Object.create(this), {
      look: 0,
      garage: true,
      orbit: -1.15,
      lift: 0.511,
      zoom: 1.12,
      springs: Object.fromEntries(names.map((x) => [x, new Spring()])),
    });
  }
  panel(open, view = 0) {
    if (open && !this.garage) {
      this.reset();
      this.resetStand();
    }
    if (!open && this.garage) this.test.reset();
    this.garage = open;
    const next = open ? clamp(view, 0, LOOKS.length - 1) : 0;
    if (this.look !== next) {
      this.rack = 0;
      this.test.steer(steers(next) || next === KITTEN ? 0 : 0.143);
      this.look = next;
    }
    this.cursorX = this.cursorY = 0;
  }
  cursor(u, v) {
    this.cursorX = clamp(u - 0.5, -0.5, 0.5);
    this.cursorY = clamp(v - 0.5, -0.5, 0.5);
  }
  drag(dx, dy) {
    if (this.look === LID) {
      this.turn += dx * 5.72;
      this.tilt = clamp(this.tilt + dy * 1.82, -0.086, 1.149);
      return;
    }
    this.orbit += dx * 5.72;
    this.lift = clamp(this.lift + dy * 3.85, -0.111, 4.06);
  }
  dolly(steps) {
    const ratio = 2 ** (steps * 0.196);
    if (this.look === LID) this.macro = clamp(this.macro * ratio, 0.83, 1.81);
    else this.zoom = clamp(this.zoom * ratio, 0.79, 1.65);
  }
  pet(sign = 1) {
    const { lucky } = this.session.race.player;
    lucky.ws = sign * 6.46;
    lucky.wp = -4.65;
    this.sway = 2 * RATE;
    this.balance = 0;
  }
  tick(dt, reduced = false) {
    const { race } = this.session;
    if (steers(this.look) && this.rack !== race.player.steer) this.test.steer(this.rack, clamp(dt, 0, 0.093));
    if (!reduced) this.seconds += clamp(dt, 0, 0.093);
    race.ticks = Math.round((123 + this.seconds) * RATE);
    if (this.sway > 0) {
      const c = race.player;
      this.balance += clamp(dt, 0, 0.093) * RATE;
      while (this.sway > 0 && this.balance >= 1) {
        rock(c.lucky, c, DT);
        this.sway--;
        this.balance--;
      }
    }
  }
  frame(lens, cars, t, dt, options) {
    const c = cars[0];
    const { camera, conditions } = lens.stage;
    const { aspect } = camera;
    const mobile = options.stack ?? aspect < 1.06;
    const cut = lens.start('show-' + this.look, dt, t) || options.reduced;
    const shot = { shutter: 0, cards: sparkle[conditions] ?? 0.78, external: true };
    const follow = (key, val, w = 12, cyclic = false) =>
      this.springs[key].update(val, w, lens.dt, cut, cyclic);
    const phase = options.reduced ? 0 : this.seconds;
    const u = options.reduced ? 0 : follow('pan', this.cursorX, 5);
    const v = options.reduced ? 0 : follow('high', this.cursorY, 5);
    const fit = options.fit ?? {};
    if (this.look === LID) {
      return helmetView(lens, c, shot, {
        tilt: follow('rise', this.tilt, 15),
        turn: follow('angle', this.turn, 17, true),
        pan: u,
        zoom: follow('zoom', this.macro),
        portion: mobile ? 0.87 : (fit.portion ?? 0.554),
        height: mobile ? (fit.height ?? 0.367) : 0.663,
        x: mobile ? 0.5 : (fit.across ?? 0.661),
        y: mobile ? (fit.pivot ?? 0.433) : 0.49,
      });
    }
    if (this.look) {
      const orbit = this.inside ? 0.03 : 0.107;
      return detailView(lens, c, shot, this.look, {
        motion: options.reduced ? 0 : orbit * (0.38 * sin(phase * 0.45) + u),
        rise: v * orbit * 0.36,
        portion: mobile ? 0.866 : (fit.portion ?? 0.559),
        height: mobile ? (fit.height ?? 0.38) / 0.594 : 0.651,
        x: follow('bias', mobile ? 0.5 : (fit.across ?? 0.656), 19),
        y: follow('pivot', mobile ? (fit.pivot ?? 0.434) : 0.49, 19),
      });
    }
    const gallery = this.garage;
    const swing = gallery ? 0 : 0.028 * sin(phase * 0.323) + 0.011 * sin(phase * 0.124) + u * 0.027;
    const angle = follow('angle', gallery ? this.orbit : heroAngle + swing, gallery ? 14 : 10, true);
    const vertical = follow(
      'rise',
      gallery ? Math.max(-0.111, this.lift) : 0.889 + 0.039 * sin(phase * 0.41) + v * 0.066,
      gallery ? 15 : 8,
    );
    const reach = 6.677 + (gallery ? 0 : 0.087 * sin(phase * 0.344));
    const factor = follow('zoom', gallery ? this.zoom : 1);
    const proportion = gallery ? (fit.portion ?? 0.557) : 0.558;
    const ratio = follow('ratio', mobile ? (gallery ? 0.832 : 0.879) : proportion, 9);
    const x = follow('bias', mobile ? 0.5 : gallery ? (fit.across ?? 0.668) : 0.657, 10);
    const y = follow(
      'pivot',
      mobile ? (gallery ? (fit.pivot ?? 0.432) : 0.469) : gallery ? 0.494 : 0.588,
      11,
    );
    const roll = follow('slant', gallery ? 0 : -0.024, 12);
    const height = mobile ? (gallery ? (fit.height ?? 0.365) : 0.316) : gallery ? 0.546 : 0.517;
    const zoomed = ratio * factor;
    shot.plane = beauty(lens, c, {
      angle,
      reach,
      high: vertical,
      x,
      y,
      ratio: zoomed,
      height: height * factor,
      roll,
    });
    shot.stop = gallery ? 2.15 : 1.659;
    if (conditions === 'dusk') shot.adjust = 1.14;
    return shot;
  }
}
