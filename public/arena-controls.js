const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const arrows = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const shifts = new Set(['ShiftLeft', 'ShiftRight']);
const heldActions = new Set(['forward', 'back', 'left', 'right', 'crouch', 'jump']);
const spellActions = new Set(['l', 'r', 'ss', 'sl', 'sr']);
const mouseSensitivity = 0.0024;
const dragThreshold = 4;
const pointerWarpWindow = 80;
const shiftTapTime = 260;
const shiftGapTime = 300;
const sprintTapTime = 350;

export function bindArenaControls({ canvas, onCast, onPause, onReset, onStatus, onView, onMode, onInventory, onSlot }) {
  const doc = canvas.ownerDocument;
  const view = doc.defaultView;
  const dialog = canvas.closest('dialog');
  const controls = dialog || canvas.parentElement;
  const sprintButton = controls?.querySelector('[data-arena-input="sprint"]');
  const listeners = new AbortController();
  const input = { forward: 0, strafe: 0, crouch: false, sprint: false, jump: false, jumpHeld: false, yaw: 0, pitch: 0 };
  const keys = new Set();
  const holds = new Map();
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

  function listen(target, name, handler) {
    target?.addEventListener(name, handler, { signal: listeners.signal });
  }

  function report(next) {
    if (mode === next) return;
    mode = next;
    onStatus?.(next);
  }

  const locked = () => doc.pointerLockElement === canvas;
  const ownsFocus = () => canvas === doc.activeElement && doc.hasFocus() && !doc.hidden;
  const holdingShift = () => keys.has('ShiftLeft') || keys.has('ShiftRight');

  function updateMovement() {
    const touch = new Set(holds.values());
    const held = (key, action) => keys.has(key) || touch.has(action);
    input.forward = Number(held('KeyW', 'forward')) - Number(held('KeyS', 'back'));
    input.strafe = Number(held('KeyD', 'right')) - Number(held('KeyA', 'left'));
    input.crouch = holdingShift() || touch.has('crouch');
    input.jumpHeld = held('Space', 'jump');
    if (!keys.has('KeyW') || input.forward <= 0 || input.crouch) keySprint = false;
    if (input.crouch) forwardTapUntil = 0;
    input.sprint = input.forward > 0 && !input.crouch && (keySprint || touchSprint || keys.has('KeyR'));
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
    const horizontal = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const vertical = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
    if (!active || !ownsFocus() || (!horizontal && !vertical)) {
      stopArrows();
      return;
    }
    const turn = Math.min(45, time - (arrowTime ?? time)) * 0.0018;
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
  }

  function resyncAim() {
    input.yaw = input.pitch = 0;
    ignoreWarpUntil = view.performance.now() + pointerWarpWindow;
    if (drag) {
      drag.moved = true;
      drag.rebase = true;
    }
  }

  function pause(reason) {
    if (!active) return;
    active = false;
    const exitLock = locked() || lockPending;
    lockPending = undefined;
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
        lockPending = undefined;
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
      lockPending = { usesPromise: false };
      report('requesting');
      requestLock(lockPending, true);
    } else if (!lockPending) {
      report('drag');
    }
  }

  function cast(action) {
    lastShiftTap = -Infinity;
    shiftUsed = true;
    onCast?.(action);
  }

  function castMouse(button, shiftKey) {
    const action = button === 0 ? 'l' : 'r';
    cast(input.crouch || shiftKey ? 's' + action : action);
  }

  function reset() {
    clearInput();
    onReset?.();
  }

  const preferLock = () => view.matchMedia('(any-pointer: fine)').matches;

  listen(doc, 'pointerlockchange', () => {
    if (locked()) {
      lockPending = undefined;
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
    lockPending = undefined;
    if (active) report('drag');
  });
  listen(doc, 'fullscreenchange', resyncAim);
  listen(view, 'resize', resyncAim);
  listen(view.visualViewport, 'resize', resyncAim);
  listen(view, 'blur', () => pause('blur'));
  listen(doc, 'visibilitychange', () => { if (doc.hidden) pause('hidden'); });
  listen(canvas, 'blur', () => {
    if (locked() || lockPending) pause('focus');
    else clearKeys();
  });

  listen(doc, 'keydown', event => {
    const { code } = event;
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const canvasFocused = ownsFocus();
    const editing = doc.activeElement?.matches('input, select, textarea, [contenteditable]');
    if (onInventory && code === 'KeyE' && !editing &&
      (canvasFocused || dialog?.contains(doc.activeElement))) {
      event.preventDefault();
      if (!event.repeat) onInventory();
      return;
    }
    const slot = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (slot && onSlot && canvasFocused && active) {
      event.preventDefault();
      if (!event.repeat) onSlot(Number(slot[1]));
      return;
    }
    const viewKey = (code === 'F5' && (canvasFocused || dialog?.contains(doc.activeElement))) || (code === 'KeyV' && canvasFocused);
    if (onView && viewKey) {
      event.preventDefault();
      if (!event.repeat) onView();
      return;
    }
    if (active && code === 'Escape' && (ownsFocus() || controls?.contains(doc.activeElement))) {
      event.preventDefault();
      pause('escape');
      return;
    }
    if (!canvasFocused) return;
    if (onMode && active && code === 'KeyQ' && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) onMode();
      return;
    }
    if (!active) {
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        if (!event.repeat) start(preferLock());
      }
      return;
    }
    if (!movement.has(code) && !arrows.has(code) && !shifts.has(code) &&
        code !== 'Space' && code !== 'KeyT' && code !== 'KeyR') return;
    event.preventDefault();
    if (event.repeat || keys.has(code)) return;
    if (shifts.has(code) && !holdingShift()) {
      shiftStarted = view.performance.now();
      doubleShift = shiftStarted - lastShiftTap <= shiftGapTime;
      shiftUsed = false;
      lastShiftTap = -Infinity;
    }
    if (code === 'KeyW') {
      const now = view.performance.now();
      keySprint = now < forwardTapUntil;
      forwardTapUntil = keySprint ? 0 : now + sprintTapTime;
    }
    keys.add(code);
    updateMovement();
    if (code === 'Space') input.jump = true;
    if (code === 'KeyT') reset();
    if (arrows.has(code)) {
      input.yaw += (Number(code === 'ArrowRight') - Number(code === 'ArrowLeft')) * 0.027;
      input.pitch += (Number(code === 'ArrowUp') - Number(code === 'ArrowDown')) * 0.027;
      if (!arrowFrame) arrowFrame = view.requestAnimationFrame(aimWithArrows);
    }
  });

  listen(doc, 'keyup', event => {
    const { code } = event;
    if (!keys.delete(code)) return;
    updateMovement();
    if (shifts.has(code) && !holdingShift() && !shiftUsed) {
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
  listen(canvas, 'pointerdown', event => {
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    if (!active) {
      if (event.button === 0) start(event.pointerType === 'mouse' && preferLock());
      return;
    }
    if (lockPending) return;
    if (!ownsFocus()) {
      if (event.button === 0) canvas.focus({ preventScroll: true });
      if (event.pointerType !== 'touch' || !ownsFocus()) return;
    }
    if (locked() || event.button === 2) {
      castMouse(event.button, event.shiftKey);
    } else if (!drag) {
      const mouse = event.pointerType === 'mouse';
      const sensitivity = mouse ? mouseSensitivity : Math.PI / Math.max(360, Math.min(720, canvas.clientWidth * 1.35));
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, mouse, sensitivity, shift: event.shiftKey };
      capture(canvas, event.pointerId);
    }
  });

  listen(doc, 'mousemove', event => {
    if (!active || !locked() || !ownsFocus()) return;
    const { movementX: x, movementY: y } = event;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (ignoreWarpUntil && view.performance.now() >= ignoreWarpUntil) ignoreWarpUntil = 0;
    // Pointer locks and viewport changes can emit a cursor recenter as a single large movement.
    if (ignoreWarpUntil && Math.hypot(x, y) > Math.max(220, Math.min(view.innerWidth, view.innerHeight) * .42)) return;
    input.yaw += x * mouseSensitivity;
    input.pitch -= y * mouseSensitivity;
  });

  listen(canvas, 'pointermove', event => {
    if (!active || locked() || !drag || drag.id !== event.pointerId) return;
    if (drag.rebase) {
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.rebase = false;
      return;
    }
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    let sensitivity = drag.sensitivity;
    if (!drag.moved) {
      const distance = Math.hypot(x, y);
      if (distance < dragThreshold) return;
      if (!drag.mouse) sensitivity *= (distance - dragThreshold) / distance;
    }
    input.yaw += x * sensitivity;
    input.pitch -= y * sensitivity;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.moved = true;
  });

  function releasePointer(event) {
    if (holds.delete(event.pointerId)) updateMovement();
    if (drag?.id !== event.pointerId) return;
    const aim = drag;
    drag = undefined;
    if (event.type === 'pointerup' && active && ownsFocus() && aim.mouse && !aim.moved &&
        Math.hypot(event.clientX - aim.x, event.clientY - aim.y) < dragThreshold) castMouse(0, aim.shift);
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
    } else if (action === 'sprint') {
      if (!active) start(false);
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

  sprintButton?.setAttribute('aria-pressed', 'false');
  report('ready');
  return {
    input,
    start: () => start(preferLock()),
    pause,
    dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      const exitLock = locked() || lockPending;
      lockPending = undefined;
      listeners.abort();
      clearInput();
      if (exitLock) doc.exitPointerLock?.();
      if (tabIndex === null) canvas.removeAttribute('tabindex');
      canvas.style.touchAction = touchAction;
    },
  };
}
