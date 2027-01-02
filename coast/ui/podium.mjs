import { MAX_GHOST } from '../core/tape.mjs';
import { LEVELS, EVENTS } from '../core/race.mjs';
import { FIELD } from '../core/field.mjs';
import { MEDALS, FINISHES, targets } from '../core/club.mjs';
import { action, chequer, link, timer, gap, rate, unit, icon } from './kit.mjs';
import { rivalName } from './events.mjs';
import { utilities } from './home.mjs';
import { medals } from './atlas.mjs';
import { charm } from './charms.mjs';
import { LASER, GUARD, YARN } from '../core/pickups.mjs';

const places = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'];

export function headline(g) {
  const { report: b, session: s } = g;
  if (b.rewinds && (s.race.leg || b.mode === 'trial')) return 'Practice';
  if (s.race.leg) return b.tier ? MEDALS[b.tier] : b.clean ? 'Run complete' : 'No medal';
  if (b.mode !== 'trial') return places[b.rank] + ' place';
  if (!b.clean) return 'Lap invalid';
  if (b.beaten) return 'Ghost beaten';
  if (b.pb && b.previous) return 'New best';
  return 'Lap complete';
}

function subtitle(g) {
  const { session: s, report: b, journal } = g;
  const { race: r } = s;
  if (b.rewinds) return b.rewinds + (b.rewinds === 1 ? ' rewind' : ' rewinds') + ' · no record';
  const pb = journal.best(r, s.usedCoach)?.time;
  if (!b.clean && (r.leg || r.mode === 'trial')) return s.log.now.issue || 'Unclassified';
  if (b.previous && b.pb) return 'Best by ' + (b.previous - b.time).toFixed(3) + ' s';
  if (b.pb) return 'Personal best';
  if (pb) return 'Best ' + timer(pb, !!r.leg);
  return '';
}

function earns(g) {
  const ids = g.report.unlocked;
  if (!ids.length) return '';
  const names = ids.map((i) => FINISHES[i].name);
  const title = ids.length > 1 ? names.at(-1) + ' + ' + (ids.length - 1) + ' more' : names[0];
  const colors = ids.map((i) => '<i style="--coat:#' + FINISHES[i].palette[0] + '"></i>').join('');
  return `<button class="earn" data-act="new-paint" title="${names.join(', ')}">
   <span class="swatches">${colors}</span><span><small>${ids.length === 1 ? 'Paint unlocked' : 'New in the garage'}</small>
   <strong>${title}</strong></span>${icon('right')}</button>`;
}

export function classification(g) {
  const { p, drive } = g;
  const table = drive.table;
  const speed = p.imperial ? 3.280839895 : 1;
  const isPrix = table.race.laps > 1;
  const rows = table.rows();
  const pole = Math.min(...rows.map((row) => row.fastest));
  return `<table class="classification">
   <caption class="reader">Order at the finish</caption>
   <thead><tr><th scope="col">Pos.</th><th scope="col" colspan="2">Driver</th><th scope="col">${isPrix ? 'Fast lap' : 'Gain'}</th><th scope="col">Time / gap</th></tr></thead>
   <tbody>${rows
     .map(({ entry, rank, grid, fastest, time, gap: interval, remaining }) => {
       const { no, name, colors } = FIELD[entry];
       const value = time
         ? rank === 1
           ? timer(time)
           : gap(interval)
         : table.pending
           ? Math.max(1, Math.round(remaining * speed)) + (p.imperial ? ' ft left' : ' m left')
           : 'DNF';
       const gained = grid - rank;
       const order = gained ? (gained > 0 ? '↑ ' : '↓ ') + Math.abs(gained) : '–';
       return `<tr class="${entry === 0 ? 'mine' : ''}">
       <td>${rank}</td><td><i style="--race:#${colors[0]}">${no}</i></td><th scope="row">${name}</th>
       <td${isPrix && fastest === pole ? ' class="quick"' : ''}>${isPrix ? timer(fastest) : order}</td>
       <td>${value}</td></tr>`;
     })
     .join('')}</tbody>
   </table>`;
}
export function updateTimes(g) {
  const rows = g.dom.surface.querySelector('.classification');
  if (rows) rows.outerHTML = classification(g);
}
function readings(g) {
  const { p, session: s, report: b } = g;
  const { race: r } = s;
  const fast = rate(b.peak, p.imperial) + ' ' + unit(p.imperial);
  if (r.leg) {
    const t = targets(s.target.duration);
    const pb = g.journal.best(r, s.usedCoach)?.time;
    return `<div class="ribbons">
    <h3>${r.leg.name}</h3>
    ${medals(t, b.tier, pb)}
    <p>${!b.clean ? 'Keep a tire on the track and avoid contact for a medal.' : b.tier === 3 ? 'You have a medal in ' + g.journal.medals + ' of 9 runs.' : (b.time - t[b.tier + 1]).toFixed(3) + ' s to ' + MEDALS[b.tier + 1] + '. ' + (r.wet ? r.leg.rain : r.leg.tip)}</p></div>`;
  }
  if (r.items) {
    const pocket = r.items.pockets[0];
    const score = (id, n, title) => `<span>${charm(id)}<b>${n}</b> ${title}${n === 1 ? '' : 's'}</span>`;
    return (
      classification(g) +
      `<p class="tally">
       ${score(LASER, pocket.hits, 'hit')}
       ${score(GUARD, pocket.blocks - pocket.returns, 'block')}
       ${score(YARN, pocket.returns, 'swat')}
      </p>`
    );
  }
  if (r.mode !== 'trial') return classification(g);
  const ref = s.target,
    name = rivalName(s.options.versus);
  const data = r.you.splits
    .map(({ sector, time }) => {
      const loop = r.loops[sector];
      const before = sector ? ref?.timeAt(r.loops[sector - 1].at) : 0;
      const other = ref && (sector === 3 ? ref.duration : ref.timeAt(loop.at)) - before;
      const span = ref ? time - other : 0;
      return `<tr><th scope="row">${loop.name}</th><td>${timer(time, true)}</td>${ref ? `<td class="${span < 0 ? 'ahead' : 'late'}">${gap(span)}</td>` : ''}</tr>`;
    })
    .join('');
  return `<table class="run-card"><caption class="reader">Sector report</caption>
     <thead><tr><th scope="col">Sector</th><th scope="col">Time</th>${ref ? `<th scope="col">vs. ${name}</th>` : ''}</tr></thead>
     <tbody>${data}</tbody>
     ${ref ? `<tfoot><tr><th scope="row">${name}</th><td>${timer(ref.duration)}</td><td class="${b.time < ref.duration ? 'ahead' : 'late'}">${gap(b.time - ref.duration)}</td></tr></tfoot>` : ''}</table>
     <p class="run-extra"><span>Peak ${fast}</span><span>${!b.clean ? 'No ghost recorded' : b.ghost ? (g.journal.persistent ? 'Ghost saved' : 'Ghost in memory') : b.pb ? 'Ghost unavailable' : 'Clean lap'}</span></p>`;
}

