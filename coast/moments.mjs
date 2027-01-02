import { MOMENTS, filmRange, screenRun } from './core/moments.mjs';
import { setup } from './core/options.mjs';
import { Session } from './session.mjs';
import { binary } from './view/media.mjs';

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

// No running event is replaced during loading. Stage the movie in a
// separate session, then give it to the live controller on confirmation.
export async function bookMoment(g, reel, picture = reel.frame, original = null) {
  if (g.starting || g.session || g.scene !== 'moments' || !MOMENTS.includes(reel)) return;
  const turn = ++g.turn;
  const current = () => g.turn === turn && g.scene === 'moment-load';
  g.ticket = { reel, picture };
  g.starting = true;
  g.stack.push({ scene: 'moments', key: 'jump-' + reel.id });
  g.enter('moment-load');
  const bar = g.dom.surface.querySelector('.arming b');
  const label = g.dom.surface.querySelector('.tune-in small');
  try {
    let s = original;
    if (!s) {
      const [ready, data, ghost] = await Promise.all([
        g.loadWorld(),
        binary('moment-' + reel.id + '.bin'),
        reel.mode === 'trial' ? g.rival(7, false, false) : null,
      ]);
      if (!ready || !current()) return;
      const options = {
        ...setup(reel.mode, g.p, reel.scheme),
        gp: !!reel.gp,
        items: !!reel.items,
        level: reel.level ?? 0,
        seed: reel.seed,
        wet: reel.wet,
      };
      if (ghost) Object.assign(options, { target: ghost, versus: 7, rival: 7 });
      s = new Session(g.road, options);
      let mark = 0;
      await screenRun(s, reel, data, async (progress) => {
        if (!current()) throw Error('Left selection');
        if (performance.now() - mark < 19) return;
        bar.style.transform = 'scaleX(' + progress + ')';
        label.textContent = 'Replaying the inputs · ' + Math.floor(progress * 100) + '%';
        await frame();
        mark = performance.now();
      });
    }
    if (!current()) return;
    g.drive.watch(null, s, true);
    const m = g.review;
    m.moment = true;
    m.mark = m.cursor = filmRange(s, picture);
    m.play(false);
    g.drive.apply();
    g.starting = false;
    g.enter('replay', 'take-over');
  } catch (error) {
    if (!current()) return;
    if (g.review) g.drive.stopWatching();
    g.back();
    g.toast('Couldn’t open this race. Please try again.', 3000);
    console.warn('Moment unavailable', error.message);
  } finally {
    if (g.turn === turn) g.ticket = null;
  }
}
export function startMoment(g) {
  const m = g.review,
    s = playable(m.source, g.p);
  s.startFrame = Math.round(m.cursor) / 2 - 1;
  g.mode = s.race.mode;
  g.p.seat = m.seat;
  g.drive.adopt(s);
}
export function retryMoment(g) {
  const s = g.session;
  g.leave();
  g.open('moments');
  return bookMoment(g, s.moment, s.startFrame, s.original);
}

// A retry can reopen the original race immediately. The snapshots contain
// immutable cars and road pages that copy on first write. Copy only things
// live driving can overwrite: commands, filter history and this lap's
// measured samples. Every moment is part of a single lap.
export function playable(source, p) {
  const m = source.moment;
  if (!m || !source.history.full || source.log.laps.length !== 1 || source.tape.first !== 0)
    throw Error('Expected a complete moment');
  const setupNow = setup(m.mode, p, m.scheme);
  const s = new Session(source.road, {
    ...source.options,
    steering: p.steering,
    braking: p.braking,
    aids: setupNow.aids,
  });
  s.moment = m;
  s.original = source;
  const lap = s.log.now;
  Object.assign(lap, source.log.now);
  for (const key of ['bounds', 'time', 'values']) lap[key] = lap[key].slice();
  s.tape.count = source.tape.count;
  s.tape.pages = source.tape.pages.map(({ view, state }) => ({
    view: new DataView(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)),
    state,
  }));
  s.history.full = true;
  s.history.latest = source.history.latest;
  for (const [index, page] of source.history.pages) {
    s.history.pages.set(index, {
      sheet: { ...page.sheet, laps: [lap] },
      inputs: page.inputs.slice(),
    });
  }
  return s;
}
