const minimumGain = .0001;
const maxVoices = 24;

const voices = {
  strike: {
    noise: { filter: 'lowpass', from: 2700, to: 410, level: .27, duration: .13 },
    tones: [{ type: 'triangle', from: 152, to: 59, level: .21, duration: .115 }],
  },
  critical: {
    noise: { filter: 'bandpass', from: 3350, to: 870, level: .31, duration: .15 },
    tones: [
      { type: 'triangle', from: 188, to: 64, level: .25, duration: .135 },
      { type: 'sine', from: 1550, to: 840, level: .15, duration: .12 },
    ],
  },
  block: {
    noise: { filter: 'bandpass', from: 4370, to: 1950, level: .17, duration: .075 },
    tones: [
      { type: 'sine', from: 540, to: 406, level: .15, duration: .08 },
      { type: 'sine', from: 1170, to: 1110, level: .11, duration: .135 },
    ],
  },
  sweep: {
    noise: { filter: 'bandpass', from: 620, to: 3600, level: .30, duration: .24, attack: .045, q: .8 },
    tones: [{ type: 'triangle', from: 186, to: 92, level: .07, duration: .17 }],
  },
  wind: {
    noise: { filter: 'bandpass', from: 280, to: 1430, level: .36, duration: .33, attack: .065, q: .6 },
    tones: [{ type: 'sine', from: 142, to: 76, level: .11, duration: .25 }],
  },
  ember: {
    noise: { filter: 'bandpass', from: 2650, to: 620, level: .32, duration: .25, q: 1.6 },
    tones: [{ type: 'triangle', from: 390, to: 123, level: .17, duration: .19 }],
  },
  bolt: {
    noise: { filter: 'bandpass', from: 1750, to: 420, level: .34, duration: .21, q: 1.4 },
    tones: [
      { type: 'triangle', from: 333, to: 89, level: .23, duration: .18 },
      { type: 'sine', from: 930, to: 265, level: .07, duration: .11 },
    ],
  },
  boom: {
    noise: { filter: 'lowpass', from: 3600, to: 190, level: .63, duration: .39, q: .65 },
    tones: [{ type: 'triangle', from: 115, to: 40, level: .48, duration: .34 }],
  },
  crack: {
    noise: { filter: 'highpass', from: 4800, to: 1600, level: .37, duration: .16 },
    tones: [
      { type: 'sine', from: 645, to: 358, level: .19, duration: .085 },
      { type: 'sine', from: 2037, to: 1708, level: .10, duration: .17 },
    ],
  },
  stone: {
    noise: { filter: 'lowpass', from: 2200, to: 270, level: .38, duration: .23 },
    tones: [
      { type: 'triangle', from: 150, to: 47, level: .36, duration: .19 },
      { type: 'sine', from: 385, to: 220, level: .11, duration: .13 },
    ],
  },
  metal: {
    noise: { filter: 'highpass', from: 3400, to: 950, level: .26, duration: .16 },
    tones: [
      { type: 'triangle', from: 342, to: 263, level: .22, duration: .27 },
      { type: 'sine', from: 1290, to: 1105, level: .18, duration: .32 },
      { type: 'sine', from: 2230, to: 1920, level: .074, duration: .2 },
    ],
  },
  chime: {
    noise: { filter: 'highpass', from: 5500, to: 2500, level: .17, duration: .16 },
    tones: [
      { type: 'sine', from: 551, to: 622, level: .26, duration: .34, attack: .02 },
      { type: 'sine', from: 826, to: 933, level: .21, duration: .34, offset: .035 },
      { type: 'sine', from: 1391, to: 1555, level: .10, duration: .32, offset: .08 },
    ],
  },
  portal: {
    noise: { filter: 'bandpass', from: 390, to: 1850, level: .30, duration: .42, q: .7, attack: .065 },
    tones: [
      { type: 'triangle', from: 95, to: 218, level: .22, duration: .42, attack: .045 },
      { type: 'sine', from: 244, to: 378, level: .15, duration: .34, offset: .062 },
    ],
  },
  curse: {
    noise: { filter: 'bandpass', from: 1850, to: 460, level: .26, duration: .39, q: 1.8, attack: .035 },
    tones: [
      { type: 'triangle', from: 255, to: 98, level: .24, duration: .37, attack: .022 },
      { type: 'sine', from: 397, to: 169, level: .17, duration: .32, offset: .05 },
    ],
  },
  growl: {
    noise: { filter: 'bandpass', from: 725, to: 185, level: .34, duration: .31, q: 1.4, attack: .018 },
    tones: [
      { type: 'sawtooth', from: 136, to: 51, level: .075, duration: .28, attack: .022 },
      { type: 'sine', from: 77, to: 53, level: .20, duration: .29 },
    ],
  },
  splash: {
    noise: { filter: 'bandpass', from: 2480, to: 590, level: .35, duration: .27, q: 1.9 },
    tones: [
      { type: 'sine', from: 284, to: 394, level: .11, duration: .09 },
      { type: 'sine', from: 172, to: 307, level: .08, duration: .11, offset: .05 },
    ],
  },
  leather: {
    noise: { filter: 'bandpass', from: 2280, to: 720, level: .30, duration: .12, q: .85, attack: .014 },
    tones: [{ type: 'triangle', from: 144, to: 77, level: .08, duration: .08 }],
  },
};

