#pragma once
#include "signal.h"

// Fixed memory interface shared with coast/sound/snapshot.mjs.
// Metric units, except rpm and unitless blend factors.
inline float nominalRadius(int i) { return i < 2 ? FRONT_ROLL : REAR_ROLL; }
struct Wheel {
  float spin, slip, demand, load;
  float gravel, shoulder, kerb, shock;
  float wear, phase, pressure, temperature;
  float lateral, valve, swept, flat;
  float station, advance, velocity, energy;
};
struct Vehicle {
  float rpm, load, boost, pedal;
  float gear, shifts, direction, charge;
  float cut, clutch, shaft, brake;
  float speed, wake, radial, sliding;
  float gain, pan, distance, front;
  float blocked, thump, scrape, stones;
  float wall, plate, shifter, film;
  float relative;
};
struct Pin {
  float id, code, gain, pan;
};
struct Frame {
  float game, ambience, effects, cabin;
  float time, sequence, victory, count;
  float lead, across, onboard, changed;
  float left, right, tunnel, street;
  float crowd, crowdPan, surf, surfPan;
  float south, southPan, mid, midPan;
  float gull, gullPan, bell, bellPan;
  float roof, scenery, delayLeft, delayRight;
  Vehicle car[CARS];
  Wheel wheel[4];
  float airSpeed, cross, hand, steering;
  float rightG, forwardG, verticalG, yaw;
  float leftDisc, rightDisc, traction, staged;
  float southPitch, midPitch, callAge, callPitch;
  float bellAge, bellPitch, engines;
  float plane, planePan, planeHz, planeAxis;
  float wet, rainfall, mist;
  float film[4], water[CARS];
  float gp, jet, shield, warning;
  float warningPan, thread, threadPan, closing;
  Pin pins[6];
};
static_assert(sizeof(Frame) == (32 + 29 * CARS + 20 * 4 + 12 + 11 + 7 + CARS + 32) * 4);
