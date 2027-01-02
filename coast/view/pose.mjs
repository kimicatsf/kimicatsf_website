import { V } from './stage.mjs';
import { mix, turn, wrap, delta, TAU } from '../core/math.mjs';

const channels = [
  'x',
  'y',
  'z',
  'vx',
  'vy',
  'vz',
  'wf',
  'wu',
  'wr',
  'speed',
  'u',
  'v',
  'h',
  'steer',
  'throttle',
  'brake',
  'hand',
  'forwardG',
  'rightG',
  'verticalG',
  'wake',
  'dust',
  'scuff',
];
const motor = ['rpm', 'load', 'torque', 'boost', 'shifting', 'absActive', 'tcCut', 'esc', 'blip'];
const tire = [
  'radius',
  'q',
  'dq',
  'fx',
  'fy',
  'spin',
  'steer',
  'camber',
  'align',
  'utilization',
  'load',
  'heat',
  'scrub',
  'angle',
  'slip',
  'u',
  'v',
];
function blend(out, a, b, t, keys) {
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    out[k] = mix(a[k], b[k], t);
  }
}

export function emptyPose() {
  return {
    F: V(),
    U: V(),
    R: V(),
    frame: {},
    engine: {},
    wheels: Array.from({ length: 4 }, () => ({ ground: {}, hub: V(), temp: {} })),
  };
}

function wheel(out, a, b, t) {
  blend(out, a, b, t, tire);
  out.temp.coverage = mix(a.temp.coverage, b.temp.coverage, t);
  out.temp.face = mix(a.temp.face, b.temp.face, t);
  out.temp.disc = mix(a.temp.disc, b.temp.disc, t);
  out.rotation = wrap(a.rotation + t * turn(a.rotation, b.rotation), TAU);
  out.hub.lerpVectors(a.hub, b.hub, t);
  out.freeRadius = b.freeRadius;
  out.rollRadius = b.rollRadius;
  out.width = b.width;
  out.rest = b.rest;
  out.d = b.d;
  out.l = b.l;
  out.ground.gravel = mix(a.ground.gravel, b.ground.gravel, t);
  out.ground.shoulder = mix(a.ground.shoulder, b.ground.shoulder, t);
  out.ground.kerb = mix(a.ground.kerb, b.ground.kerb, t);
  out.ground.h = mix(a.ground.h, b.ground.h, t);
  out.ground.nx = mix(a.ground.nx, b.ground.nx, t);
  out.ground.ny = mix(a.ground.ny, b.ground.ny, t);
  out.ground.nz = mix(a.ground.nz, b.ground.nz, t);
}

export function interpolatePose(road, out, a, b, t) {
  blend(out, a, b, t, channels);
  const s = a.frame.s + delta(a.frame.s, b.frame.s, road.length) * t;
  road.frame(s, out.frame);
  out.frame.d = mix(a.frame.d, b.frame.d, t);
  out.F.lerpVectors(a.F, b.F, t).normalize();
  out.R.lerpVectors(a.R, b.R, t);
  out.U.crossVectors(out.R, out.F).normalize();
  out.R.crossVectors(out.F, out.U);
  blend(out.engine, a.engine, b.engine, t, motor);
  out.engine.gear = b.engine.gear;
  out.engine.shiftNumber = b.engine.shiftNumber;
  out.engine.shiftDirection = b.engine.shiftDirection;
  out.engine.charge = b.engine.charge;
  if (a.engine.shiftNumber !== b.engine.shiftNumber) out.engine.shifting = b.engine.shifting;
  out.engine.revCut = b.engine.revCut;
  out.gp = b.gp;
  out.jet = mix(a.jet || 0, b.jet || 0, t);
  out.snag = mix(a.snag || 0, b.snag || 0, t);
  out.slick = mix(a.slick || 0, b.slick || 0, t);
  out.staged = b.staged;
  out.ghost = b.ghost;
  out.hidden = b.hidden;
  out.scars = b.scars;
  if (b.pane) {
    const p = (out.pane ??= {});
    const a0 = a.pane ?? b.pane,
      a1 = b.pane;
    p.phase = a0.phase > a1.phase ? a1.phase : mix(a0.phase, a1.phase, t);
    p.grime = a1.grime;
    p.clean = a1.clean;
    p.edge = a1.edge;
    p.cycles = a1.cycles;
    p.previous = a1.previous;
    p.since = a1.since;
    p.rain = a1.rain;
    p.mist = a1.mist;
    p.flow = mix(a0.flow, a1.flow, t);
    p.total = mix(a0.total, a1.total, t);
    p.travel = mix(a0.travel, a1.travel, t);
    p.burden = a1.burden;
    p.lifted = a1.lifted;
  } else out.pane = null;
  if (b.movement) {
    const h = (out.movement ??= {});
    const k = a.movement ?? b.movement;
    h.lever = mix(k.lever, b.movement.lever, t);
  } else out.movement = null;
  if (b.lucky) {
    const s = (out.lucky ??= {});
    const p = a.lucky ?? b.lucky;
    s.pitch = mix(p.pitch, b.lucky.pitch, t);
    s.roll = mix(p.roll, b.lucky.roll, t);
  } else out.lucky = null;
  out.hit = b.hit;
  out.wallHit = b.wallHit;
  out.hitX = b.hitX;
  out.hitZ = b.hitZ;
  out.scrape = b.scrape;
  for (let i = 0; i < 4; i++) wheel(out.wheels[i], a.wheels[i], b.wheels[i], t);
  return out;
}

// Interpolate between the two most recent 120 Hz states. Never let the
// renderer move physics bodies. Skip across a tow or a replay seek in one
// frame, without smearing the car across the intervening road.
export class Poses {
  constructor(road, count) {
    this.road = road;
    this.before = Array.from({ length: count }, emptyPose);
    this.current = Array.from({ length: count }, emptyPose);
    this.valid = false;
  }
  save(r) {
    for (let i = 0; i < r.pack.length; i++)
      interpolatePose(this.road, this.before[i], r.pack[i], r.pack[i], 1);
    this.valid = true;
  }
  sample(r, t) {
    for (let i = 0; i < r.pack.length; i++) {
      const a = this.before[i],
        b = r.pack[i];
      if (!this.valid || (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 1.21)
        interpolatePose(this.road, this.current[i], b, b, 1);
      else interpolatePose(this.road, this.current[i], a, b, t);
    }
    return this.current;
  }
}
