import { fit } from './gp.mjs';
import { atan2, sin, cos, tanRack } from './scalar.mjs';
import { hypot, TAU, wrap, smooth } from './math.mjs';
import { orient, alignment, reaction } from './alignment.mjs';
import { compound, tire } from './tire.mjs';
import { residue, wornDepth } from './rubber.mjs';
import { conditioned, updateThermal } from './thermal.mjs';
import { aerodynamics, bodyAir } from './aero.mjs';
import { freshAir } from './wake.mjs';
import { drive, makeEngine } from './power.mjs';

import { METRICS as C, SPRUNG as MS, WHEELBASE as L, axleSpec } from './formula.mjs';
export { METRICS } from './formula.mjs';

// Wheel assemblies are point masses guided along U with independent
// vertical travel, hub velocity and spin about a moving spindle.
const W = C.cornerMass;
const IF = C.rollInertia,
  IU = C.yawInertia,
  IR = C.pitchInertia;
const { max, sqrt } = Math;
const g = 9.80665;
const vector = () => ({ x: 0, y: 0, z: 0 });
const put = (v, x, y, z) => {
  v.x = x;
  v.y = y;
  v.z = z;
  return v;
};
const dot = (v, x, y, z) => v.x * x + v.y * y + v.z * z;
const cross = (v, a, b) => put(v, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
function unit(v) {
  const r = 1 / sqrt(dot(v, v.x, v.y, v.z));
  v.x *= r;
  v.y *= r;
  v.z *= r;
}

function wheel(index) {
  const front = index < 2;
  const side = index % 2 ? 1 : -1;
  const spec = axleSpec(front);
  const preload = (MS * g * (front ? C.back : C.front)) / (2 * L);
  return {
    front,
    side,
    l: front ? C.front : -C.back,
    d: side * (front ? C.frontTrack : C.rearTrack) * 0.5,
    rollRadius: spec.roll,
    freeRadius: spec.free,
    radius: spec.roll,
    width: spec.width,
    inertia: spec.inertia,
    stiffness: spec.stiffness,
    damping: spec.damping,
    bump: spec.bump,
    rebound: spec.rebound,
    reference: preload + W * g,
    recession: 0,
    coating: 0,
    rest: spec.free - C.sprungHeight - (preload + W * g) / spec.stiffness,
    preload,
    temp: conditioned(),
    rate: spec.wheelRate,
    bar: spec.antiRoll,
    axis: vector(),
    pf: 0,
    pu: 0,
    pr: 1,
    camber: 0,
    inclination: 0,
    thrust: 0,
    align: 0,
    trail: 0,
    forward: vector(),
    right: vector(),
    hub: vector(),
    ground: {},
    height: 0,
    q: 0,
    dq: 0,
    load: preload + W * g,
    spring: preload,
    spin: 0,
    rotation: 0,
    steer: 0,
    abs: 1,
    ex: 0,
    ey: 0,
    v: 0,
    u: 0,
    fx: 0,
    fy: 0,
    driveTorque: 0,
    brakeTorque: 0,
    slip: 0,
    angle: 0,
    utilization: 0,
    scrub: 0,
    heat: 0,
    water: 0,
    damp: 0,
    marking: 0,
    polish: 0,
    lift: 0,
    wetLoss: 0,
    vertical: 0,
    bias: 0,
  };
}

function suspension(gp) {
  const arms = [0, 1, 2, 3].map(wheel);
  return gp ? arms.map(fit) : arms;
}
export function makeCar(options = {}, gp = false) {
  return {
    gp,
    F: vector(),
    U: vector(),
    R: vector(),
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    wf: 0,
    wu: 0,
    wr: 0,
    u: 0,
    v: 0,
    h: 0,
    speed: 0,
    forwardG: 0,
    rightG: 0,
    verticalG: 1,
    throttle: 0,
    brake: 0,
    hand: 0,
    steer: 0,
    staged: false,
    wake: 0,
    snag: 0,
    jet: 0,
    slick: 0,
    air: bodyAir(),
    trail: freshAir(),
    hit: 0,
    wallHit: 0,
    scrape: 0,
    wheels: suspension(gp),
    engine: makeEngine(),
    frame: {},
    matrix: new Float64Array(25),
    accel: new Float64Array(5),
    aids: { abs: true, tc: true, auto: true, esc: false, ...options },
  };
}

export function velocity(c) {
  c.u = dot(c.F, c.vx, c.vy, c.vz);
  c.v = dot(c.R, c.vx, c.vy, c.vz);
  c.h = dot(c.U, c.vx, c.vy, c.vz);
  c.speed = hypot(c.u, c.v);
}

// Spawn on the plane through the four patches. For a rutted stage this
// avoids throwing the car into the air because the centre sample hit a bump.
export function place(c, road, s, d = 0, speed = 0, heading = 0) {
  const f = road.at(s, d, c.frame);
  const yaw = atan2(f.fz, f.fx) + heading;
  const fx = cos(yaw),
    fz = sin(yaw);
  c.wheels = suspension(c.gp);
  const ws = c.wheels;
  for (const w of ws) {
    road.contact(f.px + fx * w.l - fz * w.d, f.pz + fz * w.l + fx * w.d, s, w.ground);
    w.spin = speed / w.radius;
  }
  const [a, b, k, l] = ws.map((w) => w.ground.h);
  const rise = (a + b - (k + l)) / (2 * L);
  const across = 0.5 * ((b - a) / C.frontTrack + (l - k) / C.rearTrack);
  const zero = ((a + b) * C.back + (k + l) * C.front) / (2 * L);
  put(c.F, fx, rise, fz);
  unit(c.F);
  put(c.R, -fz, across, fx);
  cross(c.U, c.R, c.F);
  unit(c.U);
  cross(c.R, c.F, c.U);
  c.x = f.px + c.U.x * C.sprungHeight;
  c.y = zero + c.U.y * C.sprungHeight;
  c.z = f.pz + c.U.z * C.sprungHeight;
  c.vx = c.F.x * speed;
  c.vy = c.F.y * speed;
  c.vz = c.F.z * speed;
  c.wf = c.wu = c.wr = 0;
  c.engine = makeEngine();
  c.wake = 0;
  c.trail.count = c.trail.time = 0;
  c.throttle = c.brake = c.hand = c.steer = c.hit = c.wallHit = c.scrape = 0;
  c.forwardG = c.rightG = 0;
  c.verticalG = 1;
  velocity(c);
  // The first rendered grid pose and a recovery can precede the next
  // integration step. Initialise the hub origins and contact normals too.
  contacts(c, road, null);
  for (const w of c.wheels) compound(w);
  return c;
}

function contacts(c, road, sweep) {
  const { F, U, R, wf, wu, wr, wheels } = c;
  const tangent = tanRack(c.steer);
  for (let i = 0; i < 4; i++) {
    const w = wheels[i],
      l = w.l,
      d = w.d,
      y = (w.height = w.rest + w.q);
    const hub = w.hub;
    put(
      hub,
      c.x + F.x * l + U.x * y + R.x * d,
      c.y + F.y * l + U.y * y + R.y * d,
      c.z + F.z * l + U.z * y + R.z * d,
    );
    // The belt smooths local variations in effective rolling radius.
    // Radial support still feels the full depth of a flat spot.
    w.coating = residue(w.temp, w.rotation);
    const depth = (w.recession = wornDepth(w.temp, w.rotation));
    const radius = (w.radius = w.rollRadius - 0.81 * w.temp.wear - 0.19 * depth);
    const a = road.contact(hub.x - U.x * radius, hub.z - U.z * radius, w.ground.s, w.ground);
    w.swept = sweep && a.gravel > 0.001 ? sweep.read(a.s, a.d) * a.gravel * (1 - a.shoulder * 0.83) : 0;
    const nx = a.nx,
      ny = a.ny,
      nz = a.nz;
    const penetration =
      w.freeRadius - depth - radius * dot(U, nx, ny, nz) - (hub.y - radius * U.y - a.h) * ny;
    // Rigid velocity at the bottom of the wheel, excluding its spin.
    // A rounded tire rolls onto its shoulder under severe camber. Apply
    // forces at the support point, so a normal impulse passes through the
    // wheel centre instead of adding an artificial roll moment.
    const aF = (w.offsetF = -radius * dot(F, nx, ny, nz));
    const aU = (w.offsetU = -radius * dot(U, nx, ny, nz));
    const aR = (w.offsetR = -radius * dot(R, nx, ny, nz));
    const u = c.u + wu * (d + aR) - wr * (y + aU);
    const h = c.h + wr * (l + aF) - wf * (d + aR) + w.dq;
    const v = c.v + wf * (y + aU) - wu * (l + aF);
    const vx = F.x * u + U.x * h + R.x * v,
      vy = F.y * u + U.y * h + R.y * v,
      vz = F.z * u + U.z * h + R.z * v;
    const normalSpeed = nx * vx + ny * vy + nz * vz;
    w.load = penetration > 0 ? max(0, w.stiffness * w.temp.rate * penetration - w.damping * normalSpeed) : 0;
    // Ackermann geometry. Positive right steer gives the right wheel the
    // smaller turning circle. Project rolling direction onto local pavement.
    orient(w, tangent, L);
    alignment(w, c, -aF / radius, -aU / radius, -aR / radius);
    const f = w.forward,
      r = w.right;
    put(r, f.y * nz - f.z * ny, f.z * nx - f.x * nz, f.x * ny - f.y * nx);
    w.u = dot(f, vx, vy, vz);
    w.v = dot(r, vx, vy, vz);
    const damper = w.dq * (w.dq > 0 ? w.bump : w.rebound) * (0.46 + 0.54 / (1 + (w.dq / 0.55) ** 2));
    const stop = max(0, w.q - 0.041) ** 2 * 4.2e6 - max(0, -w.q - 0.058) ** 2 * 3.3e6;
    w.spring = w.preload + w.q * w.rate + damper + (w.q - wheels[i ^ 1].q) * w.bar + stop;
    // A third spring per axle holds the GP floor clear at high speed.
    // Opposite movements in roll do not load the heave element.
    if (c.gp) w.spring += max(0, 0.5 * (w.q + wheels[i ^ 1].q) - 0.017) ** 2 * 1.51e7;
  }
}

// Solve a 5×5 symmetric positive definite system in-place using Cholesky.
// Only the lower triangle is written. Body heave decouples because each
// upright can move freely in the U direction.
function solve(m, b) {
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j <= i; j++) {
      let a = m[5 * i + j];
      for (let k = 0; k < j; k++) a -= m[5 * i + k] * m[5 * j + k];
      m[5 * i + j] = i === j ? sqrt(a) : a / m[6 * j];
    }
    for (let j = 0; j < i; j++) b[i] -= m[5 * i + j] * b[j];
    b[i] /= m[6 * i];
  }
  for (let i = 4; i >= 0; i--) {
    for (let j = i + 1; j < 5; j++) b[i] -= m[5 * j + i] * b[j];
    b[i] /= m[6 * i];
  }
}

