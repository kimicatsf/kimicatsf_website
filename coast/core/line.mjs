import { driveGP, DRAG_GP } from './gp.mjs';
import { estimate } from './wet.mjs';
import { APEX } from './apex.mjs';
import { G, clamp, hypot, mix, spline, wrap } from './math.mjs';

// A driver's reference. Nothing in the vehicle or collision solver depends
// on this module. A plan creates steering and pedal requests only.
export class Line {
  constructor(road, amplitude = 0.86, lane = 0) {
    this.road = road;
    this.length = road.length;
    this.n = 2048;
    this.ds = this.length / this.n;
    const offset = spline(
      APEX.map((_, i) => (i * road.length) / APEX.length),
      APEX.map((d) => amplitude * d * 0.001),
      road.length,
    );
    const p = (this.samples = []);
    const n = this.n,
      ds = this.ds;
    for (let i = 0; i < n; i++) {
      const s = i * ds,
        d = offset(s).p + lane;
      const f = road.at(s, d);
      // Don't plan a steering correction for each rut and pebble.
      p.push({ s, d, x: f.px, z: f.pz, y: f.y + d * f.bank, loose: f.gravel, bank: f.bank });
    }
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 3) % n],
        b = p[i],
        c = p[(i + 3) % n],
        e = p[(i + 1) % n];
      const u = b.x - a.x,
        v = b.z - a.z,
        x = c.x - b.x,
        z = c.z - b.z;
      const before = hypot(u, v),
        after = hypot(x, z),
        span = hypot(u + x, v + z);
      b.k = (2 * (u * z - v * x)) / (before * after * span);
      b.grade = (c.y - a.y) / span;
      b.crown = (2 * ((c.y - b.y) / after - (b.y - a.y) / before)) / (before + after);
      b.gap = hypot(e.x - b.x, e.z - b.z);
      b.fx = (u + x) / span;
      b.fz = (v + z) / span;
    }
  }

  at(s, o = {}) {
    const index = wrap(s, this.length) / this.ds;
    const i = Math.min(Math.floor(index), this.n - 1),
      t = index - i;
    const a = this.samples[i],
      b = this.samples[(i + 1) % this.n];
    o.x = mix(a.x, b.x, t);
    o.z = mix(a.z, b.z, t);
    o.d = mix(a.d, b.d, t);
    o.k = mix(a.k, b.k, t);
    o.grade = mix(a.grade, b.grade, t);
    o.loose = mix(a.loose, b.loose, t);
    o.fx = mix(a.fx, b.fx, t);
    o.fz = mix(a.fz, b.fz, t);
    o.scale = mix(a.gap, b.gap, t) / this.ds;
    return o;
  }
}

// Quasi-steady speed planning on a graded, banked course. Estimate lateral
// demand at each sample, then use the grip remaining for braking and drive.
// The backwards and forwards passes wrap around the timing line.
export function pace(line, settings = {}) {
  const { gp = false, grip = 1, braking = 0.79, power = 0.86, top = gp ? 85 : 61 } = settings;
  const { n, samples: p } = line;
  const sq = new Float64Array(n);
  const reserve = new Float64Array(n);
  const sideLimit = new Float64Array(n);
  const normal = new Float64Array(n);
  const accel = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = p[i];
    const friction = settings.water ? grip * estimate(settings.water, a) : grip;
    const mu = (sideLimit[i] = friction * (gp ? mix(1.888, 0.986, a.loose) : mix(1.036, 0.522, a.loose)));
    reserve[i] = friction * (gp ? mix(1.882, 1.101, a.loose) : mix(1.148, 0.647, a.loose));
    const kz = (normal[i] = a.crown - a.bank * a.k + (gp ? 0.00225 : 0.00104));
    const k = Math.abs(a.k),
      bank = Math.sign(a.k) * a.bank;
    const limit = (G * (mu - bank)) / Math.max(0.00001, k - mu * kz);
    sq[i] = clamp(limit, 64, top * top);
  }
  function free(i, v2) {
    const a = p[i],
      load = Math.max(0.3 * G, G + v2 * normal[i]);
    const required = (a.k * v2 + a.bank * G) / (sideLimit[i] * load);
    return reserve[i] * load * Math.sqrt(Math.max(0.022, 1 - required * required));
  }
  for (let j = 0; j < 3; j++) {
    for (let i = n - 1; i >= 0; i--) {
      const a = p[i],
        next = sq[(i + 1) % n];
      const decel = braking * free(i, next) + (gp ? 0.000743 : 0.000627) * next + G * a.grade + 0.132;
      sq[i] = Math.max(64, Math.min(sq[i], next + 2 * a.gap * decel));
    }
    for (let i = 0; i < n; i++) {
      const a = p[i],
        j = (i + 1) % n;
      const thrust = gp ? driveGP(Math.sqrt(sq[i])) : Math.min(10.1, 246 / Math.sqrt(sq[i]));
      const drive =
        power * Math.min(thrust, mix(0.782, 0.609, a.loose) * free(i, sq[i])) -
        (gp ? DRAG_GP : 0.000707) * sq[i] -
        G * a.grade -
        mix(0.16, 0.27, a.loose);
      sq[j] = Math.max(64, Math.min(sq[j], sq[i] + 2 * a.gap * drive));
    }
  }
  const speed = sq.map(Math.sqrt);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    accel[i] = (sq[j] - sq[i]) / (2 * p[i].gap);
  }
  return {
    gp,
    line,
    speed,
    accel,
    at(s, o = {}) {
      const index = wrap(s, line.length) / line.ds;
      const i = Math.min(Math.floor(index), n - 1),
        t = index - i,
        j = (i + 1) % n;
      o.speed = mix(speed[i], speed[j], t);
      o.accel = mix(accel[i], accel[j], t);
      return o;
    },
  };
}

// One speed plan for the on-road chevrons and the dashboard warning.
// The optional pedal coach has its own more conservative braking margin.
export const drivingGuide = (line, water = null, gp = false) =>
  pace(line, { gp, grip: 0.877, braking: 0.71, power: 0.76, water });
