const heldActions = new Set(['forward', 'back', 'left', 'right', 'crouch', 'jump']);
const directionActions = new Set(['aimUp', 'aimDown', 'aimLeft', 'aimRight']);
const spellActions = new Set(['l', 'r', 'ss', 'sl', 'sr']);
const slotNumbers = Array.from({ length: 9 }, (_, index) => index + 1);
const mouseSensitivity = 0.0024;
const dragThreshold = 4;
const pointerWarpWindow = 80;
const shiftTapTime = 260;
const shiftGapTime = 300;
const sprintTapTime = 350;

export const arenaDefaultBindings = Object.freeze({
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'KeyR', crouch: 'ShiftLeft',
  jump: 'Space', primary: 'Mouse0', secondary: 'Mouse2', view: 'KeyV', mode: 'KeyQ', inventory: 'KeyE',
  reset: 'KeyT', duelItem: 'KeyF', aimUp: 'ArrowUp', aimDown: 'ArrowDown', aimLeft: 'ArrowLeft', aimRight: 'ArrowRight',
  ...Object.fromEntries(slotNumbers.map(slot => ['slot' + slot, 'Digit' + slot])),
});

export const arenaBindingLabels = Object.freeze({
  forward: '앞으로', back: '뒤로', left: '왼쪽', right: '오른쪽', sprint: '달리기', crouch: '웅크리기 · 스킬 전환',
  jump: '점프', primary: '기본 공격 · 좌클릭 스킬', secondary: '우클릭 스킬', view: '시점 변경', mode: '전투 · 회복 전환',
  inventory: '인벤토리', reset: '연습 초기화', duelItem: '대련 아이템 사용',
  aimUp: '위로 조준', aimDown: '아래로 조준', aimLeft: '왼쪽으로 조준', aimRight: '오른쪽으로 조준',
  ...Object.fromEntries(slotNumbers.map(slot => ['slot' + slot, `빠른 슬롯 ${slot}`])),
});

const bindingNames = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: '오른쪽 Shift',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Backquote: '\x60', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  Mouse0: '좌클릭', Mouse1: '휠 클릭', Mouse2: '우클릭',
};
const allowedKeyCode = /^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|Enter|Space|ShiftLeft|ShiftRight|Arrow(?:Up|Down|Left|Right)|F5|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;
const attackCodes = new Set(['Mouse0', 'Mouse1', 'Mouse2']);

export function canBindArenaControl(action, code) {
  if (!Object.hasOwn(arenaDefaultBindings, action) || typeof code !== 'string') return false;
  return allowedKeyCode.test(code) || ((action === 'primary' || action === 'secondary') && attackCodes.has(code));
}

export function formatArenaBinding(code) {
  if (typeof code !== 'string') return '';
  return Object.hasOwn(bindingNames, code)
    ? bindingNames[code] : code.replace(/^(?:Key|Digit)/, '').replace(/^Numpad(\d)$/, '숫자패드 $1');
}

export function normalizeArenaBindings(candidate) {
  const bindings = { ...arenaDefaultBindings };
  for (const action of Object.keys(bindings)) {
    const code = candidate?.[action];
    if (canBindArenaControl(action, code)) bindings[action] = code;
  }
  let conflict;
  do {
    conflict = false;
    const owners = new Map();
    for (const [action, code] of Object.entries(bindings)) {
      const previous = owners.get(code);
      if (previous) {
        bindings[previous] = arenaDefaultBindings[previous];
        bindings[action] = arenaDefaultBindings[action];
        conflict = true;
      } else owners.set(code, action);
    }
  } while (conflict);
  return bindings;
}

function resolveBindings(candidate) {
  const bindings = normalizeArenaBindings(candidate);
  const actions = new Map(Object.entries(bindings).map(([action, code]) => [code, action]));
  const defaults = [['crouch', 'ShiftRight'], ['view', 'F5'],
    ...slotNumbers.map(slot => ['slot' + slot, 'Numpad' + slot])];
  for (const [action, code] of defaults) {
    if (bindings[action] === arenaDefaultBindings[action] && !actions.has(code)) actions.set(code, action);
  }
  return actions;
}

