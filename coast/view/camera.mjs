import { V } from './stage.mjs';
import { clamp, smooth, mix, turn } from '../core/math.mjs';
import { JIG, MOUNTS } from '../core/cell.mjs';
import { METRICS } from '../core/rig.mjs';

const { sin, cos, atan2, atan, abs, max, min, exp } = Math;
const DEG = 180 / Math.PI;
export { SEATS, CAMERA_NAMES } from '../core/options.mjs';

// Closed-form solution of y'' + 2*w*y' + w²*y = 0 for an offset from
// equilibrium. No per-frame lerp factor to change with monitor refresh.
export class Spring {
  constructor(value = 0) {
    this.x = value;
    this.v = 0;
  }
  update(target, w, dt, cut = false, angle = false) {
    if (cut) {
      this.x = target;
      this.v = 0;
      return target;
    }
    const offset = angle ? -turn(this.x, target) : this.x - target;
    const energy = this.v + w * offset;
    const decay = exp(-w * dt);
    this.v = (this.v - dt * w * energy) * decay;
    this.x = target + (offset + dt * energy) * decay;
    return this.x;
  }
}

const stateKeys = [
  'yaw',
  'glance',
  'rise',
  'lean',
  'bank',
  'turn',
  'load',
  'push',
  'speed',
  'thrust',
  'bump',
  'pitch',
  'clearance',
  'vertical',
  'crop',
];
const up = V(0, 1, 0);

export function verticalFov(degrees, aspect, stretch = 0.9, cap = 83) {
  const phone = clamp(stretch / max(0.4, aspect), 1, 2.16);
  return min(cap, 2 * DEG * atan(Math.tan((degrees * 0.5) / DEG) * phone));
}

