import { RacetrackEffects } from './ordnance.mjs';
import { CARS } from '../core/field.mjs';
import { Downpour } from './shower.mjs';
import { Fragments } from './fragments.mjs';
import { Clouds, loadClouds } from './cloud.mjs';
import { staticGeometry } from './residency.mjs';
import { Stage } from './stage.mjs';
import { pave, layRoad } from './asphalt.mjs';
import { assemble } from './build.mjs';
import { garage } from './paint.mjs';
import { Fleet } from './vehicle.mjs';
import { Lens } from './camera.mjs';
import { drivingGuide, Line } from '../core/line.mjs';
import { readTerrain } from '../world/height.mjs';
import { hills, groundTextures } from '../world/hills.mjs';
import { pacific } from '../world/ocean.mjs';
import { WesternGulls } from '../world/gulls.mjs';
import { Crowd } from '../world/crowd.mjs';
import { districtLoader } from '../world/parcels.mjs';
import { City, substrates } from '../world/city.mjs';
import { suspensions } from '../world/span.mjs';
import { marin } from '../world/marin.mjs';
import { westCables } from '../world/western.mjs';
import { loadCloth, kite } from '../world/fetch.mjs';
import { Forest, nursery } from '../world/forest.mjs';
import { quarry, Outcrops } from '../world/outcrops.mjs';
import { coastline, tideline } from '../world/shore.mjs';
import { plant } from '../world/meadow.mjs';
import { tunnel } from '../world/lining.mjs';
import { rails } from '../world/rails.mjs';

