#include "perspective.h"
#include "tread.h"
#include "wind.h"
#include "rain.h"
#include "chassis.h"
#include "impact.h"
#include "field.h"
#include "echo.h"
#include "harbour.h"
#include "master.h"
#include "toys.h"

struct Bus {
  Powertrain engine;
  Pickup mic;
  Contact rubber;
  Wind gale;
  Shower shower;
  Controls cabin;
  Impact crunch;
  Room room;
  Bay bay;
  Master master;
  Toys toys;
  Neighbours traffic;
  Travel exterior;
  Knob mounted;
  bool first;
  void init() {
    engine.init(0);
    exterior.air.init(0);
    mic.init();
    rubber.init();
    gale.init();
    shower.init();
    cabin.init();
    crunch.init(0);
    traffic.init();
    room.init();
    bay.init();
    master.init();
    toys.init();
    first = true;
  }
  void play(const Frame &f, float *l, float *r, int n) {
    Pair track[QUANTUM] = {};
    traffic.play(f, track, n);
    room.set(f, n);
    if (f.scenery)
      bay.set(f, n);
    exterior.set(f, f.car[0], n);
    if (first) {
      mounted.x = f.onboard;
      first = false;
    }
    const float blendTime = relax(dt / .012f);
    engine.set(f.car[0], n);
    mic.set(f, n);
    rubber.set(f, n);
    shower.set(f, n);
    gale.set(f, dt * itof(n));
    cabin.set(f, dt * itof(n));
    crunch.set(f.car[0], dt * itof(n));
    toys.set(f);
    for (int i = 0; i < n; i++) {
      engine.sample();
      Pair dry = mic.sample(f, engine);
      Pair road = rubber.sample();
      shower.wheels(road);
      crunch.add(road);
      Pair air = gale.sample();
      Pair hands = cabin.sample();
      const float exteriorNoise = (road.mono() + .612f * air.mono()) * f.effects;
      exterior.write(engine.tail * f.engines + .579f * exteriorNoise,
                     (engine.inlet + .316f * engine.mechanics) * f.engines + .511f * exteriorNoise);
      Pair listener = {};
      exterior.add(listener);
      const float seat = mounted.to(f.onboard, blendTime);
      road.add(air.l + hands.l, air.r + hands.r);
      dry.l = dry.l * f.car[0].gain * f.engines + road.l * f.effects;
      dry.r = dry.r * f.car[0].gain * f.engines + road.r * f.effects;
      const float a = blend(listener.l, dry.l, seat) + track[i].l;
      const float b = blend(listener.r, dry.r, seat) + track[i].r;
      Pair out = {a, b};
      if (f.scenery)
        bay.add(out);
      shower.sky(out);
      room.add(out);
      if (f.scenery)
        bay.line.add(out, f.effects);
      toys.add(out, f);
      master.sum(out);
      l[i] = f.game * out.l;
      r[i] = f.game * out.r;
    }
  }
};

Frame frame;
Bus bus;
float stereo[2][QUANTUM];

#define EXPOSE(field) extern "C" __attribute__((export_name(#field)))
EXPOSE(samples) int samples() {
  return FANS + BIRDS;
}
EXPOSE(bank) float *bank() {
  return sounds;
}
EXPOSE(inputs) Frame *inputs() {
  return &frame;
}
EXPOSE(outputs) float *outputs() {
  return stereo[0];
}
EXPOSE(size) int size() {
  return int(sizeof(Frame) / sizeof(float));
}
EXPOSE(stride) int stride() {
  return QUANTUM;
}
EXPOSE(reset) void reset(float sampleRate) {
  hz = limit(sampleRate, 16000, 96000);
  dt = 1 / hz;
  __builtin_memset(&bus, 0, sizeof(bus));
  bus.init();
}
EXPOSE(render) void render(int n) {
  if (n <= 0 || n > QUANTUM)
    return;
  bus.play(frame, stereo[0], stereo[1], n);
}
