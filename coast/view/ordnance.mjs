// Render only. Derive every effect analytically from station, timer and id,
// so that scrubbing a replay or recording at another frame rate gives the
// same burst, ribbon, milk splashes and thread winding.
import { V } from './stage.mjs';
import { Enamel, paints } from './enamel.mjs';
import { Ribbons } from './ribbons.mjs';
import { delta, smooth, wrap, mix, sat, TAU } from '../core/math.mjs';
import { YARN, ZOOM, GUARD, MILK, PULSE, LASER, PARRY } from '../core/pickups.mjs';
import { reach } from '../core/items.mjs';
import { RATE } from '../core/step.mjs';
const { sin, cos, abs, max, min, sqrt, floor, ceil } = Math;
const seed = (n) => wrap(sin(n * 32.81 + 0.24) * 2471.242, 1);

export class RacetrackEffects {
  constructor(stage, road) {
    this.paint = new Enamel(stage);
    this.ink = new Ribbons(stage);
    this.road = road;
    this.small = stage.compact;
    this.point = {};
    for (const k of [
      'at',
      'up',
      'right',
      'forward',
      'eye',
      'across',
      'above',
      'r',
      'p',
      'end',
      'a',
      'b',
      'h',
      'w',
      'base',
      'last',
      'facing',
      'edge',
      'prevEdge',
      'carPos',
    ])
      this[k] = V();
  }
  ground(s, d, height = 0, normal = false) {
    const q = this.road.at(s, d, this.point);
    this.at.set(q.px, q.h + height, q.pz);
    if (normal) {
      this.road.normal(q);
      this.up.set(q.nx, q.ny, q.nz);
      this.forward.set(q.fx, q.grade, q.fz).normalize();
      this.right.crossVectors(this.forward, this.up).normalize();
    }
    return this.at;
  }
  bells(gate, dist, dormant, close) {
    const { paint, ink, time, sway } = this;
    const fade = close ? smooth(0.34, 3.94, dist) : smooth(0, 1.6, dist);
    const scale = (0.822 + 0.665 * smooth(4, 62, dist)) * fade * (dormant ? 0.5 : 1);
    if (scale < 0.05) return;
    for (let slot = 0; slot < 3; slot++) {
      const id = gate.row[slot];
      const d = (slot - 1) * gate.step;
      const offset = time * sway + slot * 0.81;
      const color = paints[id];
      const at = this.ground(gate.s, d, 0.046, true);
      const { up, right, forward } = this;
      const glow = dormant ? 0.23 : 1;
      ink.stamp(at, right, forward, 1.48, 1.52, color, 0.91 * glow, 7);
      ink.stamp(at, right, forward, 1.69, 1.64, color, 0.83 * glow, 2, offset * 3);
      ink.stamp(at, right, forward, 1.97, 1.94, color, 0.52 * glow);
      const pin = this.base
        .copy(at)
        .addScaledVector(up, (dormant ? 1.11 : 1.49) + 0.079 * sin(offset * 2.81));
      const spin = 0.435 * sin(offset * 2.71);
      const x = this.h.copy(right).multiplyScalar(cos(spin)).addScaledVector(forward, sin(spin));
      const turn = 0.129 * sin(offset * 2.3);
      const R = this.across.copy(x).multiplyScalar(cos(turn)).addScaledVector(up, sin(turn));
      const U = this.above.copy(up).multiplyScalar(cos(turn)).addScaledVector(x, -sin(turn));
      paint.mark(paint.coins, pin, scale, R, U, id, offset * 2);
      ink.glow(pin, scale * 1.54, color, 0.064 * glow);
      if (!dormant && sway) {
        const twinkle = 0.5 + 0.5 * sin(offset * 4.95);
        this.p
          .copy(pin)
          .addScaledVector(U, scale * 0.806)
          .addScaledVector(R, -scale * 0.736)
          .addScaledVector(forward, -0.255);
        ink.glow(this.p, 0.32 * scale * twinkle, paints[0], 1.61 * twinkle, 1);
        for (let n = 1; n <= 5; n++) {
          const t = wrap(0.67 * offset + n * 0.382, 1),
            rad = 1 + n * 0.044;
          const mote = this.p
            .copy(at)
            .addScaledVector(up, t * 2.51)
            .addScaledVector(right, rad * cos(n * 3.14 + t))
            .addScaledVector(forward, sin(t * 4.2 + n));
          ink.glow(mote, 0.119 + 0.076 * sin(n), color, sin(t * Math.PI), 1);
        }
      }
    }
  }
  // Bounce the ball off the road crown with a loose, trailing strand.
  ball(q, age) {
    const { ink, paint, alpha } = this,
      color = paints[YARN];
    const s = q.prev + alpha * delta(q.prev, q.s, this.road.length),
      d = mix(q.side, q.d, alpha);
    const at = this.ground(s, d, 0.052, true);
    const unfurl = smooth(10, 0, q.travel);
    const height = 0.71 + unfurl * 0.72 + 0.196 * abs(sin(age * 12));
    const center = this.base
      .copy(at)
      .addScaledVector(this.up, height)
      .addScaledVector(this.right, 1.19 * unfurl);
    const radius = (0.636 - 0.247 * unfurl) * smooth(-0.014, 0.106, age);
    if (radius < 0.01) return;
    const a = q.dir * q.travel * 0.37 + age * 3.82;
    const spin = this.h.copy(this.up).multiplyScalar(cos(a)).addScaledVector(this.forward, sin(a));
    paint.mark(paint.yarn, center, radius, this.right, spin, YARN, age, q.returns ? 1 : 0);
    ink.stamp(at, this.right, this.forward, 1.41, 1.32, color, 0.76, 7);
    ink.stamp(at, this.right, this.forward, 1.4, 1.39, color, 0.53);
    ink.glow(center, radius * 1.84, color, 0.29);
    const last = this.last.copy(center);
    const tail = min(11, q.travel);
    if (tail > 0) {
      for (let j = 1; j <= 13; j++) {
        const t = j / 13,
          ds = t * tail;
        const shift = (-q.velocity * ds) / max(18, q.speed);
        const width = 0.13 + 0.18 * t;
        const y = height + width * sin(t * 9.3 + age * 15);
        const here = this.ground(s - ds * q.dir, d + shift + width * cos(t * 8.2 + age * 15), y);
        ink.strip(last, here, 0.152 - t * 0.071, 0.152 - t * 0.071, color, (1.04 - t) * 0.78, 4);
        last.copy(here);
      }
    }
  }
  splash(q, age, shade) {
    const { ink, up, right, forward } = this;
    const r = reach(q, this.tick);
    const at = this.ground(q.s, q.d, 0.063, true);
    const tint = paints[MILK];
    if (r > 0.005) {
      ink.stamp(at, right, forward, 1.83 * r, 3.67 * r, tint, 0.65 * shade, 7);
      ink.stamp(at, right, forward, 1.31 * r, 3.25 * r, tint, shade, 3, age * 1.8);
    }
    for (let n = 0; n < 11; n++) {
      const theta = n * 2.4,
        t = sat(age * 1.79 + seed(n) * 0.06);
      const y = 0.052 + (1 - t) * (0.25 + t * (2.75 + 3 * seed(n + 4)));
      const drop = this.a
        .copy(at)
        .addScaledVector(right, (0.42 + 1.74 * t) * sin(theta))
        .addScaledVector(forward, 3.68 * t * cos(theta))
        .addScaledVector(up, y);
      const rad = 0.073 + 0.159 * seed(n + 8);
      if (t === 1) ink.stamp(drop, right, forward, rad, rad * 1.3, tint, shade, 8);
      else ink.glow(drop, rad, tint, shade, 8);
    }
  }
  beam(q, age, shade) {
    const { ink } = this,
      color = paints[LASER];
    const length = reach(q, this.tick),
      step = 3.3;
    const n = ceil(length / step);
    if (length <= 1.68) return;
    const glow = shade * (0.944 + 0.052 * cos(56 * age));
    const from = this.last;
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      const f = mix(1.68, length, t) * q.dir;
      const at = this.ground(q.s + f, q.d, 0.071);
      const { fx, fz } = this.point;
      const r = this.r.set(-fz, 0, fx);
      if (j > 0) ink.line(this.a, at, this.across, r, 1.21, 1.21, color, 0.23 * glow, 4);
      this.across.copy(r);
      this.a.copy(at);
      at.y += 0.68;
      const edge = this.edge
        .copy(r)
        .addScaledVector(this.w.set(0, 1, 0), 0.16 * sin(f + age * 28))
        .normalize();
      if (j === 0 || j === n) {
        ink.glow(at, 0.73, color, glow * 1.2);
        ink.glow(at, 0.38, paints[0], glow * 2.8, 1);
      }
      if (j > 0) {
        // Continuous width down the road, vertical light spill for side views.
        ink.line(from, at, this.prevEdge, edge, 0.37, 0.37, color, glow * 1.39, 4);
        ink.line(from, at, this.w, this.w, 0.364, 0.364, color, glow * 1.13, 4);
      }
      this.prevEdge.copy(edge);
      from.copy(at);
    }
  }
  pulse(q, age, shade) {
    const { ink } = this,
      color = paints[PULSE];
    const radius = reach(q, this.tick);
    for (let echo = 0; echo < (this.sway ? 3 : 1); echo++) {
      const r = radius - echo * 2.8;
      if (r <= 0.09) break;
      const glow = shade * (echo ? 0.34 : 0.96);
      // Clip to two arcs near the surface. Use more angles at close
      // quarters so there's no crack in the wave under the tyres.
      const limit = Math.asin(min(1, 15 / r));
      for (const sign of [-1, 1]) {
        const count = ceil(limit * r * 1.24) + 6;
        for (let j = 0; j <= count; j++) {
          const angle = limit * ((2 * j) / count - 1);
          const d = q.d + r * sin(angle);
          const p = this.ground(q.s + sign * r * cos(angle), d, 0.34 + echo * 0.212);
          const { fx, fz } = this.point;
          const x = cos(angle) * sign,
            z = sin(angle);
          this.edge.set(fx * x - fz * z, 0, fx * z + fz * x);
          if (j > 0 && abs(d) < 11.26) {
            ink.line(this.last, p, this.prevEdge, this.edge, 0.617, 0.617, color, glow * 0.86, 4);
            this.w.set(0, 1, 0);
            ink.line(this.last, p, this.w, this.w, 0.73, 0.73, color, glow, 4);
          }
          this.last.copy(p);
          this.prevEdge.copy(this.edge);
        }
      }
    }
  }
  exhaust(c, power, local) {
    const { ink, time } = this;
    const color = paints[ZOOM];
    for (const side of [-1, 1]) {
      const root = this.a
        .set(c.x, c.y, c.z)
        .addScaledVector(c.F, -1.969)
        .addScaledVector(c.R, side * 0.365)
        .addScaledVector(c.U, -0.006);
      const length = (0.66 + power * 0.68) * (0.96 + 0.038 * sin(time * 47 + side * 49));
      const tip = this.b.copy(root).addScaledVector(c.F, -length);
      ink.strip(root, tip, 0.183, 0.039, color, 0.98 * power, 6, time * 39 + side);
      ink.glow(root, 0.442, color, 0.58 * power);
      this.p.copy(root).addScaledVector(c.U, -0.198).addScaledVector(c.F, -0.62);
      ink.stamp(this.p, c.R, c.F, 0.628, 1.67, color, 0.52 * power);
      if (!this.sway || local) continue;
      for (let k = 0; k < 7; k++) {
        const t = wrap(time * 3.64 + k * 0.43, 1),
          height = (k * 0.052 - 0.07) * t;
        const pos = this.h
          .copy(root)
          .addScaledVector(c.F, -1.76 * t)
          .addScaledVector(c.U, height)
          .addScaledVector(c.R, side * (0.06 + t * seed(k) * 0.47));
        this.p.copy(pos).addScaledVector(c.F, -0.16 - 0.14 * t);
        ink.strip(pos, this.p, 0.034, 0.006, k % 3 ? color : paints[0], power * (1 - t), 5);
      }
    }
  }
  burst(e, c, age) {
    const { ink } = this;
    const hit = e.type === 'hit',
      take = e.type === 'take',
      counter = e.type === 'return' || e.type === 'block';
    if (!hit && !take && !counter && e.type !== 'clear') return;
    const tint = paints[counter ? GUARD : e.kind];
    const t = sat(age / (hit ? 0.73 : take ? 0.58 : 0.479));
    if (t >= 1) return;
    const ground = e.type === 'clear';
    const center = this.carPos.set(c.x, c.y, c.z).addScaledVector(c.U, 0.379);
    if (ground) center.copy(this.ground(e.s, e.d, 0.632));
    const size = (hit ? 1.6 : 1.24) * (0.22 + sqrt(t));
    const count = ground || e.i > 0 || this.small ? 10 : 22;
    const intensity = this.sway ? 1 : 0.25;
    for (let k = 0; k < count; k++) {
      const rand = seed(63 * e.id + k * 3.17);
      const azimuth = k * 2.4 + 0.67 * e.id;
      const left = cos(azimuth) * size;
      const height = sin(azimuth) * size * 0.79 + 0.09 + t * (rand - 0.32);
      if (height < -0.37) continue;
      // Drift away from the car quickly, not across the windshield.
      const back = ground ? 0 : 1.94 * t + rand * 0.38;
      const a = this.a
        .copy(center)
        .addScaledVector(c.R, left)
        .addScaledVector(c.U, height)
        .addScaledVector(c.F, -back);
      const length = (0.23 + rand * 0.32) * (1 - t * t);
      const b = this.b
        .copy(a)
        .addScaledVector(c.F, -length)
        .addScaledVector(c.U, height * 0.08)
        .addScaledVector(c.R, left * 0.092);
      const col = k % 4 ? tint : paints[0];
      const bright = intensity * smooth(1, 0.21, t);
      ink.strip(a, b, 0.065, 0.017, col, bright * (hit ? 1.41 : 0.89), 5);
      if (k % 3 === 0) ink.glow(a, 0.24 + rand * 0.1, col, bright * (take ? 1.6 : 1.18), 1);
    }
  }
  slipstream(c, jet) {
    const { ink, time } = this;
    const speed = smooth(47, 86, c.speed);
    const strength = 0.12 * speed + 0.57 * jet;
    if (!this.sway || strength < 0.009) return;
    // Seeded glints along the edges of the view frustum. Project the
    // endpoints in world space so each streak passes the eye at road speed.
    const cam = ink.camera;
    const gaze = this.facing.setFromMatrixColumn(cam.matrixWorld, 2).negate();
    const yScale = 1 / cam.projectionMatrix.elements[5];
    const xScale = yScale * cam.aspect;
    const n = this.small ? 19 : 32;
    for (let k = 0; k < n; k++) {
      const a = seed(k) * TAU;
      const t = wrap(k * 0.327 + time * (3.78 + seed(41 + k) * 1.6), 1);
      const r = 0.647 + 0.3 * seed(19 + k);
      const z = 6.86 - 4.63 * t;
      const x = cos(a) * xScale * 4.36 * r,
        y = sin(a) * yScale * 4.36 * r;
      if (abs(x) * z < 0.05) continue;
      const from = this.a
        .copy(ink.eye)
        .addScaledVector(gaze, z)
        .addScaledVector(ink.right, x)
        .addScaledVector(ink.up, y);
      const to = this.b.copy(from).addScaledVector(gaze, -0.69 - 0.72 * jet);
      const width = 0.0018 + 0.007 * jet + 0.005 * seed(1 + k);
      ink.strip(
        from,
        to,
        width,
        width * (1.13 + jet),
        paints[k % 4 && jet > 0.25 ? ZOOM : 0],
        strength * sin(t * Math.PI),
        5,
      );
    }
  }
  update(r, pack, time, alpha, reduced, shot) {
    const { paint, ink } = this;
    this.time = time;
    this.sway = reduced ? 0 : 1;
    this.alpha = alpha;
    this.tick = r.ticks - 1 + alpha;
    const lead = pack[0];
    ink.frame();
    const driving = !shot.external && !shot.cards && !shot.track && !shot.scenery;
    const boost = (c) =>
      c.engine.gear > 0
        ? c.jet * c.throttle * (1 - smooth(0.01, 0.13, c.brake + c.hand)) * smooth(100, 82, c.u)
        : 0;
    if (driving && r.gp && !lead.staged && !lead.hidden) this.slipstream(lead, boost(lead));
    if (r.items) {
      const { pockets, objects, events } = r.items;
      const p = pockets[0];
      if (p.gate && !r.reports[0].finish && !lead.hidden) {
        const dist = p.gate.at - r.reports[0].distance;
        if (dist >= 0 && dist < 277) this.bells(p.gate, dist, !!p.held, shot.cockpit || shot.forwardMount);
      }
      for (let j = 0; j < pack.length; j++) {
        const c = pack[j],
          slot = pockets[j];
        if (!c || c.hidden || c.ghost || c.staged || ink.eye.distanceToSquared(c) > 509 * 509) continue;
        const local = !j && (shot.cockpit || shot.forwardMount);
        const power = boost(c);
        if (power > 0.01) this.exhaust(c, power, local);
        const swat = slot.parry - this.tick,
          shield = slot.shield - this.tick;
        if (r.live && (shield > 0 || swat > 0)) {
          const t = swat > 0 ? 1 - swat / PARRY : 0;
          const radius = swat > 0 ? 1.66 + 1.62 * t : 2.21 + 0.039 * sin(time * 5.4);
          const strength = swat > 0 ? sin(Math.PI * t) : min(1, shield / 38);
          const at = this.base.set(c.x, c.y, c.z).addScaledVector(c.U, 0.078);
          paint.mark(
            paint.domes,
            at,
            radius,
            c.R,
            c.U,
            swat > 0 ? 0 : GUARD,
            time,
            (local ? 0.22 : 1) * strength,
          );
          this.a.copy(at).addScaledVector(c.U, -0.26);
          ink.stamp(
            this.a,
            c.R,
            c.F,
            radius * 1.189,
            radius * 1.159,
            paints[GUARD],
            strength * 0.61,
            2,
            time * 4.7,
          );
        }
      }
      for (const q of objects) {
        const age = max(0, (this.tick - q.from) / RATE);
        const shade = smooth(0, 19, q.until - this.tick);
        if (q.kind === YARN) this.ball(q, age);
        else if (q.kind === MILK) this.splash(q, age, shade);
        else if (q.kind === LASER) this.beam(q, age, shade);
        else if (q.kind === PULSE) this.pulse(q, age, shade);
      }
      for (const e of events) {
        const age = (this.tick - e.tick) / RATE;
        if (age >= 0 && age < 0.75) this.burst(e, pack[e.i], age);
      }
    }
    ink.flush();
    paint.flush();
  }
}
