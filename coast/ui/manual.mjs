import { head, navTabs } from './settings.mjs';
import { wheel, pedal } from './rigging.mjs';
import { action, bands, icon, link, tag } from './kit.mjs';
const methods = [
  {
    id: 'keys',
    name: 'Keyboard',
    icon: 'keyboard',
    main: ['A D / ← →', 'S / ↓', 'W / ↑'],
    copy: [
      ['Use item / swat', 'Space'],
      ['Handbrake', 'Shift'],
      ['Look back', 'B'],
      ['Reverse or drive', 'R'],
      ['Look left / right', 'Z X'],
      ['Shift down / up', 'Q E'],
      ['Change view', 'C'],
      ['Return to track', 'Backspace'],
      ['Racing line', 'L'],
      ['Pause', 'Esc / P'],
      ['Instruments', 'V'],
    ],
    tip: 'Tap to steer gently. Stop to reverse. T rewinds for practice. M mutes sound.',
  },
  {
    id: 'pad',
    name: 'Controller',
    icon: 'pad',
    main: ['LS / D-pad', 'LT', 'RT'],
    copy: [
      ['Use item / swat', 'A'],
      ['Handbrake', 'D-pad ↓'],
      ['Look back', 'B'],
      ['Reverse or drive', 'Y'],
      ['Look left / right', 'RS'],
      ['Shift down / up', 'LB RB'],
      ['Change view', 'X'],
      ['Return to track', 'View'],
      ['Pause', 'Menu'],
    ],
    tip: 'Press a button to connect. Squeeze the triggers for partial pressure. Stop before selecting reverse.',
  },
  {
    id: 'touch',
    name: 'Touch',
    icon: 'touch',
    main: ['Slide sideways', 'Hold', 'Hold'],
    copy: [
      ['Use item / swat', 'Paw'],
      ['Handbrake', 'Handbrake'],
      ['Look back', 'Mirror'],
      ['Reverse or drive', 'R / D'],
      ['Change view', 'Camera'],
      ['Shift in manual', '− / +'],
      ['Return to track', 'Pause'],
    ],
    tip: 'Slide down to ease up. Slide across to brake. Flick up from the throttle to use an item.',
  },
];
const channels = ['steer', 'brake', 'throttle'];
const labels = ['Steer', 'Brake', 'Accelerate'];
const method = (device) => methods.find((m) => m.id === device) || methods[0];
const cap = (s, touch) =>
  touch
    ? `<b>${s}</b>`
    : s
        .split(' ')
        .map((k) => (k === '/' ? '<i>or</i>' : tag(k)))
        .join('');

export function rig(m) {
  return `<div class="schematic${m ? '' : ' wired'}"${m ? '' : ' data-slide'}>${channels
    .map(
      (id, i) => `
 <div class="channel ${'ch-' + id}" ${m ? '' : `data-drive="${id}"`}>
  <div class="axis">${i ? pedal(id) : wheel}</div>
  <strong>${labels[i]}</strong>
  ${m ? `<span>${cap(m.main[i], m.id === 'touch')}</span>` : `<span class="gauge"><i></i></span><output data-amount="${id}">0%</output>`}
 </div>`,
    )
    .join('')}</div>`;
}
export function manual(g) {
  const m = method(g.method);
  const rallyTip = {
    keys: 'H opens the photo rally. Use WASD to aim, Q and E to zoom, Space to take the picture.',
    pad: 'Press the right stick to open the photo rally. Aim with the right stick and zoom with LB and RB.',
    touch: 'Tap the green camera to open a clue. Drag across the view to aim and pinch to zoom.',
  };
  return `<section class="screen book manual">
 ${head(g, 'Controls')}
 <div class="spread">
 <section class="index">
 <h2>Controls</h2>
 ${navTabs(methods, m.id, 'method')}
 <div class="end-pages">
 ${link('settings', 'tune', 'Settings')}
 ${action('inputs', 'Test inputs')}
 </div>
 </section>
 <div class="flip" data-scroll>
 <div class="binding">
 ${rig(m)}
 <dl>${m.copy.map(([label, key]) => `<div><dt>${label}</dt><dd>${cap(key, m.id === 'touch')}</dd></div>`).join('')}</dl>
 <div class="control-tip">${icon('info')}<p>${g.session?.race.mode === 'free' ? rallyTip[m.id] : m.tip}</p>${link('hardware', 'wheel', 'Wheel setup')}</div>
 </div>
 </div>
 </div>
 </section>`;
}
export function inputs(g) {
  const m = method(g.device);
  return `<section class="screen book inputs">
 ${head(g, 'Test inputs')}
 <section class="bench">
 <div class="select-rig"><h2>Test inputs</h2><p class="eyebrow">${bands}<span data-device>${m.name}</span></p></div>
 ${rig(null)}
 <div class="test-status">
 <div class="brake-test" data-drive="hand">${icon('hand')}<span>Handbrake</span><output data-amount="hand">0%</output></div>
 <p>Use your keys, a controller or the diagrams. The car stays still.</p>
 ${action('back', 'Done', 'data-default', 'ok')}
 </div>
 </section>
 </section>`;
}
export function meters(g) {
  const root = g.dom.surface,
    raw = g.controls.read();
  const active = root.querySelector('[data-device]'),
    id = method(g.device);
  const title = g.device === 'wheel' ? 'Wheel & pedals' : id.name;
  if (active.textContent !== title) active.textContent = title;
  readings(root, raw);
}
export function readings(root, raw) {
  for (const el of root.querySelectorAll('[data-amount]')) {
    const k = el.dataset.amount,
      a = raw[k];
    const text =
      (k === 'steer' && a < 0 ? 'L ' : k === 'steer' && a > 0 ? 'R ' : '') +
      Math.round(Math.abs(a) * 100) +
      '%';
    if (el.textContent === text) continue;
    el.textContent = text;
    if (k === 'hand') el.parentNode.classList.toggle('pulled', a > 0);
    el.parentNode.style.setProperty('--reading', String(a));
  }
}
