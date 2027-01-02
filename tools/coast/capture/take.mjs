// Browser-side camera negative. The only mocked device is the standard
// gamepad. Timing is 2 ordinary control ticks per captured 60 Hz picture.
import { Recorder, fps } from './recorder.mjs';
import { Wheel, TestPad } from './tester.mjs';
import { Broadcast, onCar } from '../../../coast/view/broadcast.mjs';
import { vantage } from '../../../coast/view/bluff.mjs';
import { RATE } from '../../../coast/core/step.mjs';
export class Take {
  constructor(g, config) {
    this.g = g;
    this.config = config;
    this.pad = new TestPad();
    this.rec = new Recorder(g, config.width, config.height);
    this.actions = new Map(config.cuts?.map(([time, seat]) => [Math.round(time * fps), seat]));
    this.log = [];
  }
  async load() {
    const { g, config: c, rec, pad } = this;
    const {
      mode = 'sprint',
      seed = 77,
      seat = 'chase',
      quality = 'ultra',
      sky = 'sunrise',
      wet = false,
      level = 0,
      hud = 'full',
      steering = 'wheel',
      scheme = 0,
      rival = 1,
      guide = true,
      metric = false,
      items = true,
      lesson = 0,
    } = c;
    if (c.flyby != null && !(Number.isFinite(c.flyby) && c.flyby > 0)) throw Error('Invalid flyby duration');
    this.select(seat);
    Object.assign(g.p, {
      quality,
      sky,
      wet,
      level,
      hud,
      rival,
      lesson,
      steering,
      guide,
      items,
      imperial: !metric,
    });
    pad.connect();
    g.journal.data.scheme = scheme;
    g.drive.apply();
    // Only the grid seed is fixed. All variation within that race is
    // the game’s normal driver and traffic model.
    await g.launch(mode, seed);
    cancelAnimationFrame(g.frame);
    if (g.scene !== 'race') throw Error('Unable to start a live event');
    if (g.session.race.wet !== wet) throw Error('This event does not support the requested road surface');
    g.dom.change.hidden = true;
    g.hud.idle = 15;
    const r = g.session.race;
    this.director = new Broadcast(r);
    this.shots = [];
    if (!c.raw) this.pilot = new Wheel(r, c.pilot);
    this.start = -r.time;
    this.cue = 0;
    this.done = false;
    // Fast-forward only the simulation. Every earlier pad sample still
    // goes through the same car, rivals, timing loops and input tape.
    if (c.offset != null) {
      if (!Number.isFinite(c.offset) || c.offset < 0 || c.offset > 900) throw Error('Invalid capture offset');
      const first = (Math.round(c.offset * fps) * RATE) / fps;
      while (this.cue < first) {
        if (r.finished) throw Error('The requested cut starts past the flag');
        this.tick();
      }
    }
    rec.listen(g.session);
    for (let i = 0; i < 11; i++) g.drive.venue.render(1 / fps, 1, g.drive.drivingView());
    const codec = await rec.open(c.bitrate);
    return { mode, wet: r.wet, seed: r.seed, lights: this.start, codec };
  }
  select(seat) {
    this.cutFrame = this.rec.count;
    this.rig = seat === 'kite' || seat === 'cinema' || onCar[seat] ? seat : null;
    this.g.p.seat = this.rig ? 'chase' : seat;
  }
  frame(lens, pack, time, dt, options) {
    if (this.rig === 'kite') {
      lens.start('kite', dt, time);
      const elapsed = (this.rec.count - this.cutFrame) / fps;
      const x = Math.min(1, elapsed / (this.config.flyby ?? 6));
      const s = x * x * (3 - 2 * x) * 0.71 + 0.29 * x;
      const camera = { bearing: 42 - 52 * s, climb: 3 - 13 * s, boom: 42 - 3 * s };
      const mat = vantage(lens, this.g.drive.venue.fetch.post, time, camera);
      lens.aim.set(10.5 - 11.6 * s, -3.077 - 0.888 * s, -0.62).applyMatrix4(mat);
      lens.apply(50.48 - 0.937 * s);
      return {
        external: true,
        scenery: lens.aim,
        cameraKey: 'kite',
        plane: lens.pos.distanceTo(lens.aim) - 5,
        stop: 5.6,
      };
    }
    return this.director.frame(lens, pack, time, dt, options, 0, this.rig);
  }
  tick() {
    const { g, config: c } = this;
    const next = c.raw ? c.raw[this.cue] : this.pilot.read();
    if (!next && !g.session.race.finished) throw Error('Ran out of input samples before finish');
    if (g.scene !== 'race') throw Error('Event interrupted');
    this.pad.move(next ?? {});
    g.controls.poll();
    g.drive.liveStep();
    this.cue++;
  }
  async pull(n) {
    const { g, config: c, rec } = this;
    const r = g.session.race;
    for (let i = 0; i < n && !this.done; i++) {
      const cut = this.actions.get(rec.count);
      if (cut) this.select(cut);
      for (let k = 0; k < RATE / fps; k++) this.tick();
      const { venue } = g.drive;
      if (this.rig) venue.render(1 / fps, 1, { director: this, imperial: g.p.imperial, blur: g.p.blur });
      else g.drive.draw(1 / fps, 1);
      const lens = venue.shot.cameraKey ?? venue.lens.last;
      const change = lens !== this.last;
      if (change) {
        this.last = lens;
        this.shots.push([rec.count, lens]);
      }
      if (!(rec.count % 6)) {
        const p = r.player;
        this.log.push([
          rec.count,
          r.time,
          p.frame.s,
          p.speed,
          p.steer,
          p.brake,
          p.throttle,
          p.engine.gear,
          p.engine.rpm,
          r.you.rank,
          r.you.toNext,
          r.you.toPrev,
        ]);
      }
      await rec.capture({
        key: change,
        hud: !this.rig && g.p.hud !== 'off',
        sound: {
          cut: lens,
          cameraVelocity: venue.shot.cameraVelocity,
        },
      });
      if (r.cooldown >= 1.8 || rec.count >= Math.round(c.duration * fps)) this.done = true;
    }
    const data = await rec.pull(this.done);
    return {
      ...data,
      done: this.done,
      log: this.done ? this.log : null,
      shots: this.done ? this.shots : undefined,
      at: r.time,
      speed: r.player.speed,
      finish: r.you.finish,
      issue: g.session.log.now.issue,
      top: r.you.peak,
      splits: r.you.splits,
      impacts: r.you.impacts,
      wall: r.you.wall,
      rank: r.you.rank,
      items: r.items?.pockets[0],
      err: g.drive.venue.stage.renderer.getContext().getError(),
    };
  }
}
