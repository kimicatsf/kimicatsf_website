import { ITEMS, PARRY, YARN } from '../core/pickups.mjs';
import { RATE } from '../core/step.mjs';
import { sat } from '../core/math.mjs';
import { charm } from './charms.mjs';
import { back, bands } from './kit.mjs';

export function itemLink(g, paused = false) {
  const state = paused ? '' : g.p.items ? ' on' : ' off';
  return `<button class="link item-link" data-act="items" aria-label="Race items${state}. Open item guide" title="Race items and swat practice">
  ${charm(YARN)}<span>Items${state}</span></button>`;
}
function toggle(p) {
  return `<button class="surface item-switch" data-act="arm" aria-pressed="${p.items}" aria-label="Race with items">
   ${charm(YARN)} Items ${p.items ? 'on' : 'off'} <i></i>
  </button>`;
}
const tips = [
  'Press Space to use an item or swat.',
  'Press A to use an item or swat.',
  'Tap the item or flick up from the throttle to use it.',
];

export function items(g) {
  const { p, device } = g;
  const help = tips[device === 'pad' ? 1 : device === 'touch' || p.touch === 'on' ? 2 : 0];
  return `<section class="screen book glovebox">
   <header class="bar">${back()}${g.session ? '' : toggle(p)}</header>
   <div class="kit-page" data-scroll>
    <section class="kit-title">
      <p class="eyebrow">${bands} Sprint &amp; Grand Prix</p>
      <h2>Race items</h2>
      <p>Drive through one of three pins. Use it before you collect another. <strong>${help}</strong></p>
    </section>
    <ul class="item-list">
    ${ITEMS.slice(1)
      .map(
        ({ name, tip, id, color }) => `<li style="--tint:${color}">
     <div class="pin-face">${charm(id)}</div>
     <div><h3>${name}</h3><p>${tip}</p></div>
    </li>`,
      )
      .join('')}
    </ul>
    <div class="batting">
     <div><h3>Swat practice</h3>
     <p>With an empty slot, bat yarn back just before it hits. Try it when the ball reaches the green.</p></div>
     <button class="bat-lane" data-act="practice-swat" aria-label="Practice swatting yarn" data-default>
       <span class="bat-streak"><i></i><b>${charm(0)}</b><em>${charm(YARN)}</em></span>
       <span class="bat-action" role="status">Try a swat</span>
     </button>
    </div>
   </div>
 </section>`;
}
// Isolated timing practice. The interval matches the live game's window
// exactly. No race state, timers or inventory survive leaving this screen.
export const swatWindow = (1000 * PARRY) / RATE;
export function practice(g, now = performance.now()) {
  const node = g.dom.surface.querySelector('.bat-lane');
  if (!node) return;
  const label = node.querySelector('.bat-action');
  const drill = g.drill;
  if (!drill || drill.result) {
    const reps = (drill?.reps || 0) + 1;
    const duration = 1775 - ((reps * 293) % 590);
    g.drill = { node, label, start: now, duration, reps, streak: drill?.streak || 0 };
    node.style.setProperty('--zone', (swatWindow / duration) * 100 + '%');
    node.dataset.result = '';
    label.textContent = 'Get ready';
    g.audio.cue('tick');
    fly(g, now);
  } else {
    const dt = now - drill.start - drill.duration;
    const good = dt >= -swatWindow && dt <= 0;
    drill.result = good ? 'return' : dt < 0 ? 'early' : 'late';
    drill.end = now;
    drill.at = sat(-dt / drill.duration);
    drill.streak = good ? drill.streak + 1 : 0;
    const result = good
      ? drill.streak > 1
        ? drill.streak + ' in a row!'
        : 'Batted back!'
      : dt < 0
        ? 'Too early'
        : 'Too late';
    label.textContent = result + ' · Again';
    node.dataset.result = drill.result;
    g.audio.cue(good ? 'confirm' : 'close');
  }
}

export function fly(g, now) {
  const d = g.drill;
  if (!d) return;
  const { node, start, result, duration } = d;
  if (!node.isConnected) {
    g.drill = null;
    return;
  }
  let left = sat(1 - (now - start) / duration);
  if (!result) {
    if (now > start + duration) {
      practice(g, now);
      return;
    }
    if (!d.aim && now >= start + duration - swatWindow) {
      d.label.textContent = 'Swat now!';
      d.aim = true;
      node.dataset.result = 'near';
    }
  } else {
    if (d.rest) return;
    const t = sat((now - d.end) / 423);
    left = result === 'return' ? d.at + t * (1 - d.at) : d.at;
    if (t === 1) d.rest = true;
  }
  if (g.p.reduced) left = result === 'return' ? 1 : !result && d.aim ? 0 : 1;
  node.style.setProperty('--run', left * 100 + '%');
  node.style.setProperty('--spin', left * 545 + 'deg');
}
export function itemAction(g, name) {
  if (name === 'practice-swat') return practice(g);
  if (name !== 'arm' || g.session) return;
  g.p.items = !g.p.items;
  g.write();
  g.audio.cue('tick');
  g.updateButton('arm', toggle(g.p));
  g.toast(g.p.items ? 'Sprint and Grand Prix with items' : 'Sprint and Grand Prix without items', 1690);
}
