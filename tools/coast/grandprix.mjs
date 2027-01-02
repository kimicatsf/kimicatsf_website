// As in controls.mjs, an observer can see a line. Only steering and pedals
// cross into the car. Compare the same driver and the same track stations.
import { Circuit } from '../../coast/core/ground.mjs';
import { RATE } from '../../coast/core/step.mjs';
import { isEntry } from './entry.mjs';
import { testLap } from './controls.mjs';
import { launch, stop } from './measure.mjs';

// Distances along the actual route. Hold these fixed, even if the ideal
// line changes. Record the minimum speed inside a 36 m window at each apex.
export const corners = [
  [1447, 'Fort Point'],
  [1967, 'Bluffs'],
  [3260, 'Bonita'],
  [3715, 'Coast'],
  [3914, 'Switchback'],
  [4212, 'Rejoin'],
  [639, 'Finish bend'],
];
export const samples = {
  stick: { keys: false, ticks: 9, grip: 0.972, power: 0.81, braking: 0.746, preview: 0.5 },
  keys: { ticks: 24, grip: 0.793, power: 0.62, braking: 0.651, amp: 0.739, preview: 0.59 },
  coach: { ticks: 30, grip: 0.674, power: 0.405, braking: 0.571, amp: 0.68, preview: 0.643, coach: true },
};
export function measure(road, spec, trace) {
  const low = corners.map(() => Infinity);
  let lateral = 0,
    heat = 0,
    impact = 0,
    uncovered = 0,
    loose = 0,
    slow = Infinity,
    tenth = [];
  const result = testLap(road, {
    ...spec,
    report(r, input, cmd) {
      if (!r.live) return;
      const c = r.player,
        s = c.frame.s,
        speed = c.speed * 3.6;
      if (c.hit > impact) {
        impact = c.hit;
        uncovered = s;
      }
      if (s > road.gravel) loose++;
      for (let i = 0; i < corners.length; i++)
        if (Math.abs(s - corners[i][0]) < 18) low[i] = Math.min(low[i], speed);
      if (r.time > 6) slow = Math.min(slow, speed);
      if (r.ticks % 12 === 0) tenth = [];
      tenth.push(c.rightG);
      if (tenth.length === 12) lateral = Math.max(lateral, Math.abs(tenth.reduce((a, b) => a + b, 0) / 12));
      heat = Math.max(heat, ...c.wheels.map((w) => w.temp.face));
      trace?.(r, input, cmd);
    },
  });
  const { time, peak, hit, off, beta } = result;
  return {
    time,
    peak,
    slow,
    ...Object.fromEntries(corners.map(([, key], i) => [key, low[i]])),
    loose: loose / RATE,
    lateral,
    hit,
    at: uncovered,
    off,
    beta,
    heat,
  };
}

if (isEntry(import.meta)) {
  const road = new Circuit();
  const round = (n) => (typeof n === 'number' ? +n.toFixed(2) : n);
  const rows = [];
  for (const gp of [false, true]) {
    const { hundred, sixty, terminal } = launch({ gp });
    console.log(
      gp ? 'GP' : '77',
      '0–100 s, 0–160 s, 20 s km/h, 100–0 m, 200–0 m',
      [hundred, sixty, terminal, stop({ gp }).s, stop({ gp }, 200).s].map(round),
    );
    for (const wet of [false, true])
      for (const [id, spec] of Object.entries(samples)) {
        const data = measure(road, { ...spec, gp, wet });
        rows.push({
          gp,
          wet,
          id,
          ...Object.fromEntries(Object.entries(data).map(([key, value]) => [key, round(value)])),
        });
      }
  }
  console.table(rows);
  if (rows.some((row) => !row.time || row.hit > 0)) process.exitCode = 1;
}
