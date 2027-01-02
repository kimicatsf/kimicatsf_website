// The elevation strip starts at the timing beam. The map keeps the
// artwork's upper-left origin so the two original paths need no transform.
import { LESSONS, course } from '../core/lessons.mjs';
import { targets, MEDALS } from '../core/club.mjs';
import { referenceRun } from '../practice.mjs';
import { action, back, bands, link, unit, timer, rate, distance, two, button, chequer } from './kit.mjs';
import { skyControl, utilities } from './home.mjs';
import { towns, ink } from './vignettes.mjs';

const names = [
  ['Presidio', 182, 25],
  ['Fort Point', 319, 0],
  ['The Bluffs', 257, 106],
  ['Ferry Building', 236, 211],
  ['Oscar Tunnel', 144, 164],
  ['Point Bonita', -16, 166],
  ['Headlands', -9, 89],
  ['Cliff Road', -23, 19],
  ['Alamo Square', 54, 30],
];
const pins = [1025, 1349, 1820, 2277, 2573, 3106, 3564, 4010, 496];
const written = (x, y, text, cls = 'district') => `<text x="${x}" y="${y}" class="${cls}">${text}</text>`;
function arrow(road, map, s) {
  const [x, y] = map.point(s),
    f = road.frame(s);
  const angle = (Math.atan2(f.fz, f.fx) * 180) / Math.PI;
  return `<path d="M-2 -3.1 2.6 0-2 3.1" stroke-width="1.6" stroke="var(--milk)" fill="none" transform="translate(${x} ${y}) rotate(${angle})"/>`;
}
const rosette = `<path d="M-72-7l8-16 8 16-8-3Z M-64-23v13l-8 3Z" fill-rule="evenodd" stroke="var(--sable)" fill="var(--sable)" stroke-width=".85"/>${written(-64, 1, 'N', 'azimuth')}`;
const flag = `<g transform="translate(204 59) rotate(-6)">
 <path d="M0 0v-19" stroke="var(--milk)" stroke-width="2.2"/>
 <path d="M0 0v-19" stroke="var(--sable)" stroke-width="1.2"/>
 <path d="M0-18h14v10.5H0Z" fill="var(--milk)" stroke-width=".75" stroke="var(--sable)"/>
 <path d="M0-18h3.5v3.5H0Zm7 0h3.5v3.5H7Zm-3.5 3.5H7v3.5H3.5Zm7 0H14v3.5h-3.5ZM0-11h3.5v3.5H0Zm7 0h3.5v3.5H7Z" fill="var(--sable)"/>
 </g>`;

function mark(g, id, active) {
  const [x, y] = id === 1 ? [334, 49] : g.map.point(pins[id]);
  const medal = g.journal.grades(g.p.wet)[id],
    stamp = medal ? ', ' + MEDALS[medal] : '';
  const title = 'Run ' + (id + 1) + ', ' + LESSONS[id].name + stamp;
  return `<button class="map-point" data-act="mark-${id}" data-run="${id}" data-grade="${medal}" aria-pressed="${active === id}" title="${title}" aria-label="${title}" style="left:${(100 * (x + 88)) / 458}%;top:${(100 * (y + 34)) / 280}%"><span>${id + 1}</span></button>`;
}

// The guide crop and the public 860 px profile share a photograph.
// Transform only the image rectangle. Keep both the fur and the race
// spline intact so a player can hide the road to check the fit.
const portrait =
  '<image x="-301.876" y="-334.669" width="788.475" height="788.615" preserveAspectRatio="none" href="assets/about/tattoo.webp"/>';

function plate(g, current) {
  const { map, road } = g;
  const selected = current ? map.trace(current.from, current.from + current.length) : '';
  const over = current
    ? `<path class="section-under" d="${selected}"/><path class="section-road" d="${selected}"/>
 ${map.pin(current.from, 'in', 4.1)}${map.pin(current.to, 'out', 4.1)}
 ${arrow(road, map, current.from + current.length * 0.23)}`
    : '';
  const active = current?.id;
  const nameset = names
    .map(([n, x, y], i) => written(x, y, n, 'district' + (active === i ? ' here' : '')))
    .join('');
  return `<div class="plate" data-active="${!!current}" data-ink="${!!g.showMark}" data-photo="${g.showMark === 'fur'}">
 <svg class="atlas" viewBox="-88 -34 458 280" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">
 <g class="land">
 ${towns}
 <path class="edge" d="${map.asphalt} ${map.dirt}"/>
 <path class="paved" d="${map.asphalt}"/>
 <path class="chip" d="${map.dirt}"/>
 <path class="stone" d="${map.dirt}"/>
 ${[780, 1135, 1656, 2055, 2420, 2850, 3380, 3790, 194].map((s) => arrow(road, map, s)).join('')}
 ${rosette}
 ${nameset}
 ${flag}
 <path d="M314 36 334 49" stroke="var(--sable)" stroke-width="1.14"/>
 ${over}
 </g>
 <g class="drawing" fill="var(--sable)">${ink}</g>
 <g class="portrait">${portrait}</g>
 <g class="overlay">
 <path class="paved" d="${map.asphalt}"/>
 <path class="chip" d="${map.dirt}"/>
 <path class="stone" d="${map.dirt}"/>
 </g>
 </svg>
 <button class="reveal" data-act="trace" aria-pressed="true" aria-label="Trace the lap on Kimi’s cheek"><span>Hide line</span></button>
 <div class="pegs" ${g.showMark ? 'inert' : ''}>${pins.map((_, id) => mark(g, id, active)).join('')}</div>
 </div>`;
}

