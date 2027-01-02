import { itemLink } from './items.mjs';
import { signature, cuffs } from './identity.mjs';
import { icon, button, link, keyLine, distance } from './kit.mjs';
import { LEVELS } from '../core/race.mjs';
import { conditions } from '../view/weather.mjs';
export const canExpand = () =>
  !!(globalThis.document?.fullscreenEnabled || globalThis.document?.webkitFullscreenEnabled);
export const isFull = () =>
  !!(globalThis.document?.fullscreenElement || globalThis.document?.webkitFullscreenElement);
export function skyControl(p) {
  const name = conditions[p.sky].name;
  return `<div class="climate" aria-label="Time of day" role="group">
  ${button('prev-sky', 'left', 'Previous light')}
  <button data-act="sky" title="Change time of day" aria-label="${name}, change time of day" data-step="sky">${icon(p.sky)}<span>${name}</span></button>
  ${button('next-sky', 'right', 'Next light')}
  </div>`;
}
export function muteButton(p) {
  return button('mute', p.muted ? 'mute' : 'volume', p.muted ? 'Unmute sound (M)' : 'Mute sound (M)');
}
export function sizeButton() {
  return canExpand()
    ? button('full', isFull() ? 'small' : 'full', isFull() ? 'Exit full screen (F)' : 'Full screen (F)')
    : '';
}
export function utilities(p, settings = true, extra = '') {
  return `<nav class="tools" aria-label="Options">${extra}${muteButton(p)}${settings ? button('settings', 'tune', 'Settings') : ''}${sizeButton()}</nav>`;
}
export function homeHints(g) {
  const mobile = g.device === 'touch',
    pad = g.device === 'pad';
  const pairs = pad
    ? [['LS', 'Steer'], ['RT', 'Throttle'], ['LT', 'Brake'], ...(g.p.items ? [['A', 'Item']] : [])]
    : [['A D', 'Steer'], ['W', 'Throttle'], ['S', 'Brake'], ...(g.p.items ? [['Space', 'Item']] : [])];
  if (g.device === 'wheel')
    return `<div class="hints"><span class="key">Wheel &amp; pedals</span>${link('controls', 'wheel', 'Controls')}${itemLink(g)}</div>`;
  return `<div class="hints">${mobile ? '' : keyLine(pairs)}${link('controls', pad ? 'pad' : 'wheel', 'Controls')}${itemLink(g)}</div>`;
}
export function home(g) {
  const { p, road } = g;
  return `<div class="welcome screen">
  <header class="bar">
    <a class="brand" href="index.html" aria-label="Back to Kimi’s website">${signature}</a>
    ${skyControl(p)}
    ${surface(p)}
    ${utilities(p)}
  </header>
  <section class="opening">
    <div class="title">
      <p class="eyebrow"><img src="assets/kimi-77.svg" width="336" height="172" alt="No. 77"> San Francisco</p>
      <h1>Kimi’s <span>Grand Prix</span></h1>
    </div>
    <div class="launch">
      <button class="action start" data-act="sprint" data-default>
        <span>Start Sprint<small>1 lap <i></i><span class="field-size">${p.wet ? 'Wet' : p.items ? 'Items' : '6 cars'}</span> <i></i> ${LEVELS[p.level]}</small></span>
        ${cuffs}${icon('arrow', 'end')}
      </button>
      <div class="launch-links">
      ${link('events', 'race', 'Events')}
      ${link('garage', 'garage', 'Garage')}
      </div>
    </div>
  </section>
  <footer class="base">
    ${homeHints(g)}
    <button class="stamp" data-act="course" aria-label="Explore the circuit">
      ${g.map.plot()}<span>${distance(road.length, p.imperial)}<small>${distance(road.length - road.gravel, p.imperial)} gravel</small></span>
    </button>
  </footer>
  </div>`;
}

export function surface(p) {
  return `<button class="surface" data-act="wet" aria-label="Wet road" aria-pressed="${p.wet}" title="${p.wet ? 'Switch to dry road' : 'Drive in the rain'}">${icon('rain')}<span>Rain</span><i></i></button>`;
}
