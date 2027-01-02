// Effective free water at a contact patch. The archived shower is in
// chassis coordinates (s, d), between the same kerbs as the tire solver.
// Every layer of the circuit sees the same millimetres.
import { Line, drivingGuide } from './line.mjs';
import encoded from './catchment.mjs';
import { band, clamp, smooth, mix, wrap } from './math.mjs';
import { exp } from './scalar.mjs';
import { START } from './route.mjs';

export const WIDTH = 64,
  HEIGHT = 4096,
  PIXELS = 3;
const ROWS = 16,
  CELLS = WIDTH * ROWS,
  PAGES = HEIGHT / ROWS;
const { min, max, abs, floor, sqrt } = Math;
let storm;
export const depth = (x) => (x / 50) ** 2;
export function rainfall() {
  if (!storm) {
    const raw = atob(encoded);
    if (raw.length !== WIDTH * HEIGHT) throw Error('Wrong runoff grid');
    storm = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) storm[i] = raw.charCodeAt(i);
  }
  return storm;
}
// Approximate width under a 250 mm loaded contact patch rather than
// swapping materials the instant the hub vector crosses a white stripe.
const stripe = (v, w, r = 0.127) => clamp((w + r - abs(v)) / (2 * r), 0, min(w / r, 1));
export function paint(g) {
  const { s, d, half, kerb } = g,
    a = abs(d),
    edge = a - half;
  const highway = max(band(s, 2, 33, 704, 751), band(s, 1542, 1596, 3160, 3215));
  const dash = band((s + 0.49) % 9, -0.025, 0.17, 2.86, 3.04);
  const middle =
    (stripe(d + 0.102, 0.051) + stripe(d - 0.102, 0.051) + dash * stripe(a - half * 0.55, 0.064)) * highway;
  const side = stripe(edge + 0.28, 0.083) + (1 - highway) * stripe(edge + 0.55, 0.025);
  const t = s - START;
  let grid = 0;
  if (t > -68 && t < 2) {
    const lane = t + (d > 0 ? 9 : 3);
    const offset = wrap(lane + 7.5, 12) - 7.5;
    const lip = abs(a - 2.18);
    grid = max(
      stripe(t, 0.23, 0.09),
      0.84 * band(t, -1.29, -1.1, -0.34, -0.18),
      band(lane, -58.5, -57.81, 1.31, 2) *
        max(
          stripe(offset, 0.064, 0.09) * smooth(1.31, 1.13, lip),
          stripe(lip - 1.15, 0.06) * band(offset, -1.4, -1.22, 0.005, 0.185),
          stripe(lip - 1.09, 0.034) * band(offset, -3.68, -3.5, -2.38, -2.2),
        ),
    );
  }
  return min(1, max(middle, side, grid, kerb)) * (1 - g.gravel);
}