function buttons(g) {
  const leg = g.session.race.leg;
  const advance = leg && leg.id < 8 && g.report.tier > 0;
  const again = g.session.moment
    ? 'Retry moment'
    : leg
      ? 'Try again'
      : g.mode === 'trial'
        ? 'Drive again'
        : 'Race again';
  return `<div class="decisions">
   ${action(advance ? 'next-run' : 'again', advance ? 'Next run' : again, 'data-default')}
   ${advance ? link('again', 'restart', 'Retry') : ''}
   ${link('replay', 'replay', 'Replay')}
   ${link('data', 'graph', 'Lap data')}
   ${g.mode === 'trial' && g.report.clean && g.session.race.duration + g.session.race.endTick <= MAX_GHOST ? link('cards', 'cards', 'Lap card') : ''}
   ${link(leg ? 'choose-run' : 'choose-event', 'race', leg ? 'Nine Lives' : 'Events')}
  </div>`;
}

export function finish(g) {
  const { session: s, report: b, p } = g;
  const { race: r } = s;
  const sub = r.leg
    ? 'Run ' + (r.leg.id + 1) + ' / 9'
    : r.mode === 'trial'
      ? 'Standing start'
      : LEVELS[r.level];
  return `<section class="screen podium">
  <header class="bar">${link('abandon', 'home', 'Main menu')}${utilities(p, false)}</header>
  <div class="banner" data-scroll>
   <p class="eyebrow">${chequer} ${EVENTS[r.mode].name}${r.items ? ' · Items' : ''}${r.wet ? ' · Rain' : ''} &nbsp;·&nbsp; ${sub}${b.coach ? ' &nbsp;·&nbsp; Coach' : ''}</p>
   <h2>${headline(g)}</h2>
   <p class="total"><strong>${timer(b.time, !!r.leg)}</strong> <span>${subtitle(g)}</span></p>
   ${readings(g)}
   ${!g.journal.persistent ? '<small class="temporary">Storage unavailable. Results last until you close this tab.</small>' : ''}
  </div>
  ${earns(g)}
  ${buttons(g)}
  </section>`;
}

export function resultAction(g, name) {
  if (name === 'choose-event' || name === 'choose-run' || name === 'new-paint') {
    const paint = g.report.unlocked.at(-1);
    g.event = g.mode;
    g.leave();
    if (name === 'new-paint') {
      g.open('garage', 'garage');
      if (paint != null) {
        g.paint = paint;
        g.drive.showroom();
        g.render(true, 'paint-' + paint);
      }
    } else {
      g.open('events', 'events');
      if (name === 'choose-run') g.open('nine', 'begin');
    }
  } else if (name === 'next-run') {
    g.p.lesson = g.session.race.leg.id + 1;
    g.write();
    g.launch('nine');
  } else return false;
  return true;
}
