import { Race } from './core/race.mjs';
import { rehearse } from './practice.mjs';
import { Tape } from './core/tape.mjs';
import { Rewind, RUN_UP } from './core/rewind.mjs';
import { Recorder } from './core/telemetry.mjs';
import { Driver, BrakeCoach } from './core/input.mjs';
import { Line, pace } from './core/line.mjs';
import { RATE } from './core/step.mjs';
import { clamp } from './core/math.mjs';
import { Poses } from './view/pose.mjs';

// The browser, a replay and the screen recorder use the same simulation
// and pose sampling. Only a live session can write the recording.
export class Session {
  constructor(road, options = {}) {
    const { mode, level, seed, steering = 'sport', aids = {}, braking = false } = options;
    this.road = road;
    this.options = options;
    // A visitor's lap card sets the car as well as the weather. Older
    // Formula 77 inputs keep the chassis and steering they were driven on.
    const matching = mode === 'trial' || mode === 'nine' ? options.target?.tape?.options : null;
    const gp = matching?.gp ?? options.gp;
    this.race = new Race(road, {
      mode,
      gp,
      items: options.items,
      level,
      seed,
      aids,
      wet: options.wet,
      lesson: options.lesson,
    });
    if (mode === 'trial' && options.target?.tape && !!options.target.tape.options.wet !== this.race.wet)
      throw Error('Choose a ghost on the same surface');
    this.practice = this.race.leg ? rehearse(this.race, options.target) : null;
    this.tape = new Tape(this.race);
    this.log = new Recorder(this.race);
    this.driver = new Driver();
    this.coach = new BrakeCoach(
      pace(new Line(road, 0.73), {
        gp: this.race.gp,
        grip: 0.71,
        braking: 0.66,
        power: 0.66,
        water: this.race.sweep.water,
      }),
    );
    this.braking = braking;
    this.usedCoach = braking;
    this.steering = steering;
    this.poses = new Poses(road, this.race.players.length);
    this.target = mode === 'trial' ? options.target : this.practice;
    this.targetEntry = this.practice ? 2 : this.target ? options.rival : null;
    this.replay = false;
    this.rewinds = 0;
    this.runUp = null;
    this.history = new Rewind();
    this.rejoined = -Infinity;
    this.stepHooks = [];
    this.resetHooks = [];
    this.cut = true;
    this.display = 0;
    this.change = 0;
  }
  moved() {
    const r = this.race;
    if (this.change !== r.redirect) {
      this.discontinuity();
      this.change = r.redirect;
    }
    for (const fn of this.stepHooks) fn(r);
  }
  discontinuity() {
    this.cut = true;
    this.poses.valid = false;
    for (const fn of this.resetHooks) fn(this.race);
  }
  get window() {
    return this.history.bounds(this);
  }
  get remaining() {
    return this.runUp ? RUN_UP - this.runUp.next : 0;
  }
  rejoin(index) {
    this.runUp = this.history.begin(this, index);
    this.rewinds++;
    this.change = this.race.redirect;
    this.display = this.race.ticks;
    this.rejoined = -Infinity;
    this.discontinuity();
  }
  tick(raw) {
    const r = this.race;
    this.history.before(this);
    if (this.runUp) {
      const lead = this.runUp,
        step = lead.commands[lead.next++];
      // A movie has no saved keyboard/stick filter. Let a new driver
      // position the controls during the countdown while recorded rack
      // and pedals alone drive the physical car up to the handover.
      if (this.moment && this.rewinds === 1) this.driver.sample(r.player, raw, this.steering);
      this.poses.save(r);
      Object.assign(r.player.aids, step.aids);
      this.tape.advance(r, step.cmd, step.reset);
      this.log.tick(r);
      if (lead.next === RUN_UP) {
        Object.assign(r.player.aids, lead.chosen);
        this.rejoined = r.ticks;
        this.runUp = null;
      }
      this.moved();
      return;
    }
    const reset = !!raw.reset && r.live && !r.recovering;
    if (reset) this.driver.clear();
    const cmd = this.driver.sample(r.player, raw, this.steering);
    if (this.braking && r.live) {
      this.coach.assist(r.player, cmd);
      this.usedCoach = true;
    }
    this.poses.save(r);
    this.tape.advance(r, this.practice ? this.practice.control(cmd) : cmd, reset);
    this.log.tick(r);
    this.moved();
  }
  sample(alpha = 1) {
    this.display = this.race.ticks - (this.poses.valid ? 1 - alpha : 0);
    return this.poses.sample(this.race, alpha);
  }
  get seconds() {
    return this.display / RATE;
  }
  get ghost() {
    return this.target?.at(Math.round(this.display));
  }
}

export class Replay extends Session {
  constructor(source) {
    // Reuse the challenge, not its state. One playhead seeks its fixed
    // time independently of the archived race.
    super(source.road, source.options);
    this.log = source.log;
    this.tape = source.tape;
    this.head = this.tape.player();
    this.race = this.head.race;
    this.replay = true;
    this.index = this.tape.first;
    this.poses.valid = false;
    this.onAdvance = (race, at) => {
      if (at === this.to - 1) this.poses.save(race);
      this.moved();
    };
  }
  get elapsed() {
    return (this.index - this.tape.first) / RATE;
  }
  get duration() {
    return this.tape.duration;
  }
  tick() {
    this.seek(this.index + 1);
  }
  seek(index, preview = false) {
    const at = clamp(Math.round(index), this.tape.first, this.tape.count);
    const difference = at - this.index;
    // While the scrubber is held, rebuild a short trail. Once released,
    // restore the entire spray, exhaust and acoustic history at that tick.
    const rebuild = this.preview && !preview;
    this.preview = preview;
    if (!difference && !rebuild) return;
    this.to = at;
    if (rebuild || difference < 0 || difference > RATE * 0.25) {
      this.head.seek(Math.max(this.tape.first, at - Math.round(RATE * (preview ? 0.1 : 2.75))));
      this.discontinuity();
    }
    if (at === this.head.at + 1) this.poses.save(this.race);
    this.head.seek(at, this.onAdvance);
    this.index = at;
  }
}
