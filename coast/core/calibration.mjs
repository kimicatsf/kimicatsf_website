// Wheels may have no standard layout. Store only the channels the
// driver selects and the measured ends of their travel. An axis at rest
// can read +1, -1, zero, or somewhere between. Some pedals share an axis.
import { sat } from './math.mjs';

export const axes = ['steer', 'throttle', 'brake'];
export const switches = ['downshift', 'upshift', 'hand', 'back', 'camera', 'reverse', 'pause', 'fire'];
const stages = ['left', 'right', 'throttle', 'brake'];
const span = 0.2;
const finite = (x) => Number.isFinite(x) && Math.abs(x) <= 1.001;
const smallIndex = (x) => Number.isInteger(x) && x >= 0 && x < 256;
const compatible = (p) => p && p.connected !== false && p.mapping !== 'xr-standard' && p.axes && p.buttons;
const identify = (p) => JSON.stringify([p.id || '', p.mapping || '', p.axes.length, p.buttons.length]);
const address = (a, b) => a.id === b.id && a.port === b.port;
const same = (a, b) => a && b && address(a, b) && a.key === b.key && a.channel === b.channel;
const signal = (p, key, i) => (key === 'axis' ? p.axes[i] : p.buttons[i]?.value);

export function devices(pads) {
  return Array.from(pads || []).filter(compatible);
}

function channelOk(c, name) {
  if (!c || !smallIndex(c.channel) || !smallIndex(c.port) || typeof c.id !== 'string' || c.id.length > 640)
    return false;
  if (c.key !== 'axis' && c.key !== 'button') return false;
  if (switches.includes(name) && name !== 'hand') return c.key === 'button';
  if (!finite(c.rest) || !finite(c.end) || Math.abs(c.end - c.rest) < span) return false;
  if (name === 'steer')
    return (
      c.key === 'axis' &&
      finite(c.left) &&
      Math.abs(c.left - c.rest) >= span &&
      (c.end - c.rest) * (c.left - c.rest) < 0
    );
  return c.key !== 'button' || (c.rest >= 0 && c.end > c.rest);
}

export function validate(value) {
  if (!value || axes.some((name) => !channelOk(value[name], name))) return null;
  const { steer, brake, throttle } = value;
  if (same(steer, brake) || same(steer, throttle)) return null;
  if (same(brake, throttle)) {
    if (
      brake.key !== 'axis' ||
      Math.abs(brake.rest - throttle.rest) > 0.055 ||
      (brake.end - brake.rest) * (throttle.end - throttle.rest) >= 0
    )
      return null;
  }
  const used = [steer, throttle, brake];
  const setup = { steer, brake, throttle };
  for (const key of switches) {
    const c = value[key];
    if (c == null) continue;
    if (!channelOk(c, key) || used.some((prev) => same(prev, c))) return null;
    used.push(c);
    setup[key] = c;
  }
  return setup;
}

function captureBaseline(pads) {
  const channels = [];
  for (const p of devices(pads)) {
    const id = identify(p);
    for (const key of ['axis', 'button']) {
      const count = key === 'axis' ? p.axes.length : p.buttons.length;
      for (let i = 0; i < Math.min(count, 256); i++) {
        const rest = signal(p, key, i);
        if (finite(rest)) channels.push({ id, port: p.index, key, channel: i, rest });
      }
    }
  }
  return channels;
}

// When a known unit has been unplugged and reconnected, bring stored
// bindings along to its new index before learning another button on it.
function reconnect(bindings, pads) {
  const setup = { ...bindings };
  const list = Object.values(setup);
  const slots = devices(pads);
  for (const key of Object.keys(setup)) {
    const c = setup[key];
    if (list.some((o) => o.id === c.id && o.port !== c.port)) continue;
    const hits = slots.filter((p) => identify(p) === c.id);
    if (hits.length === 1) setup[key] = { ...c, port: hits[0].index };
  }
  return setup;
}

