const preferenceKey = 'beryndia-sound-v1';
const musicTracks = { site: '/audio/song32.ogg', arena: '/audio/song12.ogg' };
const defaultPreferences = { muted: false, music: 12, effects: 75 };
const speakerIcon = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M3 9v6h4l5 4V5L7 9H3Z"/><path data-audio-waves d="M16 9a4 4 0 0 1 0 6m2.7-9a8 8 0 0 1 0 12"/><path data-audio-muted d="m16 10 5 5m0-5-5 5"/>
</svg>`;

function readPreferences() {
  const preferences = { ...defaultPreferences };
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey));
    preferences.muted = saved?.muted === true;
    for (const key of ['music', 'effects']) {
      if (Number.isInteger(saved?.[key]) && saved[key] >= 0 && saved[key] <= 100) preferences[key] = saved[key];
    }
  } catch {}
  return preferences;
}

export function createSiteAudio(assetUrl) {
  const preferences = readPreferences();
  const listeners = new Set();
  const tracks = new Map();
  let scene = 'site';
  let activated = false;
  let player;
  let playingScene;

  function updateMusic() {
    if (!activated || preferences.muted || preferences.music === 0 || document.hidden) {
      player?.pause();
      return;
    }
    if (playingScene !== scene) {
      player?.pause();
      player = tracks.get(scene);
      if (!player) {
        player = new Audio();
        player.preload = 'none';
        player.loop = true;
        player.src = assetUrl(musicTracks[scene]);
        tracks.set(scene, player);
      }
      playingScene = scene;
    }
    player.volume = preferences.music / 100 * (scene === 'arena' ? .32 : .42);
    if (player.paused) void player.play().catch(() => {});
  }

  function activate(event) {
    if (!event.isTrusted) return;
    if (!activated || player?.paused) {
      activated = true;
      updateMusic();
    }
  }

  function notify() {
    const settings = { ...preferences };
    for (const listener of listeners) listener(settings);
  }

  function save(key, value) {
    preferences[key] = value;
    try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch {}
    updateMusic();
    notify();
  }

  function subscribe(listener, signal) {
    listeners.add(listener);
    signal?.addEventListener('abort', () => listeners.delete(listener), { once: true });
    listener({ ...preferences });
  }

  function mount(container, signal) {
    if (!container) return;
    container.innerHTML = `<details class="audio-settings">
      <summary class="button button-outline audio-trigger" aria-label="소리 설정" title="소리 설정">${speakerIcon}</summary>
      <section class="audio-panel" aria-label="소리 설정">
        <header><strong>소리 설정</strong><button type="button" class="audio-mute" aria-pressed="false">전체 음소거</button></header>
        <label><span>배경음악</span><output></output><input type="range" min="0" max="100" value="12" data-volume="music"></label>
        <label><span>스킬 효과음</span><output></output><input type="range" min="0" max="100" value="75" data-volume="effects"></label>
      </section>
    </details>`;
    const details = container.firstElementChild;
    const trigger = details.querySelector('summary');
    const mute = details.querySelector('.audio-mute');
    const sliders = [...details.querySelectorAll('[data-volume]')];
    subscribe(settings => {
      details.toggleAttribute('data-muted', settings.muted || (settings.music === 0 && settings.effects === 0));
      mute.setAttribute('aria-pressed', String(settings.muted));
      mute.textContent = settings.muted ? '소리 켜기' : '전체 음소거';
      for (const slider of sliders) {
        slider.value = settings[slider.dataset.volume];
        slider.previousElementSibling.value = `${slider.value}%`;
      }
    }, signal);
    mute.addEventListener('click', () => save('muted', !preferences.muted), { signal });
    for (const slider of sliders) {
      slider.addEventListener('input', () => save(slider.dataset.volume, slider.valueAsNumber), { signal });
    }
    document.addEventListener('pointerdown', event => {
      if (details.open && !details.contains(event.target)) details.open = false;
    }, { signal });
    details.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !details.open) return;
      event.preventDefault();
      event.stopPropagation();
      details.open = false;
      trigger.focus();
    }, { signal });
  }

  document.addEventListener('click', activate, { capture: true });
  document.addEventListener('keydown', activate, { capture: true });
  document.addEventListener('visibilitychange', updateMusic);

  return {
    mount,
    subscribe,
    setArena(open) {
      scene = open ? 'arena' : 'site';
      updateMusic();
    },
  };
}
