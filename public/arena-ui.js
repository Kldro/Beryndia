const number = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const display = value => number.format(value);
const controlLabels = { l: '좌클릭', r: '우클릭', ss: '쉬쉬', sl: '쉬좌', sr: '쉬우' };
const warpLabels = {
  behind: '뒤로 순간이동', front: '앞으로 순간이동', blink: '순간이동', swap: '자리 교환', realm: '공간 이동',
};

export function openTrainingArena({ name, color, model, slots, meleeProfile, createArenaWorld, createArenaRenderer, bindArenaControls, hasArenaDamage, arenaMovementSounds, createArenaAudio, siteAudio, onClose, escape }) {
  const dialog = document.createElement('dialog');
  const hasHealing = slots.some(slot => slot.spell?.healMode);
  const hasNightmare = slots.some(slot => slot.spell?.nightmareCharge);
  const energyLimit = slots.find(slot => slot.spell?.energyLimit)?.spell.energyLimit;
  dialog.className = 'arena-dialog';
  dialog.setAttribute('aria-labelledby', 'arena-title');
  dialog.innerHTML = `
    <header class="arena-header">
      <div class="arena-header-title"><h2 id="arena-title">베르디아 수련장</h2><strong>${escape(name)}</strong></div>
      <div class="arena-header-actions">
        ${hasHealing ? '<button type="button" data-arena-input="mode" data-arena-mode aria-pressed="false" title="Q로 모드 전환">전투 모드 · Q</button>' : ''}
        <button type="button" data-arena-input="view" data-arena-view aria-label="시점 변경" aria-pressed="false" title="F5 또는 V로 시점 변경">1인칭</button>
        <button type="button" data-arena-input="pause" data-arena-pause hidden>멈춤</button>
        <button type="button" data-arena-reset title="T로도 초기화할 수 있어요">초기화</button>
        <button type="button" data-arena-fullscreen aria-pressed="false">전체화면</button>
        <button type="button" data-arena-close>닫기</button>
        <div data-arena-audio></div>
      </div>
    </header>
    <div class="arena-viewport">
      <canvas class="arena-canvas" tabindex="0" aria-label="1인칭 수련장"></canvas>
      <div class="arena-warp-cue" aria-hidden="true" hidden><span></span></div>
      <div class="arena-hud" aria-hidden="true">
        <div class="arena-target">
          <span data-arena-target-label>훈련 허수아비</span><strong data-arena-hp></strong>
          <progress aria-label="허수아비 체력" data-arena-health></progress>
          <span class="arena-protection" data-arena-protection hidden></span>
          <span class="arena-target-status" data-arena-state hidden></span>
          <div class="arena-melee">
            <span data-arena-melee-state>평타 · 3블록 조준</span>
          </div>
        </div>
        <div class="arena-score">
          <span data-arena-score-label>누적 기본 피해</span><strong data-arena-damage>0</strong>
          <small data-arena-strikes>0회 적중</small>
        </div>
      </div>
      <div class="arena-crosshair" aria-hidden="true">
        <span class="arena-contact-mark"></span>
        <progress class="arena-reticle-charge" data-arena-melee-charge max="1" value="1"></progress>
      </div>
      <output class="arena-hit" data-arena-hit aria-hidden="true" hidden></output>
      <output class="arena-hit arena-hit-melee" data-arena-melee-hit aria-hidden="true" hidden></output>
      <p class="arena-notice" data-arena-message>허수아비에 조준해 보세요.</p>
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
          ${Object.entries(controlLabels).filter(([input]) => input === 'l' || slots.some(slot => slot.input === input))
            .map(([input, label]) => `<button type="button" data-arena-input="${input}">${label}</button>`).join('')}
        </div>
      </div>
      <div class="arena-overlay">
        <section aria-labelledby="arena-ready-title">
          <h3 id="arena-ready-title">조준하고 스킬을 써 보세요</h3>
          <dl class="arena-desktop-keymap">
            <div><dt><kbd>W A S D</kbd></dt><dd>이동</dd></div>
            <div><dt><kbd>W + R</kbd></dt><dd>달리기 · W 두 번도 가능</dd></div>
            <div><dt><kbd>Space</kbd></dt><dd>점프 · 길게 누르면 연속 점프</dd></div>
            <div><dt><kbd>Shift</kbd></dt><dd>웅크리기 · 두 번 눌러 쉬쉬</dd></div>
            <div><dt><kbd>좌·우클릭</kbd></dt><dd>Shift를 누른 채 클릭하면 쉬좌·쉬우</dd></div>
            <div><dt><kbd>F5 / V</kbd></dt><dd>1인칭·3인칭 전환</dd></div>
            <div><dt><kbd>Esc</kbd></dt><dd>일시정지</dd></div>
          </dl>
          <p class="arena-touch-hint">화면을 끌어 조준하고 방향키와 스킬 버튼을 사용하세요.</p>
          <button type="button" class="button button-accent" data-arena-start>조준 시작</button>
          <p data-arena-overlay-info></p>
        </section>
      </div>
    </div>
    <div class="arena-skill-strip" aria-label="스킬 쿨타임">${slots.map(slot => `<div class="arena-slot" data-arena-slot="${slot.input}">
      <span>${controlLabels[slot.input]}</span><strong>${escape(slot.name)}</strong><small></small>
    </div>`).join('')}</div>
    <p class="arena-basis">3블록 안에서는 좌클릭 한 번으로 스킬과 평타가 각각 적중해요. 평타 피해는 1이며 낙하 크리티컬은 즉시 적중해요. 10틱 피격 보호는 같은 종류의 공격에만 적용돼요.</p>
    <p class="visually-hidden" role="status" data-arena-status></p>`;

  const canvas = dialog.querySelector('canvas');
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
  const targetPanel = dialog.querySelector('.arena-target');
  const targetLabel = dialog.querySelector('[data-arena-target-label]');
  const scoreLabel = dialog.querySelector('[data-arena-score-label]');
  const modeButton = dialog.querySelector('[data-arena-mode]');
  const protectionLabel = dialog.querySelector('[data-arena-protection]');
  const meleeLabel = dialog.querySelector('[data-arena-melee-state]');
  const meleeCharge = dialog.querySelector('[data-arena-melee-charge]');
  const viewButton = dialog.querySelector('[data-arena-view]');
  const hitNumbers = {
    skill: { element: dialog.querySelector('[data-arena-hit]'), until: 0 },
    melee: { element: dialog.querySelector('[data-arena-melee-hit]'), until: 0 },
  };
  const skillRows = slots.map(slot => {
    const element = dialog.querySelector(`[data-arena-slot="${slot.input}"]`);
    return { slot, element, state: element.querySelector('small'), damage: hasArenaDamage(slot.spell) };
  });
  const events = new AbortController();
  const { signal } = events;
  let closed = false;
  let active = false;
  let raf;
  let previous = 0;
  let lastHud = -1;
  let contactUntil = 0;
  let castUntil = 0;
  let castInput;
  let renderer;
  let controls;
  let snapView = false;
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
  const skillSounds = slots.flatMap(({ sounds, spell }) => [
    ...(sounds || []),
    ...(spell?.sounds || []),
    ...(spell?.combo || []).flatMap(stage => stage.sounds || []),
  ].map(cue => cue.sound));
  const soundNames = ['arena.melee.normal', 'arena.melee.critical', 'arena.melee.blocked',
    ...Object.values(arenaMovementSounds), ...skillSounds];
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
      audio.preload(soundNames);
    }
  }, signal);

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function say(message) {
    setText(notice, message);
    setText(status, message);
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

  const world = createArenaWorld(slots, event => {
    if (event.type === 'sound') {
      audio.play(event.cue);
    } else if (event.type === 'hit') {
      markContact(event.critical ? 'critical' : 'hit');
      const hit = event.melee ? hitNumbers.melee : hitNumbers.skill;
      const prefix = event.critical ? '크리티컬 +' : event.melee ? '평타 +' : '+';
      const { element } = hit;
      element.textContent = prefix + display(event.amount);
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
      say(`${event.name} · ${display(event.amount)} 피해${event.partial ? ' · 차이 적용' : ''}`);
    } else if (event.type === 'blocked') {
      markContact('blocked');
      say(`${event.name} · ${event.melee ? '평타' : '스킬'} 피격 보호로 차단`);
    } else if (event.type === 'cast') {
      castInput = event.input;
      castUntil = world.frame.now + .24;
      say(event.recorded ? event.name : `${event.name} · 동작 연습`);
    } else if (event.type === 'miss') {
      say(`${event.name} · 빗나감`);
    } else if (event.type === 'aim-needed') {
      say(`${event.name} · ${event.target === 'ground' ? '바닥이나 벽을' : '허수아비를'} 조준하세요.`);
    } else if (event.type === 'warp-blocked') {
      say(`${event.name} · 이동할 자리가 없어요.`);
    } else if (event.type === 'recall') {
      say('영혼이 원래 자리로 돌아왔어요.');
    } else if (event.type === 'cooldown') {
      say(`${event.name} · ${display(Math.ceil(event.remaining * 100) / 100)}초 뒤 사용 가능`);
    } else if (event.type === 'heal') {
      say([event.name, event.ally ? `아군 +${display(event.ally)}` : '', event.self ? `자신 +${display(event.self)}` : ''].filter(Boolean).join(' · '));
    } else if (event.type === 'mode') {
      say(event.mode === 'healing' ? '회복 모드 · 아군 허수아비를 치료하세요.' : '전투 모드');
    } else if (event.type === 'mode-unavailable') {
      say('회복 모드에서는 이 스킬을 사용할 수 없어요.');
    } else if (event.type === 'energy-needed') {
      say(`${event.name} · 생명의 기운 ${event.amount} 필요`);
    } else if (event.type === 'buff-unavailable') {
      say(`${event.name} · 다른 강화가 끝난 뒤 사용할 수 있어요.`);
    } else if (event.type === 'realm') {
      say(event.realm === 'nightmare' ? '악몽에 진입했어요.' : '수련장으로 돌아왔어요.');
    } else if (event.type === 'restored') {
      say('허수아비가 다시 준비됐어요.');
    } else if (event.type === 'warp') {
      showWarpCue(event.variant);
    }
  }, meleeProfile);

  function drawHud() {
    const { dummy, melee, player, totalDamage, strikes, blocked, protection, now, status: targetStatus, playerStatus, marks } = world.frame;
    const healing = world.frame.mode === 'healing';
    const nightmare = world.frame.realm === 'nightmare';
    dialog.toggleAttribute('data-nightmare', nightmare);
    if (modeButton) {
      modeButton.setAttribute('aria-pressed', String(healing));
      setText(modeButton, healing ? '회복 모드 · Q' : '전투 모드 · Q');
    }
    targetPanel.toggleAttribute('hidden', dummy.visible === false && !hasNightmare);
    setText(targetLabel, dummy.visible === false ? '다른 공간에 있는 허수아비' : healing ? '아군 허수아비' : '훈련 허수아비');
    setText(hpLabel, `${display(dummy.hp)} / ${display(dummy.maxHp)}`);
    if (health.max !== dummy.maxHp) health.max = dummy.maxHp;
    if (health.value !== dummy.hp) health.value = dummy.hp;
    setText(scoreLabel, healing ? '누적 회복' : '누적 기본 피해');
    setText(damageLabel, display(healing ? world.frame.healing : totalDamage));
    setText(strikesLabel, healing ? `내 체력 ${display(world.frame.playerHealth / 1000)}%` :
      `스킬 ${strikes - melee.hits}회 · 평타 ${melee.hits}회${blocked ? ` · ${blocked}회 차단` : ''}`);
    const protectedNow = dummy.hp > 0 && protection > 0;
    setText(protectionLabel, protectedNow ? `스킬 피격 보호 ${protection}틱` : '');
    protectionLabel.toggleAttribute('hidden', !protectedNow);
    const summary = [dummy.hp ? targetStatus : '재정비 중', marks && `영혼 표식 ${marks}/5`,
      energyLimit && `생명의 기운 ${world.frame.energy}/${energyLimit}`,
      hasNightmare && `악몽 ${world.frame.nightmareStacks}/3`,
      nightmare && `귀환까지 ${Math.ceil(world.frame.nightmareRemaining)}초`,
      playerStatus && `내 상태 ${playerStatus}`].filter(Boolean).join(' · ');
    setText(targetState, summary);
    targetState.toggleAttribute('hidden', !summary);
    for (const hit of Object.values(hitNumbers)) hit.element.toggleAttribute('hidden', now >= hit.until);
    if (dialog.hasAttribute('data-contact') && now >= contactUntil) delete dialog.dataset.contact;
    dialog.toggleAttribute('data-sprinting', player.sprinting);
    dialog.toggleAttribute('data-in-melee-range', melee.inReach);
    dialog.toggleAttribute('data-critical-ready', melee.canCrit);
    const charge = Math.round(melee.strength * 100) / 100;
    if (meleeCharge.value !== charge) meleeCharge.value = charge;
    setText(meleeLabel, melee.canCrit ? '평타 · 크리티컬 준비' : !melee.inReach ? '평타 · 3블록 조준' :
      melee.strength >= .99 ? '평타 준비' : `평타 충전 ${Math.round(charge * 100)}%`);
    for (const { slot, element, state, damage } of skillRows) {
      const remaining = world.cooldown(slot.input);
      const disabled = healing && !slot.spell?.healMode;
      const next = disabled ? '회복 모드에서 잠김' : remaining > 0 ? `${display(Math.ceil(remaining * 100) / 100)}초` : healing || damage ? '준비' : '동작';
      element.toggleAttribute('data-unavailable', disabled);
      element.toggleAttribute('data-cooling', remaining > 0);
      element.toggleAttribute('data-recent-cast', now < castUntil && castInput === slot.input);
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
    if (time - lastHud >= 65) {
      drawHud();
      lastHud = time;
    }
    raf = requestAnimationFrame(draw);
  }

  function resetWorld() {
    audio.stop();
    world.reset();
    contactUntil = castUntil = 0;
    for (const hit of Object.values(hitNumbers)) {
      hit.until = 0;
      hit.motion?.cancel();
    }
    snapView = false;
    clearWarpCue();
    drawHud();
    renderer.draw({ ...world.frame, instantView: true });
    say('수련장과 허수아비를 초기화했어요.');
  }

  function setControl(mode) {
    if (closed) return;
    dialog.dataset.control = mode;
    dialog.querySelector('[data-arena-pause]').hidden = mode !== 'drag';
    const playing = mode === 'locked' || mode === 'drag';
    overlay.hidden = playing;
    start.disabled = mode === 'requesting';
    if (playing && !active) {
      active = true;
      previous = 0;
      canvas.focus({ preventScroll: true });
      raf = requestAnimationFrame(draw);
    } else if (!playing && active) {
      active = false;
      cancelAnimationFrame(raf);
      audio.stop();
      start.textContent = '연습 계속';
      start.focus({ preventScroll: true });
    }
    overlayInfo.textContent = mode === 'requesting' ? '마우스 조준을 열고 있어요.' : '';
  }

  function close() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    events.abort();
    for (const hit of Object.values(hitNumbers)) hit.motion?.cancel();
    clearWarpCue();
    controls?.dispose();
    renderer?.dispose();
    audio.dispose();
    siteAudio?.setArena(false);
    if (document.fullscreenElement === dialog) document.exitFullscreen?.().catch(() => {});
    dialog.close();
    dialog.remove();
    onClose();
  }

  document.body.append(dialog);
  try {
    renderer = createArenaRenderer(canvas, model, color);
    controls = bindArenaControls({
      canvas, onCast: input => {
        if (!active) return;
        advanceTo(performance.now());
        world.use(input);
      },
      onPause: () => setControl('paused'), onReset: resetWorld, onView: changeView, onStatus: setControl,
      onMode: hasHealing ? () => {
        world.use('mode');
        drawHud();
        if (!active) renderer.draw(world.frame);
      } : undefined,
    });
    dialog.showModal();
    start.focus();
    drawHud();
    renderer.draw(world.frame);
    siteAudio?.setArena(true);
  } catch (error) {
    close();
    throw error;
  }

  start.addEventListener('click', () => {
    if (soundEnabled) void audio.unlock();
    controls.start();
  }, { signal });
  canvas.addEventListener('pointerdown', () => { if (soundEnabled) void audio.unlock(); }, { signal });
  reset.addEventListener('click', resetWorld, { signal });
  dialog.querySelector('[data-arena-close]').addEventListener('click', close, { signal });
  dialog.addEventListener('close', close, { signal });
  dialog.addEventListener('cancel', event => event.preventDefault(), { signal });
  window.addEventListener('resize', () => { if (!active) renderer.draw(world.frame); }, { signal });

  if (!document.fullscreenEnabled || !dialog.requestFullscreen) fullscreen.hidden = true;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === dialog) await document.exitFullscreen();
      else await dialog.requestFullscreen();
    } catch {
      overlayInfo.textContent = '이 브라우저에서는 창 크기로 연습할 수 있어요.';
    }
  }, { signal });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.setAttribute('aria-pressed', String(document.fullscreenElement === dialog));
    if (!active) renderer.draw(world.frame);
  }, { signal });
  return close;
}
