#pragma once
#include "arch.h"

// Low pressure fluctuations around the roll hoop and headrest. The
// skirt admits more of them when the helmet turns into the stream.
// In a wake buffeting increases while the average rush recedes.
struct Stream {
  Knob drift, air, silk, helmet, high, rumble, skirt, jet, swirl;
  Ring mast, seal, body;
  Mode mirror, seam, panel;
  Random eddy;
  float gain, buffet, howl, wall, cut, low, top, gust, roller, fall;
  void init(int side) {
    eddy.seed = side < 0 ? 0xa232db32u : 0xb72f24e1u;
    gust = poleHz(9);
    low = poleHz(43);
    cut = poleHz(742);
    top = poleHz(3860);
    roller = poleHz(218);
    fall = poleHz(26);
  }
  void set(float v, float side, float cabin, float cover, float elapsed) {
    // GP flow can exceed 90 m/s. Keep the same reference pressure
    // at 68 m/s and let the seal hiss and vane howl keep climbing.
    const float fast = lesser(1.25f, v / 68);
    const float area = drift.toward(sat(.51f + .425f * side), 16, elapsed);
    const float force = air.toward(fast * (.41f + .59f * fast), 17, elapsed);
    const float cabinFlow = 1 + .34f * cabin;
    gain = force * (.64f + .721f * area) * root(hz / 48000);
    buffet = gain * (.802f + cover * .39f) * (1 + 1.62f * cabin);
    howl = gain * cabinFlow * (1 - cover * .168f);
    mirror.tune(251 + 396 * fast, 1.46f);
    seam.tune(990 + 1420 * fast, 2.35f);
    panel.tune(68 + 39 * fast + 9 * area, .98f);
    wall = poleHz(1954 - 684 * cabin);
  }
  float sample() {
    const float a = eddy.noise();
    const float b = eddy.noise();
    const float c = eddy.noise();
    const float pressure = rumble.to(a, roller);
    const float screen = body.band(pressure, panel);
    const float blast = skirt.hp(pressure, low);
    const float wake = swirl.to(c, gust);
    const float flex = silk.hp(a, fall);
    const float whistle = mast.band(flex, mirror);
    const float rush = high.hp(jet.to(b, top), cut);
    const float trim = seal.band(rush, seam);
    const float hiss = helmet.to(.153f * whistle + .095f * rush + .093f * trim, wall);
    return (1 + 14.3f * wake) * (.131f * screen + .219f * blast) * buffet + hiss * howl;
  }
};
struct Wind {
  Stream left, right;
  void init() {
    left.init(-1);
    right.init(1);
  }
  void set(const Frame &f, float elapsed) {
    const float flow = root(square(f.airSpeed) + square(f.cross));
    const float v = lesser(f.gp ? 94.f : 68.f, flow * sat(f.car[0].speed * .104f));
    const float turn = limit(f.cross * .129f + f.yaw * .19f - f.cabin * .371f * f.across, -1, 1);
    const float cover = f.car[0].wake;
    left.set(v, -turn, f.cabin, cover, elapsed);
    right.set(v, turn, f.cabin, cover, elapsed);
  }
  Pair sample() {
    const float a = left.sample(), b = right.sample();
    return {a + .39f * b, b + .39f * a};
  }
};
