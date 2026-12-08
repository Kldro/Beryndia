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

export function createSiteAudio(assetUrl, { publicEffects = {}, importEffects } = {}) {
  const preferences = readPreferences();
  const listeners = new Set();
  const tracks = new Map();
  const hasPublicEffects = Object.keys(publicEffects).length > 0;
  let scene = 'site';
  let activated = false;
  let player;
  let playingScene;
  let effectAssets = publicEffects;
  let localEffects;
  let importingEffects = false;
  let effectError = '';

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

  function settingsSnapshot() {
    return { ...preferences, effectAssets, importingEffects, effectError, localCount: localEffects?.eventCount || 0 };
  }

  function notify() {
    const settings = settingsSnapshot();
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
    listener(settingsSnapshot());
  }

  function useLocalEffects(next) {
    const previous = localEffects;
    localEffects = next;
    effectAssets = next ? { ...publicEffects, ...next.assets } : publicEffects;
    notify();
    previous?.dispose();
  }

  async function selectEffects(file) {
    if (!file || importingEffects) return;
    importingEffects = true;
    effectError = '';
    notify();
    try {
      useLocalEffects(await importEffects(file));
    } catch (error) {
      effectError = error?.message || '효과음 ZIP을 열 수 없어요.';
    } finally {
      importingEffects = false;
      notify();
    }
  }

  function mount(container, signal) {
    if (!container) return;
    container.innerHTML = `<details class="audio-settings">
      <summary class="button button-outline audio-trigger" aria-label="소리 설정" title="소리 설정">${speakerIcon}</summary>
      <section class="audio-panel" aria-label="소리 설정">
        <header><strong>소리 설정</strong><button type="button" class="audio-mute" aria-pressed="false">전체 음소거</button></header>
        <label><span>배경음악</span><output></output><input type="range" min="0" max="100" value="12" data-volume="music"></label>
        <label><span>스킬 효과음</span><output></output><input type="range" min="0" max="100" value="75" data-volume="effects"></label>
        ${!hasPublicEffects && importEffects ? `<div class="audio-import">
          <p data-audio-source role="status"></p>
          <div class="audio-import-actions">
            <button type="button" data-audio-select>원본 효과음 ZIP 선택</button>
            <button type="button" data-audio-remove hidden>해제</button>
          </div>
          <input type="file" accept=".zip,application/zip" data-audio-file hidden>
        </div>` : ''}
      </section>
    </details>`;
    const details = container.firstElementChild;
    const trigger = details.querySelector('summary');
    const mute = details.querySelector('.audio-mute');
    const sliders = [...details.querySelectorAll('[data-volume]')];
    const sourceStatus = details.querySelector('[data-audio-source]');
    const sourceSelect = details.querySelector('[data-audio-select]');
    const sourceRemove = details.querySelector('[data-audio-remove]');
    const sourceFile = details.querySelector('[data-audio-file]');
    subscribe(settings => {
      details.toggleAttribute('data-muted', settings.muted || (settings.music === 0 && settings.effects === 0));
      mute.setAttribute('aria-pressed', String(settings.muted));
      mute.textContent = settings.muted ? '소리 켜기' : '전체 음소거';
      for (const slider of sliders) {
        slider.value = settings[slider.dataset.volume];
        slider.previousElementSibling.value = `${slider.value}%`;
      }
      if (sourceStatus) {
        const muted = settings.muted || settings.effects === 0;
        sourceStatus.textContent = settings.importingEffects ? '압축에서 효과음을 찾는 중이에요.' : settings.effectError ||
          (settings.localCount ? `이 탭에 원본 효과음 ${settings.localCount}종을 적용했어요.${muted ? ' 효과음 음소거 중이에요.' : ''}` :
            '효과음 ZIP을 선택하면 이 탭에서 들을 수 있어요.');
        sourceSelect.disabled = settings.importingEffects;
        sourceSelect.textContent = settings.localCount ? 'ZIP 다시 선택' : '원본 효과음 ZIP 선택';
        sourceRemove.hidden = !settings.localCount;
        sourceRemove.disabled = settings.importingEffects;
      }
    }, signal);
    sourceSelect?.addEventListener('click', () => sourceFile.click(), { signal });
    sourceRemove?.addEventListener('click', () => {
      effectError = '';
      useLocalEffects(undefined);
      sourceSelect.focus();
    }, { signal });
    sourceFile?.addEventListener('change', () => {
      const [file] = sourceFile.files;
      sourceFile.value = '';
      void selectEffects(file);
    }, { signal });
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
