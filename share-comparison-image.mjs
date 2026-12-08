import gameData from './public/game-data.json' with { type: 'json' };
import weapons from './public/weapons.json' with { type: 'json' };
import relics from './public/relics.json' with { type: 'json' };
import rifts from './public/rifts.json' with { type: 'json' };
import bosses from './public/bosses.json' with { type: 'json' };

const catalogs = new Map([
  ['classes', gameData.classes],
  ['weapons', weapons.weapons],
  ['relics', relics.weapons],
  ['rifts', rifts.weapons],
  ['bosses', bosses.weapons],
]);
const assetFolder = '/assets/previews/';
const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const IHDR = 0x49484452;
const PLTE = 0x504c5445;
const IDAT = 0x49444154;
const IEND = 0x49454e44;
const base = { width: 1200, height: 630 };
const card = { width: 520, height: 426 };
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return value;
});

function pngImageData(bytes, { width, height }) {
  if (bytes.length < 33 || !signature.every((byte, index) => byte === bytes[index])) {
    throw new Error('Invalid PNG signature');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== IHDR ||
      view.getUint32(16) !== width || view.getUint32(20) !== height ||
      bytes[24] !== 8 || bytes[25] !== 3 || bytes[26] || bytes[27] || bytes[28]) {
    throw new Error('Preview assets must use non-interlaced indexed 8-bit PNG');
  }

  let palette;
  const chunks = [];
  for (let offset = 33; offset + 12 <= bytes.length;) {
    const size = view.getUint32(offset);
    const type = view.getUint32(offset + 4);
    const next = offset + 12 + size;
    if (next > bytes.length) break;
    if (type === PLTE && size === 256 * 3) palette = bytes.subarray(offset + 8, next - 4);
    if (type === IDAT) chunks.push(bytes.subarray(offset + 8, next - 4));
    if (type === IEND && size === 0 && palette && chunks.length) return { palette, chunks };
    offset = next;
  }
  throw new Error('Invalid PNG image data');
}

async function scanlines(response, dimensions) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const { palette, chunks } = pngImageData(bytes, dimensions);
  const image = new Blob(chunks);
  const inflated = image.stream().pipeThrough(new DecompressionStream('deflate'));
  const pixels = new Uint8Array(await new Response(inflated).arrayBuffer());
  const rowSize = dimensions.width + 1;
  if (pixels.length !== rowSize * dimensions.height) throw new Error('Invalid PNG scanline length');
  for (let offset = 0; offset < pixels.length; offset += rowSize) {
    if (pixels[offset] !== 0) throw new Error('Preview assets must use unfiltered scanlines');
  }
  return { palette, pixels };
}

function placeCard(canvas, pixels, x, y) {
  const cardRowSize = card.width + 1;
  const baseRowSize = base.width + 1;
  for (let row = 0; row < card.height; row++) {
    const start = row * cardRowSize + 1;
    const destination = (y + row) * baseRowSize + 1 + x;
    canvas.set(pixels.subarray(start, start + card.width), destination);
  }
}

function pngChunk(type, data = new Uint8Array()) {
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  view.setUint32(4, type);
  chunk.set(data, 8);
  let crc = 0xffffffff;
  for (let index = 4; index < chunk.length - 4; index++) {
    crc = crcTable[(crc ^ chunk[index]) & 0xff] ^ (crc >>> 8);
  }
  view.setUint32(chunk.length - 4, crc ^ 0xffffffff);
  return chunk;
}

function adler32(data) {
  const modulus = 65521;
  let sum = 1;
  let weighted = 0;
  for (let start = 0; start < data.length; start += 5552) {
    const end = Math.min(start + 5552, data.length);
    for (let index = start; index < end; index++) {
      sum += data[index];
      weighted += sum;
    }
    sum %= modulus;
    weighted %= modulus;
  }
  return (weighted << 16) | sum;
}

function storedZlib(data) {
  const blockSize = 65535;
  const blocks = Math.ceil(data.length / blockSize);
  const result = new Uint8Array(2 + data.length + blocks * 5 + 4);
  const view = new DataView(result.buffer);
  // Stored DEFLATE blocks keep the indexed image fast to encode.
  result.set([0x78, 0x01]);
  let offset = 2;
  for (let start = 0; start < data.length; start += blockSize) {
    const end = Math.min(start + blockSize, data.length);
    const length = end - start;
    result[offset] = end === data.length ? 1 : 0;
    view.setUint16(offset + 1, length, true);
    view.setUint16(offset + 3, length ^ 0xffff, true);
    result.set(data.subarray(start, end), offset + 5);
    offset += length + 5;
  }
  view.setUint32(offset, adler32(data));
  return result;
}

function encodePng(pixels, palette) {
  const header = new Uint8Array(13);
  const dimensions = new DataView(header.buffer);
  dimensions.setUint32(0, base.width);
  dimensions.setUint32(4, base.height);
  header[8] = 8;
  header[9] = 3;
  return new Blob([
    signature,
    pngChunk(IHDR, header),
    pngChunk(PLTE, palette),
    pngChunk(IDAT, storedZlib(pixels)),
    pngChunk(IEND),
  ], { type: 'image/png' });
}

function previewFailure(status, text) {
  return new Response(text, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function renderComparisonPreview(params, fetchAsset) {
  const sides = [params.getAll('left'), params.getAll('right')];
  if (sides.every(values => values.length === 0) || sides.some(values => values.length > 1)) {
    return previewFailure(400, 'Invalid comparison selections');
  }

  const paths = [assetFolder + 'compare-base.png'];
  for (const [selection] of sides) {
    if (selection === undefined) {
      paths.push(assetFolder + 'compare-empty.png');
      continue;
    }
    const match = /^([^:]+):([^:]+)$/.exec(selection);
    const items = match && catalogs.get(match[1]);
    if (!items) return previewFailure(400, 'Invalid comparison selection');
    const [, catalog, id] = match;
    if (!items.some(item => item.id === id)) return previewFailure(404, 'Comparison item not found');
    paths.push(`${assetFolder}${catalog}-${encodeURIComponent(id)}.png`);
  }

  try {
    const sources = await Promise.all(paths.map(path => fetchAsset(path)));
    if (sources.some(response => response.status === 404)) return previewFailure(404, 'Comparison image asset not found');
    if (sources.some(response => !response.ok)) return previewFailure(502, 'Comparison image asset unavailable');
    const [canvas, left, right] = await Promise.all(sources.map((response, index) => scanlines(response, index ? card : base)));
    if (!canvas.palette.every((color, index) => color === left.palette[index] && color === right.palette[index])) {
      return previewFailure(502, 'Comparison image assets must share one palette');
    }
    placeCard(canvas.pixels, left.pixels, 52, 150);
    placeCard(canvas.pixels, right.pixels, 628, 150);
    const png = encodePng(canvas.pixels, canvas.palette);
    return new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' } });
  } catch {
    return previewFailure(502, 'Comparison image could not be created');
  }
}