export class Venue {
  constructor(canvas, road, quality = 'sport', compact = quality === 'lite') {
    this.road = road;
    this.stage = new Stage(canvas, quality, compact);
    this.lens = new Lens(this.stage, road);
    this.classic = drivingGuide(new Line(road));
    this.grandPrix = drivingGuide(this.classic.line, null, true);
    this.profile = this.classic;
    this.hooked = new WeakSet();
    this.sun = [-0.553, 0.198];
  }
  async load(progress = () => {}, breathe = null) {
    const { road, stage } = this;
    const district = districtLoader();
    progress(0.08);
    // Observe rejections as soon as a transfer starts. A texture failure
    // must reach the retry screen even while another file is pending.
    const [data, terrain, maps, trees, seams, fans, clouds, cloth, textures] = await Promise.all([
      garage(stage.compact),
      readTerrain(),
      substrates(stage.compact),
      nursery(district, stage.compact),
      quarry(district, stage.compact),
      district('fans'),
      loadClouds(stage.compact),
      loadCloth(stage.compact),
      stage.load().then(() => {
        progress(0.27);
        return groundTextures(stage);
      }),
    ]);
    this.textures = textures;
    this.terrain = terrain;
    progress(0.46);
    const city = (this.city = new City(stage, maps, data.sheet));
    const districts = Promise.all(
      [
        'gate',
        'portal',
        'bay',
        'ferry',
        'midway',
        'promenade',
        'pier',
        'market',
        'steiner',
        'california',
        'uptown',
        'square',
        'grid',
        'paddock',
        'scoring',
        'stands',
        'transport',
        'presidio',
        'lantern',
        'signals',
        'stages',
        'posts',
        'shipping',
      ].map(async (name) => city.add(await district(name))),
    );
    const surface = async () => {
      const parts = await assemble(layRoad(road, this.profile, stage.compact), breathe);
      this.floor = pave(stage, road, this.profile, parts);
      await breathe?.();
      hills(stage, road, terrain, textures);
      progress(0.62);
      await breathe?.();
      const rocks = coastline(road, terrain);
      this.outcrops = new Outcrops(stage, terrain, textures, seams, rocks);
      pacific(stage, tideline(terrain, rocks));
      await breathe?.();
      suspensions(stage, road);
      westCables(stage);
      marin(stage, road, textures);
      await breathe?.();
      rails(stage, road);
      tunnel(stage, road, maps);
      this.forest = new Forest(stage, trees);
      progress(0.71);
      this.meadow = await assemble(plant(stage, road, terrain, trees, this.floor.ruts), breathe);
      if (stage.compact) stage.groundPrint.compact();
      this.crowd = new Crowd(stage, fans, maps.paper);
      this.fetch = kite(stage, terrain, cloth);
      this.gulls = new WesternGulls(stage, road);
      this.clouds = new Clouds(stage, clouds);
      this.fragments = new Fragments(stage, road);
      this.effects = new RacetrackEffects(stage, road);
      this.rain = new Downpour(stage, road, this.clouds.eddies);
    };
    await Promise.all([districts, surface()]);
    this.forest.parks(city.parks);
    city.parks.length = 0;
    progress(0.86);
    stage.sun(...this.sun);
    this.fleet = new Fleet(stage, this.floor, data, CARS);
    staticGeometry(stage.volumes.fixed);
    staticGeometry([this.fetch, this.fetch.fair]);
    progress(0.96);
    return this;
  }
  attach(session) {
    this.session = session;
    this.profile = session.race.gp ? this.grandPrix : this.classic;
    const { eddies } = this.clouds;
    const { spray } = this.fragments;
    const reset = () => {
      eddies.reset();
      spray.reset();
    };
    reset();
    this.lens.reset();
    this.fleet.refinish(session.options.scheme);
    this.fleet.setGhost(session.targetEntry);
    this.fleet.ghost(null);
    if (!this.hooked.has(session)) {
      session.stepHooks.push((race) => {
        if (this.session !== session) return;
        this.lens.contact(race.player);
        eddies.step(race);
        spray.step(race);
      });
      session.resetHooks.push(() => {
        if (this.session === session) reset();
      });
      this.hooked.add(session);
    }
    session.cut = true;
  }
  render(dt, alpha, options = {}) {
    const { lens, floor, stage, fleet, session } = this;
    const {
      seat = 'chase',
      back = false,
      look = 0,
      guide = false,
      reduced = false,
      imperial = false,
      blur = 0.76,
    } = options;
    const pack = options.pose ?? session.sample(alpha);
    const c = pack[0];
    const time = options.instant ?? session.seconds;
    if (session.cut) {
      lens.reset();
      session.cut = false;
    }
    const shot =
      options.director?.frame(lens, pack, time, dt, options) ??
      lens.drive(c, seat, time, dt, { reduced, back, look });
    this.shot = shot;
    // A 300 mm trackside lens can be far beyond the driver's local
    // shadow map. Put its finest cascade on the subject for those shots.
    stage.near.anchor = shot.track ? pack[shot.focus ?? 0] : (shot.scenery ?? null);
    shot.imperial = imperial;
    shot.reduced = reduced;
    stage.fx.blur = reduced ? 0 : (shot.shutter ?? blur);
    stage.fx.flare = reduced ? 0 : shot.cockpit ? 0.72 : 1;
    stage.fx.focus = shot.plane || 0;
    stage.fx.stop = shot.stop || 0;
    stage.fx.adjust = shot.adjust ?? 1;
    this.clouds.following = !shot.external;
    fleet.player.uniforms.showroom.value = shot.cards || 0;
    floor.uniforms.showGuide.value = guide ? 1 : 0;
    fleet.place(pack, shot);
    fleet.ghost(shot.hideGhost ? null : session.ghost);
    this.crowd.race = session.race;
    this.gulls.starts = session.race.flights;
    this.gulls.time = time;
    floor.ruts.sync(session.race.sweep);
    stage.rain(session.race.wet);
    this.rain.shot = shot;
    this.rain.time = time;
    floor.rain.sync(session.race.sweep.water, session.race.sweep.water?.guide ?? this.profile);
    floor.imprint.sync(session.race.transfer);
    this.city.flight = time - session.race.flyby;
    this.city.leg = session.race.leg?.id ?? -1;
    this.city.signal.value = session.race.lights;
    this.city.board.sync(session.race.order);
    this.clouds.time = this.fragments.time = time;
    this.effects.update(session.race, pack, time, alpha, reduced, shot);
    stage.draw(dt, time + 10);
    return pack;
  }
}
