// Seven liveries on one car. A change of finish
// has no effect on the car, its mass, gearing, wheels or downforce.
import { FIELD } from './field.mjs';

export const FINISHES = [
  {
    name: 'Two sevens',
    tag: 'Milk',
    palette: [...FIELD[0].colors, 'BBB8B2'],
    story: 'July 7 gave Kimi his race number. The shape of the road came from the two stripes on his cheek.',
  },
  {
    name: 'Sea glass',
    tag: 'Seafoam',
    palette: ['A5CFBD', '153735', 'FFF6E5', 'F0B650', 'E5E2CC'],
    story: 'The green in Kimi’s eyes, with tide lines from the Bay.',
  },
  {
    name: 'Snow Bengal',
    tag: 'Fawn',
    palette: ['EBD4B0', '32241B', 'C59A6F', 'F0B650', 'C29863'],
    goal: 'Finish a Sprint, Grand Prix or Time Trial.',
    story: 'A warm ivory coat. Each rosette has a different shape, just like Kimi’s.',
  },
  {
    name: 'Fetch',
    tag: 'Ear',
    palette: ['EFA2AF', '3B202D', 'FFF6E5', 'E05B69', 'F2DACC'],
    goal: 'Beat Sunny in a clean Time Trial.',
    story: 'Kimi plays fetch. Sunny has the ball. The pink comes from the inside of Kimi’s ears.',
  },
  {
    name: 'Golden Gate',
    tag: 'Vermilion',
    palette: ['DF462B', '301F20', 'FFEBD2', 'F0B650', '302B2B'],
    goal: 'Win a Sprint or Grand Prix.',
    story: 'International Orange on the bridge. A tiny sailboat slips past the south tower.',
  },
  {
    name: 'Seven past seven',
    tag: 'Midnight',
    palette: ['343250', '16182D', 'A5CFBD', 'EFA2AF', 'B9B7C3'],
    goal: 'Earn a medal in all nine short runs.',
    story: 'Look up at the Ferry Building. Our clock got as far as 7:07 and decided to stay there.',
  },
  {
    name: 'Cat’s Cradle',
    tag: 'Honey',
    palette: ['F4B74F', '35231F', 'FFF6E5', 'EC7893', 'F6C777'],
    goal: 'Swat yarn back with an empty slot and finish the race.',
    story: 'Seven loops of yarn, two racing stripes and a very pleased cat. Trace the thread over each sidepod.',
  },
].map((item, id) => Object.freeze({ ...item, id }));

// Kiki Dee’s actual finish is gold. Keep scoring and the time on screen
// consistent for sub-millisecond ties. Give a first-time player enough
// space to lift and coast before the hard braking zones.
export const MEDALS = ['Finish', 'Bronze', 'Silver', 'Gold'];
export function targets(reference) {
  const gold = Math.round(reference * 1000);
  return [
    Infinity,
    Math.ceil((gold * 1352) / 100000) / 10,
    Math.ceil((gold * 1104) / 100000) / 10,
    gold / 1000,
  ];
}
export function medal(time, reference) {
  if (!(Number.isFinite(time) && time > 0 && reference > 0)) return 0;
  const limits = targets(reference);
  for (let i = 3; i > 0; i--) if (Math.round(time * 1000) <= Math.round(limits[i] * 1000)) return i;
  return 0;
}

export function cleanRun(session) {
  return (
    !session.rewinds &&
    session.race.finished &&
    !session.race.you.penalty &&
    session.log.laps.every((l) => l.clean && l.duration > 0)
  );
}
export function keyFor(r, coach) {
  const family = r.leg ? 'nine.' + r.leg.id : r.mode === 'trial' ? 'trial' : r.mode + '.' + r.level;
  return (
    (r.gp ? 'gp.' : '') + (r.items ? 'items.' : '') + family + (r.wet ? '.wet' : '') + (coach ? '.coach' : '')
  );
}
export function finishSummary(session) {
  if (session.replay || !session.race.finished) return null;
  const { race: r, usedCoach, target } = session;
  const { rank, finish, peak, best } = r.you;
  const clean = cleanRun(session);
  const tier = clean && r.leg ? medal(finish, target.duration) : 0;
  const win = (r.mode === 'sprint' || r.mode === 'prix') && rank === 1;
  const beaten = !!(target && clean && Math.round(finish * 1000) < Math.round(target.duration * 1000));
  return {
    mode: r.mode,
    key: keyFor(r, usedCoach),
    rewinds: session.rewinds || 0,
    time: finish,
    peak,
    lap: best,
    rank,
    clean,
    coach: usedCoach,
    beaten,
    win,
    tier,
  };
}
export function discoveries(session, report, stamps) {
  const rewards = [];
  if (!session.race.leg) rewards.push(2);
  if (report.beaten && report.mode === 'trial' && session.targetEntry === 1) rewards.push(3);
  if (report.win) rewards.push(4);
  if (stamps.length === 9 && stamps.every((t) => t > 0)) rewards.push(5);
  if (session.race.items?.pockets[0].returns > 0) rewards.push(6);
  return rewards;
}
