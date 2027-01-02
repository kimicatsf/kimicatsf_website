#pragma once
#include "frame.h"

// Item sound effects. Each voice has its own noise state and onset,
// so a return can cut through the original throw without retriggering it.
struct Knock {
  Phase tone, body, buzz;
  Random resin;
  Knob wood, spray;
  float l, r, t, duration, sharp, dull;
  int id;
  void start(const Pin &p) {
    tone.t = body.t = buzz.t = 0;
    wood.x = spray.x = 0;
    resin.seed = 0x1bf52ca1u ^ (unsigned(p.id) * 15133u);
    id = int(p.code);
    t = 0;
    const float level = p.gain * .142f;
    l = level * (1 - .71f * p.pan);
    r = level * (1 + .71f * p.pan);
    sharp = poleHz(4110);
    dull = poleHz(518);
    switch (id) {
    case 8:
      duration = .147f;
      break;
    case 7:
      duration = .613f;
      break;
    case 6:
      duration = .71f;
      break;
    case 5:
    case 14:
      duration = .562f;
      break;
    case 1:
    case 4:
      duration = .413f;
      break;
    default:
      duration = .331f;
    }
  }
  float sample() {
    const float x = t / duration;
    const float fall = 1 - x;
    const float a = square(fall);
    const float b = a * a;
    const float attack = sat(t * 800);
    const float air = spray.to(resin.noise(), sharp);
    const float core = wood.to(air, dull);
    const float hiss = air - core;
    t += dt;
    if (t >= duration)
      id = 0;
    float v = 0;
    switch (id) {
    case 1: { // A pin hitting another piece of brass. Inharmonic partials.
      float tap = .39f * tone.tone(1203 + 43 * b) + .21f * body.tone(2561);
      v = tap * a + (.12f * buzz.tone(3279) + hiss * .51f) * b * b;
      break;
    }
    case 2: // Padded launcher and the thread running out.
      v = (.94f * tone.tone(89 + 488 * b) + core * 1.29f + hiss * .36f) * a;
      break;
    case 3: // Two valves open a fraction apart.
      v = (core * 2.33f + .193f * tone.tone(174 + 1030 * x) + .34f * hiss) *
          (1.1f - b) * fall;
      v += .35f * body.tone(126 - 58 * x) * b;
      break;
    case 4: // Sealing the glass shell.
      v = (.34f * tone.tone(354 + 803 * (1 - b)) +
           .19f * body.tone(713 + 1515 * (1 - a))) *
          fall;
      break;
    case 5:
    case 14: { // Short overlapping droplets in the milk.
      const float u = wrap(t * 13.46f);
      const float froth = square(1 - u) * sat(u * 13);
      v = (.67f * froth * body.tone(492 + 723 * u + 218 * b) + 1.16f * core +
           .57f * hiss) *
          fall;
      if (id == 14)
        v += tone.tone(258 + 342 * fall) * .35f * a;
      break;
    }
    case 6: { // Chest resonance chopped by a low purr.
      const float trill = .64f + .36f * buzz.tone(21 + 10 * x);
      v = trill *
          (1.03f * tone.tone(73 + 111 * b) + .32f * body.tone(148 + 111 * b) +
           core * 1.25f) *
          fall;
      break;
    }
    case 7: // Red dot. Snap down, then a rasp following the beam.
      v = (.52f * tone.tone(171 + 1933 * b * b) +
           .23f * body.tone(428 + 1564 * b)) *
          a;
      v += ((.45f * hiss + .27f * core) * buzz.tone(57 + 99 * b)) * fall;
      break;
    case 8:
      v = (.52f * tone.tone(122 + 341 * b) + 1.87f * core + 1.21f * hiss) * a;
      break;
    case 9:
    case 10:
      v = (.38f * tone.tone(441 + 971 * (1 - b)) +
           .183f * body.tone(1218 + 1113 * x) + .376f * hiss) *
          a;
      if (id == 10)
        v += .711f * buzz.tone(113 + 99 * b) * b;
      break;
    case 11:
    case 13:
      v = (.69f * tone.tone(412 + 851 * b) + 1.46f * core + .34f * hiss) * b;
      v += .184f * body.tone(1691) * a;
      break;
    case 12:
      v = (1.26f * tone.tone(69 + 149 * b) + 2.46f * core + .53f * hiss) * a;
      break;
    default:
      break;
    }
    return v * attack;
  }
};

struct Toys {
  Knock voices[8];
  Random fuel;
  Phase whine, flare, warn, flutter, shimmer, whoosh;
  Knob pressure, high, rush, foam, urgency, spool;
  int seen, slot;
  float last, transition, top, cut;
  void init() {
    fuel.seed = 0x80b36f75u;
    transition = relax(dt * 74);
    top = poleHz(4271);
    cut = poleHz(431);
  }
  void set(const Frame &f) {
    if (f.time + .024f < last || f.time - last > .36f) {
      for (auto &note : voices)
        note.id = 0;
      seen = 0;
    }
    last = f.time;
    int newest = seen;
    for (const auto &p : f.pins) {
      if (p.id <= itof(seen))
        continue;
      voices[slot].start(p);
      slot = (slot + 1) & 7;
      if (int(p.id) > newest)
        newest = int(p.id);
    }
    seen = newest;
  }
  void add(Pair &out, const Frame &f) {
    Pair fx = {};
    for (auto &note : voices) {
      if (!note.id)
        continue;
      const float s = note.sample();
      fx.add(s * note.l, s * note.r);
    }
    const float jet = rush.to(f.jet, transition);
    const float screen = foam.to(f.shield, transition);
    const float eta = urgency.to(f.warning, transition);
    const float pitch = spool.to(f.thread, transition);
    if (jet > .0001f || pitch > .0001f) {
      const float j = high.to(fuel.noise(), top);
      const float rumble = pressure.to(j, cut);
      if (jet > .0001f) {
        const float rev = whine.tone(293 + f.car[0].speed * 9.3f + 201 * jet);
        const float spray =
            jet * (rumble * .257f + (j - rumble) * .059f + .022f * rev);
        fx.split(spray, .218f * flare.tone(6.1f));
      }
      if (pitch > .0001f) {
        const float rattle = whoosh.tone(27 + .09f * f.closing);
        fx.split((.074f * rattle + .134f) * pitch * j, f.threadPan);
      }
    }
    if (eta > .0001f) {
      const float w = flutter.tone(2.6f + eta * 4.8f);
      fx.split(.086f * eta * square(.62f + .38f * w) *
                   warn.tone(684 + 387 * eta),
               f.warningPan);
    }
    if (screen > .0001f) {
      const float glaze =
          .012f * screen * shimmer.tone(506 + .35f * f.car[0].speed);
      fx.add(glaze, glaze * .93f);
    }
    out.add(fx.l * f.effects, fx.r * f.effects);
  }
};
