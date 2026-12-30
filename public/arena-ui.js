const number = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const display = value => number.format(value);
const controlLabels = { l: '좌클릭', r: '우클릭', ss: '쉬쉬', sl: '쉬좌', sr: '쉬우' };
const equipmentLabels = { classes: '직업 무기', relics: '고대 유물', rifts: '균열 무기', weapons: '신화 유물', bosses: '보스 무기' };
const warpLabels = {
  behind: '뒤로 순간이동', front: '앞으로 순간이동', blink: '순간이동', swap: '자리 교환', realm: '공간 이동',
};
const difficultyLabels = { normal: '일반', veteran: '숙련', adaptive: '적응형 · 최상' };
const adaptationLabels = { ranged: '원거리 견제 대응', rush: '돌진 대응', strafe: '측면 회피 대응', punish: '스킬 빈틈 노림' };
const duelItems = {
  potion: { slot: 3, name: '상급 포션', color: '#b93960', description: '최대 체력의 50% 회복 · 쿨타임 10초', model: [
    [-.115, -.235, -.06, .115, -.02, .06, '#ac7697'],
    [-.086, -.216, -.063, .086, -.086, .063, '#cb3b63'],
    [-.068, -.02, -.045, .068, .035, .045, '#d8a5bd'],
    [-.048, .035, -.037, .048, .115, .037, '#dfb9ca'],
    [-.062, .11, -.048, .062, .165, .048, '#986345'],
  ] },
  oath: { slot: 4, name: '베르디아의 맹세', color: '#c58a43', description: '3초 무적 · 쿨타임 300초' },
};
const settingsKey = 'beryndia-arena-controls-v1';
const bindingSections = {
  이동: ['forward', 'back', 'left', 'right', 'sprint', 'crouch', 'jump'],
  전투: ['primary', 'secondary', 'duelItem', 'mode', 'view', 'inventory', 'reset'],
  '키보드 조준': ['aimUp', 'aimDown', 'aimLeft', 'aimRight'],
  '빠른 슬롯': Array.from({ length: 9 }, (_, index) => `slot${index + 1}`),
};

function readSettings() {
  try { return JSON.parse(localStorage.getItem(settingsKey)) || {}; }
  catch { return {}; }
}