export function bindArenaControls({ canvas, bindings, sensitivity = 1, onCast, onPause, onReset, onStatus, onView,
  onMode, onInventory, onSlot, onCycleSlot, onDuelItem, onBeforeMove }) {
  const doc = canvas.ownerDocument;
  const view = doc.defaultView;
  const dialog = canvas.closest('dialog');
  const controls = dialog || canvas.parentElement;
  const sprintButton = controls?.querySelector('[data-arena-input="sprint"]');
  const listeners = new AbortController();
  const input = { forward: 0, strafe: 0, crouch: false, sprint: false, jump: false, jumpHeld: false, yaw: 0, pitch: 0 };
  const keys = new Map();
  const holds = new Map();
  let actions = resolveBindings(bindings);
  let lookScale = 1;
  const tabIndex = canvas.getAttribute('tabindex');
  const touchAction = canvas.style.touchAction;
  if (tabIndex === null) canvas.tabIndex = 0;
  canvas.style.touchAction = 'none';

  let active = false;
  let disposed = false;
  let mode;
  let lockPending;
  let drag;
  let ignoreWarpUntil = 0;
  let arrowFrame = 0;
  let arrowTime;
  let lastShiftTap = -Infinity;
  let shiftStarted = 0;
  let doubleShift = false;
  let shiftUsed = false;
  let forwardTapUntil = 0;
  let keySprint = false;
  let touchSprint = false;
  let wheelDistance = 0;
  let wheelAt = 0;
  let wheelSwitched = -Infinity;

  function listen(target, name, handler, options) {
    target?.addEventListener(name, handler, { ...options, signal: listeners.signal });
  }

  function report(next) {
    if (mode === next) return;
    mode = next;
    onStatus?.(next);
  }

  const locked = () => doc.pointerLockElement === canvas;
  const ownsFocus = () => canvas === doc.activeElement && doc.hasFocus() && !doc.hidden;
  const holdingKey = action => [...keys.values()].includes(action);

  function updateMovement() {
    const touch = new Set(holds.values());
    const keyboard = new Set(keys.values());
    const held = action => keyboard.has(action) || touch.has(action);
    input.forward = Number(held('forward')) - Number(held('back'));
    input.strafe = Number(held('right')) - Number(held('left'));
    input.crouch = held('crouch');
    input.jumpHeld = held('jump');
    if (!keyboard.has('forward') || input.forward <= 0 || input.crouch) keySprint = false;
    if (input.crouch) forwardTapUntil = 0;
    input.sprint = input.forward > 0 && !input.crouch && (keySprint || touchSprint || keyboard.has('sprint'));
  }

  function setTouchSprint(enabled) {
    touchSprint = enabled;
    sprintButton?.setAttribute('aria-pressed', String(enabled));
    updateMovement();
  }

  function stopArrows() {
    if (arrowFrame) view.cancelAnimationFrame(arrowFrame);
    arrowFrame = 0;
    arrowTime = undefined;
  }

  function aimWithArrows(time) {
    arrowFrame = 0;
    const horizontal = Number(holdingKey('aimRight')) - Number(holdingKey('aimLeft'));
    const vertical = Number(holdingKey('aimUp')) - Number(holdingKey('aimDown'));
    if (!active || !ownsFocus() || ![...keys.values()].some(action => directionActions.has(action))) {
      stopArrows();
      return;
    }
    const turn = Math.max(0, Math.min(45, time - (arrowTime ?? time))) * 0.0018;
    input.yaw += horizontal * turn;
    input.pitch += vertical * turn;
    arrowTime = time;
    arrowFrame = view.requestAnimationFrame(aimWithArrows);
  }

  function clearKeys() {
    keys.clear();
    stopArrows();
    lastShiftTap = -Infinity;
    shiftStarted = 0;
    doubleShift = false;
    shiftUsed = false;
    forwardTapUntil = 0;
    keySprint = false;
    updateMovement();
  }

  function clearInput() {
    holds.clear();
    drag = undefined;
    setTouchSprint(false);
    clearKeys();
    input.jump = false;
    input.yaw = 0;
    input.pitch = 0;
    wheelDistance = wheelAt = 0;
    wheelSwitched = -Infinity;
  }

  function resyncAim() {
    ignoreWarpUntil = view.performance.now() + pointerWarpWindow;
    if (drag) {
      drag.moved = true;
      drag.rebase = true;
    }
  }

  function clearLockRequest() {
    if (!lockPending) return;
    view.clearTimeout(lockPending.timeout);
    lockPending = undefined;
  }

  function pause(reason) {
    if (!active) return;
    active = false;
    const exitLock = locked() || lockPending;
    clearLockRequest();
    clearInput();
    if (exitLock) doc.exitPointerLock?.();
    report('paused');
    onPause?.(reason);
  }

  function requestLock(request, unadjusted) {
    function failed(error) {
      if (!active || lockPending !== request) return;
      if (unadjusted && (error?.name === 'NotSupportedError' || error?.name === 'TypeError')) {
        requestLock(request, false);
      } else {
        clearLockRequest();
        report('drag');
      }
    }

    try {
      const result = unadjusted ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock();
      request.usesPromise = Boolean(result?.then);
      result?.then(() => {
        if ((!active || disposed) && locked()) doc.exitPointerLock?.();
      }, failed);
    } catch (error) {
      failed(error);
    }
  }

  function start(preferLock) {
    if (disposed) return;
    if (!active) clearInput();
    active = true;
    canvas.focus({ preventScroll: true });
    if (locked()) {
      report('locked');
    } else if (!lockPending && preferLock && typeof canvas.requestPointerLock === 'function') {
      const request = { usesPromise: false };
      request.timeout = view.setTimeout(() => {
        if (!active || lockPending !== request) return;
        clearLockRequest();
        report('drag');
      }, 900);
      lockPending = request;
      report('requesting');
      requestLock(request, true);
    } else if (!lockPending) {
      report('drag');
    }
  }

  function cast(action) {
    lastShiftTap = -Infinity;
    shiftUsed = true;
    onCast?.(action);
  }

  function castAttack(action, shifted = input.crouch) {
    const spell = action === 'primary' ? 'l' : 'r';
    cast(shifted ? 's' + spell : spell);
  }

  function reset() {
    clearInput();
    onReset?.();
  }

  const preferLock = () => view.matchMedia('(any-pointer: fine)').matches;

  listen(doc, 'pointerlockchange', () => {
    if (locked()) {
      clearLockRequest();
      if (!active) doc.exitPointerLock?.();
      else {
        drag = undefined;
        resyncAim();
        report('locked');
      }
    } else if (mode === 'locked') {
      pause('unlock');
    }
  });
  listen(doc, 'pointerlockerror', () => {
    if (!lockPending || lockPending.usesPromise) return;
    clearLockRequest();
    if (active) report('drag');
  });
  listen(doc, 'fullscreenchange', resyncAim);
  listen(view, 'resize', resyncAim);
  listen(view.visualViewport, 'resize', resyncAim);
  listen(view, 'blur', () => pause('blur'));
  listen(doc, 'visibilitychange', () => { if (doc.hidden) pause('hidden'); });
  listen(canvas, 'blur', () => {
    if (locked() || lockPending) pause('focus');
    else {
      if (drag?.mouse) drag = undefined;
      clearKeys();
    }
  });

  listen(doc, 'keydown', event => {
    const { code } = event;
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const action = actions.get(code);
    const canvasFocused = ownsFocus();
    const editing = doc.activeElement?.matches('input, select, textarea, [contenteditable]');
    const arenaFocused = canvasFocused || dialog?.contains(doc.activeElement);
    if (onInventory && action === 'inventory' && !editing && arenaFocused) {
      event.preventDefault();
      if (!event.repeat) onInventory();
      return;
    }
    const slot = /^slot([1-9])$/.exec(action);
    if (slot && onSlot && canvasFocused && active) {
      event.preventDefault();
      if (!event.repeat) onSlot(Number(slot[1]));
      return;
    }
    if (onView && action === 'view' && (canvasFocused || (code === 'F5' && arenaFocused && !editing))) {
      event.preventDefault();
      if (!event.repeat) onView();
      return;
    }
    if (active && code === 'Escape' && (canvasFocused || controls?.contains(doc.activeElement))) {
      event.preventDefault();
      pause('escape');
      return;
    }
    if (!canvasFocused) return;
    if (!active) {
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        if (!event.repeat) start(preferLock());
      }
      return;
    }
    const tap = { mode: onMode, reset: onReset && reset, duelItem: onDuelItem }[action];
    const attack = action === 'primary' || action === 'secondary';
    const hold = heldActions.has(action) || action === 'sprint';
    if (!tap && !attack && !hold && !directionActions.has(action)) return;
    event.preventDefault();
    if (event.repeat || keys.has(code)) return;
    if (tap) {
      if (action !== 'mode' || !input.crouch) tap();
      return;
    }
    if (attack) {
      castAttack(action);
      return;
    }
    if (hold) onBeforeMove?.();
    if (action === 'crouch' && !holdingKey('crouch')) {
      shiftStarted = view.performance.now();
      doubleShift = shiftStarted - lastShiftTap <= shiftGapTime;
      shiftUsed = false;
      lastShiftTap = -Infinity;
    }
    if (action === 'forward') {
      const now = view.performance.now();
      keySprint = now < forwardTapUntil;
      forwardTapUntil = keySprint ? 0 : now + sprintTapTime;
    }
    keys.set(code, action);
    updateMovement();
    if (action === 'jump') input.jump = true;
    if (directionActions.has(action)) {
      input.yaw += (Number(action === 'aimRight') - Number(action === 'aimLeft')) * 0.027;
      input.pitch += (Number(action === 'aimUp') - Number(action === 'aimDown')) * 0.027;
      if (!arrowFrame) {
        arrowTime = view.performance.now();
        arrowFrame = view.requestAnimationFrame(aimWithArrows);
      }
    }
  });

  listen(doc, 'keyup', event => {
    const { code } = event;
    const action = keys.get(code);
    if (!action) return;
    if (heldActions.has(action) || action === 'sprint') onBeforeMove?.();
    keys.delete(code);
    updateMovement();
    if (action === 'crouch' && !holdingKey('crouch') && !shiftUsed) {
      const now = view.performance.now();
      if (now - shiftStarted <= shiftTapTime) {
        if (doubleShift) cast('ss');
        else lastShiftTap = now;
      }
    }
  });

  function capture(element, pointerId) {
    try { element.setPointerCapture(pointerId); } catch {}
  }

  listen(canvas, 'contextmenu', event => event.preventDefault());
  listen(canvas, 'auxclick', event => {
    if (active) event.preventDefault();
  });
  listen(canvas, 'mousedown', event => {
    if (!attackCodes.has('Mouse' + event.button)) return;
    event.preventDefault();
    if (!active) {
      if (event.button === 0) start(preferLock());
      return;
    }
    if (lockPending) return;
    if (!ownsFocus()) {
      canvas.focus({ preventScroll: true });
      return;
    }
    const action = actions.get('Mouse' + event.button);
    if (locked() || event.button !== 0) {
      if (action) castAttack(action);
    } else if (!drag) {
      drag = { x: event.clientX, y: event.clientY, moved: false, mouse: true, action, shifted: input.crouch };
    }
  });

  listen(canvas, 'pointerdown', event => {
    if (event.pointerType === 'mouse' || event.button !== 0) return;
    event.preventDefault();
    if (!active) start(false);
    if (lockPending || locked() || drag) return;
    if (!ownsFocus()) canvas.focus({ preventScroll: true });
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    capture(canvas, event.pointerId);
  });

  listen(doc, 'mousemove', event => {
    if (!active || !ownsFocus()) return;
    if (!locked()) {
      if (drag?.mouse) moveDrag(event.clientX, event.clientY);
      return;
    }
    const { movementX: x, movementY: y } = event;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (ignoreWarpUntil && view.performance.now() >= ignoreWarpUntil) ignoreWarpUntil = 0;
    // Pointer locks and viewport changes can emit a cursor recenter as a single large movement.
    if (ignoreWarpUntil && Math.hypot(x, y) > Math.max(220, Math.min(view.innerWidth, view.innerHeight) * .42)) return;
    input.yaw += x * mouseSensitivity * lookScale;
    input.pitch -= y * mouseSensitivity * lookScale;
  });

  function moveDrag(clientX, clientY) {
    if (drag.rebase) {
      drag.x = clientX;
      drag.y = clientY;
      drag.rebase = false;
      return;
    }
    const x = clientX - drag.x;
    const y = clientY - drag.y;
    let scale = (drag.mouse ? mouseSensitivity : Math.PI / Math.max(360, Math.min(720, canvas.clientWidth * 1.35))) * lookScale;
    if (!drag.moved) {
      const distance = Math.hypot(x, y);
      if (distance < dragThreshold) return;
      if (!drag.mouse) scale *= (distance - dragThreshold) / distance;
    }
    input.yaw += x * scale;
    input.pitch -= y * scale;
    drag.x = clientX;
    drag.y = clientY;
    drag.moved = true;
  }

  listen(canvas, 'pointermove', event => {
    if (active && drag && !drag.mouse && drag.id === event.pointerId) moveDrag(event.clientX, event.clientY);
  });
  listen(doc, 'mouseup', event => {
    if (event.button !== 0 || !drag?.mouse) return;
    const aim = drag;
    if (active && ownsFocus()) {
      moveDrag(event.clientX, event.clientY);
      if (!aim.moved && aim.action) castAttack(aim.action, aim.shifted);
    }
    drag = undefined;
  });

  listen(canvas, 'wheel', event => {
    if (!active || lockPending || !ownsFocus() || !onCycleSlot || !event.deltaY || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const now = view.performance.now();
    if (now - wheelAt > 125 || Math.sign(wheelDistance) !== Math.sign(event.deltaY)) wheelDistance = 0;
    wheelAt = now;
    wheelDistance += event.deltaMode ? Math.sign(event.deltaY) * 30 : event.deltaY;
    if (Math.abs(wheelDistance) < 24 || now - wheelSwitched < 50) return;
    const direction = Math.sign(wheelDistance);
    wheelDistance = 0;
    wheelSwitched = now;
    onCycleSlot(direction);
  }, { passive: false });

  function releasePointer(event) {
    if (holds.has(event.pointerId)) {
      onBeforeMove?.();
      holds.delete(event.pointerId);
      updateMovement();
    }
    if (drag?.id === event.pointerId) drag = undefined;
  }

  listen(doc, 'pointerup', releasePointer);
  listen(doc, 'pointercancel', releasePointer);
  listen(doc, 'lostpointercapture', releasePointer);

  function actionButton(event) {
    const button = event.target.closest?.('[data-arena-input]');
    return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' ? button : undefined;
  }

  function tapAction(action) {
    if (action === 'pause') {
      pause('button');
    } else if (action === 'reset') {
      reset();
    } else if (action === 'view') {
      onView?.();
    } else if (action === 'mode') {
      onMode?.();
    } else if (action === 'duelItem') {
      onDuelItem?.();
    } else if (action === 'sprint') {
      if (!active) start(false);
      onBeforeMove?.();
      setTouchSprint(!touchSprint);
    } else if (action === 'jump' || spellActions.has(action)) {
      if (!active) start(false);
      if (action === 'jump') input.jump = true;
      else cast(input.crouch && (action === 'l' || action === 'r') ? 's' + action : action);
    }
  }

  listen(controls, 'pointerdown', event => {
    const button = actionButton(event);
    if (!button || event.button !== 0) return;
    event.preventDefault();
    const action = button.dataset.arenaInput;
    if (heldActions.has(action)) {
      if (!active) start(false);
      onBeforeMove?.();
      holds.set(event.pointerId, action);
      capture(button, event.pointerId);
      if (action === 'jump') input.jump = true;
      updateMovement();
    } else {
      tapAction(action);
    }
  });

  listen(controls, 'click', event => {
    const button = actionButton(event);
    if (button && event.detail === 0) tapAction(button.dataset.arenaInput);
  });

  function setSensitivity(multiplier) {
    if (Number.isFinite(multiplier)) lookScale = Math.min(3, Math.max(.25, multiplier));
  }

  setSensitivity(sensitivity);
  sprintButton?.setAttribute('aria-pressed', 'false');
  report('ready');
  return {
    input,
    start: ({ pointerType } = {}) => start(!pointerType || pointerType === 'mouse' ? preferLock() : false),
    pause,
    setBindings(candidate) {
      clearInput();
      actions = resolveBindings(candidate);
    },
    setSensitivity,
    dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      const exitLock = locked() || lockPending;
      clearLockRequest();
      listeners.abort();
      clearInput();
      if (exitLock) doc.exitPointerLock?.();
      if (tabIndex === null) canvas.removeAttribute('tabindex');
      canvas.style.touchAction = touchAction;
    },
  };
}
