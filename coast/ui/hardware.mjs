import { Calibration, WheelInput, devices, switches } from '../core/calibration.mjs';
import { storage } from '../saves.mjs';
import { action, back, bands, link, icon, safe } from './kit.mjs';
import { utilities } from './home.mjs';
import { rig, readings } from './manual.mjs';

const names = {
  upshift: 'Shift up',
  downshift: 'Shift down',
  hand: 'Handbrake',
  fire: 'Use item / swat',
  back: 'Look back',
  camera: 'View',
  reverse: 'Reverse',
  pause: 'Pause',
};
const directions = {
  left: ['Turn left', 'Turn to your preferred left limit, then bring the wheel back to center.'],
  right: ['Turn right', 'Go to the opposite limit, then return to center.'],
  throttle: ['Accelerate', 'Press the accelerator all the way down and slowly release it.'],
  brake: ['Brake', 'Press the brake as hard as you want for full braking, then release it.'],
};
const storageKey = 'kimi.coast.wheel.1';
export function loadSetup() {
  try {
    return JSON.parse(storage()?.getItem(storageKey) || 'null');
  } catch {
    return null;
  }
}
function save(value) {
  const area = storage();
  if (!area) return false;
  try {
    if (value) area.setItem(storageKey, JSON.stringify(value));
    else area.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}
function controls(sheet) {
  const c = sheet.capture;
  if (c?.button) {
    return `<p class="eyebrow">${bands} Button assignment</p>
    <h2>${names[c.button]}</h2>
    <p>${c.button === 'hand' ? 'Pull and release a handbrake or press a button.' : 'Press and release the button or paddle to use.'} Assigning it here replaces its previous action.</p>
    <div class="rig-actions">${action('abort-bind', 'Cancel', 'data-default', 'back')}
     ${sheet.draft[c.button] ? link('clear-bind', 'remove', 'Remove binding') : ''}</div>`;
  }
  if (c) {
    const [name, note] = directions[c.step];
    return `<p class="eyebrow">${bands} Calibration &nbsp; ${c.index + 1} / 4</p><h2>${name}</h2><p>${note}</p>
     <div class="rig-actions">${link('stop-setup', 'back', 'Stop calibration')}</div>`;
  }
  if (sheet.removing)
    return `<p class="eyebrow">${bands} Wheel &amp; pedals</p><h2>Forget setup?</h2><p>This removes the wheel and pedal assignments saved in this browser.</p>
  <div class="rig-actions">${action('keep-setup', 'Cancel', 'data-default', 'back')}${link('forget', 'remove', 'Forget setup')}</div>`;
  const start = `<button data-act="calibrate" class="action" data-default><span>Calibrate</span>${icon('arrow', 'end')}</button>`;
  if (!sheet.draft)
    return `<p class="eyebrow">${bands} Driving controls</p>
 <h2>Wheel &amp; pedals</h2>
 <p>Connect the wheel and pedals. Press a button on each device or move its controls. Center the wheel and release both pedals before starting.</p>
 <div class="rig-actions">${start}</div>`;
  return `<p class="eyebrow">${bands} Wheel &amp; pedals</p><h2>${sheet.dirty ? 'Check travel' : 'Your setup'}</h2>
  <p>Test each control here. Steering follows the range you set. Use the buttons below the pedals to assign paddles and switches.</p>
  <div class="rig-actions">${action('apply-setup', sheet.dirty ? 'Save setup' : 'Done', 'data-default', 'ok')}
   <div>${link('calibrate', 'restart', 'Recalibrate')}${sheet.original ? link('forget-setup', 'remove', 'Forget') : ''}</div></div>`;
}
function bindings(sheet) {
  return `<div class="assignments" role="group" aria-label="Optional buttons">
 ${switches
   .map((name) => {
     const info = sheet.draft[name];
     const caption = info ? (info.key === 'axis' ? 'Axis ' : 'B') + (info.channel + 1) : 'Assign';
     return `<button data-act="bind-${name}" aria-label="${names[name]}, ${caption}">${names[name]}<span>${caption}</span></button>`;
   })
   .join('')}
 </div>`;
}
export function hardware(g) {
  const sheet = g.wheels;
  const c = sheet.capture;
  const check = !!sheet.draft && !c && !sheet.removing;
  return `<section class="screen book hardware">
 <header class="bar">${back(sheet.dirty ? 'Discard' : 'Back')}${utilities(g.p, false)}</header>
 <div class="rig-bench flip" data-scroll>
 <div class="rig-layout">
 <div class="rig-read" aria-live="polite">${controls(sheet)}
 <p class="hardware-status" role="status"></p></div>
 <div class="rig-kit" data-calibrating="${c?.step || ''}">
 ${rig(null)}
 ${
   check
     ? bindings(sheet)
     : `<div class="rig-devices">
 <div data-ports></div>
 <p>${c ? 'Use one control at a time. Keep the wheel centered while testing the pedals.' : 'Only devices your browser exposes as game controllers can connect. Settings stay in this browser. Wheel force feedback is unavailable.'}</p>
 </div>`
 }
 </div>
 </div>
 </div>
 </section>`;
}

const quiet = { steer: 0, brake: 0, throttle: 0 };

export class WheelSetup {
  constructor(g) {
    this.g = g;
    this.original = this.draft = g.controls.wheel.setup;
    this.preview = new WheelInput(this.draft);
    this.dirty = false;
    this.capture = null;
    this.removing = false;
    this.ports = '';
  }
  get pads() {
    return this.g.controls.connected;
  }
  paint(key) {
    this.ports = '';
    this.g.render(false, key);
    this.g.audio.cue('tick');
  }
  updateDevices(el, attached) {
    if (!el) return;
    const ids = attached.map((p, i) => p.id?.slice(0, 128) || 'Controller ' + (i + 1));
    const key = JSON.stringify(ids);
    if (key === this.ports) return;
    this.ports = key;
    const tag = ids.length ? (ids.length === 1 ? '1 device' : ids.length + ' devices') : 'No devices yet';
    el.innerHTML = `<strong>${tag}</strong><ul>${ids.map((x) => `<li>${safe(x)}</li>`).join('')}</ul>`;
  }
  poll(ms) {
    const root = this.g.dom.surface;
    const attached = devices(this.pads);
    const s = this.capture;
    const status = root.querySelector('.hardware-status');
    if (!status) return;
    // A menu opened from a standard pad must still have a way back.
    // Do not consume B presses intended to bind or test the wheel.
    const exit = attached.some(
      (p) => p.mapping === 'standard' && !this.preview.reserved.has(p.index) && p.buttons[1]?.pressed,
    );
    const back = exit && !this.exit;
    this.exit = exit;
    if (back && !s && !this.draft) return this.g.back();
    this.updateDevices(root.querySelector('[data-ports]'), attached);
    let text = '';
    let level = quiet;
    if (s) {
      if (s.poll(this.pads, ms)) {
        if (s.done) {
          this.preview.assign(s.setup);
          this.draft = this.preview.setup || this.draft;
          this.dirty = true;
          this.capture = null;
          if (!this.preview.setup) this.g.toast('Setup incomplete. Try calibrating again.');
        }
        return this.paint(s.button ? 'bind-' + s.button : null);
      }
      const active = s.button ? 'button' : s.step === 'left' || s.step === 'right' ? 'steer' : s.step;
      level = { ...quiet, [active]: s.step === 'left' ? -s.level : s.level };
      text =
        s.hint ||
        (s.best
          ? active === 'steer'
            ? 'Return to center.'
            : 'Release to continue.'
          : s.button
            ? 'Waiting for a button…'
            : 'Waiting for movement…');
    } else if (this.draft && !this.removing) {
      const w = this.preview;
      w.poll(this.pads);
      if (w.attached) level = w.readings;
      text = w.armed
        ? 'Connected'
        : w.attached
          ? 'Center the wheel and release both pedals.'
          : 'Reconnect your devices or recalibrate.';
      for (const name of switches) {
        const b = root.querySelector('[data-act="bind-' + name + '"]');
        b?.classList.toggle('held', !!(w.attached && w.readings[name]));
      }
    } else if (!this.removing) {
      const start = root.querySelector('[data-act="calibrate"]');
      if (start) start.disabled = !attached.some((p) => p.axes.length);
      if (!attached.length) text = 'Waiting for a controller…';
      else if (start?.disabled) text = 'No steering axis found.';
    }
    if (text !== status.textContent) status.textContent = text;
    readings(root, level);
  }
  action(name) {
    const g = this.g;
    if (name === 'cancel') {
      if (this.removing) name = 'keep-setup';
      else if (this.capture) name = 'stop-setup';
      else return g.back();
    }
    if (name === 'calibrate') {
      if (!devices(this.pads).some((p) => p.axes.length))
        return g.toast('Connect a controller with a steering axis.');
      this.capture = new Calibration(this.pads);
    } else if (name === 'forget-setup') this.removing = true;
    else if (name === 'keep-setup') this.removing = false;
    else if (name === 'forget') return this.finish(null);
    else if (name === 'apply-setup') return this.dirty ? this.finish(this.draft) : g.back();
    else if (name.startsWith('bind-') && switches.includes(name.slice(5))) {
      if (!devices(this.pads).length) return g.toast('Reconnect the controller first.');
      this.capture = new Calibration(this.pads, this.draft, name.slice(5));
    } else if (name === 'stop-setup' || name === 'abort-bind' || name === 'clear-bind') {
      const button = this.capture?.button;
      if (button && name === 'clear-bind') {
        this.draft = { ...this.draft };
        delete this.draft[button];
        this.preview.assign(this.draft);
        this.dirty = true;
      }
      this.capture = null;
      return this.paint(button ? 'bind-' + button : null);
    } else return;
    this.paint();
  }
  finish(setup) {
    const g = this.g;
    const ok = save(setup);
    g.controls.wheel.assign(setup);
    g.controls.use(setup ? 'wheel' : 'keys');
    g.back();
    g.toast(
      ok
        ? setup
          ? 'Wheel setup saved.'
          : 'Wheel setup removed.'
        : 'Changed for this session. Browser storage is unavailable.',
    );
  }
}
