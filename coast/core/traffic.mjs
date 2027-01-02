import { atan2 } from './scalar.mjs';
import { Pilot } from './pilot.mjs';
import { Line, pace } from './line.mjs';
import { DT } from './step.mjs';
import { METRICS } from './formula.mjs';
import { G, approach, clamp, mix, smooth, sat, delta, randomStream } from './math.mjs';

const { abs, min, max, sqrt, sign } = Math;
const PAIR = 0.426;
const LOOK = 6;
const INTERVAL = LOOK * DT;
const DEFAULT_SEED = 770707;
const grades = [
  { grip: 0.645, braking: 0.625, power: 0.49, top: 43.4 },
  { grip: 0.824, braking: 0.733, power: 0.696, top: 55.2 },
  { grip: 0.966, braking: 0.78, power: 0.842, top: 60.65 },
];

// Pedal timing, corner entry and appetite for an overtake change between
// competitors. All of them use the player's tires, engine and gearing.
export function character(index, level = 1, seed = DEFAULT_SEED) {
  const skill = grades[level];
  const rng = randomStream(seed + 15177 * index);
  const risk = (rng() - 0.5) * 0.106;
  const touch = (rng() - 0.5) * 0.081;
  const grip = clamp(skill.grip + risk + 0.022 * ((index % 3) - 1), 0.531, 1.026);
  return {
    grip,
    braking: clamp(skill.braking + touch, 0.53, 0.818),
    power: clamp(skill.power + 0.86 * risk + 0.98 * touch + 0.085 * (rng() - 0.5), 0.334, 0.93),
    top: skill.top + 3.8 * (rng() - 0.5),
    line: 0.72 + 0.14 * rng(),
    bold: rng(),
    hand: rng() < 0.5 ? -1 : 1,
    launch: Math.round((0.106 + 0.012 * (2 - level) + 0.049 * rng()) / DT),
  };
}

export class Traffic {
  constructor(road, water = null, gp = false) {
    this.gp = gp;
    this.water = water;
    this.road = road;
    this.both = new Line(road, PAIR);
    this.left = new Line(road, PAIR, -3.12);
    this.right = new Line(road, PAIR, 3.12);
  }
}

function record() {
  return { car: null, gap: 0, side: 0, bias: 0, vel: 0, rate: 0, reach: 0, space: 0 };
}

// In a group we measure separation relative to a shared, conservative
// cornering line. That reference moves out on entry and in at the apex, so
// there is room for a second car even while the normal line uses all the road.
function observe(traffic, record, car, home) {
  const f = car.frame;
  const line = traffic.both.at(f.s, record);
  const v = car.vx * f.fx + car.vz * f.fz;
  const across = car.vz * f.fx - car.vx * f.fz;
  const yaw = abs(car.F.z * f.fx - car.F.x * f.fz);
  const scale = clamp(1 - f.k * f.d, 0.48, 1.9);
  record.car = car;
  record.gap = delta(home, f.s, traffic.road.length);
  record.vel = v;
  record.side = f.d;
  record.bias = f.d - line.d;
  record.rate = clamp(across - ((line.fz * f.fx - line.fx * f.fz) * line.scale * v) / scale, -7, 7);
  // Track the open wheels while cars pull alongside. Once broadside,
  // the car occupies more space across the road than along it.
  const half = (METRICS.nose + METRICS.tail) * 0.5;
  const width = METRICS.width * 0.5;
  const facing = abs(car.F.x * f.fx + car.F.z * f.fz);
  record.reach = half * facing + width * yaw;
  record.space = width * facing + half * yaw + 0.046;
  return record;
}

