import { clamp, sat, smooth, TAU } from '../core/math.mjs';
import { bridge, exposed } from '../core/canopy.mjs';
import { boundary } from '../core/boundary.mjs';
import { MOUNTS } from '../core/cell.mjs';
import { finalDrive } from '../core/power.mjs';
import { RESERVE } from '../core/rubber.mjs';
import { incoming, YARN } from '../core/pickups.mjs';
import { delta } from '../core/math.mjs';
import { RATE } from '../core/step.mjs';
import { Positions } from './geometry.mjs';
import { Bay } from './bay.mjs';
import { walls } from './walls.mjs';

const VEHICLE = 29;
export const DECK = 32 + VEHICLE * 7 + 20 * 4;
export const SOUNDS = DECK + 12;
export const WEATHER = SOUNDS + 11;
export const TOYS = WEATHER + 3 + 4 + 7;
export const WORDS = TOYS + 8 + 6 * 4;
export const vehicleAt = (i) => 32 + i * VEHICLE;
export const wheelAt = (i) => 32 + 7 * VEHICLE + i * 20;
const { abs, max } = Math;

function angle(w) {
  if (w.temp.flat < 0.000078) return w.rotation;
  const sectors = w.temp.cut;
  let worst = 0;
  for (let s = 1; s < sectors.length; s++) if (sectors[s] > sectors[worst]) worst = s;
  return w.rotation - (worst * TAU) / sectors.length;
}

function material(c) {
  if (!c.wallHit) return c.patch?.peer >= 0 ? 0 : 5;
  const style = boundary(c.wallFoot?.s ?? c.frame.s, c.wallHit);
  return style.blocks ? 1 : style.timber ? 2 : style.rails ? 3 : 4;
}

// The DSP consumes distinct impacts once, even if the same state is
// held for many audio quanta. Preserve the driver's events in heavy traffic.
const effects = { take: 1, swat: 8, block: 9, return: 10, clear: 11 };
function items(a, r, m) {
  const { pockets, objects, events } = r.items,
    c = r.player,
    now = r.ticks;
  const threat = incoming(r),
    own = pockets[0],
    local = !m.external;
  const pan = (d) => clamp((d - c.frame.d) * 0.17, -0.72, 0.72);
  a[TOYS + 1] =
    local && c.engine.gear > 0
      ? c.jet * c.throttle * (1 - smooth(0.01, 0.13, c.brake + c.hand)) * smooth(100, 82, c.u)
      : 0;
  a[TOYS + 2] = local ? smooth(0, 26, own.shield - now) : 0;
  if (local && threat && own.shield <= now && own.immune <= now) {
    a[TOYS + 3] = smooth(1.73, 0, threat.seconds);
    a[TOYS + 4] = pan(threat.shot.d);
  }
  for (const shot of objects) {
    if (shot.kind !== YARN || now < shot.arm) continue;
    const gap = delta(shot.s, c.frame.s, r.road.length);
    const gain = smooth(44, 0, Math.abs(gap));
    if (gain <= a[TOYS + 5]) continue;
    a[TOYS + 5] = local ? gain : 0;
    a[TOYS + 6] = pan(shot.d);
    a[TOYS + 7] = clamp((shot.speed * shot.dir - c.u) * Math.sign(gap), -120, 120);
  }
  let n = 0;
  for (let tier = 0; tier <= 1; tier++) {
    for (let j = events.length - 1; j >= 0 && n < 6; j--) {
      const e = events[j];
      if (now - e.tick > 19) break;
      if (now < e.tick || (e.i && e.type === 'take')) continue;
      const close = e.i === 0 || e.who === 0;
      if (+!close !== tier) continue;
      const v = vehicleAt(e.i);
      const gain = local && !e.i ? 1 : local && !e.who ? 0.69 : Math.min(1, a[v + 16]) * 0.47;
      if (gain < 0.038) continue;
      const code =
        e.type === 'hit'
          ? e.kind === 4
            ? 14
            : e.i === 0
              ? 12
              : 13
          : e.type === 'cast'
            ? e.kind + 1
            : effects[e.type];
      if (!code) continue;
      const idx = TOYS + 8 + 4 * n++;
      a[idx] = e.id;
      a[idx + 1] = code;
      a[idx + 2] = gain;
      a[idx + 3] = local ? pan(e.d) * 0.83 : a[v + 17];
    }
  }
}