const soundRules = [
  [/^arena\.melee\.critical$/, 'critical'],
  [/^arena\.melee\.blocked$/, 'block'],
  [/^arena\.melee\./, 'strike'],
  [/attack\.sweep|arrow\.shoot/, 'sweep'],
  [/attack\.strong|generic\.hurt/, 'strike'],
  [/glass|firework\.twinkle|endereye/, 'crack'],
  [/explode|lightning|firework\.blast|wither\.spawn/, 'boom'],
  [/irongolem|zombie\.(break|attack)[._]door/, 'stone'],
  [/anvil|iron[._]door/, 'metal'],
  [/totem|bell|levelup/, 'chime'],
  [/portal|teleport|enderchest|summon/, 'portal'],
  [/illager|zombie_villager|elder_guardian|infect/, 'curse'],
  [/rain|swim|squid|extinguish/, 'splash'],
  [/blaze\.shoot/, 'ember'],
  [/\.shoot|shulker_bullet/, 'bolt'],
  [/flap|breath|takeoff/, 'wind'],
  [/leather/, 'leather'],
  [/death|dead|ambient|growl|hurt/, 'growl'],
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function selectVoice(sound) {
  const rule = soundRules.find(([pattern]) => pattern.test(sound));
  return voices[rule?.[1] || 'strike'];
}

function createNoise(context) {
  const sampleCount = Math.ceil(context.sampleRate * .6);
  const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let previous = 0;
  for (let index = 0; index < sampleCount; index++) {
    const sample = Math.random() * 2 - 1;
    previous = sample * .58 + previous * .42;
    samples[index] = previous;
  }
  return buffer;
}

function envelope(context, start, end, level, attack, destination) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(minimumGain, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(minimumGain, level), start + attack);
  gain.gain.exponentialRampToValueAtTime(minimumGain, end);
  gain.connect(destination);
  return gain;
}

export function createArenaAudio() {
  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
  const active = new Set();
  const pending = [];
  let enabled = true;
  let context;
  let output;
  let noise;
  let closed = false;
  let unlocking;

  function stop() {
    pending.length = 0;
    for (const voice of active) voice.stop();
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    if (!enabled) stop();
  }

  function unlock() {
    if (!enabled || closed || !AudioContext) return Promise.resolve();
    if (unlocking) return unlocking;
    try {
      if (!context) {
        context = new AudioContext();
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -18;
        limiter.knee.value = 16;
        limiter.ratio.value = 7;
        limiter.attack.value = .003;
        limiter.release.value = .16;
        output = context.createGain();
        output.gain.value = .62;
        output.connect(limiter);
        limiter.connect(context.destination);
        noise = createNoise(context);
      }
      if (context.state === 'running') return Promise.resolve();
      unlocking = context.resume().then(() => {
        const cues = pending.splice(0);
        for (const { cue, requestedAt } of cues) {
          if (performance.now() - requestedAt < 240) play(cue);
        }
      }).catch(() => {
        pending.length = 0;
      }).finally(() => {
        unlocking = undefined;
      });
      return unlocking;
    } catch {
      pending.length = 0;
      return Promise.resolve();
    }
  }

  function play(cue) {
    const { sound, volume = 1, pitch = 1, pan = 0 } = cue;
    if (!enabled || closed || !context || typeof sound !== 'string' || volume <= 0) return;
    if (context.state !== 'running') {
      if (unlocking && pending.length < maxVoices) pending.push({ cue, requestedAt: performance.now() });
      return;
    }

    const profile = selectVoice(sound.toLowerCase().replace(/^minecraft:/, ''));
    const rate = clamp(Number.isFinite(pitch) ? pitch : 1, .25, 4);
    const level = clamp(Number.isFinite(volume) ? Math.pow(volume, .55) : 1, 0, 1.9);
    const timeScale = 1 / Math.sqrt(rate);
    const now = context.currentTime + .005;
    const nodes = [];
    const sources = [];
    let destination = output;

    if (pan && typeof context.createStereoPanner === 'function') {
      destination = context.createStereoPanner();
      destination.pan.value = clamp(pan, -1, 1);
      destination.connect(output);
      nodes.push(destination);
    }

    function layer(source, spec, input = source) {
      const start = now + (spec.offset || 0) * timeScale;
      const end = start + spec.duration * timeScale;
      const gain = envelope(context, start, end, spec.level * level, (spec.attack || .004) * timeScale, destination);
      input.connect(gain);
      nodes.push(source, gain);
      sources.push(source);
      source.start(start);
      source.stop(end + .008);
    }

    if (profile.noise) {
      const spec = profile.noise;
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.playbackRate.value = rate;
      const filter = context.createBiquadFilter();
      filter.type = spec.filter;
      filter.Q.value = spec.q || .7;
      filter.frequency.setValueAtTime(clamp(spec.from * rate, 28, 15000), now);
      filter.frequency.exponentialRampToValueAtTime(clamp(spec.to * rate, 28, 15000), now + spec.duration * timeScale);
      source.connect(filter);
      nodes.push(filter);
      layer(source, spec, filter);
    }

    for (const spec of profile.tones) {
      const source = context.createOscillator();
      const start = now + (spec.offset || 0) * timeScale;
      source.type = spec.type;
      source.frequency.setValueAtTime(spec.from * rate, start);
      source.frequency.exponentialRampToValueAtTime(spec.to * rate, start + spec.duration * timeScale);
      layer(source, spec);
    }

    let remaining = sources.length;
    const voice = {
      stop() {
        for (const source of sources) source.stop();
        disposeVoice();
      },
    };
    function disposeVoice() {
      if (!active.delete(voice)) return;
      for (const node of nodes) node.disconnect();
    }
    for (const source of sources) {
      source.onended = () => {
        if (--remaining === 0) disposeVoice();
      };
    }
    if (active.size >= maxVoices) active.values().next().value.stop();
    active.add(voice);
  }

  function dispose() {
    if (closed) return;
    closed = true;
    stop();
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }

  return { unlock, play, setEnabled, stop, dispose };
}