const height = (y, imperial) => Math.round(y * (imperial ? 3.28084 : 1)) + (imperial ? ' ft' : ' m');
export function elevation(road) {
  const n = 446;
  let low = Infinity,
    high = 0,
    climb = 0,
    last = 0;
  let line = '';
  for (let i = 0; i <= n; i++) {
    const level = road.frame(road.start + (i * road.length) / n).y;
    low = Math.min(low, level);
    high = Math.max(high, level);
    if (i) climb += Math.max(0, level - last);
    line += (i ? ' ' : 'M') + i + ' ' + (35 - level * 0.55).toFixed(1);
    last = level;
  }
  return { low, high, climb, line, n };
}
function section(g, leg) {
  const { p, road } = g;
  const { low, high, n, line } = (g.grade ??= elevation(road));
  const x = (d) => (d / road.length) * n;
  const from = x(road.gravel - road.start),
    width = x(road.length - road.gravel);
  const fill = leg
    ? `<rect x="${x(leg.start)}" y="0" width="${x(leg.length)}" height="35" fill="#deb237" opacity=".38"/>`
    : '';
  return `<div class="profile">
 <span>${height(low, p.imperial)} – ${height(high, p.imperial)}</span>
 <svg viewBox="0 0 ${n} 36" fill="none" preserveAspectRatio="none" aria-label="Elevation profile" role="img">
 ${fill}
 <path d="M0 35H${n}" stroke="var(--sable)" stroke-width="1"/>
 <path d="${line}V35H0Z" fill="#bbceaf"/>
 <path d="${line}" stroke="var(--sable)" stroke-linejoin="round" stroke-width="1.67"/>
 <clipPath id="connector"><rect x="${from}" width="${width}" height="36"/></clipPath>
 <path d="${line}" stroke="#ad431f" stroke-width="2.8" stroke-linejoin="round" clip-path="url(#connector)"/>
 </svg>
 </div>`;
}

const artworkTip = (g) =>
  g.showMark === 'fur'
    ? 'Hide the line and look for the soft brown curve on the left.'
    : g.showMark
      ? 'The gold line follows the two dark strokes of Kimi’s mark.'
      : 'Pick a number to practice, or tap Photo to see Kimi’s cheek.';