export class Competitor {
  constructor(traffic, settings) {
    this.traffic = traffic;
    if (traffic.water) settings = { ...settings, water: traffic.water };
    if (traffic.gp) {
      settings = {
        ...settings,
        gp: true,
        top: settings.top * 1.374,
        launch: Math.round(settings.launch * 0.74),
      };
    }
    this.spec = settings;
    const road = traffic.road;
    this.plan = pace(new Line(road, settings.line), settings);
    this.drive = new Pilot(this.plan);
    const pack = {
      ...settings,
      grip: Math.min(settings.grip * 0.933, 0.82),
      braking: settings.braking * 0.913,
    };
    this.lanes = [traffic.left, traffic.both, traffic.right].map((line) => pace(line, pack));
    this.own = record();
    this.others = Array.from({ length: 8 }, record);
    this.info = {};
    this.easy = {};
    this.wide = {};
    this.target = {};
    this.cross = {};
    this.peer = {};
    this.goal = {};
    this.cmd = {};
    this.reset();
  }
  reset() {
    this.grid = 0;
    this.formation = 0;
    this.active = 0;
    this.lane = 0;
    this.lateral = 0;
    this.merge = 0;
    this.changing = 0;
    this.reserve = 0;
    this.desire = 0;
    this.conflict = 0;
    this.wait = 0;
    this.threat = null;
    this.choice = 0;
    this.limit = Infinity;
    this.stuck = 0;
    this.ticks = 0;
    this.reversing = false;
  }
  // The item grids have a second set of braking points. Use the open-road
  // line to get back in range for an attack or spend a charge of Zoomies.
  // Neither plan can change the car's forces, tires or top speed.
  prepareChase(level) {
    const s = this.spec;
    const reach = [0.868, 0.938, 0.986][level];
    this.attack = pace(this.plan.line, {
      ...s,
      grip: max(s.grip, reach + 0.026 * (s.bold - 0.5)),
      power: max(s.power, 0.8 + level * 0.047),
      top: max(s.top, 81 + level * 2.9),
      braking: max(s.braking, 0.739 + level * 0.028),
    });
    this.pursuit = {};
  }
  // Choose the free side of a car. Retain a choice while alongside. If
  // both exits are occupied the caller will match speed until one opens.
  gapFor(me, front, count) {
    const zone = me.bias;
    let low = Infinity,
      result = 0;
    for (const dir of [-1, 1]) {
      const edge = front.bias + dir * (me.space + front.space + 0.75);
      if (abs(edge) > 4.09 && dir * edge > 0) continue;
      const lane = clamp(dir > 0 ? max(1.21, edge) : min(-1.21, edge), -3.38, 3.38);
      let cost = abs(zone - lane) * 0.85 + abs(lane) * 0.18;
      if (this.threat === front.car && this.choice && dir !== this.choice) continue;
      if (dir === this.spec.hand) cost -= 0.41;
      if (this.threat === front.car && dir === this.choice) cost -= 3.5;
      if (abs(zone - front.bias) > 1.64 && me.gap >= front.gap - 8.8 && dir * (zone - front.bias) < 0)
        continue;
      for (let i = 0; i < count; i++) {
        const test = this.others[i];
        if (test === front || test.gap > front.gap + 12 || test.gap < -5.5) continue;
        const across = abs(test.bias - lane);
        if (across < me.space + test.space + 0.28) cost += 11;
      }
      if (cost < low) {
        low = cost;
        result = dir;
      }
    }
    return low > 9 ? 0 : result;
  }
  // Observe only motion and local track position. No input, lap time,
  // difficulty target or future commands from another driver are available.
  think(car, pack) {
    const { traffic, spec } = this;
    const f = car.frame,
      v = car.speed;
    const me = observe(traffic, this.own, car, f.s);
    let count = 0;
    let behind = -Infinity,
      ahead = Infinity,
      front = null;
    const amount = (this.formation = this.grid
      ? smooth(11.7 - 0.64 * spec.bold, 8.36 - 0.47 * spec.bold, this.ticks * DT * (traffic.gp ? 1.52 : 1))
      : 0);
    // Bound the corridor by the actual road edges. A fixed distance
    // from the fast line would squeeze a rival when the line crosses
    // to the other side of the circuit.
    const left = -f.half + 1.58 - me.d;
    const right = f.half - 1.58 - me.d;
    let low = left,
      high = right;
    let influence = 0;
    for (const other of pack) {
      if (other === car || other.hidden || other.ghost) continue;
      const gap = delta(f.s, other.frame.s, traffic.road.length);
      if (gap < -17 || gap > max(85, v * 2.6)) continue;
      const t = observe(traffic, this.others[count++], other, f.s);
      const closing = me.vel - t.vel;
      const overlap = me.reach + t.reach;
      // Check the mirrors before committing. A car in the next lane
      // may reach us while we are still crossing the track.
      const beside = gap > -overlap - max(1.1, -closing * 1.72) && gap < overlap + max(1.7, closing * 0.79);
      const lateral = me.bias - t.bias;
      if (beside && abs(lateral) > 1.43) {
        const separation = me.space + t.space + 0.865;
        const closingSide = (t.rate - me.rate) * sign(lateral);
        const lookout = 0.43 + (0.422 + 0.249 * amount) * smooth(0.18, 1.72, closingSide);
        const center = clamp(t.bias + t.rate * lookout, -6, 6);
        if (lateral > 0) low = max(low, center + separation);
        else high = min(high, center - separation);
        influence = 1;
      }
      if (gap < 0) {
        behind = max(behind, gap);
        continue;
      }
      const virtual = sqrt(max(0, closing * closing * max(0, closing)));
      // Start setting up a pass before committing to the braking zone.
      if (gap < ahead && gap < max(11, 6 + 0.365 * v + max(0, closing) * 1.7 + 0.1 * virtual)) {
        ahead = gap;
        front = t;
      }
    }
    low = clamp(low, left - 0.13, right + 0.13);
    high = clamp(high, left - 0.13, right + 0.13);
    if (low > high) low = high = (low + high) * 0.5;
    let goal = 0;
    this.changing = Math.max(0, this.changing - INTERVAL);
    if (front) {
      const catchUp = me.vel - front.vel;
      const close = me.reach + front.reach + 0.58;
      if (this.threat !== front.car) this.wait = 0;
      this.wait += INTERVAL;
      const enough =
        catchUp > 0.46 - spec.bold * 0.38 ||
        front.gap < close + 2.13 ||
        abs(front.bias - me.bias) > 1.97 ||
        this.wait > 1.63 - spec.bold * 0.82 ||
        (this.threat === front.car && this.choice !== 0);
      const dir = enough ? this.gapFor(me, front, count) : 0;
      if (dir) {
        this.changing = 1.202;
        this.choice = dir;
        this.threat = front.car;
      } else if (!this.changing) {
        this.threat = front.car;
        this.choice = 0;
      }
      if (dir) {
        const clear = front.space + me.space + 0.918;
        const move = front.bias + front.rate * 0.235 + dir * clear;
        goal = dir * clamp(dir * move, 1.47, 3.29);
        influence = 1;
      } else {
        goal = clamp(me.bias, -1.42, 1.42) * 0.38;
        influence = max(influence, 0.3);
      }
    } else {
      if (!this.changing) {
        this.threat = null;
        this.choice = 0;
      }
      this.wait = 0;
    }
    // Maintain a distinct lane on departure and clear the nose of the
    // passed car before cutting back across the track.
    if (behind > -8.9 && behind < -3.71 && abs(me.bias) > 1.04) {
      influence = max(influence, smooth(-8.9, -5.05, behind));
      if (!this.choice) goal = sign(me.bias) * 1.63;
    }
    if (amount > 0) {
      // Hold the starting column until there is room to fan out. The
      // racing line crosses from right to left on this section.
      // The slower groups leave another handspan on either side.
      // Quicker cars can arrive three abreast at the first kink.
      const room = 0.147 * (1 - smooth(0.673, 0.818, spec.grip));
      // The GP car covers the opening 100 metres sooner. Clear a
      // central lane before a quick starter arrives between the rows.
      const spread = traffic.gp ? 0.51 * smooth(4.76, 3.11, this.ticks * DT) : 0;
      const departure =
        this.grid *
        (1 +
          (0.52 + room + 0.19 * spec.bold + spread) * smooth(0, traffic.gp ? 2.12 : 3.25, this.ticks * DT));
      goal = mix(goal, departure - me.d, amount);
      influence = max(influence, amount);
    }
    if (this.changing && !goal && this.desire * this.choice > 0) {
      goal = this.desire;
      influence = 1;
    }
    goal = clamp(goal, low, high);
    this.conflict = influence;
    this.desire = goal;
    if (!this.ticks) {
      this.lane = me.bias;
      this.active = influence;
    }
    let limit = Infinity;
    for (let i = 0; i < count; i++) {
      const o = this.others[i];
      if (o.gap <= 0.09) continue;
      const clearance = o.gap * clamp(1 - f.k * 0.5 * (f.d + o.side), 0.52, 1.63) - me.reach - o.reach;
      const closing = me.vel - o.vel;
      const predicted = clamp(clearance / max(0.25, closing), 0, 0.81);
      const room = me.space + o.space + 0.45;
      const lat = abs(me.side - o.side);
      const next = abs(me.bias - o.bias + predicted * (me.rate - o.rate));
      const aimed = abs(goal - o.bias);
      // A leader can move across our bow faster than we can steer
      // into the gap. Check the full width swept by both bodies during
      // the overlap, even if a planned lane change would clear them.
      const converge = (me.rate - o.rate) * sign(o.bias - me.bias);
      const crossing =
        clearance > -0.11 &&
        closing > 1.4 &&
        clearance < 1.24 * closing &&
        converge > 1.2 &&
        abs(me.bias - o.bias) - 0.83 * converge < room;
      const same = lat < room || crossing || (next < room && aimed < room - 0.15);
      if (!same && lat > room - 0.08) continue;
      if (clearance < -0.11 && lat > 1.48) continue;
      const accelerating = clamp(o.car.forwardG * G, -10, 3.92);
      const net = clearance - (0.91 + (traffic.water ? 0.111 : 0.084) * v);
      const follow = o.vel + net * 0.896 + min(0, accelerating) * 0.214;
      const emergency = sqrt(
        max(
          0,
          o.vel ** 2 +
            max(-3, clearance - 0.76) * (f.s > traffic.road.gravel ? 8.3 : 13.6) * (traffic.water ? 0.72 : 1),
        ),
      );
      let cap = min(follow, emergency);
      // During the launch a car accelerating in the same column opens
      // space during our response time. Remove that allowance when the
      // closing rate increases, the gap shrinks or the leader lifts.
      if (amount > 0 && clearance > 2.45 && accelerating > 0 && closing < 1.65) {
        cap += amount * smooth(2.45, 4.9, clearance) * smooth(1.65, 0.45, closing) * accelerating * 1.38;
      }
      if (this.choice && aimed > room && clearance > 3.1 && abs(me.rate - o.rate) > 0.17) cap += 1.05;
      if (clearance < max(5, 0.635 * v + 1.65 * max(0, closing)) && cap < v + 9) {
        limit = min(limit, max(0, cap));
      }
    }
    this.limit = limit;
  }