// Keep the peak contact across physics ticks when rendering at e.g.
// 30 Hz, and preserve the rev limiter's duty cycle during a launch.
export class Snapshot {
  constructor() {
    this.frame = new Float32Array(WORDS);
    this.space = new Positions();
    this.hit = new Float32Array(7);
    this.wall = new Float32Array(7);
    this.plate = new Float32Array(7);
    this.drag = new Float32Array(7);
    this.load = new Float32Array(7);
    this.cut = new Float32Array(7);
    this.dq = new Float32Array(4);
    this.clear();
  }
  clear() {
    this.hit.fill(0);
    this.drag.fill(0);
    this.wall.fill(0);
    this.plate.fill(0);
    this.load.fill(0);
    this.cut.fill(0);
    this.dq.fill(0);
    this.count = 0;
  }
  reset() {
    this.clear();
    this.space.reset();
    this.bay = null;
  }
  tick(race) {
    this.space.tick(race);
    this.count++;
    for (let i = 0; i < race.pack.length; i++) {
      const c = race.pack[i],
        e = c.engine;
      const impact = c.hit ? Math.sqrt(c.hit * (c.deltaV ?? c.hit)) : 0;
      if (impact > this.hit[i]) {
        this.hit[i] = impact;
        this.wall[i] = c.wallHit || Math.sign(c.patch?.x || 0);
        this.plate[i] = material(c);
      }
      this.drag[i] = max(c.scrape, this.drag[i]);
      this.load[i] += e.load;
      this.cut[i] += +e.revCut;
      if (!i) for (let j = 0; j < 4; j++) this.dq[j] = max(this.dq[j], abs(c.wheels[j].dq));
    }
  }
  take(race, view = {}) {
    const a = this.frame;
    a.fill(0);
    a[0] = view.volume ?? 1;
    a[SOUNDS + 6] = clamp(view.engine ?? 1, 0, 1);
    a[1] = view.ambient ?? 1;
    a[2] = view.effects ?? 1;
    a[3] = +(view.seat === 'driver' && !view.back);
    a[4] = race.ticks / RATE;
    a[5] = race.lights;
    a[6] = +race.finished;
    a[7] = race.pack.length;
    a[8] = view.front ?? (view.back ? 0.78 : (MOUNTS[view.seat]?.lead ?? MOUNTS.chase.lead));
    a[9] = clamp(view.look ?? 0, -1, 1);
    this.space.tick(race);
    const m = this.space.mic.set(race, view);
    a[10] = m.external ? 0 : 1;
    a[11] = m.serial;
    walls(m, a);
    if (race.wet) {
      a[WEATHER] = 1;
      a[WEATHER + 1] = m.inTunnel ? 0 : exposed(race.canopy ?? bridge(race.road), m.x, m.z, m.frame.s);
      a[WEATHER + 2] = race.player.pane?.mist || 0;
    }
    if (view.climate) {
      if (this.bay?.road !== race.road) this.bay = new Bay(race.road);
      this.bay.frame(m, race, view, a, SOUNDS);
    }
    for (let i = 0; i < race.pack.length; i++) {
      const c = race.pack[i],
        e = c.engine;
      let slide = 0,
        stones = 0;
      for (let j = 0; j < 4; j++) {
        const w = c.wheels[j],
          g = w.ground;
        const loose = sat(g.shoulder + g.gravel);
        if (race.wet) {
          const depth = (w.water || 0) * smooth(82, 1360, w.load);
          if (!i) a[WEATHER + 3 + j] = depth;
          a[WEATHER + 7 + i] += 0.25 * depth;
        }
        slide = max(
          slide,
          smooth(0.92, 3.8, w.scrub) *
            smooth(0.6, 0.98, w.utilization) *
            smooth(71, 2840, w.load) *
            (1 - loose),
        );
        stones += 0.25 * loose * smooth(74, 1650, w.load);
        if (!i) {
          let k = wheelAt(j);
          a[k++] = w.spin;
          a[k++] = w.scrub;
          a[k++] = w.utilization;
          a[k++] = w.load;
          a[k++] = g.gravel;
          a[k++] = g.shoulder;
          a[k++] = g.kerb;
          a[k++] = this.dq[j];
          a[k++] = w.temp.wear / RESERVE;
          a[k++] = angle(w);
          a[k++] = w.temp.pressure;
          a[k++] = w.temp.patch;
          a[k++] = abs(w.v);
          a[k++] = 1 - w.abs;
          a[k++] = w.swept || 0;
          a[k++] = w.temp.flat;
          a[k++] = g.s;
          a[k++] = w.u;
          a[k++] = w.dq;
          a[k++] = w.heat;
        }
      }
      let k = vehicleAt(i);
      a[k++] = e.rpm;
      a[k++] = this.count ? this.load[i] / this.count : e.load;
      a[k++] = e.boost;
      a[k++] = c.throttle;
      a[k++] = e.gear;
      a[k++] = e.shiftNumber;
      a[k++] = e.shiftDirection;
      a[k++] = e.charge;
      a[k++] = this.count ? this.cut[i] / this.count : +e.revCut;
      a[k++] = e.clutch;
      // A rear differential follows the average of its two half shafts.
      // Keep the tooth frequency independent of a locked front wheel.
      a[k++] = (c.wheels[2].spin + c.wheels[3].spin) * finalDrive(c.gp) * 0.5;
      a[k++] = c.brake;
      a[k++] = c.speed;
      a[k++] = c.wake;
      a[k++] = 0;
      a[k++] = slide;
      a[k++] = i ? 0 : 1;
      a[k++] = 0;
      a[k++] = 0;
      a[k++] = a[8];
      a[k++] = 0;
      a[k++] = this.hit[i];
      a[k++] = this.drag[i];
      a[k++] = stones;
      a[k++] = this.wall[i];
      a[k++] = this.plate[i];
      a[k++] = e.shifting;
      a[k++] = c.pane?.phase ?? 1;
      if (i || m.external) this.space.position(i, c, m, a, vehicleAt(i), view.terrain);
    }
    const c = race.player;
    let k = DECK;
    a[k++] = c.u - c.air.x * c.F.x - c.air.z * c.F.z;
    a[k++] = c.v - c.air.x * c.R.x - c.air.z * c.R.z;
    a[k++] = c.hand;
    a[k++] = c.steer;
    a[k++] = c.rightG;
    a[k++] = c.forwardG;
    a[k++] = c.verticalG;
    a[k++] = c.wu;
    a[k++] = c.wheels[0].temp.face;
    a[k++] = c.wheels[1].temp.face;
    a[k++] = c.engine.tcCut;
    a[k++] = c.staged ? 1 : 0;
    a[TOYS] = +!!race.gp;
    if (race.items) items(a, race, m);
    this.clear();
    return a;
  }
}
