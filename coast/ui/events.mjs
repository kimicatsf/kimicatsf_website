import { itemLink } from './items.mjs';
import { FIELD } from '../core/field.mjs';
import { EVENTS, LEVELS } from '../core/race.mjs';
import { RIVALS, advance } from '../core/options.mjs';
import { action, button, timer, icon, two, link } from './kit.mjs';
import { utilities, skyControl, surface } from './home.mjs';

export const programme = ['sprint', 'prix', 'trial', 'nine', 'free'];
const format = {
  sprint: '1 lap',
  prix: '3 laps',
  trial: '1 lap',
  nine: '9 runs',
  free: 'Open',
};
const begin = {
  sprint: 'Start Sprint',
  prix: 'Start Grand Prix',
  trial: 'Start Time Trial',
  nine: 'Choose a run',
  free: 'Drive',
};
export const rivalName = (id) =>
  id === 'best' ? 'My best' : id === 'solo' ? 'Solo' : (FIELD[id]?.name ?? 'Visitor');

export function rivals(g) {
  const book = RIVALS.filter((id) => id !== 'best' || g.journal.readLap(g.p.braking, g.p.wet));
  if (g.guest && g.guest.tape.options.wet === g.p.wet) book.splice(-1, 0, 'guest');
  return book;
}
function description(g) {
  const { event, p } = g;
  const classic =
    event === 'trial' &&
    ((p.rival === 'guest' && g.guest?.tape.options.gp === false) ||
      (p.rival === 'best' && !g.journal.readLap(p.braking, p.wet, true)));
  const info = g.journal.best(
    {
      gp: !classic,
      items: p.items && (event === 'sprint' || event === 'prix'),
      mode: event,
      level: p.level,
      wet: p.wet,
    },
    p.braking,
  );
  const time = info?.time;
  let title, extra;
  if (event === 'sprint') {
    title = p.items
      ? 'Pick a lane. Collect a pin. Race from sixth to first.'
      : 'Six on the grid. Fight your way up from last.';
    extra = time ? 'Best ' + timer(time) : 'Standing start';
  } else if (event === 'prix') {
    title = p.items
      ? 'Seven cars. Three laps. Ten pickups per lap.'
      : 'Seven cars. Three laps on one set of tires.';
    extra = time ? 'Best ' + timer(time) : 'Standing start';
  } else if (event === 'trial') {
    title =
      p.rival === 'solo'
        ? 'Set a clean time and save your ghost.'
        : 'Chase the ghost. Keep it clean to save your lap.';
    extra = time ? 'Best ' + timer(time) : 'Standing start';
  } else if (event === 'nine') {
    title = 'One corner at a time. Medal in every run to unlock Midnight.';
    extra = g.journal.grades(p.wet).filter(Boolean).length + ' / 9 medals';
  } else {
    title = 'Drive solo or find seven pictures for Kimi’s album.';
    extra = 'Unlimited laps';
  }
  if (p.wet && (event === 'trial' || event === 'nine')) {
    title =
      event === 'nine'
        ? 'Nine wet runs. Medals in either weather count toward Midnight.'
        : p.rival === 'solo'
          ? 'Set a clean wet time and save your ghost.'
          : 'Chase a wet lap. Your ghost has its own water on the road.';
  } else if (p.wet)
    title =
      event === 'free'
        ? 'Wet road. Explore the shore or follow a photo clue.'
        : 'Wet race. Brake early and watch the painted lines.';
  if (classic) title = 'Formula 77 lap. Both cars use the earlier setup.';
  return `<div class="brief"><p>${title}</p><span>${p.braking ? 'Brake coach on' : extra}</span></div>`;
}