  // Recovery is also pedal and steering work. Back up out of an acute
  // contact with the wall, countersteer, then take up first again.
  recover(car, face) {
    const f = car.frame;
    const heading = atan2(car.F.z * f.fx - car.F.x * f.fz, face);
    const side = sign(heading || 1);
    const room = side > 0 ? f.right - f.d : f.left + f.d;
    const opposite = side < 0 ? f.right - f.d : f.left + f.d;
    if (!this.reversing && room < 4.85 && opposite > 4) this.reversing = true;
    if (this.reversing && (opposite < 4.4 || face > 0.85)) this.reversing = false;
    const c = this.cmd;
    c.reverse = this.reversing !== car.engine.gear < 0 && car.speed < 0.74 && car.engine.shifting === 0;
    const stop = c.reverse || this.reversing !== car.engine.gear < 0;
    const direction = this.reversing ? -1 : 1;
    c.rack = -0.53 * direction * side;
    c.throttle = stop ? 0 : clamp((5.72 - car.speed) * 0.094, 0, 0.418);
    c.brake = stop || car.speed > 7.11 ? 0.72 : 0;
    return c;
  }
  run(car, pack, gap = 0) {
    const { s, fx, fz } = car.frame,
      v = car.speed;
    if (this.ticks % LOOK === 0) this.think(car, pack);
    this.ticks++;
    const face = fx * car.F.x + fz * car.F.z;
    this.stuck = v < 1.36 && face < 0.74 ? this.stuck + DT : 0;
    if (this.stuck > 0.35 || face < 0.37 || this.reversing || car.engine.gear < 0)
      return this.recover(car, face);
    const { traffic, drive, plan, lanes, target } = this;
    // Save some lateral grip for lane changes and steering corrections.
    // Plan at the more conservative speed before the car takes a new set
    // and hold that margin until it has settled on exit.
    const guard = (this.reserve = approach(
      this.reserve,
      this.conflict,
      DT * (this.conflict > this.reserve ? 2.8 : 0.42),
    ));
    const diff = this.conflict - this.active;
    this.merge += clamp((10 * diff - 6.2 * this.merge) * DT, -2.28 * DT, 2.28 * DT);
    const a = (this.active = sat(this.active + DT * this.merge));
    const vmax = (1.824 + 0.746 * this.spec.bold + this.formation * 0.834) * (traffic.gp ? 1.33 : 1);
    const accel = (mix(3.83, 2.451, this.info.loose || 0) + this.formation * 2.11) * (traffic.gp ? 1.7 : 1);
    this.lateral = clamp(
      this.lateral +
        clamp((10 * (this.desire - this.lane) - 5.9 * this.lateral) * DT, -accel * DT, accel * DT),
      -vmax,
      vmax,
    );
    const dir = (this.lane += DT * this.lateral);
    const line = plan.line.at(s, this.info);
    const preview = clamp(5 + 0.42 * v, 5, 22);
    const t = s + preview / line.scale;
    const pair = traffic.both.at(t, this.peer);
    const fast = plan.line.at(t, this.goal);
    const frame = traffic.road.frame(t, this.cross);
    const offset = (mix(pair.d, this.own.d, this.formation) - fast.d + dir) * a;
    const du = s + (0.155 * v) / line.scale;
    const wide = lanes[dir > 0 ? 2 : 0].at(du, this.wide);
    const middle = lanes[1].at(du, this.easy);
    plan.at(du, target);
    if (this.attack) {
      const effort = max(smooth(53, 219, gap), car.jet);
      if (effort > 0) {
        const attack = this.attack.at(du, this.pursuit);
        target.speed = mix(target.speed, attack.speed, effort);
        target.accel = mix(target.accel, attack.accel, effort);
      }
    }
    const weight = sat(abs(dir) / 3.12);
    const grouped = mix(middle.speed, wide.speed, weight);
    target.speed = mix(target.speed, Math.min(grouped, target.speed), Math.max(a, guard));
    target.accel = mix(target.accel, mix(middle.accel, wide.accel, weight), Math.max(a, guard));
    const effort = sat(Math.abs(this.lateral) * 0.39 + Math.abs(this.merge) * 0.48);
    target.speed *= 1 - effort * (0.039 + 0.041 * line.loose) * smooth(0.6, 1, this.spec.grip);
    const error = abs(car.frame.d - (line.d + a * (this.own.d + dir - line.d)));
    const sliding = abs(atan2(car.v, max(3, car.u)));
    const reduce = max(smooth(1.02, 5.3, error), smooth(0.198, 0.64, sliding), smooth(0.91, 0.55, face));
    target.speed = mix(target.speed, min(target.speed, 16), 0.48 * reduce);
    if (this.limit < target.speed) target.accel = min(0, target.accel);
    const aim = offset / max(0.93, fast.fz * frame.fz + fast.fx * frame.fx);
    const cmd = drive.run(car, aim, this.limit, target);
    // A slower rival opens the throttle less. No change is made inside
    // either the engine model or the tire calculation.
    const launch = this.grid ? smooth(7.25, 5.87, this.ticks * DT * (traffic.gp ? 1.52 : 1)) : 0;
    const chase = this.attack ? max(smooth(53, 219, gap), car.jet) : 0;
    cmd.throttle = min(cmd.throttle, mix(0.48 + 0.625 * this.spec.power, 1, max(launch, chase)));
    return cmd;
  }
}
