const decoder = new TextDecoder();
const mimeTypes = { '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const maxDirectorySize = 12 * 1024 * 1024;
const maxRegistrySize = 1024 * 1024;
const maxClipSize = 12 * 1024 * 1024;
const maxImportSize = 64 * 1024 * 1024;
const maxEntries = 32_000;
const noMatch = '이 ZIP에서 수련장에 연결할 수 있는 효과음을 찾지 못했어요.';
const invalidZip = 'ZIP 파일을 읽을 수 없어요. 원본 효과음 ZIP을 다시 선택해 주세요.';
const unsupportedZip = '일반 ZIP으로 저장된 원본 효과음 파일을 선택해 주세요.';
const unsupportedBrowser = '이 브라우저에서 ZIP 압축을 풀 수 없어요. 최신 브라우저에서 다시 시도해 주세요.';

const bytes = async (file, begin, end) => new DataView(await file.slice(begin, end).arrayBuffer());
const normalizeSound = name => name.toLowerCase().replace(/^minecraft:/, '');

function safePath(name) {
  const path = name.toLowerCase().replaceAll('\\', '/').replace(/^(?:\.\/)+/, '');
  if (!path || path.length > 4096 || /^\/|^[a-z]:\/|[\u0000-\u001f]/u.test(path)) return;
  const parts = path.split('/');
  if (parts.length > 24 || parts.some(part => !part || part === '.' || part === '..')) return;
  return path;
}

function fileExtension(path) {
  const index = path.lastIndexOf('.');
  return index >= 0 ? path.slice(index) : '';
}

async function listEntries(file) {
  const tailStart = Math.max(0, file.size - 65_557);
  const tail = await bytes(file, tailStart, file.size);
  let end = tail.byteLength - 22;
  for (; end >= 0; end--) {
    if (tail.getUint32(end, true) === 0x06054b50 && end + 22 + tail.getUint16(end + 20, true) === tail.byteLength) break;
  }
  if (end < 0) throw new Error(invalidZip);

  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  if (tail.getUint16(end + 4, true) || tail.getUint16(end + 6, true) || tail.getUint16(end + 8, true) !== count
      || count > maxEntries || size > maxDirectorySize) throw new Error(unsupportedZip);
  if (start + size > tailStart + end || count * 46 > size) throw new Error(invalidZip);

  const directory = await bytes(file, start, start + size);
  const entries = [];
  let cursor = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > size || directory.getUint32(cursor, true) !== 0x02014b50) throw new Error(invalidZip);
    const flags = directory.getUint16(cursor + 8, true);
    const method = directory.getUint16(cursor + 10, true);
    const compressed = directory.getUint32(cursor + 20, true);
    const length = directory.getUint32(cursor + 24, true);
    const nameLength = directory.getUint16(cursor + 28, true);
    const nameStart = cursor + 46;
    const offset = directory.getUint32(cursor + 42, true);
    cursor = nameStart + nameLength + directory.getUint16(cursor + 30, true) + directory.getUint16(cursor + 32, true);
    if (cursor > size) throw new Error(invalidZip);
    if ((flags & 1) || (method !== 0 && method !== 8) || !length || offset + 30 + compressed > start) continue;
    const path = safePath(decoder.decode(new Uint8Array(directory.buffer, nameStart, nameLength)));
    if (path) entries.push({ path, offset, method, compressed, length, boundary: start });
  }
  return entries;
}

async function readEntry(file, entry, limit, type = '') {
  if (entry.length > limit || entry.compressed > limit + 65_536) return;
  const header = await bytes(file, entry.offset, entry.offset + 30);
  if (header.byteLength !== 30 || header.getUint32(0, true) !== 0x04034b50
      || (header.getUint16(6, true) & 1) || header.getUint16(8, true) !== entry.method) return;
  const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  if (start + entry.compressed > entry.boundary) return;
  const compressed = file.slice(start, start + entry.compressed, type);
  if (entry.method === 0) return entry.compressed === entry.length ? compressed : undefined;

  let inflate;
  try { inflate = new DecompressionStream('deflate-raw'); }
  catch { throw new Error(unsupportedBrowser); }
  const reader = compressed.stream().pipeThrough(inflate).getReader();
  const parts = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > entry.length) {
        await reader.cancel();
        return;
      }
      parts.push(value);
    }
    if (length === entry.length) return new Blob(parts, { type });
  } catch {
    // A damaged clip does not prevent the other entries from being imported.
  } finally {
    reader.releaseLock();
  }
}

async function validAudio(clip, extension) {
  const header = new Uint8Array(await clip.slice(0, 12).arrayBuffer());
  const fingerprint = decoder.decode(header);
  if (extension === '.ogg') return fingerprint.startsWith('OggS');
  if (extension === '.wav') return fingerprint.startsWith('RIFF') && decoder.decode(header.slice(8, 12)) === 'WAVE';
  return fingerprint.startsWith('ID3') || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0);
}