function rotate(c, dt) {
  const { F, U, R } = c;
  const x = c.wf * dt,
    y = c.wu * dt,
    z = c.wr * dt;
  // Exponential map of the angular increment in body coordinates.
  const t2 = x * x + y * y + z * z;
  const a = t2 < 1e-5 ? 1 - t2 / 6 : sin(sqrt(t2)) / sqrt(t2);
  const b = t2 < 1e-5 ? 0.5 - t2 / 24 : (1 - cos(sqrt(t2))) / t2;
  const f = 1 - b * (y * y + z * z),
    u = a * z + b * x * y,
    r = -a * y + b * x * z;
  const p = a * y + b * x * z,
    q = -a * x + b * y * z,
    h = 1 - b * (x * x + y * y);
  const fx = F.x * f + U.x * u + R.x * r,
    fy = F.y * f + U.y * u + R.y * r,
    fz = F.z * f + U.z * u + R.z * r;
  put(R, F.x * p + U.x * q + R.x * h, F.y * p + U.y * q + R.y * h, F.z * p + U.z * q + R.z * h);
  put(F, fx, fy, fz);
  unit(F);
  cross(U, R, F);
  unit(U);
  cross(R, F, U);
}

// 14 degrees of freedom. Six for the chassis, four suspension coordinates and
// four wheel spins. Newton–Euler in the chassis frame, with gravity added back
// in the inertial frame. Eliminate the vertical wheel accelerations first.
// This leaves each unsprung mass contributing inertia in F and R only.
export function integrate(c, road, dt, sweep = null) {
  velocity(c);
  contacts(c, road, sweep);
  drive(c, dt);
  const { F, U, R, wf, wu, wr, wheels, matrix: m, accel: b } = c;
  const angular = wf * wf + wu * wu + wr * wr;
  m.fill(0);
  m[0] = m[6] = C.mass;
  m[12] = IF;
  m[18] = IU;
  m[24] = IR;
  // Apply wind and wake loads through the sprung body, including the
  // moments from different gust arrival times at the front and rear.
  const air = aerodynamics(c, road, dt);
  let lift = air.lift;
  b[0] = air.drag;
  if (c.jet || c.snag) {
    // The twin nozzles act along the sprung centreline. Their thrust
    // fades near terminal speed and shuts off on lift, brake or reverse.
    const jet =
      c.engine.gear > 0 && !c.staged
        ? c.jet * c.throttle * (1 - smooth(0.01, 0.13, c.brake + c.hand)) * smooth(100, 82, c.u)
        : 0;
    const drag = c.snag * Math.sign(c.u) * Math.min(16400, Math.abs(c.u) * 532);
    b[0] += jet * 6050 - drag;
  }
  b[1] = air.side;
  b[2] = (IU - IR) * wu * wr + air.roll;
  b[3] = (IR - IF) * wr * wf + air.yaw;
  b[4] = (IF - IU) * wf * wu + air.pitch;
  for (let i = 0; i < 4; i++) {
    const w = wheels[i],
      l = w.l,
      d = w.d,
      y = w.height;
    const a = w.ground,
      forward = w.forward,
      right = w.right,
      spin = w.spin;
    if (sweep?.water) sweep.water.patch(w, dt);
    w.slick = c.slick;
    tire(w, dt);
    updateThermal(w, spin, w.front ? air.front.speed : air.rear.speed, dt);
    w.rotation = wrap(w.rotation + dt * w.spin, TAU);
    const x = a.nx * w.load + forward.x * w.fx + right.x * w.fy;
    const up = a.ny * w.load + forward.y * w.fx + right.y * w.fy;
    const z = a.nz * w.load + forward.z * w.fx + right.z * w.fy;
    const ff = dot(F, x, up, z),
      fu = dot(U, x, up, z),
      fr = dot(R, x, up, z);
    const proj = wf * l + wu * y + wr * d;
    // Acceleration terms independent of generalized acceleration:
    // omega × (omega × arm) + 2 omega × relative velocity.
    const df = wf * proj - angular * l - 2 * wr * w.dq;
    const dr = wr * proj - angular * d + 2 * wf * w.dq;
    w.bias = wu * proj - angular * y;
    w.vertical = (fu - w.spring) / W;
    const ax = ff - W * df,
      az = fr - W * dr;
    reaction(b, c, w, spin, dt);
    b[0] += ax;
    b[1] += az;
    lift += w.spring;
    b[2] += y * az - d * w.spring + w.offsetU * fr - w.offsetR * fu;
    b[3] += d * ax - l * az + w.offsetR * ff - w.offsetF * fr;
    b[4] += l * w.spring - y * ax + w.offsetF * fu - w.offsetU * ff;
    // m += W * (Jf'Jf + Jr'Jr), with Jf = [1 0 0 d -y],
    // Jr = [0 1 y -l 0]. The products are accumulated by hand.
    m[11] += W * y;
    m[12] += W * y * y;
    m[15] += W * d;
    m[16] -= W * l;
    m[17] -= W * y * l;
    m[18] += W * (d * d + l * l);
    m[20] -= W * y;
    m[23] -= W * y * d;
    m[24] += W * y * y;
  }
  solve(m, b);
  const af = b[0],
    ar = b[1],
    au = lift / MS,
    rf = b[2],
    ru = b[3],
    rr = b[4];
  for (let i = 0; i < 4; i++) {
    const w = wheels[i];
    w.dq += dt * (w.vertical - au + rf * w.d - rr * w.l - w.bias);
    w.q += dt * w.dq;
  }
  c.forwardG = af / g;
  c.rightG = ar / g;
  c.verticalG = au / g;
  c.vx += dt * (af * F.x + ar * R.x + au * U.x);
  c.vy += dt * (af * F.y + ar * R.y + au * U.y - g);
  c.vz += dt * (af * F.z + ar * R.z + au * U.z);
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.z += c.vz * dt;
  c.wf += rf * dt;
  c.wu += ru * dt;
  c.wr += rr * dt;
  rotate(c, dt);
}

export function synchronize(c, road) {
  velocity(c);
  road.project(c.x, c.z, c.frame.s, c.frame);
  return c;
}
