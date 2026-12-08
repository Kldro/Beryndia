const maxVoices = 24;
const maxCueAge = 250;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const numeric = (value, fallback = 1) => Number.isFinite(value) ? value : fallback;

function soundName(sound) {
  return typeof sound === 'string' ? sound.toLowerCase().replace(/^minecraft:/, '') : '';
}

function variantsFor(assets, sound) {
  const name = soundName(sound);
  if (!Object.hasOwn(assets, name)) return [];
  return assets[name];
}

function pickVariant(variants) {
  const weight = variant => Math.max(0, numeric(variant.weight));
  let position = Math.random() * variants.reduce((total, variant) => total + weight(variant), 0);
  for (const variant of variants) {
    position -= weight(variant);
    if (position < 0) return typeof variant === 'string' ? { src: variant } : variant;
  }
  return null;
}

export function createArenaAudio({ assetSource = {}, baseURL = import.meta.url } = {}) {
  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
  const cache = new Map();
  const loading = new Map();
  const downloads = new Map();
  const active = new Set();
  const warmup = new Set();
  let fetches = new AbortController();
  let assets = assetSource;
  let enabled = true;
  let volume = .8;
  let generation = 0;
  let context;
  let output;
  let closed = false;
  let unlocking;

  function stop() {
    generation++;
    for (const voice of active) voice.stop();
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    if (!enabled) stop();
  }

  function setVolume(value) {
    volume = clamp(numeric(value, volume), 0, 1);
    if (output) output.gain.setTargetAtTime(volume, context.currentTime, .015);
  }

  function setAssets(value) {
    if (assets === value || closed) return;
    stop();
    fetches.abort();
    fetches = new AbortController();
    cache.clear();
    loading.clear();
    downloads.clear();
    warmup.clear();
    assets = value;
  }

  function fetchClip(src) {
    if (!downloads.has(src)) {
      const { signal } = fetches;
      const task = (async () => {
        const response = await fetch(new URL(src, baseURL), { signal });
        return response.ok ? response.arrayBuffer() : null;
      })().catch(() => null);
      downloads.set(src, task);
    }
    return downloads.get(src);
  }

  function load(src) {
    if (cache.has(src)) return Promise.resolve(cache.get(src));
    if (loading.has(src)) return loading.get(src);
    const { signal } = fetches;
    const task = (async () => {
      try {
        const bytes = await fetchClip(src);
        if (closed || signal.aborted) return null;
        downloads.delete(src);
        if (!bytes) return null;
        const buffer = await context.decodeAudioData(bytes);
        if (closed || signal.aborted) return null;
        cache.set(src, buffer);
        return buffer;
      } catch {
        return null;
      } finally {
        if (!signal.aborted) loading.delete(src);
      }
    })();
    loading.set(src, task);
    return task;
  }

  function preload(sounds) {
    if (closed) return;
    for (const sound of sounds) {
      for (const variant of variantsFor(assets, sound)) {
        const src = typeof variant === 'string' ? variant : variant.src;
        if (src) warmup.add(src);
      }
    }
    if (!context) {
      if (enabled) for (const src of warmup) void fetchClip(src);
      return;
    }
    for (const src of warmup) void load(src);
    warmup.clear();
  }

  function unlock() {
    if (!enabled || closed || !AudioContext) return Promise.resolve();
    if (unlocking) return unlocking;
    try {
      if (!context) {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = volume;
        output.connect(context.destination);
        preload([]);
      }
      if (context.state === 'running') return Promise.resolve();
      unlocking = context.resume().catch(() => {}).finally(() => {
        unlocking = undefined;
      });
      return unlocking;
    } catch {
      return Promise.resolve();
    }
  }

  function start(buffer, rate, gainValue, pan) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    const panner = pan && typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = gainValue;
    source.connect(gain);
    if (panner) {
      panner.pan.value = clamp(pan, -1, 1);
      gain.connect(panner);
      panner.connect(output);
    } else {
      gain.connect(output);
    }

    const disposeVoice = () => {
      if (!active.delete(voice)) return;
      source.disconnect();
      gain.disconnect();
      panner?.disconnect();
    };
    const voice = {
      stop() {
        source.stop();
        disposeVoice();
      },
    };
    source.onended = disposeVoice;
    if (active.size >= maxVoices) active.values().next().value.stop();
    active.add(voice);
    source.start();
  }

  function play({ sound, pitch = 1, volume = 1, pan = 0 }) {
    if (!enabled || closed || !context || volume <= 0) return;
    const variant = pickVariant(variantsFor(assets, sound));
    if (!variant?.src) return;
    // The Minecraft client clamps the combined event and sample pitch.
    const rate = clamp(numeric(pitch) * numeric(variant.pitch), .5, 2);
    const gain = clamp(numeric(volume) * numeric(variant.volume), 0, 1);
    if (!gain) return;

    const cached = cache.get(variant.src);
    if (cached && context.state === 'running') {
      start(cached, rate, gain, pan);
      return;
    }
    if (context.state !== 'running' && !unlocking) return;
    const current = generation;
    const requestedAt = performance.now();
    void Promise.all([load(variant.src), unlocking]).then(([buffer]) => {
      if (buffer && enabled && !closed && context.state === 'running' &&
          current === generation && performance.now() - requestedAt < maxCueAge) {
        start(buffer, rate, gain, pan);
      }
    });
  }

  function dispose() {
    if (closed) return;
    closed = true;
    stop();
    fetches.abort();
    cache.clear();
    loading.clear();
    downloads.clear();
    warmup.clear();
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }

  return { unlock, play, preload, setEnabled, setVolume, setAssets, stop, dispose };
}