function clipIndex(entries) {
  const byPath = new Map();
  const bySuffix = new Map();

  function add(index, key, entry) {
    // An ambiguous name should not select a different clip arbitrarily.
    index.set(key, index.has(key) ? null : entry);
  }

  for (const entry of entries) {
    if (!Object.hasOwn(mimeTypes, fileExtension(entry.path)) || entry.length > maxClipSize) continue;
    add(byPath, entry.path, entry);
    for (let offset = entry.path.indexOf('/'); offset !== -1; offset = entry.path.indexOf('/', offset + 1)) {
      add(bySuffix, entry.path.slice(offset + 1), entry);
    }
  }
  return function findClip(name) {
    if (typeof name !== 'string') return;
    const match = /^([^:]+):([^:]+)$/u.exec(name.toLowerCase());
    const namespace = match?.[1] || 'minecraft';
    if (!/^[a-z0-9_.-]+$/u.test(namespace)) return;
    const path = safePath(match?.[2] || name);
    if (!path) return;
    const variants = Object.hasOwn(mimeTypes, fileExtension(path)) ? [path] : Object.keys(mimeTypes).map(extension => path + extension);
    for (const variant of variants) {
      const qualified = `assets/${namespace}/sounds/${variant}`;
      const hit = byPath.get(qualified) || bySuffix.get(qualified)
        || (namespace === 'minecraft' && (byPath.get(variant) || bySuffix.get(variant)));
      if (hit) return hit;
    }
  };
}

async function soundRegistry(file, entries) {
  const registry = new Map();
  const definitions = entries.filter(entry => /(?:^|\/)sounds\.json$/u.test(entry.path)).slice(0, 12);
  for (const entry of definitions) {
    try {
      const json = await readEntry(file, entry, maxRegistrySize);
      if (!json) continue;
      const map = JSON.parse(await json.text());
      if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
      const namespace = /(?:^|\/)assets\/([^/]+)\/sounds\.json$/u.exec(entry.path)?.[1];
      for (const [name, definition] of Object.entries(map)) {
        const event = namespace && !name.includes(':') ? `${namespace}:${name}` : name;
        registry.set(normalizeSound(event), definition);
      }
    } catch (error) {
      if (error.message === unsupportedBrowser) throw error;
    }
  }
  return registry;
}

function soundValue(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 1;
}

function registryClips(registry, initialEvent) {
  const variants = [];
  let visited = 0;
  function walk(event, path, pitch = 1, volume = 1, weight = 1) {
    if (path.includes(event) || path.length >= 8 || visited >= 128) return;
    const sounds = registry.get(event)?.sounds;
    if (!Array.isArray(sounds)) return;
    for (const sound of sounds) {
      if (visited++ >= 128 || variants.length >= 32) return;
      const name = typeof sound === 'string' ? sound : sound?.name;
      if (typeof name !== 'string') continue;
      const metadata = { pitch: pitch * soundValue(sound?.pitch), volume: volume * soundValue(sound?.volume), weight: weight * soundValue(sound?.weight) };
      if (sound?.type === 'event') walk(normalizeSound(name), [...path, event], metadata.pitch, metadata.volume, metadata.weight);
      else variants.push({ name, ...metadata });
    }
  }
  walk(initialEvent, []);
  return variants;
}

export async function importArenaAudio(file, reference) {
  const entries = await listEntries(file);
  const findClip = clipIndex(entries);
  const registry = await soundRegistry(file, entries);
  const urls = new Map();
  const assets = Object.create(null);
  let total = 0;

  async function openClip(entry) {
    if (urls.has(entry.path)) return urls.get(entry.path);
    if (total + entry.length > maxImportSize) return;
    total += entry.length;
    const extension = fileExtension(entry.path);
    const clip = await readEntry(file, entry, maxClipSize, mimeTypes[extension]);
    const url = clip && await validAudio(clip, extension) ? URL.createObjectURL(clip) : null;
    urls.set(entry.path, url);
    return url;
  }

  function dispose() {
    for (const url of urls.values()) if (url) URL.revokeObjectURL(url);
    urls.clear();
  }

  try {
    for (const [event, config] of Object.entries(reference)) {
      const alias = config.alias;
      const preferred = registryClips(registry, registry.has(event) ? event : alias || event);
      const sources = [preferred, [{ name: event }]];
      if (alias) sources.push([{ name: alias }]);
      sources.push(config.clips);
      for (const choices of sources) {
        const variants = [];
        for (const { name, pitch, volume, weight } of choices) {
          const entry = findClip(name);
          if (!entry) continue;
          const src = await openClip(entry);
          if (src) variants.push({ src, pitch, volume, weight });
        }
        if (variants.length) {
          assets[event] = variants;
          break;
        }
      }
    }
    const eventCount = Object.keys(assets).length;
    if (!eventCount) throw new Error(noMatch);
    const clipCount = [...urls.values()].filter(Boolean).length;
    return { assets, eventCount, clipCount, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