export function dial(k, label, value, detail = '') {
  return `<div class="dial" role="group" aria-label="${label}">
 ${button('before', 'left', 'Previous ' + label.toLowerCase(), '', 'data-dial="' + k + '"')}
 <button data-act="choose" data-dial="${k}" data-step="${k}" class="value"><small>${label}</small><strong>${value}</strong>${detail ? '<span>' + detail + '</span>' : ''}</button>
 ${button('after', 'right', 'Next ' + label.toLowerCase(), '', 'data-dial="' + k + '"')}
 </div>`;
}
function choice(g) {
  const { event, p } = g;
  if (event === 'sprint' || event === 'prix') return dial('level', 'Difficulty', LEVELS[p.level]);
  if (event === 'trial') {
    const { rival: id } = p;
    const stamp =
      id === 'solo'
        ? ''
        : id === g.previewLap?.id && p.wet === g.previewLap.wet
          ? timer(g.previewLap.time)
          : 'Checking…';
    return dial('rival', 'Ghost', rivalName(id), stamp);
  }
  if (event === 'free')
    return `<button class="dial rally-ticket" data-act="rally">
    ${icon('scope')}<span><strong>Photo rally</strong><small>${g.album.count} / 7</small></span>${icon('right')}</button>`;
  return `<div class="score-strip" aria-label="${g.journal.grades(p.wet).filter(Boolean).length} of 9 medals">
  <small>Medals</small>
  <div aria-hidden="true">${g.journal
    .grades(p.wet)
    .map((t) => '<i data-grade="' + t + '"></i>')
    .join('')}</div>
  </div>`;
}
export function list(g) {
  return programme
    .map(
      (
        id,
        i,
      ) => `<button data-act="select-${id}" data-event="${id}" class="entry" aria-pressed="${id === g.event}" ${id === g.event ? 'data-default' : ''}>
 <small>${two(i + 1)}</small><span>${EVENTS[id].name}</span><em>${format[id]}</em>
 ${icon('right', 'end')}</button>`,
    )
    .join('');
}
export function details(g) {
  return `${description(g)}
 <div class="takeoff">
 ${choice(g)}
 ${action('begin', begin[g.event])}
 </div>`;
}
export function events(g) {
  return `<section class="screen programme">
 <header class="bar"><div class="programme-exit">${link('back', 'back', '<span>Back</span>', 'aria-label="Back"')}${link('cards', 'cards', '<span>Lap cards</span>', 'aria-label="Lap cards" title="Lap cards"')}${link('moments', 'lens', '<span>Moments</span>', 'aria-label="Moments" title="Take the wheel in a recorded race"')}</div>${skyControl(g.p)}${surface(g.p)}${utilities(g.p)}</header>
 <section class="calendar">
 <h2>Events</h2>
 <div class="entries" aria-label="Events" role="group">${list(g)}</div>
 </section>
 <div class="dispatch">${details(g)}</div>
 <div class="links">
 <button data-act="course">${g.map.plot()}<span>Circuit guide</span></button>
 ${itemLink(g)}
 ${link('garage', 'garage', 'Garage')}
 </div>
 </section>`;
}
export function select(g, id, focused = true) {
  if (!programme.includes(id)) return;
  if (id === g.event && focused) {
    const target = g.dom.surface.querySelector('[data-act=begin]');
    if (g.nav.active) g.nav.focus(target);
    else g.act('begin');
    return;
  }
  g.event = id;
  if (id === 'trial' && !rivals(g).includes(g.p.rival)) g.p.rival = 1;
  g.drive?.showroom();
  g.render(false, 'select-' + id);
  g.audio.cue('tick');
  if (id === 'trial') target(g);
}
export async function target(g) {
  const id = g.p.rival;
  const { wet, braking } = g.p;
  if (id === 'solo') return;
  const needed = () =>
    g.scene === 'events' &&
    g.event === 'trial' &&
    g.p.rival === id &&
    g.p.wet === wet &&
    (id !== 'best' || braking === g.p.braking) &&
    !g.starting;
  try {
    const lap = await g.rival(id);
    if (!needed()) return;
    g.previewLap = { id, time: lap.duration, wet };
    const choice = g.dom.surface.querySelector('[data-step=rival]');
    const time = choice.querySelector('span') || document.createElement('span');
    time.textContent = timer(lap.duration);
    if (!time.parentNode) choice.append(time);
  } catch {
    if (needed()) g.toast('Couldn’t load this ghost. Choose another or drive solo.');
  }
}
export function cycleRival(g, d) {
  g.p.rival = advance(rivals(g), g.p.rival, d);
  g.write();
  target(g);
}

export function eventAction(g, name, node) {
  const id = node?.dataset?.event;
  if (name.startsWith('select-') && id) {
    select(g, id);
    return true;
  }
  if (name === 'begin') {
    g.folio?.follow(-1);
    if (g.event === 'nine') g.open('nine', 'begin');
    else g.launch(g.event);
    return true;
  }
  return false;
}