// Learn from an excursion followed by a return to the original reading.
// Wait at rest briefly before advancing to avoid taking pedal bounce for
// movement on the next channel. Preserve left and right independently.
export class Calibration {
  constructor(pads, bindings = null, button = null) {
    this.setup = bindings ? reconnect(bindings, pads) : {};
    this.button = button;
    this.channels = captureBaseline(pads);
    this.index = 0;
    this.step = button || stages[0];
    this.done = false;
    this.resetMotion();
  }
  resetMotion() {
    this.best = null;
    this.distance = 0;
    this.peak = 0;
    this.end = 0;
    this.restSince = null;
    this.hint = '';
    this.level = 0;
  }
  valid(channel, dx) {
    const { steer, throttle, brake } = this.setup;
    if (this.button) {
      if (same(channel, steer) || same(channel, throttle) || same(channel, brake)) return false;
      return channel.key === 'button' ? dx > 0 : this.button === 'hand';
    }
    if (this.step === 'right') return same(steer, channel) && dx * (steer.left - channel.rest) < 0;
    if (this.step === 'left') return channel.key === 'axis';
    if (same(channel, steer)) return false;
    if (same(channel, throttle)) return channel.key === 'axis' && dx * (throttle.end - channel.rest) < 0;
    return channel.key === 'axis' || dx > 0;
  }
  poll(pads, ms) {
    if (this.done) return false;
    const units = new Map();
    for (const p of devices(pads)) units.set(p.index, { p, id: identify(p) });
    let level = 0,
      blocked = false;
    for (const channel of this.channels) {
      const u = units.get(channel.port);
      if (!u || u.id !== channel.id) {
        this.hint = 'A device disconnected. Reconnect and start again.';
        return false;
      }
      const x = signal(u.p, channel.key, channel.channel);
      if (!finite(x)) continue;
      const dx = x - channel.rest,
        distance = Math.abs(dx);
      if (!this.valid(channel, dx)) {
        if (distance > 0.36 && channel.key === 'axis') blocked = true;
        continue;
      }
      level = Math.max(level, distance);
      // Prefer the analog axis to its accompanying on/off switch.
      const score = distance * (channel.key === 'axis' ? 1.09 : 1);
      if (distance < (this.button && channel.key === 'button' ? 0.54 : span) || score <= this.peak) continue;
      this.peak = score;
      this.best = channel;
      this.distance = distance;
      this.end = x;
      this.restSince = null;
    }
    this.hint = !this.best && blocked ? 'Release the other controls, then try the indicated direction.' : '';
    this.level = sat(level / Math.max(1, this.distance));
    const c = this.best;
    if (!c) return false;
    const current = signal(units.get(c.port).p, c.key, c.channel);
    if (!finite(current)) return false;
    const delta = current - c.rest;
    const range = this.end > c.rest ? 1 - c.rest : 1 + c.rest;
    this.level = sat(Math.abs(delta) / Math.max(span, range));
    if (Math.abs(delta) > Math.max(0.028, 0.06 * this.distance)) {
      this.restSince = null;
      return false;
    }
    this.restSince ??= ms;
    if (ms - this.restSince < 118) return false;
    if (this.button) {
      for (const id of switches) if (same(this.setup[id], c)) delete this.setup[id];
      this.setup[this.button] = { ...c, end: this.end };
      this.done = true;
    } else if (this.step === 'left') {
      this.setup.steer = { ...c, left: this.end };
    } else if (this.step === 'right') {
      this.setup.steer.end = this.end;
    } else {
      this.setup[this.step] = { ...c, end: this.end };
    }
    if (!this.button) this.step = stages[++this.index];
    if (!this.step || this.button) this.done = true;
    this.resetMotion();
    return true;
  }
}

function endpoint(x, c) {
  // Reconnect jitter inside the rest band is silent. The final two per
  // cent make it possible to repeat a full press on a load cell.
  return sat(((x - c.rest) / (c.end - c.rest) - 0.021) / 0.958);
}
function turn(x, c) {
  const delta = x - c.rest;
  const sign = delta * (c.end - c.rest) > 0 ? 1 : -1;
  const t = delta / ((sign > 0 ? c.end : c.left) - c.rest);
  return sign * sat((t - 0.004) / 0.994) || 0;
}

export class WheelInput {
  constructor(setup = null) {
    this.reserved = new Set();
    this.readings = {};
    this.held = new Set();
    this.edges = [];
    this.assign(setup);
  }
  assign(setup) {
    this.setup = validate(setup);
    this.strict = new Set();
    const used = Object.values(this.setup || {});
    for (const c of used)
      if (used.some((entry) => c.id === entry.id && c.port !== entry.port)) this.strict.add(c.id);
    this.attached = false;
    this.begin();
  }
  begin() {
    this.armed = false;
    this.held.clear();
    this.lost = false;
    this.zero();
  }
  zero() {
    this.reserved.clear();
    this.edges.length = 0;
    this.active = false;
    for (const key of axes) this.readings[key] = 0;
    for (const key of switches) this.readings[key] = false;
  }
  poll(pads) {
    this.lost = false;
    if (!this.setup) return;
    this.zero();
    const menu = devices(pads);
    const ids = menu.map(identify);
    const out = this.readings;
    let complete = true;
    for (const name in this.setup) {
      const value = this.setup[name];
      // A changed browser index is safe with a single matching device.
      // With two identical units accept only the calibrated port.
      const pos = ids.indexOf(value.id);
      let index = pos;
      if (pos >= 0 && (this.strict.has(value.id) || ids.lastIndexOf(value.id) !== pos))
        index = menu.findIndex((p, i) => ids[i] === value.id && p.index === value.port);
      const hit = menu[index];
      if (hit) this.reserved.add(hit.index);
      const x = hit ? signal(hit, value.key, value.channel) : null;
      if (!finite(x)) {
        if (axes.includes(name)) complete = false;
        continue;
      }
      if (name === 'steer') out.steer = turn(x, value);
      else if (axes.includes(name) || name === 'hand') out[name] = endpoint(x, value);
      else out[name] = x > 0.5;
    }
    if (!complete) {
      this.lost = this.armed;
      this.attached = this.armed = false;
      this.held.clear();
      for (const key of axes) out[key] = 0;
      return;
    }
    this.attached = true;
    // Never apply a previously held pedal or button on connection.
    if (!this.armed) {
      if (Math.abs(out.steer) > 0.125 || out.brake > 0.03 || out.throttle > 0.03 || out.hand > 0.04) return;
      this.armed = true;
      for (const key of switches) if (out[key]) this.held.add(key);
    }
    this.active = !!(out.throttle || out.brake || Math.abs(out.steer) > 0.012);
    for (const key of switches) {
      if (out[key]) {
        this.active = true;
        if (!this.held.has(key)) this.edges.push(key);
        this.held.add(key);
      } else this.held.delete(key);
    }
  }
}