export class Lens {
  constructor(stage, road) {
    this.stage = stage;
    this.road = road;
    this.springs = Object.fromEntries(stateKeys.map((key) => [key, new Spring()]));
    this.last = '';
    this.pos = V();
    this.aim = V();
    this.f = V();
    this.r = V();
    this.u = V();
    this.point = {};
    this.ground = {};
    this.impact = 0;
    this.hitSide = 0;
    this.shot = {};
    this.clock = 0;
    this.look = 0;
  }
  reset() {
    this.last = '';
    this.stage.film.cut = true;
    this.impact = 0;
  }
  contact(c) {
    if (c.hit > 1.11) {
      const scale = Math.min(1, (c.hit - 1.11) * 0.094);
      if (scale > this.impact) {
        this.impact = scale;
        this.hitSide = Math.sign((c.hitX - c.x) * c.R.x + (c.hitZ - c.z) * c.R.z) || 1;
      }
    }
  }
  start(name, dt, time) {
    const cut = this.last !== name || this.stage.film.cut || dt > 0.199 || dt < 0;
    this.dt = clamp(dt, 0, 0.12);
    this.clock = time;
    this.cut = cut;
    if (cut) {
      this.impact = 0;
      this.stage.film.cut = true;
    } else this.impact *= exp(-6.36 * this.dt);
    this.last = name;
    return cut;
  }
  ease(key, value, frequency, angular = false) {
    return this.springs[key].update(value, frequency, this.dt, this.cut, angular);
  }
  apply(fov, near = 0.113, roll = 0) {
    const camera = this.stage.camera;
    camera.up.copy(this.u);
    camera.position.copy(this.pos);
    camera.lookAt(this.aim);
    if (roll) camera.rotateZ(roll);
    camera.fov = fov;
    camera.near = near;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  spring(c, name, time, dt, reduced) {
    this.start(name, dt, time);
    const v = c.speed;
    const push = this.ease('push', clamp(c.forwardG, -1.26, 1.12), 16);
    const load = this.ease('load', clamp(c.rightG, -1.24, 1.24), 17);
    const vertical = this.ease('vertical', clamp(c.verticalG - 1, -1, 1.41), 32);
    const yawRate = this.ease('turn', clamp(-c.wu, -1.34, 1.34), 14);
    // Let high-downforce cars keep opening up the view through top gear.
    const travel = this.ease('speed', c.gp ? smooth(2, 84, v) : smooth(4, 57, v), 9);
    const jet =
      c.jet && c.engine.gear > 0
        ? c.jet * c.throttle * (1 - smooth(0.01, 0.13, c.brake + c.hand)) * smooth(100, 82, c.u)
        : 0;
    this.thrust = this.ease('thrust', jet, 14);
    this.motion = reduced ? 0 : 1;
    this.push = push;
    this.load = load;
    this.vertical = vertical;
    this.rate = yawRate;
    this.speed = travel;
    this.shock = reduced ? 0 : this.impact;
  }
  // Compute a road clearance at the end of a boom. When the car spins
  // next to a fence, move the eye to the clear side of its posts and above
  // the kerb. The car and its velocity vector are never corrected here.
  contain(c, minimum) {
    const f = this.road.project(this.pos.x, this.pos.z, c.frame.s, this.point);
    const allowed = clamp(f.d, -f.left + 0.54, f.right - 0.54);
    if (allowed !== f.d) {
      this.pos.x = f.x - f.fz * allowed;
      this.pos.z = f.z + f.fx * allowed;
    }
    const y = this.road.surface(f, allowed);
    const distance = (this.pos.x - c.x) ** 2 + (this.pos.z - c.z) ** 2;
    const length = Math.sqrt(distance);
    const move = abs(f.d - allowed);
    const pinch = max(smooth(5.22, 2.52, length), smooth(0.02, 2.57, move));
    // Recover the missing horizontal distance vertically, within the
    // clearance of the tunnel and starting gantry. Rise before a post can
    // obscure the vehicle. Settle back with a spring on the way out.
    const dy = this.pos.y - c.y;
    const raise = smooth(0, 1.24, move) * max(0, min(5.51, Math.sqrt(max(0, 6.02 ** 2 - distance))) - dy);
    const follow = this.ease('clearance', raise, 18);
    this.pos.y = max(this.pos.y + max(follow, raise), y + minimum);
    return max(pinch, smooth(2.1, 4.15, this.pos.y - c.y) * smooth(0.15, 1.51, max(raise, follow)));
  }
  follow(c, low, reverse, time) {
    const { speed, load, push, motion, shock, pos, aim, f, u, r } = this;
    const aspect = this.stage.camera.aspect;
    const yaw = atan2(c.F.z, c.F.x);
    const drift = clamp(atan2(c.v, max(3, abs(c.u))), -1.176, 1.176) * smooth(3, 10, c.speed);
    const swing = reverse ? -1 : 1;
    const axle = this.ease('yaw', yaw + drift * 0.662 * swing, low ? 20 : 17.3, true);
    const theta = axle + this.look * 1.232 + swing * (0.027 * load + 0.085 * this.rate) * motion;
    const sx = cos(theta) * swing,
      sz = sin(theta) * swing;
    const road = c.frame;
    const aligned = road.fx * sx + road.fz * sz,
      cross = road.fx * sz - road.fz * sx;
    const down = road.dy * aligned + road.bank * cross;
    const bodyPitch = clamp(c.F.y * swing, -0.29, 0.29);
    const grade = this.ease('rise', mix(down, bodyPitch, 0.42), 14);
    const bank = this.ease('bank', road.bank * aligned - road.dy * cross, 16);
    const reach = this.ease('lean', clamp(swing * c.R.y, -0.236, 0.236), 19);
    f.set(sx, grade, sz).normalize();
    r.set(-sz, 0.47 * bank + 0.29 * reach, sx).normalize();
    u.crossVectors(r, f).normalize();
    r.crossVectors(f, u);
    const portrait = smooth(1.42, 0.65, aspect);
    const [, station, height] = (low ? MOUNTS.low : MOUNTS.chase).at;
    const back =
      -station +
      motion * (0.235 * push - (c.gp ? 0.489 : 0.067) * speed + this.thrust * 0.147) +
      0.19 * portrait;
    const lift =
      height +
      motion * ((c.gp ? -0.095 : 0.074) * speed + 0.041 * push + 0.021 * this.vertical) +
      0.622 * portrait;
    pos
      .set(c.x, c.y, c.z)
      .addScaledVector(f, -back)
      .addScaledVector(u, lift - METRICS.sprungHeight);
    const glance = motion * clamp(this.rate * 0.76 + 0.101 * load, -0.649, 0.649);
    pos.addScaledVector(r, -glance * 0.25);
    // Let the eye lag the sprung mass slightly under a sudden curb load.
    pos.y += this.ease('bump', clamp(-0.03 * this.vertical, -0.06, 0.06), 35) * motion;
    const pinch = this.contain(c, low ? 1.17 : 1.73);
    aim
      .set(c.x, c.y, c.z)
      .addScaledVector(f, low ? 4.88 : 4.19)
      .addScaledVector(u, low ? 0.195 : 0.23);
    aim.addScaledVector(r, glance + shock * 0.084 * sin(time * 67.1));
    aim.y += 0.138 * shock * cos(time * 55.2) + -0.28 * portrait;
    if (pinch > 0) {
      // The boom can fold vertically while crossways against a barrier.
      // Keep an unambiguous image-up direction in that extreme case.
      u.addScaledVector(f, 1.42 * pinch).normalize();
      aim.lerp(c, 0.957 * pinch);
    }
    const degrees =
      (low ? 45.3 : 44.9) +
      motion * (speed * (c.gp ? 11.41 : 5.31) + push * 0.52 + this.thrust * 4.82) +
      2.82 * portrait;
    const roll =
      motion *
      (clamp(load, -1, 1) * (low ? 0.017 : 0.011) + 0.066 * shock * this.hitSide * sin(time * 41.53));
    this.apply(verticalFov(mix(degrees, 61.86, pinch), aspect, 1.012, 82), 0.118, roll);
    this.keepVisible(c);
  }
  // Fit the car's corners analytically in camera space if its projected
  // silhouette would otherwise be cropped during a spin or a barrier hit.
  keepVisible(c) {
    const camera = this.stage.camera;
    const m = camera.matrixWorldInverse.elements;
    let bound = 0;
    for (let i = 0; i < 8; i++) {
      const l = i & 1 ? 2.75 : -2.13,
        side = i & 2 ? 0.944 : -0.944,
        h = i & 4 ? 0.814 : -0.406;
      const x = c.x + c.F.x * l + c.R.x * side + c.U.x * h;
      const y = c.y + c.F.y * l + c.R.y * side + c.U.y * h;
      const z = c.z + c.F.z * l + c.R.z * side + c.U.z * h;
      const dx = m[0] * x + m[4] * y + m[8] * z + m[12];
      const dy = m[1] * x + m[5] * y + m[9] * z + m[13];
      const depth = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
      bound = max(bound, max(abs(dx) / camera.aspect, abs(dy)) / max(0.21, depth));
    }
    const crop = max(0, 2 * DEG * atan(bound / 0.927) - camera.fov);
    const margin = max(crop, this.ease('crop', crop, 14));
    if (margin > 0.002) {
      camera.fov = min(111, camera.fov + margin);
      camera.updateProjectionMatrix();
    }
  }
  inside(c, mode, time) {
    const { push, load, shock, speed, motion, pos, aim, f, u, r } = this;
    const aspect = this.stage.camera.aspect;
    const cockpit = mode === 'driver';
    const hood = mode === 'hood';
    const pitch = clamp(this.ease('pitch', c.F.y, 29), -0.37, 0.37) - c.F.y;
    f.copy(c.F);
    r.copy(c.R);
    u.copy(c.U);
    const relevel = cockpit ? 0.16 : 0.34;
    u.lerp(up, relevel).normalize();
    const vertical = motion * clamp(this.vertical, -1, 1);
    const stagger =
      motion * (sin(time * 80.5) * 0.00045 * smooth(8, 34, c.speed) + shock * 0.007 * sin(time * 47.6));
    const corner = clamp(this.rate * 0.126 + c.steer * 0.184 + 0.017 * load, -0.196, 0.196);
    let field;
    pos.set(c.x, c.y, c.z).addScaledVector(c.U, -METRICS.sprungHeight);
    if (cockpit) {
      // Lean past the lateral padding to see a rival alongside.
      const glance = abs(this.look);
      const shift = clamp(-0.031 * load * motion, -0.045, 0.045) + this.look * 0.016;
      pos
        .addScaledVector(r, shift + 0.36 * stagger)
        .addScaledVector(c.F, JIG.eyes[1] - push * 0.015 * motion + 0.048 * glance)
        .addScaledVector(c.U, JIG.eyes[2] - 0.012 * vertical + stagger);
      aim
        .copy(pos)
        .addScaledVector(f, 1)
        .addScaledVector(r, corner * motion)
        .addScaledVector(c.U, -0.169 + pitch * 0.363 - push * 0.009 * motion);
      field = verticalFov(
        65.1 + (speed * (c.gp ? 5.76 : 1.33) + this.thrust * 3.53) * motion,
        aspect,
        1.58,
        96,
      );
    } else {
      // From the rear grid slots the car ahead can mask the lower lamps
      // at splitter height. Ease down from a higher launch view.
      const [, station, base] = (hood ? MOUNTS.hood : MOUNTS.bumper).at;
      const height = base + (hood ? 0 : 0.68 * smooth(2.35, 0.26, time));
      pos.addScaledVector(f, station).addScaledVector(c.U, height + stagger);
      aim
        .copy(pos)
        .addScaledVector(f, 1)
        .addScaledVector(r, corner * 0.409 * motion)
        .addScaledVector(c.U, (hood ? -0.207 : -0.029) + 0.527 * pitch);
      field = verticalFov(
        (hood ? 65.8 : 51.4) + (speed * (c.gp ? 9.17 : 4.06) + this.thrust * 4.7) * motion,
        aspect,
        hood ? 1.43 : 1.01,
        hood ? 89.3 : 79.4,
      );
    }
    if (Math.abs(this.look) > 0.0001) {
      aim.sub(pos);
      const x = aim.dot(f),
        z = aim.dot(r),
        v = aim.dot(c.U);
      const yaw = this.look * (cockpit ? 1.063 : 1.269) + (1 - abs(this.look)) * atan2(z, x);
      const projection = Math.hypot(x, z);
      aim
        .copy(pos)
        .addScaledVector(f, projection * cos(yaw))
        .addScaledVector(r, projection * sin(yaw))
        .addScaledVector(c.U, v);
    }
    this.apply(field, cockpit ? 0.028 : 0.079, (cockpit ? 0.016 : 0.007) * load * motion + stagger * 0.89);
  }
  drive(c, mode, time, dt, { reduced = false, back = false, look = 0 } = {}) {
    const seat = back ? 'back' : mode;
    this.spring(c, seat, time, dt, reduced);
    const target = back ? 0 : clamp(look, -1, 1);
    if (reduced && Math.abs(target - this.look) > 0.4) this.stage.film.cut = true;
    this.look = this.springs.glance.update(target, 27.1, this.dt, this.cut || reduced);
    if (seat === 'driver' || seat === 'hood' || seat === 'bumper') this.inside(c, seat, time);
    else this.follow(c, seat === 'low', back, time);
    this.shot.cockpit = seat === 'driver';
    this.shot.forwardMount = seat === 'hood' || seat === 'bumper';
    this.shot.focus = 0;
    return this.shot;
  }
}
