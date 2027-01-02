import { curves } from '../core/bench.mjs';
import { FINISHES } from '../core/club.mjs';
import { METRICS } from '../core/rig.mjs';
import { LAUNCH_RPM } from '../core/power.mjs';
import { action, button, icon, bands, roll, two } from './kit.mjs';
import { utilities, skyControl } from './home.mjs';
import { rack } from './paints.mjs';
import { KITTEN, steers, turns, LOOKS as views } from '../core/options.mjs';
const spec = curves(true);
export const plotX = (rpm) => (rpm / 8000) * 320;
const point = (rpm, ratio) => plotX(rpm).toFixed(1) + ' ' + (83 - 77 * ratio).toFixed(1);
const curve = (k) =>
  'M' +
  spec.trace
    .map((q) => point(q.rpm, k === 'watts' ? q.watts / spec.peak.watts : q.torque / spec.boost.torque))
    .join(' ');
const graph = `<svg viewBox="0 0 320 88" preserveAspectRatio="none" aria-label="Full boost, each curve as a fraction of its own peak. Torque peaks at ${spec.boost.rpm} RPM and power at ${spec.peak.rpm} RPM" role="img">
 <g class="graticule">
 ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<path d="M${i * 40} 1v85"/>`).join('')}
 <path d="M0 8h320M0 33h320M0 58h320M0 83h320"/>
 </g>
 <path d="${curve('watts')}V83H${plotX(spec.trace[0].rpm)}Z" fill="var(--foam)" opacity=".102"/>
 <g fill="none" stroke-linejoin="round" stroke-width="2.38">
 <path d="${curve('torque')}" stroke="var(--honey)"/>
 <path d="${curve('watts')}" stroke="var(--foam)"/>
 </g>
 <circle fill="var(--honey)" r="3.6" cx="${plotX(spec.boost.rpm)}" cy="6"/>
 <circle fill="var(--foam)" r="3.6" cx="${plotX(spec.peak.rpm)}" cy="6"/>
 <path data-needle d="M0 2V83" stroke="var(--milk)" opacity=".84" stroke-width="1.2" stroke-dasharray="3 2"/>
 </svg>
 <div class="rpm-axis"><span>RPM</span>${[2, 4, 6, 8].map((i) => `<span>${i}000</span>`).join('')}</div>`;

export function figures(imperial) {
  const { peak, boost } = spec;
  return {
    hp: Math.round(peak.watts / (imperial ? 745.699872 : 1000)) + (imperial ? ' hp' : ' kW'),
    twist: Math.round(boost.torque * (imperial ? 0.737562149 : 1)) + (imperial ? ' lb-ft' : ' Nm'),
    mass:
      Math.round(METRICS.mass * (imperial ? 2.20462262185 : 1)).toLocaleString('en-US') +
      (imperial ? ' lb' : ' kg'),
  };
}

function sheet(g) {
  const { hp, twist, mass } = figures(g.p.imperial);
  return `<div class="sheet">
 <h3>2.0 L turbo inline-four</h3>
 <p class="driveline">6-speed sequential <i></i> Rear-wheel drive</p>
 <div class="plot" title="Power and torque as a percentage of peak at full boost">${graph}</div>
 <dl>
 <div><dt>Power</dt><dd>${hp}</dd><small>${spec.peak.rpm} RPM</small></div>
 <div><dt>Torque</dt><dd>${twist}</dd><small>${spec.boost.rpm} RPM</small></div>
 <div><dt>Mass</dt><dd>${mass}</dd></div>
 </dl>
 <div class="test">
 <p>Launch control holds the engine near ${LAUNCH_RPM.toLocaleString('en-US')} RPM on the grid.</p>
 <button data-act="rev" data-default class="action rev"><span>Hold to rev</span><span data-reading aria-hidden="true">${g.drive?.exhibit.session.race.player.engine.rpm.toFixed(0) ?? '—'} RPM</span></button>
 </div>
 </div>`;
}
function options(g) {
  const { paint, journal } = g;
  const { name, story, goal } = FINISHES[paint];
  const chosen = paint === journal.scheme;
  const locked = !journal.data.available[paint];
  const step =
    paint === 6
      ? 'Start item Sprint'
      : paint === 5
        ? 'Choose a run'
        : paint === 3
          ? 'Chase Sunny'
          : 'Start Sprint';
  const apply = chosen ? 'Keep livery' : 'Use livery';
  return `<div class="coat">
 <div class="sample-heading">
 <h3>${name}</h3><span>${two(paint + 1)} / ${two(FINISHES.length)}</span>
 </div>
 ${rack(g)}
 <p class="story">${story}</p>
 <div class="requirements">
 ${locked ? `<small>${icon('lock')}${goal}</small>` : `<small>${icon(chosen ? 'ok' : 'wheel')}${chosen ? 'On the car' : 'Ready to fit'}</small>`}
 ${locked ? action('earn', step) : action('fit', apply, '', chosen ? 'ok' : 'arrow')}
 </div></div>`;
}
function gestures(g) {
  const { look, device } = g;
  const text =
    device === 'touch'
      ? 'Drag to turn · Pinch to zoom'
      : device === 'pad'
        ? 'Right stick to turn'
        : 'Drag to turn · Scroll to zoom';
  if (steers(look)) {
    const prompt =
      device === 'pad'
        ? 'Right stick to steer'
        : device === 'touch'
          ? 'Drag to steer'
          : 'Drag or use A and D to steer';
    return `<div class="gestures"><small>${prompt}</small><b class="rack" title="Steering wheel angle">${icon('wheel')}<span data-deflection>0°</span></b></div>`;
  }
  const label = look === KITTEN ? 'Pet Kimi' : turns(look) ? text : '';
  return `<div class="gestures">
 ${look === KITTEN ? `<button class="link" data-act="pet" aria-label="Pet Kimi">${icon('paws')}<span>${label}</span></button>` : turns(look) ? `<small>${label}</small>${button('straighten', 'restart', 'Reset camera')}` : ''}
 </div>`;
}

export function garage(g) {
  const { p, look, technical } = g;
  return `<section class="screen shop" data-look="${look}" ${turns(look) ? 'data-turns' : steers(look) ? 'data-steers' : look === KITTEN ? 'data-kitten' : ''}>
 <div class="turntable" data-orbit></div>
 <header class="bar"><button class="link" data-act="back" aria-label="Back">${icon('back')}<span>Back</span></button>${skyControl(p)}${utilities(p, false, button('photo', 'camera', 'Garage photos (O)'))}</header>
 <section class="build">
 <div class="shop-title">
 <p class="eyebrow">${bands} Kimi Sport &nbsp; / &nbsp; No. 77</p>
 <h2>Garage</h2></div>
 <nav class="drawer" aria-label="Garage">
 <button data-act="coats" aria-pressed="${!technical}">Liveries</button>
 <button data-act="tech" aria-pressed="${!!technical}">Engine</button>
 <button data-act="pounce" title="Race Kimi to the crinkle ball" aria-label="Play Kimi at Lights out">${icon('ball')}Play Kimi</button>
 </nav>
 ${technical ? sheet(g) : options(g)}
 </section>
 <div class="show-tools">
 ${gestures(g)}
 <div class="choose-view">
 ${button('previous-look', 'left', 'Previous view')}
 <button class="look" data-act="look" data-step="look" title="Change view">
 ${icon('eye')}<span>${views[look]}</span></button>
 ${button('next-look', 'right', 'Next view')}
 </div>
 </div></section>`;
}
export function lookAt(g, step) {
  g.look = roll(g.look + step, views.length);
  g.drive?.showroom();
  g.render(true);
  g.audio.cue('tick');
}
export function swatch(g, i) {
  if (!FINISHES[i] || g.paint === i) return;
  g.paint = i;
  g.drive?.showroom();
  g.render(false, 'paint-' + i);
  g.audio.cue('tick');
}
export function pet(g, s = 1) {
  g.drive?.exhibit.pet(s);
  g.audio.cue('purr');
  g.studio.wake();
}
export function garageAction(g, name, node) {
  if (name === 'coats' || name === 'tech') {
    g.technical = name === 'tech';
    g.render(true, name);
    g.audio.cue('tick');
  } else if (name === 'look' || name === 'camera' || name === 'next-look' || name === 'previous-look')
    lookAt(g, name === 'previous-look' ? -1 : 1);
  else if (name.startsWith('paint-')) {
    const id = Number(node?.dataset.paint);
    if (g.nav.active && g.paint === id)
      g.nav.focus(g.nav.prefer(g.journal.data.available[id] ? 'fit' : 'earn'));
    else swatch(g, id);
  } else if (name === 'fit') {
    if (!g.journal.choose(g.paint)) return;
    g.audio.cue('confirm');
    const applied = g.paint;
    g.back();
    g.toast(FINISHES[applied].name + ' fitted.', 1480);
  } else if (name === 'earn') {
    if (g.paint === 5) {
      g.p.lesson = Math.max(0, g.journal.collection.indexOf(0));
      g.write();
      g.open('nine', 'earn');
    } else {
      if (g.paint === 3) {
        g.p.rival = 1;
        g.write();
      }
      if (g.paint === 6) g.launch('sprint', undefined, true);
      else g.launch(g.paint === 3 ? 'trial' : 'sprint');
    }
  } else if (name === 'pet') pet(g);
  else if (name === 'straighten') {
    g.drive?.exhibit.reset();
    g.studio.wake();
    g.audio.cue('tick');
  } else if (name === 'rev') g.studio.blip();
  else return false;
  return true;
}
