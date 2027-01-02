// Exercise both grids through the gameplay loop, including the player's
// car, with normal driver controls and deterministic launch windows.
import { Race, TRIAL_SEED } from '../../coast/core/race.mjs';
import { Circuit } from '../../coast/core/ground.mjs';
import { METRICS } from '../../coast/core/formula.mjs';
import { DT, RATE } from '../../coast/core/step.mjs';
import { isMainThread, Worker, workerData, parentPort } from 'node:worker_threads';
function trial(road, mode, level, seed, firstLap) {
  const r = new Race(road, {
    mode,
    level,
    seed,
    gp: process.env.GP === '1',
    items: process.env.ITEMS === '1',
    wet: process.env.WET === '1',
  });
  const laps = firstLap ? 1 : r.laps;
  const field = r.players.map(() => ({ edge: 0, hit: 0, peak: 0, at: 0 }));
  const driver = r.drivers[0];
  driver.grid = r.player.frame.d;
  const full = { throttle: 1 };
  while (r.time < (r.wet ? 268 : 223) * laps && !r.reports.every((t) => t.times.length >= laps)) {
    const input = r.live ? driver.run(r.player, r.pack) : full;
    if (r.items) {
      const p = r.items.pockets[0];
      input.fire = !!p.held && r.ticks - p.since >= RATE;
    }
    r.tick(input);
    for (const [j, c] of r.pack.entries()) {
      const stats = field[j];
      if (Math.abs(c.frame.d) > c.frame.half - METRICS.width * 0.5) stats.edge += DT;
      if (c.hit > stats.peak) {
        stats.peak = c.hit;
        stats.at = c.frame.s;
        stats.hit = r.time;
      }
    }
  }
  const results = r.reports.map((t, i) => ({
    times: t.times.slice(0, laps),
    gains: t.passes,
    impacts: t.impacts,
    wall: t.wall,
    recovered: t.recovered,
    ...(r.items ? { items: r.items.pockets[i] } : {}),
    ...field[i],
  }));
  return { mode, level, seed, laps, wet: r.wet, results };
}
if (!isMainThread) {
  const { mode, level, count, firstLap, seed } = workerData;
  const road = new Circuit();
  for (let i = 0; i < count; i++) parentPort.postMessage(trial(road, mode, level, seed + i, firstLap));
} else {
  const count = Number(process.argv[2] || 1),
    firstLap = process.argv.includes('--first'),
    seed = +(process.env.SEED || TRIAL_SEED);
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(seed))
    throw Error('Specify a positive integer race count and integer SEED');
  const work = [];
  for (const mode of ['sprint', 'prix'])
    for (const level of [0, 1, 2]) {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { mode, level, count, firstLap, seed },
      });
      work.push(
        new Promise((resolve, reject) => {
          worker.on('message', (value) => process.stdout.write(JSON.stringify(value) + '\n'));
          worker.on('exit', (code) => (code ? reject(Error('Race worker exit ' + code)) : resolve()));
          worker.on('error', reject);
        }),
      );
    }
  await Promise.all(work);
}
