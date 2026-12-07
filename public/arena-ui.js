const number = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const display = value => number.format(value);
const controlLabels = { l: '좌클릭', r: '우클릭', ss: '쉬쉬', sl: '쉬좌', sr: '쉬우' };

export function openTrainingArena({ name, color, model, slots, createArenaWorld, createArenaRenderer, bindArenaControls, hasArenaDamage, onClose, escape }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'arena-dialog';
  dialog.setAttribute('aria-labelledby', 'arena-title');
  dialog.innerHTML = `
    <header class="arena-header">
      <div class="arena-header-title"><h2 id="arena-title">베르디아 수련장</h2><strong>${escape(name)}</strong></div>
      <div class="arena-header-actions">
        <button type="button" data-arena-input="pause" data-arena-pause hidden>멈춤</button>
        <button type="button" data-arena-reset title="T로도 초기화할 수 있어요">초기화</button>
        <button type="button" data-arena-fullscreen aria-pressed="false">전체화면</button>
        <button type="button" data-arena-close>닫기</button>
      </div>
    </header>
    <div class="arena-viewport">
      <canvas class="arena-canvas" tabindex="0" aria-label="1인칭 수련장"></canvas>
      <div class="arena-hud" aria-hidden="true">
        <div class="arena-target">
          <span>훈련 허수아비</span><strong data-arena-hp></strong>
          <progress aria-label="허수아비 체력" data-arena-health></progress>
          <span class="arena-target-status" data-arena-state hidden></span>
        </div>
        <div class="arena-score">
          <span>누적 기본 피해</span><strong data-arena-damage>0</strong>
          <small data-arena-strikes>0회 적중</small>
        </div>
      </div>
      <div class="arena-crosshair" aria-hidden="true"></div>
      <output class="arena-hit" data-arena-hit aria-hidden="true" hidden></output>
      <p class="arena-notice" data-arena-message>허수아비에 조준해 보세요.</p>
      <div class="arena-touch" aria-label="터치 조작">
        <div class="arena-touch-move">
          <button type="button" data-arena-input="forward" aria-label="앞으로">↑</button>
          <button type="button" data-arena-input="left" aria-label="왼쪽">←</button>
          <button type="button" data-arena-input="back" aria-label="뒤로">↓</button>
          <button type="button" data-arena-input="right" aria-label="오른쪽">→</button>
        </div>
        <div class="arena-touch-actions">
          <button type="button" data-arena-input="crouch">웅크리기</button>
          <button type="button" data-arena-input="jump">점프</button>
          ${Object.entries(controlLabels).filter(([input]) => slots.some(slot => slot.input === input))
            .map(([input, label]) => `<button type="button" data-arena-input="${input}">${label}</button>`).join('')}
        </div>
      </div>
      <div class="arena-overlay">
        <section aria-labelledby="arena-ready-title">
          <h3 id="arena-ready-title">조준하고 스킬을 써 보세요</h3>
          <dl class="arena-desktop-keymap">
            <div><dt><kbd>W A S D</kbd></dt><dd>이동</dd></div>
            <div><dt><kbd>Space</kbd></dt><dd>점프</dd></div>
            <div><dt><kbd>Shift</kbd></dt><dd>웅크리기 · 두 번 눌러 쉬쉬</dd></div>
            <div><dt><kbd>좌·우클릭</kbd></dt><dd>Shift를 누른 채 클릭하면 쉬좌·쉬우</dd></div>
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
    <p class="arena-basis">허수아비는 확인된 기본 주문 피해를 받아요. 스탯·방어·치명타와 조건부 발동은 서버에서 달라질 수 있어요.</p>
    <p class="visually-hidden" role="status" data-arena-status></p>`;

  const canvas = dialog.querySelector('canvas');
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
  const hit = dialog.querySelector('[data-arena-hit]');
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
  let hitUntil = 0;
  let renderer;
  let controls;

  function say(message) {
    notice.textContent = message;
    status.textContent = message;
  }

  const world = createArenaWorld(slots, event => {
    if (event.type === 'hit') {
      hit.textContent = '+' + display(event.amount);
      hit.hidden = false;
      hitUntil = world.frame.now + .66;
      say(`${event.name} · ${display(event.amount)} 피해`);
    } else if (event.type === 'cast') {
      say(event.recorded ? event.name : `${event.name} · 동작 연습`);
    } else if (event.type === 'miss') {
      say(`${event.name} · 빗나감`);
    } else if (event.type === 'aim-needed') {
      say(`${event.name} · 허수아비를 조준하세요.`);
    } else if (event.type === 'recall') {
      say('영혼이 원래 자리로 돌아왔어요.');
    } else if (event.type === 'cooldown') {
      say(`${event.name} · ${display(Math.ceil(event.remaining * 100) / 100)}초 뒤 사용 가능`);
    } else if (event.type === 'restored') {
      say('허수아비가 다시 준비됐어요.');
    }
  });

  function drawHud() {
    const { dummy, totalDamage, strikes, now, status: targetStatus, playerStatus, marks } = world.frame;
    hpLabel.textContent = `${display(dummy.hp)} / ${display(dummy.maxHp)}`;
    health.max = dummy.maxHp;
    health.value = dummy.hp;
    damageLabel.textContent = display(totalDamage);
    strikesLabel.textContent = `${strikes}회 적중`;
    targetState.textContent = [dummy.hp ? targetStatus : '재정비 중', marks && `영혼 표식 ${marks}/5`,
      playerStatus && `내 상태 ${playerStatus}`].filter(Boolean).join(' · ');
    targetState.hidden = !targetState.textContent;
    hit.hidden = now >= hitUntil;
    for (const { slot, element, state, damage } of skillRows) {
      const remaining = world.cooldown(slot.input);
      const next = remaining > 0 ? `${display(Math.ceil(remaining * 100) / 100)}초` : damage ? '준비' : '동작';
      element.toggleAttribute('data-cooling', remaining > 0);
      if (state.textContent !== next) state.textContent = next;
    }
  }

  function draw(time) {
    if (!active || closed) return;
    const { input } = controls;
    world.advance(previous ? Math.min((time - previous) / 1000, .25) : .016, input);
    previous = time;
    input.yaw = input.pitch = 0;
    input.jump = false;
    renderer.draw(world.frame);
    if (time - lastHud >= 65) {
      drawHud();
      lastHud = time;
    }
    raf = requestAnimationFrame(draw);
  }

  function resetWorld() {
    world.reset();
    hitUntil = 0;
    drawHud();
    renderer.draw(world.frame);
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
    controls?.dispose();
    renderer?.dispose();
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
        world.look(controls.input.yaw, controls.input.pitch);
        controls.input.yaw = controls.input.pitch = 0;
        world.use(input);
      },
      onPause: () => setControl('paused'), onReset: resetWorld, onStatus: setControl,
    });
    dialog.showModal();
    start.focus();
    drawHud();
    renderer.draw(world.frame);
  } catch (error) {
    close();
    throw error;
  }

  start.addEventListener('click', () => controls.start(), { signal });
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