const stripeLabel = (g) => (g.showMark === true ? 'Map' : 'Stripes');
const photoLabel = (g) => (g.showMark === 'fur' ? 'Map' : 'Photo');
function key(g) {
  return `<div class="key-to-map">
 <span class="road-key">Asphalt</span><span class="road-key dirt">Gravel</span>
 <div class="layers">
 <button data-act="ink" class="ink" aria-pressed="${g.showMark === true}">
 <svg fill="currentColor" viewBox="0 0 344 220" aria-hidden="true">${ink}</svg><span>${stripeLabel(g)}</span></button>
 <button data-act="cheek" class="ink" aria-pressed="${g.showMark === 'fur'}">
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2Z"/><circle cx="12" cy="12.5" r="4.6"/></svg><span>${photoLabel(g)}</span></button>
 </div></div>`;
}
function showTrace(root, visible) {
  const mask = root.querySelector('.reveal');
  root.querySelector('.plate').classList.toggle('bare', !visible);
  mask.setAttribute('aria-pressed', String(visible));
  mask.querySelector('span').textContent = visible ? 'Hide line' : 'Trace lap';
}
export function legend(g) {
  const { p, road } = g;
  const u = (m) => distance(m, p.imperial);
  return `<div class="binder guide-notes">
 <div><p class="eyebrow">${bands} San Francisco</p><h2>Coast Circuit</h2></div>
 <p class="explain">Kimi’s stripes meet at Fort Point. The gravel follows the faint curl under his eye all the way back to town.</p>
 <dl class="run-specs">
 <div><dt>One lap</dt><dd>${u(road.length)}</dd></div>
 <div><dt>Asphalt</dt><dd>${u(road.gravel)}</dd></div>
 <div><dt>Gravel</dt><dd>${u(road.length - road.gravel)}</dd></div>
 </dl>
 <div class="start-run">
 <p class="instructions">${artworkTip(g)}</p>
 ${action('nine', 'Practice Nine Lives', 'data-default')}
 ${link('sprint', 'race', 'Start Sprint')}
 </div>
 </div>`;
}
export function medals(times, tier, pb) {
  return `<dl class="medals">
 ${[3, 2, 1, 0].map((i) => `<div data-grade="${i}" class="${tier === i && tier ? 'won' : ''}"><dt>${i ? '<i></i>' + MEDALS[i] : 'Best'}</dt><dd>${i ? (times ? timer(times[i], true) : '…') : timer(pb || undefined, true)}</dd></div>`).join('')}
 </dl>`;
}
function brief(g, leg) {
  const { p, journal } = g,
    id = p.lesson;
  const trace = g.school ? referenceRun(g.school, leg).trace : null;
  const rolling = id && trace ? rate(trace.at(0).speed, p.imperial) + ' ' + unit(p.imperial) : '';
  const start = id ? 'Rolling start' : 'Standing start';
  const best = journal.best({ gp: true, leg, wet: p.wet }, p.braking);
  const metres = p.imperial ? distance(leg.length, true) : Math.round(leg.length) + ' m';
  return `<div class="binder lesson">
 <div class="run-nav">
 ${button('run-prev', 'left', 'Previous run')}
 <button data-act="run-next" data-step="lesson" class="run-count">Nine Lives <span>${two(id + 1)} / 09</span></button>
 ${button('run-next', 'right', 'Next run', '', 'data-key="run-right"')}
 </div>
 <div class="this-run">
 <p class="eyebrow">${bands} ${p.wet ? 'Rain · ' : ''}${leg.focus}</p>
 <h2>${leg.name}</h2>
 <small class="mileage">${metres} <i></i> ${start} ${rolling ? ' · ' + rolling : ''}</small></div>
 <p class="explain">${p.wet ? leg.rain : leg.tip}</p>
 ${medals(trace && targets(trace.duration), journal.grades(p.wet)[id], best?.time || null)}
 <div class="start-run">
 <p class="instructions">${g.p.braking ? 'Brake coach on. ' : ''}Stay on the road and clear of barriers.</p>
 ${action('run', 'Start run ' + (id + 1), 'data-default')}
 </div>
 </div>`;
}

export function atlas(g) {
  const leg = g.scene === 'nine' ? course(g.road, g.p.lesson) : null;
  return `<section class="screen folio">
 <header class="bar">${back()}<span class="volume">${chequer} Circuit guide</span>${skyControl(g.p)}${utilities(g.p, false)}</header>
 <div class="paper">
 <div class="map-area">${plate(g, leg)}${key(g)}${section(g, leg)}</div>
 </div>
 <div class="race-notes" data-scroll>${leg ? brief(g, leg) : legend(g)}</div>
 </section>`;
}
export function atlasAction(g, name, node) {
  if (name === 'run') g.launch('nine');
  else if (name === 'run-prev' || name === 'run-next') g.cycle('lesson', name === 'run-prev' ? -1 : 1);
  else if (name === 'trace') {
    const root = g.dom.surface;
    showTrace(root, root.querySelector('.plate').classList.contains('bare'));
    g.audio.cue('tick');
  } else if (name === 'ink' || name === 'cheek') {
    const root = g.dom.surface;
    const plate = root.querySelector('.plate');
    const next = name === 'ink' ? true : 'fur';
    g.showMark = g.showMark === next ? false : next;
    plate.dataset.ink = String(!!g.showMark);
    plate.dataset.photo = String(g.showMark === 'fur');
    showTrace(root, true);
    root.querySelector('.pegs').toggleAttribute('inert', !!g.showMark);
    for (const [id, layer, label] of [
      ['ink', true, stripeLabel],
      ['cheek', 'fur', photoLabel],
    ]) {
      const key = root.querySelector(`[data-act="${id}"]`);
      key.setAttribute('aria-pressed', String(g.showMark === layer));
      key.querySelector('span').textContent = label(g);
    }
    const tip = root.querySelector('.guide-notes .instructions');
    if (tip) tip.textContent = artworkTip(g);
    g.audio.cue('tick');
  } else if (name.startsWith('mark-')) {
    const i = Number(node?.dataset?.run);
    if (!LESSONS[i]) return false;
    g.p.lesson = i;
    g.showMark = false;
    g.write();
    if (g.scene === 'course') g.open('nine', name);
    else {
      g.render(true, name);
      g.audio.cue('tick');
    }
  } else return false;
  return true;
}
export async function prepareRuns(g) {
  const wet = g.p.wet;
  if (g.school && g.school.tape.options.wet === wet) return;
  g.school = null;
  try {
    const target = await g.rival(2);
    if (g.p.wet !== wet) return;
    g.school = target;
    if (g.scene === 'nine' && !g.starting) g.render(true);
  } catch {
    if (g.scene === 'nine') g.toast('Couldn’t load the reference lap. Check your connection.');
  }
}