export function openTrainingArena({ name, color, model, slots, meleeProfile, loadout, duel, createArenaWorld, createArenaRenderer,
  bindArenaControls, arenaDefaultBindings, arenaBindingLabels, normalizeArenaBindings, formatArenaBinding, canBindArenaControl,
  arenaMovementSounds, arenaHitSounds, createArenaAudio, siteAudio, onClose, escape }) {
  const equipment = new Map(loadout?.items?.map(item => [item.key, item]));
  const hasEquipment = equipment.has(loadout?.activeKey);
  const inventoryEnabled = hasEquipment && !duel;
  if (duel) {
    const oath = equipment.get('bosses:beryndia-oath');
    for (const [id, item] of Object.entries(duelItems)) {
      equipment.set(`duel:${id}`, { ...item, key: `duel:${id}`, duelItem: id, slots: [],
        model: item.model || oath?.model, image: id === 'oath' ? oath?.image : undefined });
    }
  }
  const fallback = { name, color, model, slots, meleeProfile };
  let held = equipment.get(loadout?.activeKey) || fallback;
  let equippedKeys = loadout?.equippedKeys?.filter(key => equipment.has(key)) || [];
  const bossKeys = new Set(loadout?.bossKeys?.filter(key => equipment.get(key)?.catalog === 'bosses'));
  if (held.catalog === 'bosses') bossKeys.add(held.key);
  let inventoryCategory = held.catalog || 'classes';
  let inventoryOpen = false;
  let resumeAfterInventory = false;
  let selectedDuelItem;
  let capturing;
  const storedSettings = readSettings();
  let bindings = normalizeArenaBindings(storedSettings.bindings);
  let sensitivity = storedSettings.sensitivity >= .25 && storedSettings.sensitivity <= 2.5 ? Number(storedSettings.sensitivity) : 1;
  let cameraMotion = storedSettings.cameraMotion === true;
  let ownsFullscreen = false;
  const fullscreenRoot = document.documentElement;
  const dialog = document.createElement('dialog');
  let activeSlots = held.slots;
  let hasHealing = activeSlots.some(slot => slot.spell?.healMode);
  let hasNightmare = activeSlots.some(slot => slot.spell?.nightmareCharge);
  let energyLimit = activeSlots.find(slot => slot.spell?.energyLimit)?.spell.energyLimit;
  dialog.className = 'arena-dialog';
  if (duel) dialog.dataset.mode = 'duel';
  dialog.setAttribute('aria-labelledby', 'arena-title');
  dialog.innerHTML = `
    <header class="arena-header">
      <div class="arena-header-title"><h2 id="arena-title">${duel ? 'AI 대련' : '베르디아 수련장'}</h2><strong data-arena-held>${escape(held.name)}</strong></div>
      <div class="arena-header-actions">
        ${inventoryEnabled ? '<button type="button" data-arena-inventory-toggle aria-controls="arena-inventory" aria-expanded="false">인벤토리 <kbd>E</kbd></button>' : ''}
        ${hasEquipment || hasHealing ? `<button type="button" data-arena-input="mode" data-arena-mode aria-pressed="false" title="Q로 모드 전환" ${hasHealing ? '' : 'hidden'}>전투 모드 · Q</button>` : ''}
        <button type="button" data-arena-input="view" data-arena-view aria-label="시점 변경" aria-pressed="false" title="F5 또는 V로 시점 변경">1인칭</button>
        <button type="button" data-arena-input="pause" data-arena-pause hidden>멈춤</button>
        <button type="button" data-arena-settings-open aria-controls="arena-settings" aria-expanded="false">조작 설정</button>
        ${duel ? '' : '<button type="button" data-arena-reset title="T로도 초기화할 수 있어요">초기화</button>'}
        <button type="button" data-arena-fullscreen aria-pressed="false">전체화면</button>
        <button type="button" data-arena-close>닫기</button>
        <div data-arena-audio></div>
      </div>
    </header>
    <div class="arena-viewport">
      <canvas class="arena-canvas" tabindex="0" aria-label="${duel ? 'AI 대련장' : '1인칭 수련장'}"></canvas>
      <div class="arena-warp-cue" aria-hidden="true" hidden><span></span></div>
      <div class="arena-hud">
        ${duel ? `<div class="arena-target arena-duel-player">
          <div class="arena-target-heading"><strong>나</strong><span data-duel-player-hp></span></div>
          <div class="arena-health-track"><progress aria-label="내 체력" data-duel-player-health></progress></div>
          <span class="arena-target-status" data-duel-player-status hidden></span>
        </div>
        <div class="arena-score arena-duel-clock">
          <span data-duel-clock-label>남은 시간</span><strong data-duel-clock></strong>
          <small data-duel-match-status></small>
        </div>` : ''}
        <div class="arena-target${duel ? ' arena-duel-rival' : ''}">
          <div class="arena-target-heading">
            <strong data-arena-target-label>${duel ? 'AI 상대' : '훈련 허수아비'}</strong><span data-arena-hp></span>
          </div>
          <div class="arena-health-track"><progress aria-label="${duel ? 'AI 상대 체력' : '허수아비 체력'}" data-arena-health></progress></div>
          <span class="arena-target-status" data-arena-state hidden></span>
        </div>
        ${duel ? '' : `<div class="arena-score">
          <span data-arena-score-label>누적 피해</span><strong data-arena-damage>0</strong>
          <small data-arena-strikes>0회 적중</small>
        </div>`}
      </div>
      ${duel ? '<div class="arena-duel-countdown" data-duel-countdown hidden aria-hidden="true"></div>' : ''}
      <div class="arena-crosshair" aria-hidden="true">
        <span class="arena-contact-mark"></span>
        <progress class="arena-reticle-charge" data-arena-melee-charge max="1" value="1"></progress>
      </div>
      <output class="arena-hit" data-arena-hit aria-hidden="true" hidden></output>
      <output class="arena-hit arena-hit-melee" data-arena-melee-hit aria-hidden="true" hidden></output>
      <p class="arena-notice" data-arena-message hidden></p>
      <div class="arena-touch" aria-label="터치 조작">
        <div class="arena-touch-move">
          <button type="button" data-arena-input="forward" aria-label="앞으로">↑</button>
          <button type="button" data-arena-input="left" aria-label="왼쪽">←</button>
          <button type="button" data-arena-input="back" aria-label="뒤로">↓</button>
          <button type="button" data-arena-input="right" aria-label="오른쪽">→</button>
        </div>
        <div class="arena-touch-actions">
          <button type="button" data-arena-input="sprint" aria-pressed="false">달리기</button>
          <button type="button" data-arena-input="crouch">웅크리기</button>
          <button type="button" data-arena-input="jump">점프</button>
          ${duel ? '<button type="button" data-arena-input="duelItem" data-arena-use-item hidden>아이템 사용</button>' : ''}
          ${Object.entries(controlLabels).filter(([input]) => hasEquipment || input === 'l' || activeSlots.some(slot => slot.input === input))
            .map(([input, label]) => `<button type="button" data-arena-input="${input}" ${input === 'l' || activeSlots.some(slot => slot.input === input) ? '' : 'hidden'}>${label}</button>`).join('')}
        </div>
      </div>
      <div class="arena-overlay">
        <section aria-labelledby="arena-ready-title">
          <h3 id="arena-ready-title">${duel ? '대련 준비' : '조준하고 스킬을 써 보세요'}</h3>
          ${duel ? `<div class="arena-duel-portrait" data-duel-intro>
            ${duel.opponent.image ? `<img src="${escape(duel.opponent.image)}" alt="" decoding="async">` : ''}
            <div><small>AI 상대 · ${difficultyLabels[duel.difficulty] || difficultyLabels.normal}</small><strong>${escape(duel.opponent.name)}</strong>
            ${duel.opponentSupport ? `<small>보조 · ${escape(duel.opponentSupport.name)}</small>` : ''}</div>
          </div>
          <div class="arena-duel-outcome" data-duel-outcome hidden></div>` : ''}
          <dl class="arena-desktop-keymap" data-arena-keymap></dl>
          <p class="arena-touch-hint">화면을 끌어 조준하고 방향키와 스킬 버튼을 사용하세요.</p>
          <button type="button" class="button button-accent" data-arena-start>${duel ? '대련 시작' : '조준 시작'}</button>
          <p data-arena-overlay-info></p>
        </section>
      </div>
    </div>
    <section id="arena-settings" class="arena-settings" aria-labelledby="arena-settings-title" hidden>
      <header>
        <h3 id="arena-settings-title">조작 설정</h3>
        <button class="button button-outline" type="button" data-arena-settings-close>돌아가기</button>
      </header>
      <div class="arena-look-settings">
        <label for="arena-sensitivity">조준 감도 <output data-arena-sensitivity-value for="arena-sensitivity"></output></label>
        <input id="arena-sensitivity" type="range" min="25" max="250" step="5" data-arena-sensitivity>
        <label class="arena-camera-option"><input type="checkbox" data-arena-camera-motion> 걷기 흔들림과 달리기 시야 확대</label>
      </div>
      <div class="arena-bindings" data-arena-bindings></div>
      <p data-arena-bind-feedback aria-live="polite">바꿀 항목을 누른 뒤 새 키를 입력하세요.</p>
      <button class="button button-outline" type="button" data-arena-settings-reset>기본값으로 복원</button>
    </section>
    ${inventoryEnabled ? `<section id="arena-inventory" class="arena-inventory" data-arena-inventory aria-labelledby="arena-inventory-title" hidden>
      <header class="arena-inventory-header">
        <h3 id="arena-inventory-title" tabindex="-1">수련장 인벤토리</h3>
        <button class="arena-inventory-close" type="button" data-arena-inventory-close>수련 복귀 <kbd aria-hidden="true">E</kbd></button>
      </header>
      <div class="arena-inventory-body">
        <section class="arena-inventory-loadout" aria-label="현재 장착">
          <div class="arena-inventory-held" data-arena-inventory-held></div>
          <section class="arena-inventory-set" aria-labelledby="arena-inventory-equipped-title">
            <h4 id="arena-inventory-equipped-title">장착 슬롯</h4>
            <div class="arena-inventory-equipped" data-arena-inventory-equipped role="group" aria-label="주 무기와 보조 무기 슬롯"></div>
            <button class="arena-inventory-action" type="button" data-arena-unequip hidden>보조 무기 해제</button>
          </section>
          <div class="arena-inventory-bosses">
            <div class="arena-inventory-panel-heading"><h4>보스 무기 <span data-arena-inventory-boss-count hidden></span></h4>
              <button class="arena-inventory-action" type="button" data-arena-open-bosses aria-label="보스 무기 추가">+ 추가</button></div>
            <div class="arena-inventory-boss-slots" data-arena-inventory-bosses></div>
          </div>
        </section>
        <section class="arena-inventory-library" aria-label="무기 목록" data-arena-inventory-library>
          <div class="arena-inventory-panel-heading">
            <h4>무기 보관함</h4>
            <label class="arena-inventory-search"><span class="visually-hidden">현재 유형에서 무기 검색</span>
              <input type="search" data-arena-inventory-search placeholder="무기 검색" autocomplete="off"></label>
          </div>
          <div class="arena-inventory-tabs" role="group" aria-label="무기 유형">
            ${Object.entries(equipmentLabels).map(([type, label]) => `<button type="button" data-arena-inventory-tab="${type}" aria-pressed="false">${label}</button>`).join('')}
          </div>
          <p class="arena-inventory-info" data-arena-inventory-hint aria-live="polite"></p>
          <div class="arena-inventory-items" data-arena-inventory-items role="group" aria-label="선택할 수 있는 무기"></div>
        </section>
      </div>
      <footer class="arena-inventory-quick">
        <h4 id="arena-inventory-quick-title">빠른 무기 선택</h4>
        <div class="arena-inventory-quick-slots" data-arena-inventory-quick role="group" aria-labelledby="arena-inventory-quick-title"></div>
      </footer>
    </section>` : ''}
    <div class="arena-combat-dock">
      <div class="arena-skill-strip" role="group" aria-label="스킬 상태" data-arena-skill-strip></div>
      ${hasEquipment ? '<div class="arena-hotbar" data-arena-hotbar role="group" aria-label="빠른 무기 선택"></div>' : ''}
    </div>
    <p class="visually-hidden" role="status" data-arena-status></p>`;

  const canvas = dialog.querySelector('canvas');
  const viewport = canvas.closest('.arena-viewport');
  const settings = dialog.querySelector('#arena-settings');
  const settingsOpen = dialog.querySelector('[data-arena-settings-open]');
  const settingsClose = settings.querySelector('[data-arena-settings-close]');
  const bindingList = settings.querySelector('[data-arena-bindings]');
  const bindFeedback = settings.querySelector('[data-arena-bind-feedback]');
  const sensitivityInput = settings.querySelector('[data-arena-sensitivity]');
  const sensitivityValue = settings.querySelector('[data-arena-sensitivity-value]');
  const cameraOption = settings.querySelector('[data-arena-camera-motion]');
  const touchItem = dialog.querySelector('[data-arena-use-item]');
  const heldName = dialog.querySelector('[data-arena-held]');
  const inventory = dialog.querySelector('[data-arena-inventory]');
  const inventoryToggle = dialog.querySelector('[data-arena-inventory-toggle]');
  const inventoryTitle = dialog.querySelector('#arena-inventory-title');
  const inventoryItems = dialog.querySelector('[data-arena-inventory-items]');
  const inventorySearch = dialog.querySelector('[data-arena-inventory-search]');
  const inventoryTabs = dialog.querySelectorAll('[data-arena-inventory-tab]');
  const inventoryHint = dialog.querySelector('[data-arena-inventory-hint]');
  const inventoryHeld = dialog.querySelector('[data-arena-inventory-held]');
  const inventoryEquipped = dialog.querySelector('[data-arena-inventory-equipped]');
  const inventoryBosses = dialog.querySelector('[data-arena-inventory-bosses]');
  const inventoryBossCount = dialog.querySelector('[data-arena-inventory-boss-count]');
  const inventoryQuickSlots = dialog.querySelector('[data-arena-inventory-quick]');
  const unequip = dialog.querySelector('[data-arena-unequip]');
  const hotbar = dialog.querySelector('[data-arena-hotbar]');
  const skillStrip = dialog.querySelector('[data-arena-skill-strip]');
  const warpCue = dialog.querySelector('.arena-warp-cue');
  const warpLabel = warpCue.querySelector('span');
  const overlay = dialog.querySelector('.arena-overlay');
  const start = dialog.querySelector('[data-arena-start]');
  const fullscreen = dialog.querySelector('[data-arena-fullscreen]');
  const reset = dialog.querySelector('[data-arena-reset]');
  const notice = dialog.querySelector('[data-arena-message]');
  const overlayInfo = dialog.querySelector('[data-arena-overlay-info]');
  const status = dialog.querySelector('[data-arena-status]');
  const damageLabel = dialog.querySelector('[data-arena-damage]');
  const strikesLabel = dialog.querySelector('[data-arena-strikes]');
  const hpLabel = dialog.querySelector('[data-arena-hp]');
  const health = dialog.querySelector('[data-arena-health]');
  const targetState = dialog.querySelector('[data-arena-state]');
  const targetPanel = health.closest('.arena-target');
  const targetLabel = dialog.querySelector('[data-arena-target-label]');
  const scoreLabel = dialog.querySelector('[data-arena-score-label]');
  const readyTitle = dialog.querySelector('#arena-ready-title');
  const keymap = dialog.querySelector('[data-arena-keymap]');
  const touchHint = dialog.querySelector('.arena-touch-hint');
  const duelHud = duel && {
    playerHp: dialog.querySelector('[data-duel-player-hp]'),
    playerHealth: dialog.querySelector('[data-duel-player-health]'),
    playerStatus: dialog.querySelector('[data-duel-player-status]'),
    clock: dialog.querySelector('[data-duel-clock]'),
    clockLabel: dialog.querySelector('[data-duel-clock-label]'),
    matchStatus: dialog.querySelector('[data-duel-match-status]'),
    countdown: dialog.querySelector('[data-duel-countdown]'),
    intro: dialog.querySelector('[data-duel-intro]'),
    outcome: dialog.querySelector('[data-duel-outcome]'),
  };
  const modeButton = dialog.querySelector('[data-arena-mode]');
  const meleeCharge = dialog.querySelector('[data-arena-melee-charge]');
  const viewButton = dialog.querySelector('[data-arena-view]');
  const hitNumbers = {
    skill: { element: dialog.querySelector('[data-arena-hit]'), until: 0 },
    melee: { element: dialog.querySelector('[data-arena-melee-hit]'), until: 0 },
  };
  let skillRows = [];
  const events = new AbortController();
  const { signal } = events;
  let closed = false;
  let active = false;
  let raf;
  let previous = 0;
  let lastHud = -1;
  let contactUntil = 0;
  let duelHitUntil = 0;
  const recentCasts = new Map();
  let renderer;
  let controls;
  let snapView = false;
  let noticeTimeout;
  let warpCueTimeout;
  let warpCueMotion;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  reduceMotion.addEventListener('change', event => {
    if (event.matches) {
      warpCueMotion?.cancel();
      for (const hit of Object.values(hitNumbers)) hit.motion?.cancel();
    }
  }, { signal });
  const presentedPlayer = {};
  const audio = createArenaAudio();
  function preloadSlots() {
    const names = new Set([...Object.values(arenaHitSounds), ...Object.values(arenaMovementSounds)]);
    const addCues = cues => { for (const cue of cues || []) names.add(cue.sound); };
    function addHit(hit) {
      addCues(hit.atOriginSounds);
      addCues(hit.onHitSounds);
      addCues(hit.flight?.sounds);
      if (hit.landing?.sound) names.add(hit.landing.sound.sound);
      for (const phase of [hit.flight, hit.landing, hit.followUp]) {
        for (const next of phase?.hits || []) addHit(next);
      }
      for (const choice of hit.choices || []) addHit(choice);
      if (hit.launchAtTarget) addHit(hit.launchAtTarget);
    }
    const preloadedSlots = duel ? [...activeSlots, ...duel.opponent.slots, ...(duel.opponentSupport?.slots || [])] : activeSlots;
    for (const { sounds, spell } of preloadedSlots) {
      addCues(sounds);
      const variants = [spell, spell?.tickPassive, spell?.onDamagePassive, spell?.onKillPassive,
        spell?.healMode, ...Object.values(spell?.nightmareStages || {}), ...[spell?.buffed].flat()].filter(Boolean);
      const stages = variants.flatMap(variant => [variant, ...(variant.combo || [])]);
      for (const stage of stages) {
        addCues(stage.sounds);
        for (const hit of stage.hits || []) addHit(hit);
        for (const hit of stage.onLandingHits || []) addHit(hit);
      }
    }
    audio.preload(names);
  }
  let currentAssets;
  let soundEnabled = false;
  siteAudio?.mount(dialog.querySelector('[data-arena-audio]'), signal);
  siteAudio?.subscribe(({ muted, effects, effectAssets }) => {
    soundEnabled = !muted && effects > 0 && Object.keys(effectAssets).length > 0;
    audio.setVolume(effects / 100);
    audio.setEnabled(soundEnabled);
    if (currentAssets !== effectAssets) {
      currentAssets = effectAssets;
      audio.setAssets(effectAssets);
      preloadSlots();
    }
  }, signal);

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function bindingLabel(action) {
    return formatArenaBinding(bindings[action]);
  }

  function saveControls() {
    controls.setBindings(bindings);
    controls.setSensitivity(sensitivity);
    world.frame.cameraMotion = cameraMotion;
    try { localStorage.setItem(settingsKey, JSON.stringify({ bindings, sensitivity, cameraMotion })); } catch {}
  }

  function showKeyHints() {
    const labels = actions => actions.map(bindingLabel).join(' / ');
    const hints = [
      [labels(['forward', 'left', 'back', 'right']), '이동'],
      [bindingLabel('sprint'), `달리기 · ${bindingLabel('forward')} 두 번도 가능`],
      [bindingLabel('jump'), '점프'],
      [bindingLabel('crouch'), '웅크리기 · 두 번 눌러 쉬쉬'],
      [labels(['primary', 'secondary']), '스킬 · 웅크린 채 쓰면 쉬좌·쉬우'],
      [bindingLabel('view'), '1인칭·3인칭 전환'],
      [duel ? labels(['slot1', 'slot2', 'slot3', 'slot4']) : labels(['inventory', 'slot1', 'slot2']),
        duel ? '무기·아이템 선택 · 스크롤로 전환' : '인벤토리 · 무기 바꾸기'],
      ...(duel ? [[bindingLabel('secondary'), '들고 있는 포션·맹세 사용']] : []),
      ['Esc', '일시정지'],
    ];
    keymap.innerHTML = hints.map(([key, label]) => `<div><dt><kbd>${escape(key)}</kbd></dt><dd>${escape(label)}</dd></div>`).join('');
    for (const badge of dialog.querySelectorAll('[data-arena-inventory-toggle] kbd, [data-arena-inventory-close] kbd')) {
      setText(badge, bindingLabel('inventory'));
    }
    if (viewButton) viewButton.title = `${bindingLabel('view')}로 시점 변경`;
    if (reset) reset.title = `${bindingLabel('reset')}로 초기화`;
    if (modeButton) modeButton.title = `${bindingLabel('mode')}로 모드 전환`;
  }

  function drawControlSettings() {
    sensitivityInput.value = Math.round(sensitivity * 100);
    setText(sensitivityValue, `${sensitivityInput.value}%`);
    cameraOption.checked = cameraMotion;
    bindingList.innerHTML = Object.entries(bindingSections).map(([title, actions]) => `<fieldset>
      <legend>${title}</legend>${actions.filter(action => arenaBindingLabels[action]).map(action => `<div>
        <span>${escape(arenaBindingLabels[action])}</span><button type="button" data-arena-bind="${action}"
          aria-label="${escape(`${arenaBindingLabels[action]} · ${bindingLabel(action)}`)}" aria-pressed="false">${escape(bindingLabel(action))}</button>
      </div>`).join('')}</fieldset>`).join('');
  }

  function changeSettings(open) {
    capturing = undefined;
    if (open) {
      controls.pause('settings');
      drawControlSettings();
      setText(bindFeedback, '바꿀 항목을 누른 뒤 새 키를 입력하세요. Esc로 입력을 취소할 수 있어요.');
    }
    settings.hidden = !open;
    viewport.inert = open || inventoryOpen;
    dialog.toggleAttribute('data-settings-open', open);
    settingsOpen.setAttribute('aria-expanded', String(open));
    (open ? settingsClose : settingsOpen).focus({ preventScroll: true });
  }

  function assignBinding(code) {
    const action = capturing;
    if (!canBindArenaControl(action, code)) {
      setText(bindFeedback, '이 항목에 지정할 수 없는 키예요. 다른 키를 눌러 주세요.');
      return;
    }
    const duplicate = Object.keys(bindings).find(key => key !== action && bindings[key] === code);
    if (duplicate && !canBindArenaControl(duplicate, bindings[action])) {
      setText(bindFeedback, `${arenaBindingLabels[duplicate]}에 지정된 키예요. 다른 키를 눌러 주세요.`);
      return;
    }
    if (duplicate) bindings[duplicate] = bindings[action];
    bindings[action] = code;
    capturing = undefined;
    saveControls();
    drawControlSettings();
    showKeyHints();
    if (hotbar) showHotbar();
    if (inventoryOpen) showEquipment();
    bindingList.querySelector(`[data-arena-bind="${action}"]`)?.focus({ preventScroll: true });
    setText(bindFeedback, duplicate ? `${arenaBindingLabels[action]}과 ${arenaBindingLabels[duplicate]}의 키를 맞바꿨어요.`
      : `${arenaBindingLabels[action]} 키를 ${bindingLabel(action)}(으)로 바꿨어요.`);
  }

  function say(message) {
    setText(notice, message);
    setText(status, message);
    notice.hidden = false;
    clearTimeout(noticeTimeout);
    noticeTimeout = setTimeout(() => { notice.hidden = true; }, 1800);
  }

  function updateSkillStrip() {
    skillStrip.innerHTML = selectedDuelItem ? `<div class="arena-slot arena-slot-item" data-duel-held-status>
      <strong>${escape(duelItems[selectedDuelItem].name)}</strong><kbd>${escape(bindingLabel('secondary'))}</kbd>
      <small>${escape(duelItems[selectedDuelItem].description)}</small></div>` : activeSlots.map(slot => `<div class="arena-slot" data-arena-slot="${slot.input}" title="${escape(slot.name)}">
      <strong>${escape(slot.name)}</strong><kbd>${controlLabels[slot.input]}</kbd><small></small>
    </div>`).join('');
    skillRows = activeSlots.map(slot => {
      const element = skillStrip.querySelector(`[data-arena-slot="${slot.input}"]`);
      return { slot, element, state: element.querySelector('small') };
    });
    for (const input of Object.keys(controlLabels)) {
      const button = dialog.querySelector(`.arena-touch-actions [data-arena-input="${input}"]`);
      if (button) button.hidden = input !== 'l' && !activeSlots.some(slot => slot.input === input);
    }
  }

  function itemImage(item) {
    return item?.image ? `<img src="${escape(item.image)}" alt="" decoding="async">` : '<span class="arena-item-placeholder" aria-hidden="true">+</span>';
  }

  function itemAccent(item) {
    return /^#[\da-f]{6}$/i.test(item?.color) ? `style="--arena-item-accent: ${item.color}"` : '';
  }

  function showHotbar() {
    const keys = [equippedKeys[0], equippedKeys[1], ...bossKeys];
    if (duel) keys.push(...Object.keys(duelItems).map(id => `duel:${id}`));
    hotbar.innerHTML = keys.map((key, index) => {
      const item = equipment.get(key);
      if (duel && !item) return '';
      const slot = index + 1;
      const active = Boolean(item && item.key === held.key);
      const label = item?.name || (slot === 1 ? '주 무기 선택' : equippedKeys.length === 1 && equipment.get(equippedKeys[0])?.catalog === 'weapons' ? '단독 장착' : '보조 무기 선택');
      const consumable = item?.duelItem;
      return `<button type="button" data-arena-hotbar-slot="${slot}" ${item ? `data-arena-hotbar-key="${escape(item.key)}"` : ''}
        ${consumable ? `data-duel-item="${consumable}"` : ''} aria-pressed="${active}" aria-label="${escape(label)}"
        title="${escape(consumable ? `${label} · ${item.description}` : label)}" ${!item && label === '단독 장착' ? 'disabled' : ''}>
        ${slot <= 9 ? `<kbd aria-hidden="true">${escape(bindingLabel(`slot${slot}`))}</kbd>` : ''}
        ${consumable === 'potion' ? '<i class="arena-potion-art" aria-hidden="true"></i>' : itemImage(item)}
        <span>${escape(label)}</span>${consumable ? '<small data-duel-item-state></small>' : ''}
      </button>`;
    }).join('');
    if (duel) drawDuelItems();
  }

  function inventorySlot(key, slot, label, emptyLabel, locked = false) {
    const item = equipment.get(key);
    const active = Boolean(item && item.key === held.key);
    return `<button class="arena-inventory-slot" type="button" data-arena-inventory-slot="${slot}" aria-pressed="${active}"
      ${item ? 'data-equipped' : ''} ${locked ? 'disabled' : ''} ${itemAccent(item)}>
      <span class="arena-inventory-slot-art">${locked ? '<span aria-hidden="true">—</span>' : itemImage(item)}</span>
      <span class="arena-inventory-slot-copy"><small>${slot <= 9 ? `<kbd aria-hidden="true">${escape(bindingLabel(`slot${slot}`))}</kbd>` : ''}${label}</small>
      <strong>${escape(item?.name || emptyLabel)}</strong></span>
    </button>`;
  }

  function showInventoryQuickSlots() {
    const keys = [equippedKeys[0], equippedKeys[1], ...bossKeys];
    const mythic = equipment.get(keys[0])?.catalog === 'weapons';
    inventoryQuickSlots.innerHTML = Array.from({ length: 9 }, (_, index) => {
      const slot = index + 1;
      const item = equipment.get(keys[index]);
      const locked = index === 1 && mythic;
      const label = item?.name || (locked ? '신화 유물 단독 장착' : ['주 무기 선택', '보조 무기 선택'][index] || '보스 무기 추가');
      return `<button type="button" data-arena-inventory-quick-slot="${slot}" aria-pressed="${item?.key === held.key}"
        aria-label="${slot}번 슬롯 · ${escape(label)}" title="${escape(label)}" ${item ? 'data-equipped' : ''} ${locked ? 'disabled' : ''} ${itemAccent(item)}>
        <kbd aria-hidden="true">${escape(bindingLabel(`slot${slot}`))}</kbd>${locked ? '<span class="arena-item-placeholder" aria-hidden="true">—</span>' : itemImage(item)}
      </button>`;
    }).join('');
  }

  function showInventoryLoadout() {
    inventoryHeld.innerHTML = `<div class="arena-inventory-held-art" ${itemAccent(held)}>${itemImage(held)}</div>
      <div><span>손에 든 무기</span><strong>${escape(held.name)}</strong><small>${equipmentLabels[held.catalog]}</small></div>`;
    const solo = equipment.get(equippedKeys[0])?.catalog === 'weapons';
    inventoryEquipped.innerHTML = [
      inventorySlot(equippedKeys[0], 1, '주 무기', '무기 선택'),
      inventorySlot(equippedKeys[1], 2, '보조 무기', solo ? '신화 유물 단독 장착' : '무기 선택', solo),
    ].join('');
    inventoryBosses.innerHTML = [...bossKeys].map((key, index) => {
      const item = equipment.get(key);
      const removable = held.key !== key || equippedKeys.length > 0 || bossKeys.size > 1;
      return `<div class="arena-inventory-boss-slot">${inventorySlot(key, index + 3, '보스 무기')}
        <button type="button" class="arena-inventory-remove" data-arena-remove-boss="${escape(key)}"
          aria-label="${escape(item.name)} 해제" title="${escape(item.name)} 해제" ${removable ? '' : 'disabled'}>×</button></div>`;
    }).join('') || '<p class="arena-inventory-boss-empty">담은 보스 무기가 없어요.</p>';
    inventoryBossCount.hidden = bossKeys.size === 0;
    inventoryBossCount.textContent = bossKeys.size;
    unequip.hidden = !equippedKeys[1];
    showInventoryQuickSlots();
  }

  function showEquipment(focusKey, resetScroll = false) {
    for (const button of inventoryTabs) button.setAttribute('aria-pressed', String(button.dataset.arenaInventoryTab === inventoryCategory));
    const classHeld = equippedKeys.some(key => equipment.get(key)?.catalog === 'classes');
    const accessory = inventoryCategory === 'rifts' || inventoryCategory === 'relics';
    const blocked = accessory && !classHeld;
    const hints = {
      classes: '직업 무기는 균열 무기 또는 고대 유물 한 개와 함께 장착할 수 있어요.',
      rifts: '보조 슬롯에 균열 무기를 장착해요.',
      relics: '보조 슬롯에 고대 유물을 장착해요.',
      weapons: '신화 유물은 주 무기 슬롯에 단독으로 장착해요.',
      bosses: '보스 무기는 주·보조 슬롯과 별도로 여러 개 장착할 수 있어요.',
    };
    setText(inventoryHint, blocked ? '보조 무기를 장착하려면 직업 무기를 먼저 선택하세요.' : hints[inventoryCategory]);
    showInventoryLoadout();
    showInventoryItems(blocked, focusKey, resetScroll);
  }

  function showInventoryItems(blocked, focusKey, resetScroll = false) {
    const scrollTop = inventoryItems.scrollTop;
    const query = inventorySearch.value.trim().normalize('NFC').toLocaleLowerCase('ko');
    inventoryItems.innerHTML = [...equipment.values()].filter(item => item.catalog === inventoryCategory &&
      (!query || item.name.normalize('NFC').toLocaleLowerCase('ko').includes(query))).map(item => {
      const active = item.key === held.key;
      const equipped = equippedKeys.includes(item.key) || bossKeys.has(item.key);
      return `<button type="button" data-arena-item="${escape(item.key)}" aria-pressed="${active}" ${equipped ? 'data-equipped' : ''}
        ${blocked && !equipped ? 'disabled' : ''} ${itemAccent(item)}>
        <span class="arena-inventory-item-art">${itemImage(item)}</span>
        <span class="arena-inventory-item-copy"><strong>${escape(item.name)}</strong>
          ${equipped ? `<small>${active ? '손에 듦' : '장착 중'}</small>` : ''}</span>
      </button>`;
    }).join('') || `<p class="arena-inventory-empty" role="status">${query ? '검색한 무기가 없어요.' : '이 유형에서 선택할 수 있는 무기가 없어요.'}</p>`;
    inventoryItems.scrollTop = resetScroll ? 0 : scrollTop;
    if (focusKey) [...inventoryItems.children].find(button => button.dataset.arenaItem === focusKey)?.focus({ preventScroll: true });
  }

  function holdItem(key) {
    const item = equipment.get(key);
    if (!item) return false;
    if (item.key === held.key) return true;
    if (!renderer.setWeapon(item.model, item.color) || !world.equip(item)) return false;
    held = item;
    selectedDuelItem = item.duelItem;
    if (touchItem) touchItem.hidden = !selectedDuelItem;
    activeSlots = item.slots;
    hasHealing = world.canHeal ?? activeSlots.some(slot => slot.spell?.healMode);
    hasNightmare = activeSlots.some(slot => slot.spell?.nightmareCharge);
    energyLimit = activeSlots.find(slot => slot.spell?.energyLimit)?.spell.energyLimit;
    recentCasts.clear();
    setText(heldName, item.name);
    updateSkillStrip();
    preloadSlots();
    drawHud();
    setText(status, `${item.name} 들었어요.`);
    return true;
  }

  function equipItem(key) {
    const item = equipment.get(key);
    if (!item) return;
    const job = equippedKeys.find(equipped => equipment.get(equipped)?.catalog === 'classes');
    const accessory = item.catalog === 'relics' || item.catalog === 'rifts';
    if (accessory && !job && !equippedKeys.includes(key)) return;
    if (!holdItem(key)) return;
    if (item.catalog === 'bosses') bossKeys.add(key);
    else if (item.catalog === 'weapons') equippedKeys = [key];
    else if (item.catalog === 'classes') equippedKeys = [key, ...equippedKeys.slice(1)];
    else if (job) equippedKeys = [job, key];
    showHotbar();
    showEquipment(key);
  }

  function selectSlot(index) {
    const consumable = duel && Object.entries(duelItems).find(([, item]) => item.slot === index)?.[0];
    const key = consumable ? `duel:${consumable}` : index < 3 ? equippedKeys[index - 1] : [...bossKeys][index - 3];
    if (key) {
      holdItem(key);
      showHotbar();
      if (inventoryOpen) showEquipment();
    } else if (inventoryEnabled && index < 3 && !(index === 2 && equipment.get(equippedKeys[0])?.catalog === 'weapons')) {
      showInventory(index === 1 || !equippedKeys.some(item => equipment.get(item)?.catalog === 'classes') ? 'classes' : 'rifts');
    }
  }

  function cycleSlot(direction) {
    const buttons = [...hotbar.querySelectorAll('[data-arena-hotbar-key]:not(:disabled)')];
    if (buttons.length < 2) return;
    const current = buttons.findIndex(button => button.dataset.arenaHotbarKey === held.key);
    const next = buttons[(current + direction + buttons.length) % buttons.length];
    selectSlot(Number(next.dataset.arenaHotbarSlot));
  }

  function useSelectedItem() {
    if (!selectedDuelItem || !active || world.frame.duel.phase !== 'fighting') return;
    advanceTo(performance.now());
    const item = duelItems[selectedDuelItem];
    const state = world.frame.duel.items?.[selectedDuelItem];
    if (!state) return;
    if (state.count <= 0) say(`${item.name}을 모두 사용했어요.`);
    else if (state.cooldown > 0) say(`${item.name} · ${Math.ceil(state.cooldown)}초 뒤 사용 가능`);
    else if (!world.useDuelItem(selectedDuelItem)) {
      say(selectedDuelItem === 'potion' && world.frame.playerHealth >= world.frame.duel.playerMaxHp
        ? '이미 체력이 가득 차 있어요.' : '지금은 아이템을 사용할 수 없어요.');
    }
    drawHud();
  }

  function setInventoryCategory(category, focusTab = false) {
    const changed = inventoryCategory !== category;
    inventoryCategory = category;
    if (changed) {
      inventorySearch.value = '';
      showEquipment(undefined, true);
    }
    if (focusTab) {
      const tab = [...inventoryTabs].find(button => button.dataset.arenaInventoryTab === category);
      tab.focus({ preventScroll: true });
      tab.scrollIntoView({ block: 'nearest' });
    }
  }

  function showInventory(category = held.catalog || 'classes') {
    if (inventoryOpen) {
      setInventoryCategory(category, true);
      return;
    }
    inventoryCategory = category;
    inventorySearch.value = '';
    resumeAfterInventory = active;
    inventoryOpen = true;
    controls.pause('inventory');
    canvas.inert = true;
    overlay.hidden = true;
    dialog.dataset.inventoryOpen = '';
    inventory.hidden = false;
    inventoryToggle.setAttribute('aria-expanded', 'true');
    showEquipment(undefined, true);
    inventoryTitle.focus({ preventScroll: true });
  }

  function hideInventory() {
    const resume = resumeAfterInventory;
    resumeAfterInventory = inventoryOpen = false;
    inventory.hidden = true;
    delete dialog.dataset.inventoryOpen;
    canvas.inert = false;
    overlay.hidden = active;
    inventoryToggle.setAttribute('aria-expanded', 'false');
    if (resume) controls.start();
    else {
      renderer.draw(world.frame);
      inventoryToggle.focus({ preventScroll: true });
    }
  }

  function toggleInventory() {
    if (inventoryOpen) hideInventory();
    else showInventory();
  }

  function markContact(kind) {
    if (kind !== 'critical' && dialog.dataset.contact === 'critical' && world.frame.now < contactUntil) return;
    dialog.dataset.contact = kind;
    contactUntil = world.frame.now + .18;
  }

  function clearWarpCue() {
    clearTimeout(warpCueTimeout);
    warpCueMotion?.cancel();
    warpCueMotion = undefined;
    warpCue.hidden = true;
  }

  function showWarpCue(variant) {
    snapView = true;
    clearWarpCue();
    const cue = Object.hasOwn(warpLabels, variant) ? variant : 'blink';
    warpCue.dataset.variant = cue;
    setText(warpLabel, warpLabels[cue]);
    setText(status, warpLabels[cue]);
    warpCue.hidden = false;
    if (!reduceMotion.matches) {
      warpCueMotion = warpCue.animate([{ opacity: 1 }, { opacity: 1, offset: .46 }, { opacity: 0 }],
        { duration: 430, easing: 'ease-out', fill: 'forwards' });
    }
    warpCueTimeout = setTimeout(clearWarpCue, 450);
  }

  const world = createArenaWorld(activeSlots, event => {
    if (event.type === 'sound') {
      audio.play(event.cue);
    } else if (event.type === 'duel-item') {
      const label = `${event.side === 'opponent' ? 'AI · ' : ''}${duelItems[event.item].name}`;
      say(event.item === 'potion' ? `${label} · 체력 +${display(event.amount)}` : `${label} · 3초 무적`);
    } else if (event.type === 'duel-hit') {
      duelHitUntil = world.frame.now + .23;
      dialog.toggleAttribute('data-duel-hit', true);
      setText(status, `${event.name} · 피해 ${display(event.amount)} 받음`);
    } else if (event.type === 'hit') {
      markContact(event.critical ? 'critical' : 'hit');
      const hit = event.melee ? hitNumbers.melee : hitNumbers.skill;
      const { element } = hit;
      element.textContent = display(event.amount);
      element.toggleAttribute('data-critical', Boolean(event.critical));
      element.hidden = false;
      hit.until = world.frame.now + .66;
      hit.motion?.cancel();
      if (!reduceMotion.matches) {
        hit.motion = element.animate([
          { transform: 'translateY(4px) scale(.90)', opacity: .88 },
          { transform: 'translateY(-3px) scale(1)', opacity: 1, offset: .18 },
          { transform: 'translateY(-17px) scale(1)', opacity: 1, offset: .68 },
          { transform: 'translateY(-25px) scale(.98)', opacity: 0 },
        ], { duration: 660, easing: 'ease-out', fill: 'forwards' });
      }
      setText(status, `${event.name} · ${display(event.amount)} 피해`);
    } else if (event.type === 'cast') {
      recentCasts.set(event.sourceInput, world.frame.now + .24);
      notice.hidden = true;
      setText(status, event.name);
    } else if (event.type === 'aim-needed') {
      say(`${event.target === 'ground' ? '바닥이나 벽을' : duel ? '상대를' : '허수아비를'} 조준하세요.`);
    } else if (event.type === 'warp-blocked') {
      say(`${event.name} · 이동할 자리가 없어요.`);
    } else if (event.type === 'recall') {
      setText(status, '영혼이 원래 자리로 돌아왔어요.');
    } else if (event.type === 'cooldown') {
      setText(status, `${event.name} · ${display(Math.ceil(event.remaining * 10) / 10)}초 뒤 사용 가능`);
    } else if (event.type === 'heal') {
      say([event.name, event.ally ? `아군 +${display(event.ally)}` : '', event.self ? `자신 +${display(event.self)}` : ''].filter(Boolean).join(' · '));
    } else if (event.type === 'mode') {
      setText(status, event.mode === 'healing' ? '회복 모드' : '전투 모드');
    } else if (event.type === 'mode-unavailable') {
      say('회복 모드에서는 이 스킬을 사용할 수 없어요.');
    } else if (event.type === 'energy-needed') {
      say(`${event.name} · 생명의 기운 ${event.amount} 필요`);
    } else if (event.type === 'buff-unavailable') {
      say(`${event.name} · 다른 강화가 끝난 뒤 사용할 수 있어요.`);
    } else if (event.type === 'realm') {
      say(event.realm === 'nightmare' ? '악몽에 진입했어요.' : duel ? '대련장으로 돌아왔어요.' : '수련장으로 돌아왔어요.');
    } else if (event.type === 'restored') {
      setText(status, '허수아비가 다시 준비됐어요.');
    } else if (event.type === 'warp') {
      showWarpCue(event.variant);
    }
  }, held.meleeProfile, held.key, duel);
  world.frame.cameraMotion = cameraMotion;

  function updateHealth(progress, label, hp, maxHp, percentage = false) {
    setText(label, percentage ? `${Math.round(hp / maxHp * 100)}%` : `${display(hp)} / ${display(maxHp)}`);
    if (progress.max !== maxHp) progress.max = maxHp;
    if (progress.value !== hp) progress.value = hp;
  }

  function drawDuelHud(summary) {
    const { duel: match, dummy, playerHealth, playerStatus, now } = world.frame;
    const seconds = Math.max(0, Math.ceil(match.remaining));
    const minutes = Math.floor(seconds / 60);
    setText(duelHud.clock, `${minutes}:${String(seconds % 60).padStart(2, '0')}`);
    setText(duelHud.clockLabel, match.phase === 'finished' ? '경기 종료' : '남은 시간');
    setText(duelHud.matchStatus, ({ ready: '준비', countdown: '시작 대기', fighting: '교전 중', finished: '결과 확정' })[match.phase]);
    updateHealth(duelHud.playerHealth, duelHud.playerHp, playerHealth, match.playerMaxHp, true);
    updateHealth(health, hpLabel, dummy.hp, dummy.maxHp, true);
    setText(targetLabel, `AI · ${match.opponentName}`);
    const warning = match.telegraph ? `${match.telegraph} 준비` : '';
    const tactic = match.adaptation ? adaptationLabels[match.adaptation] : '';
    const targetSummary = [warning, dummy.visible === false ? '다른 공간' : '', tactic, summary].filter(Boolean).join(' · ');
    setText(targetState, targetSummary);
    targetState.toggleAttribute('hidden', !targetSummary);
    targetPanel.toggleAttribute('data-duel-telegraph', Boolean(warning));
    setText(duelHud.playerStatus, playerStatus || '');
    duelHud.playerStatus.toggleAttribute('hidden', !playerStatus);
    const countdown = match.phase === 'countdown' && active ? Math.ceil(match.countdown) : 0;
    if (countdown > 0 && duelHud.countdown.textContent !== String(countdown)) {
      setText(status, `${countdown}초 뒤 대련 시작`);
    } else if (!duelHud.countdown.hidden && match.phase === 'fighting') {
      setText(status, '대련 시작');
    }
    setText(duelHud.countdown, countdown > 0 ? String(countdown) : '');
    duelHud.countdown.toggleAttribute('hidden', countdown <= 0);
    if (dialog.hasAttribute('data-duel-hit') && now >= duelHitUntil) delete dialog.dataset.duelHit;
    drawDuelItems();
  }

  function drawDuelItems() {
    const { items, phase } = world.frame.duel;
    for (const button of hotbar.querySelectorAll('[data-duel-item]')) {
      const id = button.dataset.duelItem;
      const item = items?.[id];
      if (!item) continue;
      const cooling = Math.ceil(item.cooldown);
      const count = id === 'potion' ? `×${item.count}` : '';
      const availability = item.active > 0 ? `무적 ${Math.ceil(item.active)}초` : cooling > 0 ? `${cooling}초` : '준비';
      setText(button.querySelector('[data-duel-item-state]'), [count, availability].filter(Boolean).join(' · '));
      button.toggleAttribute('data-item-cooldown', cooling > 0);
      button.toggleAttribute('data-item-active', item.active > 0);
      button.disabled = item.count <= 0;
    }
    if (touchItem) touchItem.disabled = phase !== 'fighting';
  }

  function drawHud() {
    const { dummy, melee, player, totalDamage, strikes, now, status: targetStatus, playerStatus, marks } = world.frame;
    const healing = world.frame.mode === 'healing';
    const nightmare = world.frame.realm === 'nightmare';
    dialog.toggleAttribute('data-nightmare', nightmare);
    if (modeButton) {
      modeButton.hidden = !hasHealing;
      modeButton.setAttribute('aria-pressed', String(healing));
      setText(modeButton, `${healing ? '회복 모드' : '전투 모드'} · ${bindingLabel('mode')}`);
    }
    const summary = [dummy.hp ? targetStatus : duel ? '' : '재정비 중', marks && `영혼 표식 ${marks}/5`,
      energyLimit && `생명의 기운 ${world.frame.energy}/${energyLimit}`,
      hasNightmare && `악몽 ${world.frame.nightmareStacks}/3`,
      nightmare && `귀환까지 ${Math.ceil(world.frame.nightmareRemaining)}초`,
      !duel && playerStatus && `내 상태 ${playerStatus}`].filter(Boolean).join(' · ');
    if (duel) drawDuelHud(summary);
    else {
      targetPanel.toggleAttribute('hidden', dummy.visible === false && !hasNightmare);
      targetPanel.toggleAttribute('data-healing', healing);
      setText(targetLabel, dummy.visible === false ? '다른 공간의 허수아비' : healing ? '아군 허수아비' : '훈련 허수아비');
      updateHealth(health, hpLabel, dummy.hp, dummy.maxHp);
      setText(scoreLabel, healing ? '누적 회복' : '누적 피해');
      setText(damageLabel, display(healing ? world.frame.healing : totalDamage));
      setText(strikesLabel, healing ? `내 체력 ${display(world.frame.playerHealth / 1000)}%` : `${display(strikes)}회 적중`);
      setText(targetState, summary);
      targetState.toggleAttribute('hidden', !summary);
    }
    for (const hit of Object.values(hitNumbers)) hit.element.toggleAttribute('hidden', now >= hit.until);
    if (dialog.hasAttribute('data-contact') && now >= contactUntil) delete dialog.dataset.contact;
    dialog.toggleAttribute('data-sprinting', player.sprinting);
    dialog.toggleAttribute('data-in-melee-range', melee.inReach);
    dialog.toggleAttribute('data-critical-ready', melee.canCrit);
    const charge = Math.round(melee.strength * 100) / 100;
    if (meleeCharge.value !== charge) meleeCharge.value = charge;
    for (const { slot, element, state } of skillRows) {
      const remaining = world.cooldown(slot.input);
      const disabled = healing && !slot.spell?.healMode;
      const empowered = !disabled && Boolean(world.isEmpowered?.(slot.input));
      const next = disabled ? '잠김' : remaining > 0 ? `${display(Math.ceil(remaining * 10) / 10)}초` : empowered ? '강화' : '준비';
      element.toggleAttribute('data-unavailable', disabled);
      element.toggleAttribute('data-cooling', remaining > 0);
      element.toggleAttribute('data-empowered', empowered);
      element.toggleAttribute('data-recent-cast', (recentCasts.get(slot.input) || 0) > now);
      setText(state, next);
    }
  }

  function advanceTo(time) {
    const { input } = controls;
    const elapsed = previous ? Math.min(Math.max(0, time - previous) / 1000, .25) : .016;
    world.advance(elapsed, input);
    previous = Math.max(previous, time);
    input.yaw = input.pitch = 0;
    if (elapsed > 0) input.jump = false;
  }

  function drawScene() {
    const teleported = snapView;
    snapView = false;
    const player = teleported ? world.frame.player : world.presentationPlayer(presentedPlayer);
    renderer.draw({ ...world.frame, player, instantView: teleported || !active, teleported });
  }

  function changeView() {
    const third = world.frame.view !== 'third';
    world.frame.view = third ? 'third' : 'first';
    dialog.dataset.view = world.frame.view;
    setText(viewButton, third ? '3인칭' : '1인칭');
    viewButton.setAttribute('aria-pressed', String(third));
    if (!active) drawScene();
  }

  function draw(time) {
    if (!active || closed) return;
    advanceTo(time);
    drawScene();
    if (world.frame.duel?.phase === 'finished') {
      controls.pause('duel-finished');
      drawHud();
      return;
    }
    if (time - lastHud >= 65) {
      drawHud();
      lastHud = time;
    }
    raf = requestAnimationFrame(draw);
  }

  function resetWorld() {
    audio.stop();
    world.reset();
    if (duel && selectedDuelItem) selectSlot(1);
    contactUntil = 0;
    duelHitUntil = 0;
    delete dialog.dataset.duelHit;
    recentCasts.clear();
    for (const hit of Object.values(hitNumbers)) {
      hit.until = 0;
      hit.motion?.cancel();
    }
    snapView = false;
    clearWarpCue();
    drawHud();
    renderer.draw({ ...world.frame, instantView: true });
    if (duel) {
      notice.hidden = true;
      duelHud.outcome.hidden = true;
      duelHud.intro.hidden = keymap.hidden = touchHint.hidden = false;
      delete dialog.dataset.duelResult;
      setText(readyTitle, '대련 준비');
      setText(start, '대련 시작');
    } else say('수련장과 허수아비를 초기화했어요.');
  }

  function showDuelOutcome(match) {
    const title = { win: '승리', loss: '패배', draw: '무승부' }[match.result];
    const { totalDamage, strikes } = world.frame;
    dialog.dataset.duelResult = match.result;
    delete dialog.dataset.duelHit;
    setText(readyTitle, title);
    duelHud.outcome.hidden = false;
    duelHud.intro.hidden = keymap.hidden = touchHint.hidden = true;
    duelHud.outcome.innerHTML = `<p>AI · ${escape(match.opponentName)}</p>
      <dl><div><dt>준 피해</dt><dd>${display(totalDamage)}</dd></div>
      <div><dt>적중</dt><dd>${display(strikes)}회</dd></div></dl>`;
    setText(status, `대련 종료 · ${title}`);
    setText(start, '다시 대련');
    start.focus({ preventScroll: true });
  }

  function setControl(mode) {
    if (closed) return;
    dialog.dataset.control = mode;
    dialog.querySelector('[data-arena-pause]').hidden = mode !== 'drag';
    const playing = mode === 'locked' || mode === 'drag';
    overlay.hidden = playing || inventoryOpen;
    start.disabled = mode === 'requesting';
    if (playing && !active) {
      active = true;
      if (world.frame.duel?.phase === 'ready') world.startDuel();
      previous = 0;
      canvas.focus({ preventScroll: true });
      raf = requestAnimationFrame(draw);
    } else if (!playing && active) {
      active = false;
      cancelAnimationFrame(raf);
      audio.stop();
      if (world.frame.duel?.phase === 'finished') showDuelOutcome(world.frame.duel);
      else {
        if (duel) setText(readyTitle, '대련 일시정지');
        setText(start, duel ? '대련 계속' : '연습 계속');
        if (!inventoryOpen) start.focus({ preventScroll: true });
      }
    }
    overlayInfo.textContent = mode === 'requesting' ? '마우스 조준을 열고 있어요.' : '';
  }

  function close() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    clearTimeout(noticeTimeout);
    events.abort();
    for (const hit of Object.values(hitNumbers)) hit.motion?.cancel();
    clearWarpCue();
    controls?.dispose();
    renderer?.dispose();
    audio.dispose();
    siteAudio?.setArena(false);
    if (ownsFullscreen && document.fullscreenElement === fullscreenRoot) document.exitFullscreen().catch(() => {});
    dialog.close();
    dialog.remove();
    onClose();
  }

  document.body.append(dialog);
  try {
    renderer = createArenaRenderer(canvas, held.model, held.color, duel ? [duel.opponent, duel.opponentSupport].filter(Boolean) : undefined);
    updateSkillStrip();
    if (hasEquipment) showHotbar();
    controls = bindArenaControls({
      canvas, bindings, sensitivity, onCast: input => {
        if (!active || inventoryOpen || !settings.hidden) return;
        if (selectedDuelItem && (input === 'r' || input === 'sr')) {
          useSelectedItem();
          return;
        }
        advanceTo(performance.now());
        if (!duel || world.frame.duel.phase === 'fighting') world.use(input);
      },
      onBeforeMove: () => { if (active && !inventoryOpen && settings.hidden) advanceTo(performance.now()); },
      onCycleSlot: hasEquipment ? cycleSlot : undefined,
      onDuelItem: duel ? useSelectedItem : undefined,
      onReset: duel ? undefined : resetWorld, onView: changeView, onStatus: setControl,
      onInventory: inventoryEnabled ? () => { if (settings.hidden) toggleInventory(); } : undefined,
      onSlot: hasEquipment ? selectSlot : undefined,
      onMode: hasEquipment || hasHealing ? () => {
        if (!hasHealing || inventoryOpen || !settings.hidden || (duel && world.frame.duel.phase === 'finished')) return;
        world.use('mode');
        drawHud();
        if (!active) renderer.draw(world.frame);
      } : undefined,
    });
    showKeyHints();
    dialog.showModal();
    start.focus();
    drawHud();
    renderer.draw(world.frame);
    siteAudio?.setArena(true);
  } catch (error) {
    close();
    throw error;
  }

  start.addEventListener('click', event => {
    if (world.frame.duel?.phase === 'finished') resetWorld();
    if (soundEnabled) void audio.unlock();
    controls.start(event);
  }, { signal });
  settingsOpen.addEventListener('click', () => changeSettings(settings.hidden), { signal });
  settingsClose.addEventListener('click', () => changeSettings(false), { signal });
  settings.addEventListener('click', event => {
    const button = event.target.closest('[data-arena-bind]');
    if (!button) return;
    bindingList.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    capturing = button.dataset.arenaBind;
    button.setAttribute('aria-pressed', 'true');
    setText(bindFeedback, `${arenaBindingLabels[capturing]}에 지정할 키를 누르세요.`);
  }, { signal });
  settings.addEventListener('keydown', event => {
    if (event.code === 'Escape') {
      event.preventDefault();
      if (!capturing) changeSettings(false);
      else {
        bindingList.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        capturing = undefined;
        setText(bindFeedback, '키 변경을 취소했어요.');
      }
      return;
    }
    if (!capturing || event.target.dataset.arenaBind !== capturing || event.isComposing || event.repeat) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    assignBinding(event.code);
  }, { signal });
  settings.addEventListener('pointerdown', event => {
    if (!capturing || event.target.closest('[data-arena-bind]')?.dataset.arenaBind !== capturing) return;
    if (capturing !== 'primary' && capturing !== 'secondary') return;
    event.preventDefault();
    assignBinding(`Mouse${event.button}`);
  }, { signal });
  settings.addEventListener('contextmenu', event => {
    if (event.target.closest('[data-arena-bind]')) event.preventDefault();
  }, { signal });
  sensitivityInput.addEventListener('input', () => {
    sensitivity = Number(sensitivityInput.value) / 100;
    setText(sensitivityValue, `${sensitivityInput.value}%`);
    saveControls();
  }, { signal });
  cameraOption.addEventListener('change', () => {
    cameraMotion = cameraOption.checked;
    saveControls();
  }, { signal });
  settings.querySelector('[data-arena-settings-reset]').addEventListener('click', () => {
    capturing = undefined;
    bindings = { ...arenaDefaultBindings };
    sensitivity = 1;
    cameraMotion = false;
    saveControls();
    drawControlSettings();
    showKeyHints();
    if (hotbar) showHotbar();
    if (inventoryOpen) showEquipment();
    setText(bindFeedback, '기본 조작으로 복원했어요.');
  }, { signal });
  canvas.addEventListener('pointerdown', () => { if (soundEnabled) void audio.unlock(); }, { signal });
  reset?.addEventListener('click', resetWorld, { signal });
  inventoryToggle?.addEventListener('click', toggleInventory, { signal });
  inventorySearch?.addEventListener('input', () => {
    const accessory = inventoryCategory === 'rifts' || inventoryCategory === 'relics';
    const blocked = accessory && equipment.get(equippedKeys[0])?.catalog !== 'classes';
    showInventoryItems(blocked, undefined, true);
  }, { signal });
  inventory?.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-arena-inventory-close')) hideInventory();
    else if (button.dataset.arenaInventoryTab) setInventoryCategory(button.dataset.arenaInventoryTab);
    else if (button.hasAttribute('data-arena-open-bosses')) setInventoryCategory('bosses', true);
    else if (button.dataset.arenaInventorySlot || button.dataset.arenaInventoryQuickSlot) {
      const slot = Number(button.dataset.arenaInventorySlot || button.dataset.arenaInventoryQuickSlot);
      if (slot > 2 && slot > bossKeys.size + 2) setInventoryCategory('bosses', true);
      else selectSlot(slot);
      if (!button.isConnected) {
        const attribute = button.dataset.arenaInventoryQuickSlot ? 'data-arena-inventory-quick-slot' : 'data-arena-inventory-slot';
        inventory.querySelector(`[${attribute}="${slot}"]`)?.focus({ preventScroll: true });
      }
    } else if (button.dataset.arenaItem) equipItem(button.dataset.arenaItem);
    else if (button.dataset.arenaRemoveBoss) {
      const key = button.dataset.arenaRemoveBoss;
      const fallbackKey = equippedKeys[0] || [...bossKeys].find(bossKey => bossKey !== key);
      if (held.key === key && !holdItem(fallbackKey)) return;
      bossKeys.delete(key);
      showHotbar();
      showEquipment();
      inventory.querySelector('[data-arena-open-bosses]').focus({ preventScroll: true });
    }
    else if (button === unequip && equippedKeys.length > 1) {
      const [primary, secondary] = equippedKeys;
      if (held.key === secondary && !holdItem(primary)) return;
      equippedKeys = [primary];
      showHotbar();
      showEquipment();
      inventoryTitle.focus({ preventScroll: true });
    }
  }, { signal });
  hotbar?.addEventListener('click', event => {
    const button = event.target.closest('[data-arena-hotbar-slot]');
    if (!button || button.disabled) return;
    selectSlot(Number(button.dataset.arenaHotbarSlot));
    if (active && !inventoryOpen) canvas.focus({ preventScroll: true });
  }, { signal });
  dialog.querySelector('[data-arena-close]').addEventListener('click', close, { signal });
  dialog.addEventListener('close', close, { signal });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!settings.hidden) changeSettings(false);
    else if (inventoryOpen) hideInventory();
  }, { signal });
  window.addEventListener('resize', () => { if (!active) renderer.draw(world.frame); }, { signal });

  function updateFullscreen() {
    const expanded = document.fullscreenElement === fullscreenRoot;
    dialog.toggleAttribute('data-fullscreen', expanded);
    fullscreen.setAttribute('aria-pressed', String(expanded));
    setText(fullscreen, expanded ? '창 모드' : '전체화면');
  }

  if (!document.fullscreenEnabled || !fullscreenRoot.requestFullscreen) fullscreen.hidden = true;
  updateFullscreen();
  fullscreen.addEventListener('click', async () => {
    fullscreen.disabled = true;
    try {
      if (document.fullscreenElement === fullscreenRoot) await document.exitFullscreen();
      else {
        await fullscreenRoot.requestFullscreen();
        ownsFullscreen = true;
        if (closed && document.fullscreenElement === fullscreenRoot) await document.exitFullscreen();
      }
    } catch {
      say('전체화면을 열 수 없어요.');
    } finally {
      fullscreen.disabled = false;
    }
  }, { signal });
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement !== fullscreenRoot) ownsFullscreen = false;
    updateFullscreen();
    if (!active) renderer.draw(world.frame);
  }, { signal });
  return close;
}