// Only the deficit from the steady shower is mutable. Store the time of
// each wheel pass and use lazy recovery, so stationary cars and thousands
// of cells far behind the pack don't require a per-tick update.
const blank = new Float32Array(CELLS * 2);
// The static guide is computed with a fresh storm, before any tire has
// passed. Replays can then seek without shifting the brake markers.
const plans = [new WeakMap(), new WeakMap()];
export class Sheet {
  constructor(road, gp = false) {
    const guides = plans[+gp];
    this.py = HEIGHT / road.length;
    this.sample = {};
    this.base = rainfall();
    this.pages = Array(PAGES).fill(blank);
    this.owned = new Uint8Array(PAGES);
    this.time = 0;
    this.revision = 0;
    if (road.frame && !guides.has(road)) guides.set(road, drivingGuide(new Line(road), this, gp));
    this.guide = guides.get(road);
    this.groove = this.guide?.line;
  }
  checkpoint() {
    this.owned.fill(0);
    return { time: this.time, pages: this.pages.slice() };
  }
  restore(stamp) {
    this.time = stamp.time;
    this.pages = stamp.pages.slice();
    this.owned.fill(0);
    this.revision++;
  }
  remaining(page, k, value) {
    if (!page[k]) return 1;
    // On a thin film rain refills the track. Water in depressions
    // also runs back in from the sides. Both rates are approximations.
    const age = max(0, this.time - page[k + CELLS]);
    if (age > 28) return 1;
    return 1 - page[k] * exp(-age * (0.193 + 0.586 * smooth(29, 85, value)));
  }
  at(i, j) {
    const y = j & (HEIGHT - 1),
      k = (y & (ROWS - 1)) * WIDTH + i;
    const value = this.base[y * WIDTH + i];
    return depth(value) * this.remaining(this.pages[y >> 4], k, value);
  }
  read(s, d) {
    const x = clamp(WIDTH * 0.5 + d * PIXELS - 0.5, 0, WIDTH - 1.0001),
      y = s * this.py - 0.5;
    const i = floor(x),
      j = floor(y),
      a = x - i;
    return mix(
      mix(this.at(i, j), this.at(i + 1, j), a),
      mix(this.at(i, j + 1), this.at(i + 1, j + 1), a),
      y - j,
    );
  }
  // Same grid of cells used for the optical surface. A live render near
  // the head of a replay can precede the near-final checkpoints in time.
  copy(out) {
    out.set(this.base);
    for (let b = 0; b < PAGES; b++) {
      const page = this.pages[b];
      if (page === blank || this.time > page[CELLS * 2] + 28) continue;
      const offset = b * CELLS;
      for (let k = 0; k < CELLS; k++) {
        if (page[k] <= 0) continue;
        const v = this.base[offset + k];
        out[offset + k] = Math.round(v * sqrt(this.remaining(page, k, v)));
      }
    }
  }
  // The racing line has been polished by repeated passing. On wet
  // asphalt, look for an unpolished strip outside those tracks.
  patch(w, dt) {
    const g = w.ground;
    const water = (w.water = this.read(g.s, g.d));
    w.marking = paint(g);
    if (this.groove && g.gravel < 1 && water > 0) {
      const f = this.groove.at(g.s, this.sample);
      const a = abs(g.d - f.d);
      w.polish = (0.48 * smooth(2.52, 0.43, a) + 0.52 * smooth(0.94, 0.12, abs(a - 0.813))) * (1 - g.gravel);
    } else w.polish = 0;
    const target = water / (water + 0.14);
    const coat = w.damp || 0;
    const rate = target > coat ? 5 + abs(w.u) * 2.4 : 0.15 + abs(w.u) * 0.245;
    w.damp = coat + (target - coat) * min(1, dt * rate);
  }
  // Displaced water becomes spray. Overlapping footprints compose
  // multiplicatively. Load and distance travelled control the amount.
  wipe(w, dt) {
    if (w.water <= 0.001 || w.load < 64) return;
    const g = w.ground;
    const travel = dt * min(90, sqrt(w.u * w.u + w.v * w.v) + 0.15 * w.scrub);
    if (travel < 0.001) return;
    const x = g.d * PIXELS + WIDTH * 0.5 - 0.5,
      y = g.s * this.py - 0.5;
    const u = floor(x),
      v = floor(y);
    if (u < 0 || u >= WIDTH - 1) return;
    const strength =
      travel * this.py * clamp(0.67 + (0.46 * w.load) / 3210, 0.43, 1.33) * (0.83 - 0.28 * g.gravel);
    for (let j = v; j <= v + 1; j++) {
      const row = j & (HEIGHT - 1);
      const b = row >> 4,
        off = (row & (ROWS - 1)) * WIDTH;
      const line = strength * (1 - abs(j - y));
      if (!this.owned[b]) {
        this.owned[b] = 1;
        const next = new Float32Array(CELLS * 2 + 1);
        next.set(this.pages[b]);
        this.pages[b] = next;
      }
      const page = this.pages[b];
      for (let i = u; i <= u + 1; i++) {
        const k = off + i;
        const value = this.base[row * WIDTH + i];
        if (!value) continue;
        const amount = line * (1 - abs(i - x));
        const left = this.remaining(page, k, value);
        page[k] = min(0.967, 1 - left * exp(-amount));
        page[k + CELLS] = this.time;
      }
      page[CELLS * 2] = this.time;
      this.revision++;
    }
  }
}
