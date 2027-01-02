import { deadzone } from './core/input.mjs';
import { clamp } from './core/math.mjs';
import { WheelInput } from './core/calibration.mjs';
import { Feedback } from './feedback.mjs';

const pedals = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'KeyB',
  'KeyZ',
  'KeyX',
]);
const events = {
  KeyJ: 'fire',
  KeyC: 'camera',
  KeyH: 'lookout',
  KeyT: 'retry-bend',
  KeyF: 'full',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'reverse',
  Backspace: 'reset',
  KeyE: 'upshift',
  KeyQ: 'downshift',
  KeyV: 'view',
  KeyL: 'guide',
};
const padEvents = {
  0: 'accept',
  1: 'cancel',
  2: 'camera',
  3: 'reverse',
  4: 'downshift',
  5: 'upshift',
  8: 'reset',
  9: 'pause',
  11: 'lookout',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};
const tracking = new Set(['steer', 'brake', 'throttle', 'hand', 'back']);
const axis = (value) => clamp(value, -1, 1);
const normal = (x) => Number(!!x);

// Keyboard state, live touch pointers and standard gamepad axes remain
// separate. Releasing one must never cancel an unrelated finger or key.
export class Controls {
  constructor(root, { action, live, device, armed = () => false }) {
    this.armed = armed;
    this.root = root;
    this.action = action;
    this.live = live;
    this.device = device;
    this.keys = new Set();
    this.pointers = new Map();
    this.painted = new Map();
    this.once = {};
    this.pad = {};
    this.raw = {};
    this.last = '';
    this.held = 0;
    this.wheel = new WheelInput();
    this.feedback = new Feedback();
    this.controller = null;
    this.back = false;
    this.look = 0;
    this.bind();
  }
  clear() {
    this.feedback.clear();
    this.keys.clear();
    this.pointers.clear();
    this.once = {};
    this.pad = {};
    this.back = false;
    this.look = 0;
    this.paintTouches();
  }
  use(kind) {
    if (kind === this.last) return;
    if (kind !== 'pad') this.feedback.clear();
    this.last = kind;
    this.device?.(kind);
  }
  queue(name) {
    if (!this.live()) return this.action(name);
    if (name === 'upshift') this.once.shift = 1;
    else if (name === 'downshift') this.once.shift = -1;
    else if (name === 'fire') this.once.fire = this.armed();
    else if (name === 'reset' || name === 'reverse') this.once[name] = true;
    else this.action(name);
  }
  bind() {
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (!this.live()) return;
      const code = e.code;
      if (!pedals.has(code) && !events[code]) return;
      e.preventDefault();
      if (e.repeat) return;
      this.use('keys');
      if (code === 'Space' && this.armed()) this.queue('fire');
      else if (pedals.has(code)) this.keys.add(code);
      else this.queue(events[code]);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear();
    });
    this.bindPanel(this.root);
  }
  bindPanel(panel) {
    const touch = (e, down = false) => {
      const id = e.pointerId;
      const held = this.pointers.get(id);
      if (!down && !held) return;
      let button = down ? e.target.closest('[data-drive]') : held.button;
      if (!button || !this.live()) return;
      if (down) {
        this.use('touch');
        button.setPointerCapture(id);
        if (!tracking.has(button.dataset.drive)) {
          this.queue(button.dataset.drive);
          return;
        }
      }
      e.preventDefault();
      // Measure the pads on contact. On a small screen the two
      // thumbs can send dozens of moves between layout changes.
      // Reusing these bounds avoids reading layout after styling a pad.
      const p = down ? { button, origin: e.clientY } : held;
      const slide = button.dataset.drive === 'steer' ? null : button.closest('[data-slide]');
      if (!p.bounds || panel !== this.root) {
        p.bounds = new Map();
        if (slide) {
          for (const pedal of slide.children) {
            if (pedal.dataset.drive === 'throttle' || pedal.dataset.drive === 'brake')
              p.bounds.set(pedal, pedal.getBoundingClientRect());
          }
        }
        if (!p.bounds.has(button)) p.bounds.set(button, button.getBoundingClientRect());
      }
      if (!down && slide) {
        // Keep the original pressure reference when crossing the gap.
        // Carry a half press across without a spike to full braking.
        for (const [pedal, r] of p.bounds) {
          if (e.clientX >= r.left && e.clientX <= r.right) {
            button = pedal;
            break;
          }
        }
      }
      const rect = p.bounds.get(button);
      const name = button.dataset.drive;
      // Initial contact is a full press. Leave room to feather with a
      // downward drag even when the thumb landed near the screen edge.
      const stroke = Math.max(8, Math.min(rect.height * 0.8, innerHeight - p.origin - 3));
      p.amount =
        name === 'steer'
          ? deadzone(axis((2 * (e.clientX - rect.left)) / rect.width - 1), 0.047, 0.85)
          : name === 'throttle' || name === 'brake'
            ? clamp(1 - (e.clientY - p.origin) / stroke, 0, 1)
            : 1;
      // Flick up from the accelerator to fire while holding a line.
      // The original pointer keeps the pedal, even over another button.
      if (name === 'throttle' && this.armed() && !down) {
        if (!p.fired && e.clientY < rect.top - 9 && e.clientY < p.origin - 29) {
          this.queue('fire');
          p.fired = true;
        }
        if (p.fired && e.clientY >= rect.top + 5) p.fired = false;
      }
      p.name = name;
      p.button = button;
      if (down) this.pointers.set(id, p);
      this.paintTouches();
    };
    const end = (e) => {
      if (this.pointers.delete(e.pointerId)) this.paintTouches();
    };
    panel.addEventListener('pointerdown', (e) => touch(e, true));
    panel.addEventListener('pointermove', (e) => touch(e));
    for (const name of ['pointercancel', 'lostpointercapture', 'pointerup'])
      panel.addEventListener(name, end);
    panel.addEventListener('contextmenu', (e) => {
      if (this.live() && e.target.closest('[data-drive]')) e.preventDefault();
    });
  }
  resize() {
    for (const p of this.pointers.values()) p.bounds = null;
  }
  paintTouches() {
    // Only update changed controls. Two fingers may be on one button,
    // e.g. when moving to brake while another finger is already there.
    for (const button of this.painted.keys()) this.painted.set(button, null);
    for (const p of this.pointers.values()) {
      const value = this.painted.get(p.button);
      if (p.name === 'steer' || value == null || p.amount > value) this.painted.set(p.button, p.amount);
    }
    for (const [button, value] of this.painted) {
      const steer = button.dataset.drive === 'steer';
      button.classList.toggle('pressed', value != null);
      if (value == null) {
        this.painted.delete(button);
        button.style.removeProperty(steer ? '--wheel' : '--input');
      } else button.style.setProperty(steer ? '--wheel' : '--input', value.toFixed(3));
    }
  }
  poll() {
    let pads;
    try {
      pads = navigator.getGamepads?.();
    } catch {
      pads = null;
    }
    this.connected = pads;
    if (this.calibrating) {
      this.controller = this.id = null;
      this.held = 0;
      return;
    }
    const wheel = this.wheel;
    if (wheel.setup) {
      wheel.poll(pads);
      if (wheel.lost && this.last === 'wheel') {
        this.use('keys');
        if (this.live()) this.action('disconnect');
      }
      if (wheel.active) this.use('wheel');
      for (const key of wheel.edges) {
        if (key !== 'hand' && key !== 'back' && (this.live() || key === 'pause')) this.queue(key);
      }
    }
    let active = null,
      weight = 0;
    let connected = false;
    if (pads)
      for (let k = 0; k < pads.length; k++) {
        const p = pads[k];
        if (!p || p.mapping !== 'standard' || p.connected === false || wheel.reserved.has(p.index)) continue;
        if (p.index === this.id) connected = true;
        const score =
          normal(p.buttons.some((button) => button.pressed)) +
          0.1 * (Math.abs(deadzone(p.axes[0] || 0)) + Math.abs(deadzone(p.axes[2] || 0, 0.15))) +
          0.3 * ((p.buttons[6]?.value || 0) + (p.buttons[7]?.value || 0)) +
          (p.index === this.id ? 0.001 : 0);
        if (!active || score > weight) {
          active = p;
          weight = score;
        }
      }
    this.controller = active;
    if (!connected && this.id != null) {
      this.feedback.clear();
      this.id = null;
      this.pad = {};
      this.held = 0;
      if (this.last === 'pad' && this.live()) this.action('disconnect');
    }
    if (!active) return;
    const pad = this.pad;
    const press = (i) => !!active.buttons[i]?.pressed;
    const analog = (i) => clamp(active.buttons[i]?.value || 0, 0, 1);
    const steer = deadzone(active.axes[0] || 0, 0.093, 0.985);
    const arrow = normal(press(15)) - normal(press(14));
    pad.steer = arrow || steer;
    pad.keys = !!arrow;
    pad.throttle = deadzone(analog(7), 0.025, 1);
    pad.brake = deadzone(analog(6), 0.025, 1);
    pad.hand = normal(press(13) || (press(0) && !this.armed()));
    pad.back = press(1);
    pad.look = deadzone(active.axes[2] || 0, 0.153, 0.963);
    let held = 0;
    for (let i = 0; i < 16; i++) if (press(i)) held |= 1 << i;
    if (this.id !== active.index) {
      this.id = active.index;
      this.held = held;
    }
    if (held || pad.steer || pad.throttle || pad.brake || pad.look) this.use('pad');
    const rising = held & ~this.held;
    this.held = held;
    const racing = this.live();
    if (racing && this.armed() && rising & 1) this.queue('fire');
    for (let i = 0; i < 16; i++)
      if (rising & (1 << i) && padEvents[i]) {
        if (racing && (i < 2 || i >= 12)) continue;
        this.queue(padEvents[i]);
      }
  }
  vibrate(strength, now = performance.now()) {
    const active = this.last === 'pad' && this.live() && !document.hidden;
    this.feedback.send(this.controller, active ? strength : 0, now);
  }
  read() {
    const has = (key) => this.keys.has(key);
    const left = has('KeyA') || has('ArrowLeft'),
      right = has('KeyD') || has('ArrowRight');
    const key = normal(right) - normal(left);
    const raw = this.raw,
      pad = this.pad;
    raw.keys = !!key || !!pad.keys;
    raw.steer = key || pad.steer || 0;
    raw.throttle = has('KeyW') || has('ArrowUp') ? 1 : pad.throttle || 0;
    raw.brake = has('KeyS') || has('ArrowDown') ? 1 : pad.brake || 0;
    raw.hand = has('Space') || has('ShiftLeft') || has('ShiftRight') ? 1 : pad.hand || 0;
    raw.back = has('KeyB') || !!pad.back;
    raw.wheel = false;
    if (this.wheel.armed && !this.calibrating) {
      const rim = this.wheel.readings;
      if (!left && !right && !pad.steer && (rim.steer || this.last === 'wheel')) {
        raw.wheel = true;
        raw.keys = false;
        raw.steer = rim.steer;
      }
      raw.throttle = Math.max(raw.throttle, rim.throttle);
      raw.brake = Math.max(raw.brake, rim.brake);
      if (rim.back) raw.back = true;
      if (rim.hand) raw.hand = Math.max(raw.hand, rim.hand);
    }
    for (const p of this.pointers.values()) {
      if (p.name === 'steer') {
        raw.keys = raw.wheel = false;
        raw.steer = p.amount;
      } else if (p.name === 'back') raw.back = true;
      else raw[p.name] = Math.max(raw[p.name], p.amount);
    }
    raw.fire = !!this.once.fire;
    this.once.fire = false;
    raw.reverse = !!this.once.reverse;
    raw.reset = !!this.once.reset;
    raw.shift = this.once.shift || 0;
    this.once.shift = 0;
    this.once.reverse = this.once.reset = false;
    this.back = raw.back;
    this.look = normal(has('KeyX')) - normal(has('KeyZ')) || pad.look || 0;
    return raw;
  }
}
