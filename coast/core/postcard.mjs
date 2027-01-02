import { challenge, compatible, GHOST_BYTES } from './tape.mjs';

// A regular PNG with one private ancillary chunk. Its data is the same
// small binary command stream used for a local time trial. No identifiers,
// URLs, HTML, or claimed finish time. It is independent of the image and
// may be preserved by an editor that understands PNG's safe-to-copy flag.
// https://www.w3.org/TR/png-3/#5Chunk-naming-conventions
const signature = [137, 80, 78, 71, 13, 10, 26, 10];
const kiMi = 0x6b694d69;
const IHDR = 0x49484452,
  IDAT = 0x49444154,
  IEND = 0x49454e44;
export const MAX_CARD = 12 * 1024 * 1024;
export const missing =
  'Choose the original lap card PNG. Screenshots and some messaging apps lose the recording.';
export const oversized = 'Choose a lap card smaller than 12 MB.';
export const broken = 'This lap card is damaged. Try the original PNG.';
export const incompatible = 'This lap came from another version of the game.';
export const invalid = 'This recording didn’t complete a clean Time Trial.';

// The required PNG chunk checksum covers the four letters of the type
// and the data that follows. This detects file damage, not provenance.
const table = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let r = i;
  for (let k = 0; k < 8; k++) r = (r >>> 1) ^ (r & 1 ? 0xedb88320 : 0);
  table[i] = r;
}
function check(bytes, a, b) {
  let r = 0xffffffff;
  for (let i = a; i < b; i++) r = (r >>> 8) ^ table[(r ^ bytes[i]) & 255];
  return ~r >>> 0;
}
function scan(bytes) {
  // Never ask an image decoder to open a visitor's file or display its
  // pixels. Retain only the bounded command bytes after validation.
  if (!(bytes instanceof Uint8Array) || signature.some((x, i) => bytes[i] !== x)) throw Error(missing);
  if (bytes.length >= MAX_CARD) throw Error(oversized);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sawPixels = false,
    run = null,
    count = 0;
  for (let at = 8; at + 12 <= bytes.length;) {
    const n = data.getUint32(at),
      type = data.getUint32(at + 4),
      stop = at + 8 + n;
    if (++count > 8192 || stop + 4 > bytes.length || check(bytes, at + 4, stop) !== data.getUint32(stop))
      throw Error(broken);
    if (count === 1 && type !== IHDR) throw Error(broken);
    if (type === IHDR && (count !== 1 || n !== 13)) throw Error(broken);
    if (type === IDAT && n) sawPixels = true;
    if (type === kiMi) {
      if (run || n < 16 || n > GHOST_BYTES) throw Error(broken);
      run = bytes.subarray(at + 8, stop);
    }
    if (type === IEND) {
      if (!sawPixels || n || stop + 4 !== bytes.length) throw Error(broken);
      return { at, run };
    }
    at = stop + 4;
  }
  throw Error(broken);
}

export function writeCard(image, commands) {
  const { at, run } = scan(image);
  if (run || !(commands instanceof Uint8Array) || commands.length < 16 || commands.length > GHOST_BYTES)
    throw Error(broken);
  const bytes = new Uint8Array(image.length + 12 + commands.length);
  if (bytes.length >= MAX_CARD) throw Error(oversized);
  const data = new DataView(bytes.buffer);
  bytes.set(image.subarray(0, at));
  data.setUint32(at, commands.length);
  data.setUint32(at + 4, kiMi);
  bytes.set(commands, at + 8);
  const stop = at + 8 + commands.length;
  data.setUint32(stop, check(bytes, at + 4, stop));
  bytes.set(image.subarray(at), stop + 4);
  return bytes;
}

export function readCard(image) {
  const { run } = scan(image);
  if (!run) throw Error(missing);
  if (!compatible(run[7])) throw Error(incompatible);
  return new Uint8Array(run);
}

export async function raceCard(road, image, progress) {
  const bytes = readCard(image);
  let target;
  try {
    target = await challenge(road, bytes, progress);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw Error(invalid);
  }
  if (!target.trace.clean || target.splits.length !== 4) throw Error(invalid);
  return target;
}
