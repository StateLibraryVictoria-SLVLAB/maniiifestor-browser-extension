// src/extensions/Helm/utils/input.ts
var MOUSE_BUTTON_ALIASES = {
  "mouse:left": "mouse:1",
  "mouse:right": "mouse:2",
  "mouse:middle": "mouse:3"
};
function normaliseKey(key) {
  const lower = key.toLowerCase();
  if (lower.startsWith("mouse:")) {
    return MOUSE_BUTTON_ALIASES[lower] ?? lower;
  }
  if (key.length === 1 && key.match(/[a-zA-Z]/)) {
    return key.toLowerCase();
  }
  return key;
}
var KEY_GROUPS = {
  numbers: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  arrows: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
  wasd: ["w", "a", "s", "d"],
  fkeys: [
    "F1",
    "F2",
    "F3",
    "F4",
    "F5",
    "F6",
    "F7",
    "F8",
    "F9",
    "F10",
    "F11",
    "F12"
  ],
  mouse: ["mouse:1", "mouse:2", "mouse:3", "mouse:4", "mouse:5"]
};
function resolveKeys(keys) {
  const keyArray = Array.isArray(keys) ? keys : [keys];
  return keyArray.flatMap((key) => {
    const group = KEY_GROUPS[key.toLowerCase()];
    return group ?? [key];
  });
}
function isKeyGroup(key) {
  return key.toLowerCase() in KEY_GROUPS;
}
function resolveTarget(target) {
  if (!target)
    return document;
  if (typeof target === "string") {
    const el = document.querySelector(target);
    if (!el)
      throw new Error(`[MouseManager] Element not found: ${target}`);
    return el;
  }
  return target;
}
// src/extensions/Helm/core/KeyboardManager.ts
class KeyboardManager {
  keyState = new Map;
  keyTimestamps = new Map;
  keyByCode = new Map;
  boundDown = this.handleKeyDown.bind(this);
  boundUp = this.handleKeyUp.bind(this);
  boundBlur = this.handleWindowBlur.bind(this);
  constructor() {
    this.bindInputs();
  }
  bindInputs() {
    window.addEventListener("keydown", this.boundDown);
    window.addEventListener("keyup", this.boundUp);
    window.addEventListener("blur", this.boundBlur);
  }
  isKeyPressed(key) {
    return this.keyState.get(normaliseKey(key)) ?? false;
  }
  getPressedKeys() {
    return Array.from(this.keyState.entries()).filter(([_, pressed]) => pressed).map(([key, _]) => key);
  }
  areKeysPressed(keys) {
    return keys.every((key) => this.isKeyPressed(key));
  }
  areAnyKeysPressed(keys) {
    return keys.some((key) => this.isKeyPressed(key));
  }
  getKeyPressTime(key) {
    return this.keyTimestamps.get(normaliseKey(key));
  }
  handleKeyDown(e) {
    const key = normaliseKey(e.key);
    const previous = this.keyByCode.get(e.code);
    if (previous && previous !== key)
      this.keyState.set(previous, false);
    this.keyByCode.set(e.code, key);
    if (!this.keyState.get(key)) {
      this.keyState.set(key, true);
      this.keyTimestamps.set(key, Date.now());
    }
  }
  handleKeyUp(e) {
    if (e.key === "Meta") {
      this.clear();
      return;
    }
    const key = normaliseKey(e.key);
    const pressedAs = this.keyByCode.get(e.code);
    this.keyByCode.delete(e.code);
    this.keyState.set(key, false);
    if (pressedAs)
      this.keyState.set(pressedAs, false);
  }
  handleWindowBlur() {
    this.clear();
  }
  clear() {
    this.keyState.clear();
    this.keyTimestamps.clear();
    this.keyByCode.clear();
  }
  cleanup() {
    window.removeEventListener("keydown", this.boundDown);
    window.removeEventListener("keyup", this.boundUp);
    window.removeEventListener("blur", this.boundBlur);
    this.clear();
  }
}

// src/extensions/Helm/bindings/InputBinding.ts
class InputBinding {
  actionName;
  keys;
  sourceGroups = new Set;
  constructor(actionName, keys) {
    this.actionName = actionName;
    this.keys = new Set;
    const keyArray = Array.isArray(keys) ? keys : [keys];
    keyArray.forEach((key) => {
      if (isKeyGroup(key)) {
        this.sourceGroups.add(key.toLowerCase());
      }
    });
    const resolved = resolveKeys(keys);
    resolved.forEach((key) => {
      this.keys.add(normaliseKey(key));
    });
  }
  getActionName() {
    return this.actionName;
  }
  getKeys() {
    return Array.from(this.keys);
  }
  hasKey(key) {
    return this.keys.has(normaliseKey(key));
  }
  addKey(key) {
    this.keys.add(normaliseKey(key));
  }
  removeKey(key) {
    return this.keys.delete(normaliseKey(key));
  }
  hasKeys() {
    return this.keys.size > 0;
  }
  getKeyCount() {
    return this.keys.size;
  }
  hasSourceGroup(groupName) {
    return this.sourceGroups.has(groupName.toLowerCase());
  }
}

// src/extensions/Helm/bindings/InputBindingMap.ts
class InputBindingMap {
  bindingsByAction = new Map;
  bindingsByKey = new Map;
  bind(actionName, keys) {
    if (this.bindingsByAction.has(actionName)) {
      this.unbind(actionName);
    }
    const binding = new InputBinding(actionName, keys);
    this.bindingsByAction.set(actionName, binding);
    binding.getKeys().forEach((key) => {
      this.bindingsByKey.set(key, actionName);
    });
    return binding;
  }
  unbind(actionName) {
    const binding = this.bindingsByAction.get(actionName);
    if (!binding)
      return false;
    binding.getKeys().forEach((key) => {
      this.bindingsByKey.delete(key);
    });
    return this.bindingsByAction.delete(actionName);
  }
  getBinding(actionName) {
    return this.bindingsByAction.get(actionName);
  }
  getActionFromKey(key) {
    return this.bindingsByKey.get(key);
  }
  getActions() {
    return Array.from(this.bindingsByAction.keys());
  }
  hasAction(actionName) {
    return this.bindingsByAction.has(actionName);
  }
  hasKey(key) {
    return this.bindingsByKey.has(key);
  }
  getAllBindings() {
    return new Map(this.bindingsByAction);
  }
  clear() {
    this.bindingsByAction.clear();
    this.bindingsByKey.clear();
  }
  getBindingCount() {
    return this.bindingsByAction.size;
  }
}

// src/extensions/Helm/actions/InputAction.ts
class InputAction {
  callbacks;
  constructor(callbacks = {}) {
    this.callbacks = {
      start: callbacks.start || (() => {}),
      hold: callbacks.hold || (() => {}),
      end: callbacks.end || (() => {})
    };
  }
  triggerStart(context) {
    this.callbacks.start(context);
  }
  triggerHold(context) {
    this.callbacks.hold(context);
  }
  triggerEnd(context) {
    this.callbacks.end(context);
  }
  setCallbacks(callbacks) {
    if (callbacks.start)
      this.callbacks.start = callbacks.start;
    if (callbacks.hold)
      this.callbacks.hold = callbacks.hold;
    if (callbacks.end)
      this.callbacks.end = callbacks.end;
  }
}

// src/extensions/Catalyst/signals/Signal.ts
class Signal {
  listeners = new Map;
  emitStack = 0;
  pendingEmits = [];
  subscribe(callback, priority = 0) {
    if (!this.listeners.has(priority)) {
      this.listeners.set(priority, new Set);
    }
    this.listeners.get(priority).add(callback);
    return () => {
      this.unsubscribe(callback, priority);
    };
  }
  unsubscribe(callback, priority = 0) {
    this.listeners.get(priority)?.delete(callback);
    if (this.listeners.get(priority)?.size === 0) {
      this.listeners.delete(priority);
    }
  }
  emit(data) {
    if (this.emitStack > 0) {
      this.pendingEmits.push({ priority: 0, data });
      return;
    }
    this.emitStack++;
    this.executeEmit(data);
    this.emitStack--;
    if (this.emitStack === 0) {
      while (this.pendingEmits.length > 0) {
        const { data: nextData } = this.pendingEmits.shift();
        this.emitStack++;
        this.executeEmit(nextData);
        this.emitStack--;
      }
    }
  }
  executeEmit(data) {
    const sortedPriorities = Array.from(this.listeners.keys()).sort((a, b) => b - a);
    sortedPriorities.forEach((priority) => {
      const listeners = this.listeners.get(priority);
      if (listeners) {
        listeners.forEach((callback) => {
          try {
            callback(data);
          } catch (error) {
            console.error(`Error in Signal listener with priority ${priority}:`, error);
          }
        });
      }
    });
  }
  getListenerCount() {
    let count = 0;
    this.listeners.forEach((set) => count += set.size);
    return count;
  }
  clear() {
    this.listeners.clear();
    this.pendingEmits = [];
    this.emitStack = 0;
  }
}
// src/extensions/Helm/core/InputSignals.ts
var inputSignals = {
  onActionStart: new Signal,
  onActionHold: new Signal,
  onActionEnd: new Signal,
  onBindingChanged: new Signal,
  onBindingRemoved: new Signal,
  onForceChanged: new Signal,
  onScroll: new Signal
};

// src/extensions/Helm/core/HoldRepeater.ts
class HoldRepeater {
  intervalId = null;
  timeoutId = null;
  isActive = false;
  start(callback, initialDelay = 0, repeatRate = 16) {
    if (this.isActive)
      return;
    this.isActive = true;
    this.timeoutId = window.setTimeout(() => {
      if (this.isActive) {
        this.intervalId = window.setInterval(callback, repeatRate);
      }
    }, initialDelay);
  }
  stop() {
    this.isActive = false;
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }
  isRunning() {
    return this.isActive;
  }
}

// src/extensions/Helm/managers/ScrollManager.ts
var PINCH_WHEEL_UNITS = 100;
var MAX_PINCH_WHEEL_DELTA = 50;

class ScrollManager {
  scrollSignal;
  scrollHandler;
  _inputMapper = null;
  _target;
  _isActive = true;
  constructor(config) {
    this.scrollSignal = config.scrollSignal;
    this._inputMapper = config?.inputMapper || null;
    this._target = resolveTarget(config.target);
    this.scrollHandler = (event) => this.handleScroll(event);
    this.setupListeners();
  }
  set inputMapper(inputMapper) {
    this._inputMapper = inputMapper;
  }
  get onScroll() {
    return this.scrollSignal;
  }
  setupListeners() {
    this._target.addEventListener("wheel", this.scrollHandler, { passive: false });
  }
  handleScroll(event) {
    if (!this._isActive)
      return;
    event.preventDefault();
    if (this._inputMapper && this.isTrackpadPinch(event)) {
      this._inputMapper.updatePointer(event.clientX, event.clientY, "pinch");
      this._inputMapper.handlePinch(-event.deltaY / PINCH_WHEEL_UNITS / Math.LN2);
      return;
    }
    if (this._inputMapper) {
      this._inputMapper.updatePointer(event.clientX, event.clientY, "mouse");
    }
    const scrollData = {
      deltaY: event.deltaY,
      deltaX: event.deltaX,
      timestamp: Date.now()
    };
    this.scrollSignal.emit(scrollData);
    if (this._inputMapper)
      this._inputMapper.handleScroll(scrollData);
  }
  isTrackpadPinch(event) {
    return event.ctrlKey && event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(event.deltaY) < MAX_PINCH_WHEEL_DELTA;
  }
  pause() {
    this._isActive = false;
  }
  resume() {
    this._isActive = true;
  }
  cleanup() {
    this._target.removeEventListener("wheel", this.scrollHandler);
  }
}

// src/extensions/Helm/core/PointerButtonManager.ts
var BUTTON_CODES = {
  0: "mouse:1",
  2: "mouse:2",
  1: "mouse:3",
  3: "mouse:4",
  4: "mouse:5"
};

class PointerButtonManager {
  buttonState = new Map;
  buttonTimestamps = new Map;
  target;
  preventContextMenu;
  boundDown;
  boundUp;
  boundBlur;
  boundContextMenu;
  constructor(config = {}) {
    this.target = config.target ?? window;
    this.preventContextMenu = config.preventContextMenu ?? false;
    this.boundDown = this.handleMouseDown.bind(this);
    this.boundUp = this.handleMouseUp.bind(this);
    this.boundBlur = this.clear.bind(this);
    this.boundContextMenu = (e) => e.preventDefault();
    this.bindInputs();
  }
  bindInputs() {
    this.target.addEventListener("mousedown", this.boundDown);
    window.addEventListener("mouseup", this.boundUp);
    window.addEventListener("blur", this.boundBlur);
    if (this.preventContextMenu) {
      this.target.addEventListener("contextmenu", this.boundContextMenu);
    }
  }
  isButtonPressed(code) {
    return this.buttonState.get(code) ?? false;
  }
  getPressedButtons() {
    return Array.from(this.buttonState.entries()).filter(([_, pressed]) => pressed).map(([code]) => code);
  }
  areButtonsPressed(codes) {
    return codes.every((code) => this.isButtonPressed(code));
  }
  areAnyButtonsPressed(codes) {
    return codes.some((code) => this.isButtonPressed(code));
  }
  getButtonPressTime(code) {
    return this.buttonTimestamps.get(code);
  }
  handleMouseDown(e) {
    const code = BUTTON_CODES[e.button];
    if (!code)
      return;
    if (!this.buttonState.get(code)) {
      this.buttonState.set(code, true);
      this.buttonTimestamps.set(code, Date.now());
    }
  }
  handleMouseUp(e) {
    const code = BUTTON_CODES[e.button];
    if (!code)
      return;
    this.buttonState.set(code, false);
  }
  clear() {
    this.buttonState.clear();
    this.buttonTimestamps.clear();
  }
  cleanup() {
    this.target.removeEventListener("mousedown", this.boundDown);
    window.removeEventListener("mouseup", this.boundUp);
    window.removeEventListener("blur", this.boundBlur);
    if (this.preventContextMenu) {
      this.target.removeEventListener("contextmenu", this.boundContextMenu);
    }
    this.clear();
  }
}

// src/extensions/Helm/managers/MouseManager.ts
class MouseManager {
  _inputMapper = null;
  _requireDrag;
  _target;
  _isMouseDown = false;
  _isActive = true;
  _onMouseMove;
  _onMouseDown;
  _onMouseUp;
  constructor(config) {
    this._requireDrag = config?.drag ?? false;
    this._inputMapper = config.inputMapper || null;
    this._target = resolveTarget(config.target);
    this._onMouseMove = (event) => this.handleMouseMove(event);
    this._onMouseDown = () => {
      this._isMouseDown = true;
      if (this._inputMapper)
        this._inputMapper.inputForce.dragging = true;
    };
    this._onMouseUp = () => {
      this._isMouseDown = false;
      if (this._inputMapper) {
        this._inputMapper.inputForce.dragging = false;
        this._inputMapper.releasePointer();
      }
    };
    this.setupListeners();
  }
  set inputMapper(inputMapper) {
    this._inputMapper = inputMapper;
  }
  setupListeners() {
    this._target.addEventListener("mousemove", this._onMouseMove);
    this._target.addEventListener("mousedown", this._onMouseDown);
    this._target.addEventListener("mouseup", this._onMouseUp);
  }
  handleMouseMove(event) {
    if (!this._isActive)
      return;
    if (this._inputMapper) {
      this._inputMapper.updatePointer(event.clientX, event.clientY, "mouse");
    }
    if (this._requireDrag && !this._isMouseDown)
      return;
    if (this._inputMapper) {
      this._inputMapper.handleMouseMovement(event.movementX, event.movementY);
    }
  }
  pause() {
    this._isActive = false;
  }
  resume() {
    this._isActive = true;
  }
  cleanup() {
    this._target.removeEventListener("mousemove", this._onMouseMove);
    this._target.removeEventListener("mousedown", this._onMouseDown);
    this._target.removeEventListener("mouseup", this._onMouseUp);
  }
}

// src/extensions/Helm/managers/TouchManager.ts
class TouchManager {
  _inputMapper = null;
  _target;
  lastTouchX = 0;
  lastTouchY = 0;
  lastPinchDistance = 0;
  lastGestureScale = 1;
  _touching = false;
  _pinchEnabled;
  _isActive = true;
  _onTouchStart;
  _onTouchMove;
  _onTouchEnd;
  _onGesture;
  constructor(config) {
    this._inputMapper = config.inputMapper ?? null;
    this._target = resolveTarget(config.target);
    this._pinchEnabled = config.pinch !== false;
    this._onTouchStart = (event) => {
      this._touching = true;
      this.handleTouchStart(event);
      if (this._inputMapper)
        this._inputMapper.inputForce.dragging = true;
    };
    this._onTouchEnd = (event) => {
      if (event.touches.length > 0) {
        this.syncGesture(event);
        return;
      }
      this._touching = false;
      this.lastPinchDistance = 0;
      if (this._inputMapper)
        this._inputMapper.inputForce.dragging = false;
    };
    this._onTouchMove = (event) => this.handleTouchMove(event);
    this._onGesture = (event) => {
      if (!this._isActive || !this._pinchEnabled)
        return;
      if (event.cancelable)
        event.preventDefault();
      if (!this._touching)
        this.handleTrackpadGesture(event);
    };
    this.setupListeners();
  }
  set inputMapper(inputMapper) {
    this._inputMapper = inputMapper;
  }
  setupListeners() {
    this._target.addEventListener("touchstart", this._onTouchStart);
    this._target.addEventListener("touchmove", this._onTouchMove, { passive: false });
    this._target.addEventListener("touchend", this._onTouchEnd);
    this._target.addEventListener("touchcancel", this._onTouchEnd);
    this._target.addEventListener("gesturestart", this._onGesture);
    this._target.addEventListener("gesturechange", this._onGesture);
    this._target.addEventListener("gestureend", this._onGesture);
  }
  handleTrackpadGesture(event) {
    if (event.type === "gesturestart") {
      this.lastGestureScale = 1;
      return;
    }
    if (event.type !== "gesturechange" || !this._inputMapper)
      return;
    if (event.scale <= 0 || this.lastGestureScale <= 0)
      return;
    this._inputMapper.updatePointer(event.clientX, event.clientY, "pinch");
    this._inputMapper.handlePinch(Math.log2(event.scale / this.lastGestureScale));
    this.lastGestureScale = event.scale;
  }
  handleTouchStart(event) {
    if (!this._isActive)
      return;
    this.syncGesture(event);
  }
  syncGesture(event) {
    const touches = event.touches;
    if (touches.length === 0)
      return;
    if (this._pinchEnabled && touches.length >= 2) {
      const a = touches[0];
      const b = touches[1];
      this.lastPinchDistance = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      this.lastTouchX = (a.clientX + b.clientX) / 2;
      this.lastTouchY = (a.clientY + b.clientY) / 2;
      return;
    }
    this.lastPinchDistance = 0;
    this.lastTouchX = touches[0].clientX;
    this.lastTouchY = touches[0].clientY;
  }
  handleTouchMove(event) {
    if (!this._isActive)
      return;
    const touches = event.touches;
    if (this._pinchEnabled && touches.length >= 2) {
      if (event.cancelable)
        event.preventDefault();
      const a = touches[0];
      const b = touches[1];
      const distance = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      if (this._inputMapper && this.lastPinchDistance > 0 && distance > 0) {
        this._inputMapper.updatePointer(midX, midY, "pinch");
        this._inputMapper.handlePinch(Math.log2(distance / this.lastPinchDistance));
        this._inputMapper.handleTouchMovement(midX - this.lastTouchX, midY - this.lastTouchY);
      }
      this.lastPinchDistance = distance;
      this.lastTouchX = midX;
      this.lastTouchY = midY;
      return;
    }
    if (this.lastPinchDistance > 0) {
      this.syncGesture(event);
      return;
    }
    const touch = touches[0];
    if (!touch)
      return;
    const deltaX = touch.clientX - this.lastTouchX;
    const deltaY = touch.clientY - this.lastTouchY;
    this.lastTouchX = touch.clientX;
    this.lastTouchY = touch.clientY;
    if (this._inputMapper) {
      this._inputMapper.handleTouchMovement(deltaX, deltaY);
    }
  }
  pause() {
    this._isActive = false;
  }
  resume() {
    this._isActive = true;
  }
  cleanup() {
    this._target.removeEventListener("touchstart", this._onTouchStart);
    this._target.removeEventListener("touchmove", this._onTouchMove);
    this._target.removeEventListener("touchend", this._onTouchEnd);
    this._target.removeEventListener("touchcancel", this._onTouchEnd);
    this._target.removeEventListener("gesturestart", this._onGesture);
    this._target.removeEventListener("gesturechange", this._onGesture);
    this._target.removeEventListener("gestureend", this._onGesture);
  }
}

// src/extensions/Helm/math/Vector3.ts
class Vector3 {
  x;
  y;
  z;
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  clone() {
    return new Vector3(this.x, this.y, this.z);
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }
}
// src/utils/debug/debug.ts
var debug = () => {};
// src/extensions/Helm/math/HistoryList.ts
class NumberOperations {
  average(history) {
    if (history.length === 0)
      return;
    return history.reduce((sum, val) => sum + val, 0) / history.length;
  }
  sum(history) {
    if (history.length === 0)
      return;
    return history.reduce((sum, val) => sum + val, 0);
  }
}

class Vec3Operations {
  average(history) {
    if (history.length === 0)
      return;
    const sum = history.reduce((acc, vec) => ({
      x: acc.x + vec.x,
      y: acc.y + vec.y,
      z: acc.z + vec.z
    }), { x: 0, y: 0, z: 0 });
    return new Vector3(sum.x / history.length, sum.y / history.length, sum.z / history.length);
  }
  sum(history) {
    if (history.length === 0)
      return;
    const result = history.reduce((acc, vec) => ({
      x: acc.x + vec.x,
      y: acc.y + vec.y,
      z: acc.z + vec.z
    }), { x: 0, y: 0, z: 0 });
    return new Vector3(result.x, result.y, result.z);
  }
}

class StringOperations {
  average(history) {
    if (history.length === 0)
      return;
    const frequency = history.reduce((acc, str) => {
      acc[str] = (acc[str] || 0) + 1;
      return acc;
    }, {});
    return Object.keys(frequency).reduce((a, b) => frequency[a] > frequency[b] ? a : b);
  }
  sum(history) {
    return history.join("");
  }
}

class HistoryList {
  entries = [];
  _length = 5;
  maxAge = null;
  operations = null;
  constructor(options) {
    this._length = options?.length || options?.maxAge ? 9999 : 5;
    this.maxAge = options?.maxAge || null;
  }
  add(item) {
    this.entries.push({
      value: item,
      timestamp: Date.now()
    });
    this.cull();
    if (this.entries.length > this._length) {
      this.entries.shift();
    }
    if (!this.operations)
      this.setOperations();
  }
  get length() {
    return this.entries.length;
  }
  cull() {
    if (this.maxAge === null)
      return;
    const now = Date.now();
    this.entries = this.entries.filter((entry) => now - entry.timestamp < this.maxAge);
  }
  getValues() {
    return this.entries.map((entry) => entry.value);
  }
  clear() {
    this.entries = [];
  }
  sum() {
    if (!this.operations) {
      debug("No operations handler provided for this type", "warning");
      return;
    }
    return this.operations.sum(this.getValues());
  }
  average() {
    if (!this.operations) {
      debug("No operations handler provided for this type", "warning");
      return;
    }
    return this.operations.average(this.getValues());
  }
  setOperations() {
    const i0 = this.entries[0]?.value;
    if (typeof i0 === "number") {
      this.operations = new NumberOperations;
    } else if (typeof i0 === "string") {
      this.operations = new StringOperations;
    } else if (i0 instanceof Vector3) {
      this.operations = new Vec3Operations;
    } else {
      console.warn("Operations not supported for type:", typeof i0, i0?.constructor?.name);
    }
  }
}
// src/extensions/Helm/mapping/InputForce.ts
class InputForce {
  _force = new Vector3;
  _config;
  _isDragging = false;
  constructor(config) {
    this._config = config;
  }
  set config(config) {
    this._config = config;
  }
  get config() {
    return this._config;
  }
  get force() {
    return this._force.clone();
  }
  getAxisForce(axis) {
    return this._force[axis];
  }
  get magnitude() {
    return this._force.length();
  }
  set dragging(value) {
    this._isDragging = value;
  }
  get dragging() {
    return this._isDragging;
  }
  applyScroll(deltaY) {
    this.applySingleAxis(deltaY, this._config.scroll);
  }
  applyMouseMovement(deltaX, deltaY) {
    const config = this._config.mouse;
    if ("xAxis" in config && "yAxis" in config) {
      this.applyDualAxis(deltaX, deltaY, config);
    } else {
      this.applySingleAxis(deltaX, config.x);
      this.applySingleAxis(deltaY, config.y);
    }
  }
  applyTouchMovement(deltaX, deltaY) {
    const config = this._config.touch;
    if ("xAxis" in config && "yAxis" in config) {
      this.applyDualAxis(deltaX, deltaY, config);
    } else {
      this.applySingleAxis(deltaX, config.x);
      this.applySingleAxis(deltaY, config.y);
    }
  }
  applyPinch(delta) {
    this.applySingleAxis(delta, this._config.pinch);
  }
  applyJoystick(x, y, config) {
    if (config) {
      this.applyDualAxis(x, y, config);
      return;
    }
    const fallback = this._config.touch;
    if ("xAxis" in fallback && "yAxis" in fallback) {
      this.applyDualAxis(x, y, fallback);
    } else {
      this.applySingleAxis(x, fallback.x);
      this.applySingleAxis(y, fallback.y);
    }
  }
  applyKeys(pressed) {
    const isHeld = (key) => pressed.has(normaliseKey(key));
    const modifierCount = (binding) => binding.modifiers?.length ?? 0;
    const winners = new Map;
    for (const binding of this._config.keys ?? []) {
      if (!(binding.modifiers ?? []).every(isHeld))
        continue;
      for (const key of resolveKeys(binding.keys).filter(isHeld)) {
        const current = winners.get(normaliseKey(key));
        if (current && modifierCount(current) >= modifierCount(binding))
          continue;
        winners.set(normaliseKey(key), binding);
      }
    }
    const applied = new Set(winners.values());
    for (const binding of applied) {
      this.applyDirectAxis(binding.axis, binding.force);
    }
    return applied.size > 0;
  }
  applyDirectAxis(axis, value) {
    this._force[axis] += value;
  }
  setDirectAxis(axis, value) {
    this._force[axis] = value;
  }
  applyDualAxis(xValue, yValue, config) {
    const mod = config.raw ? 1 : config.modifier ?? 1;
    const scaledX = xValue * mod;
    const scaledY = yValue * mod;
    this.applyDirectAxis(config.xAxis, scaledX);
    this.applyDirectAxis(config.yAxis, scaledY);
  }
  applySingleAxis(value, config) {
    const mod = config.raw ? 1 : config.modifier ?? 1;
    const scaledValue = value * mod;
    this.applyDirectAxis(config.axis, scaledValue);
  }
  update() {
    this.applyDecay(this._config.scroll);
    this.applyDecay(this._config.pinch);
    const mouseConfig = this._config.mouse;
    if ("xAxis" in mouseConfig && "yAxis" in mouseConfig) {
      this.applyDecay(mouseConfig);
    } else {
      this.applyDecay(mouseConfig.x);
      this.applyDecay(mouseConfig.y);
    }
    const touchConfig = this._config.touch;
    if ("xAxis" in touchConfig && "yAxis" in touchConfig) {
      this.applyDecay(touchConfig);
    } else {
      this.applyDecay(touchConfig.x);
      this.applyDecay(touchConfig.y);
    }
  }
  applyDecay(config) {
    const decay = "decay" in config ? config.decay : undefined;
    if (decay === undefined)
      return;
    if ("axis" in config) {
      this._force[config.axis] *= decay;
    } else {
      this._force[config.xAxis] *= decay;
      this._force[config.yAxis] *= decay;
    }
  }
  clear() {
    this._force.set(0, 0, 0);
  }
}

// src/extensions/Helm/mapping/InputForceConfig.ts
var DEFAULT_INPUT_FORCE_CONFIG = {
  mouse: {
    xAxis: "x",
    yAxis: "y",
    modifier: 1,
    decay: 0.95
  },
  touch: {
    xAxis: "x",
    yAxis: "y",
    modifier: 1,
    decay: 0.2
  },
  scroll: {
    axis: "y",
    modifier: 0.1,
    decay: 0.2
  },
  pinch: {
    axis: "z",
    modifier: 1,
    decay: 0.2
  }
};

// src/extensions/Helm/mapping/InputMapper.ts
class InputMapper {
  _inputForce;
  _pointer = { x: 0, y: 0, type: "mouse", active: false };
  _config;
  onForceChanged;
  constructor(forceChangeSignal, config = DEFAULT_INPUT_FORCE_CONFIG) {
    this._config = config;
    this._inputForce = new InputForce(config);
    this.onForceChanged = forceChangeSignal ?? new Signal;
  }
  get inputForce() {
    return this._inputForce;
  }
  get pointer() {
    return this._pointer;
  }
  get force() {
    return this._inputForce.force;
  }
  getAxisForce(axis) {
    return this._inputForce.getAxisForce(axis);
  }
  set config(config) {
    this._config = config;
    this._inputForce.config = config;
  }
  get config() {
    return this._config;
  }
  updatePointer(x, y, type) {
    this._pointer.x = x;
    this._pointer.y = y;
    this._pointer.type = type;
    this._pointer.active = true;
  }
  releasePointer() {
    this._pointer.active = false;
  }
  update() {
    this._inputForce.update();
  }
  handleScroll(scrollData) {
    this._inputForce.applyScroll(scrollData.deltaY);
    this.onForceChanged.emit({ force: this.force });
  }
  handleMouseMovement(deltaX, deltaY) {
    this._inputForce.applyMouseMovement(deltaX, deltaY);
    this.onForceChanged.emit({ force: this.force });
  }
  handleTouchMovement(deltaX, deltaY) {
    this._inputForce.applyTouchMovement(deltaX, deltaY);
    this.onForceChanged.emit({ force: this.force });
  }
  handlePinch(delta) {
    this._inputForce.applyPinch(delta);
    this.onForceChanged.emit({ force: this.force });
  }
  handleJoystick(x, y) {
    this._inputForce.applyJoystick(x, y);
    this.onForceChanged.emit({ force: this.force });
  }
  handleKeys(pressed) {
    if (!this._inputForce.applyKeys(new Set(pressed)))
      return;
    this.releasePointer();
    this.onForceChanged.emit({ force: this.force });
  }
  clearForces() {
    this._inputForce.clear();
    this.onForceChanged.emit({ force: this.force });
  }
}

// src/extensions/Helm/core/Helm.ts
var SHORTCUT_MODIFIERS = ["Control", "Meta", "Alt"];

class Helm {
  static instance;
  _keyboard;
  _pointerButtons;
  _mapper;
  bindings;
  actions = new Map;
  holdRepeaters = new Map;
  activeActions = new Set;
  _isActive = true;
  _activeTriggerKeys = new Map;
  _inputFrameId = null;
  _scroll;
  _mouse;
  _touch;
  signals = inputSignals;
  constructor(config) {
    const target = config?.target ?? null;
    const forceConfig = config?.force ?? DEFAULT_INPUT_FORCE_CONFIG;
    this._mapper = new InputMapper(this.signals.onForceChanged, forceConfig);
    this._scroll = new ScrollManager({
      scrollSignal: this.signals.onScroll,
      inputMapper: this.mapper,
      target,
      ...config?.scroll
    });
    this._mouse = new MouseManager({
      inputMapper: this.mapper,
      target,
      drag: true,
      ...config?.mouse
    });
    this._touch = new TouchManager({
      inputMapper: this.mapper,
      target,
      ...config?.touch
    });
    this._keyboard = new KeyboardManager;
    this._pointerButtons = new PointerButtonManager({
      target: target ? resolveTarget(target) : window,
      ...config?.pointerButtons
    });
    this.bindings = new InputBindingMap;
    this.startInputLoop();
  }
  static getInstance() {
    if (!Helm.instance) {
      Helm.instance = new Helm;
    }
    return Helm.instance;
  }
  static get _() {
    return Helm.getInstance();
  }
  get mapper() {
    return this._mapper;
  }
  bind(actionName, keys) {
    this.bindings.bind(actionName, keys);
    const binding = this.bindings.getBinding(actionName);
    if (binding) {
      this.signals.onBindingChanged.emit({
        action: actionName,
        keys: binding.getKeys()
      });
    }
  }
  unbind(actionName) {
    this.bindings.unbind(actionName);
    this.actions.delete(actionName);
    this.holdRepeaters.get(actionName)?.stop();
    this.holdRepeaters.delete(actionName);
    this.signals.onBindingRemoved.emit({ action: actionName });
  }
  setAction(actionName, callbacks) {
    const action = new InputAction({
      start: callbacks.start ? (ctx) => callbacks.start() : undefined,
      hold: callbacks.hold,
      end: callbacks.end ? () => callbacks.end() : undefined
    });
    this.actions.set(actionName, action);
    if (callbacks.hold) {
      if (!this.holdRepeaters.has(actionName)) {
        this.holdRepeaters.set(actionName, new HoldRepeater);
      }
    }
  }
  isKeyPressed(key) {
    return this._keyboard.isKeyPressed(key);
  }
  getPressedKeys() {
    return this._keyboard.getPressedKeys();
  }
  isActionActive(actionName) {
    return this.activeActions.has(actionName);
  }
  getActiveActions() {
    return Array.from(this.activeActions);
  }
  startInputLoop() {
    const update = () => {
      this.processInput();
      this._inputFrameId = requestAnimationFrame(update);
    };
    update();
  }
  processInput() {
    const now = Date.now();
    const pressedKeys = [
      ...this._keyboard.getPressedKeys(),
      ...this._pointerButtons.getPressedButtons()
    ];
    const previouslyActive = new Set(this.activeActions);
    const currentActive = new Set;
    this._mapper.update();
    if (this._isActive && !this._keyboard.areAnyKeysPressed(SHORTCUT_MODIFIERS)) {
      this._mapper.handleKeys(this._keyboard.getPressedKeys());
    }
    for (const actionName of this.bindings.getActions()) {
      const binding = this.bindings.getBinding(actionName);
      if (!binding)
        continue;
      const triggerKey = binding.getKeys().find((key) => pressedKeys.includes(key));
      if (triggerKey) {
        currentActive.add(actionName);
        if (!previouslyActive.has(actionName)) {
          this.triggerActionStart(actionName, now, triggerKey);
        }
        this.triggerActionHold(actionName, now, triggerKey);
      } else if (previouslyActive.has(actionName)) {
        this.triggerActionEnd(actionName, now);
      }
    }
    this.activeActions = currentActive;
  }
  triggerActionStart(actionName, timestamp, triggerKey) {
    if (triggerKey)
      this._activeTriggerKeys.set(actionName, triggerKey);
    const context = { deltaTime: 0, timestamp, triggerKey };
    this.signals.onActionStart.emit({
      action: actionName,
      context
    });
    const action = this.actions.get(actionName);
    if (action) {
      action.triggerStart(context);
    }
    const repeater = this.holdRepeaters.get(actionName);
    if (repeater) {
      repeater.start(() => {
        this.triggerActionHold(actionName, Date.now());
      });
    }
  }
  triggerActionHold(actionName, timestamp, triggerKey) {
    const context = { deltaTime: 16.67, timestamp, triggerKey };
    this.signals.onActionHold.emit({
      action: actionName,
      context
    });
    const action = this.actions.get(actionName);
    if (action) {
      action.triggerHold(context);
    }
  }
  triggerActionEnd(actionName, timestamp) {
    const triggerKey = this._activeTriggerKeys.get(actionName);
    this._activeTriggerKeys.delete(actionName);
    const context = {
      deltaTime: 0,
      timestamp,
      triggerKey
    };
    const repeater = this.holdRepeaters.get(actionName);
    if (repeater) {
      repeater.stop();
    }
    this.signals.onActionEnd.emit({
      action: actionName,
      context
    });
    const action = this.actions.get(actionName);
    if (action) {
      action.triggerEnd(context);
    }
  }
  pause() {
    this._isActive = false;
    this._scroll.pause();
    this._mouse.pause();
    this._touch.pause();
  }
  resume() {
    this._isActive = true;
    this._scroll.resume();
    this._mouse.resume();
    this._touch.resume();
  }
  clear() {
    this.bindings.clear();
    this.actions.clear();
    this.holdRepeaters.forEach((repeater) => repeater.stop());
    this.holdRepeaters.clear();
    this.activeActions.clear();
  }
  dispose() {
    if (this._inputFrameId !== null) {
      cancelAnimationFrame(this._inputFrameId);
      this._inputFrameId = null;
    }
    this._scroll.cleanup();
    this._mouse.cleanup();
    this._touch.cleanup();
    this._pointerButtons.cleanup();
    this._keyboard.cleanup();
    this.clear();
  }
}
// src/extensions/Helm/physics/Kinetic.ts
var KINETIC_DEFAULTS = {
  friction: 0.92,
  idleThreshold: 0.01
};

class Kinetic {
  _position = new Vector3;
  _velocity = new Vector3;
  _velocityHistory = new HistoryList({
    maxAge: 100
  });
  _useDisplacement = false;
  _friction;
  _idleThreshold;
  constructor(config = {}) {
    const friction = config.friction ?? KINETIC_DEFAULTS.friction;
    if (typeof friction === "number") {
      this._friction = new Vector3(friction, friction, friction);
    } else {
      this._friction = friction;
    }
    this._idleThreshold = config.idleThreshold ?? KINETIC_DEFAULTS.idleThreshold;
  }
  get position() {
    return this._position;
  }
  get velocity() {
    return this._velocity;
  }
  get isIdle() {
    return Math.abs(this._velocity.x) < this._idleThreshold && Math.abs(this._velocity.y) < this._idleThreshold && Math.abs(this._velocity.z) < this._idleThreshold && !this._velocityHistory.length;
  }
  get idleThreshold() {
    return this._idleThreshold;
  }
  applyForce(force) {
    this._velocity.x += force.x;
    this._velocity.y += force.y;
    this._velocity.z += force.z;
  }
  applyDisplacement(displacement) {
    this._position.x += displacement.x;
    this._position.y += displacement.y;
    this._position.z += displacement.z;
    this._velocity.x = displacement.x;
    this._velocity.y = displacement.y;
    this._velocity.z = displacement.z;
    this._velocityHistory.add(this._velocity.clone());
    this._useDisplacement = true;
  }
  update(dt) {
    if (this._useDisplacement) {
      this._useDisplacement = false;
      return;
    }
    if (this._velocityHistory.length > 0) {
      const avg = this._velocityHistory.average();
      if (avg) {
        const avgMagnitude = Math.sqrt(avg.x * avg.x + avg.y * avg.y + avg.z * avg.z);
        let direction = null;
        for (let i = this._velocityHistory.entries.length - 1;i >= 0; i--) {
          const v = this._velocityHistory.entries[i].value;
          if (v.x !== 0 || v.y !== 0 || v.z !== 0) {
            direction = v;
            break;
          }
        }
        if (direction && avgMagnitude > 0) {
          const dirMagnitude = Math.sqrt(direction.x * direction.x + direction.y * direction.y + direction.z * direction.z);
          const scale = avgMagnitude / dirMagnitude;
          this._velocity.x = direction.x * scale;
          this._velocity.y = direction.y * scale;
          this._velocity.z = direction.z * scale;
        }
      }
      this._velocityHistory.clear();
    }
    this._position.x += this._velocity.x;
    this._position.y += this._velocity.y;
    this._position.z += this._velocity.z;
    this._velocity.x *= this._friction.x;
    this._velocity.y *= this._friction.y;
    this._velocity.z *= this._friction.z;
    if (this.isIdle) {
      this._velocity.set(0, 0, 0);
    }
  }
  reset() {
    this._position.set(0, 0, 0);
    this._velocity.set(0, 0, 0);
  }
}
// src/extensions/Helm/physics/Bounds.ts
class Bounds {
  _min;
  _max;
  constructor(config = {}) {
    this._min = config.min ?? -Infinity;
    this._max = config.max ?? Infinity;
  }
  get min() {
    return this._min;
  }
  set min(value) {
    this._min = value;
  }
  get max() {
    return this._max;
  }
  set max(value) {
    this._max = value;
  }
  contains(value) {
    return value >= this._min && value <= this._max;
  }
  overshoot(value) {
    if (value < this._min)
      return value - this._min;
    if (value > this._max)
      return value - this._max;
    return 0;
  }
  clamp(value) {
    return Math.max(this._min, Math.min(this._max, value));
  }
}
// src/extensions/Helm/physics/Spring.ts
var SPRING_DEFAULTS = {
  stiffness: 0.15,
  damping: 0.75
};

class Spring {
  _config;
  constructor(config = {}) {
    this._config = { ...SPRING_DEFAULTS, ...config };
  }
  get stiffness() {
    return this._config.stiffness;
  }
  set stiffness(value) {
    this._config.stiffness = value;
  }
  get damping() {
    return this._config.damping;
  }
  set damping(value) {
    this._config.damping = value;
  }
  force(current, target, velocity) {
    const displacement = target - current;
    const springForce = displacement * this._config.stiffness;
    const dampingForce = -velocity * this._config.damping;
    return springForce + dampingForce;
  }
}
// src/extensions/Spektra/utils/padding.ts
var resolvePadding = (padding) => {
  if (padding === undefined)
    return { top: 0, right: 0, bottom: 0, left: 0 };
  if (typeof padding === "number")
    return { top: padding, right: padding, bottom: padding, left: padding };
  return {
    top: padding.top ?? 0,
    right: padding.right ?? 0,
    bottom: padding.bottom ?? 0,
    left: padding.left ?? 0
  };
};
// src/extensions/Spektra/utils/nextTick.ts
var nextTick = (cb) => {
  setTimeout(() => {
    queueMicrotask(cb);
  }, 10);
};
// css-raw:src/extensions/Spektra/spektra.css
var spektra_default = `.spektra {
	overflow: hidden;
	display: flex;
	align-items: center;
	justify-content: center;
}

.spektra-image {
	display: inline-flex;
}

.spektra-image.spektra-moving {
	will-change: transform;
}

.spektra-image img {
	max-width: none;
	max-height: none;
	width: 100%;
	height: 100%;
	user-select: none;
	-webkit-user-select: none;
	-webkit-user-drag: none;
	pointer-events: none;
	-webkit-touch-callout: none;
}

.spektra-floating {
	position: fixed;
	z-index: -1;
	pointer-events: none;
}

.spektra-floating.hidden {
	pointer-events: none;
}

.spektra-floating.hidden img {
	opacity: 0;
	pointer-events: none;
}

.spektra-floating.hidden .spektra-image {
	pointer-events: none;
}

.spektra-floating .spektra-image {
	/* Panning still scrolls the page inline — only the pinch is ours to handle */
	touch-action: pan-x pan-y;
	pointer-events: all;
	flex-shrink: 0;
}

.spektra-floating.fading {
	opacity: 0;
	transition: opacity 0.3s ease;
}

.spektra-expanded {
	/* Scroll is locked behind the overlay, so every gesture belongs to the image */
	touch-action: none;
	position: fixed;
	top: 0;
	left: 0;
	width: 100vw;
	height: 100vh;
	z-index: 10000;
	pointer-events: all;
	overflow: hidden;
}

.spektra-overlay {
	position: fixed;
	top: 0;
	left: 0;
	width: 100vw;
	height: 100vh;
	background: rgb(0 0 0 / 0.8);
	z-index: 9999;
	cursor: pointer;
	opacity: 0;
	backdrop-filter: blur(0px);
	-webkit-backdrop-filter: blur(0px);
	transition:
		opacity 0.3s ease,
		backdrop-filter 0.3s ease,
		-webkit-backdrop-filter 0.3s ease;
}

.spektra-close {
	cursor: pointer;
	position: absolute;
	top: 1.5rem;
	left: 1.5rem;
	z-index: 99999;
	border: 2px solid white;
	border-radius: 4px;
	padding: 3px 10px;
	letter-spacing: 0.8px;
}

.spektra-close:hover {
	background-color: white;
	color: #222;
}

.spektra-overlay.active {
	opacity: 1;
	backdrop-filter: blur(var(--spektra-blur, 0px));
	-webkit-backdrop-filter: blur(var(--spektra-blur, 0px));
}

.spektra-anchor {
	display: flex;
	align-items: center;
	justify-content: center;
}

.spektra-anchor img {
	display: block;
	width: 100%;
	height: 100%;
	object-fit: contain;
}
`;

// src/extensions/Spektra/IIIFTileSource.ts
class IIIFTileSource {
  _imgEl;
  _info = null;
  _container = null;
  _tiles = new Map;
  _loading = new Map;
  _lastUpdate = 0;
  _activeLevel = -1;
  _ready = false;
  _configuredWidth = 0;
  _tileThreshold;
  _updateInterval;
  _maxCached;
  _fadeDuration;
  _overscan;
  get width() {
    return this._info?.width ?? 0;
  }
  get height() {
    return this._info?.height ?? 0;
  }
  get ready() {
    return this._ready;
  }
  constructor(_imgEl, options = {}) {
    this._imgEl = _imgEl;
    this._tileThreshold = options.tileThreshold ?? 1.2;
    this._updateInterval = options.updateInterval ?? 150;
    this._maxCached = options.maxCached ?? 128;
    this._fadeDuration = options.fadeDuration ?? 200;
    this._overscan = options.overscan ?? 1;
    this._container = document.createElement("div");
    this._container.style.cssText = "position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;overflow:hidden;";
    this._imgEl.style.position = "relative";
    this._imgEl.style.overflow = "hidden";
    this._imgEl.appendChild(this._container);
  }
  async loadManifest(manifestUrl) {
    const manifest = await fetch(manifestUrl).then((r) => r.json());
    const canvas = manifest.items?.[0];
    const page = canvas?.items?.[0];
    const annotation = page?.items?.[0];
    const body = annotation?.body;
    const service = body?.service?.[0] ?? body?.service ?? canvas?.service?.[0] ?? canvas?.service;
    const serviceUrl = service?.id ?? service?.["@id"];
    if (!serviceUrl)
      throw new Error("[IIIFTileSource] No image service found in manifest");
    return this.loadService(serviceUrl);
  }
  async loadService(serviceUrl) {
    const base = serviceUrl.replace(/\/+$/, "");
    const info = await fetch(`${base}/info.json`).then((r) => r.json());
    const tiles = info.tiles?.[0];
    this._info = {
      width: info.width,
      height: info.height,
      tileWidth: tiles?.width ?? 256,
      tileHeight: tiles?.height ?? tiles?.width ?? 256,
      scaleFactors: (tiles?.scaleFactors ?? [1, 2, 4, 8, 16]).sort((a, b) => a - b),
      serviceUrl: (info.id ?? info["@id"]).replace(/\/+$/, ""),
      format: info.preferredFormats?.[0] ?? "jpg"
    };
    this._ready = true;
    return this._info;
  }
  configure(baseImgW) {
    if (!this._info || !this._container || baseImgW === this._configuredWidth)
      return;
    const scale = baseImgW / this._info.width;
    this._container.style.width = `${this._info.width}px`;
    this._container.style.height = `${this._info.height}px`;
    this._container.style.transform = `scale(${scale})`;
    this._configuredWidth = baseImgW;
  }
  update(posX, posY, posZ, baseScale, cw, ch, baseImgW) {
    if (!this._info || !this._container)
      return;
    if (baseImgW > 0)
      this.configure(baseImgW);
    const now = performance.now();
    if (now - this._lastUpdate < this._updateInterval)
      return;
    this._lastUpdate = now;
    const displayScale = baseScale * Math.pow(2, posZ);
    if (displayScale < this._tileThreshold) {
      this.clearAll();
      return;
    }
    const tileScale = baseImgW / this._info.width;
    const effectiveScale = displayScale * tileScale;
    const level = this.pickLevel(effectiveScale);
    const sf = this._info.scaleFactors[level];
    const tw = this._info.tileWidth * sf;
    const th = this._info.tileHeight * sf;
    const vpHalfW = cw / (2 * effectiveScale);
    const vpHalfH = ch / (2 * effectiveScale);
    const vpCentreX = this._info.width / 2 - posX / effectiveScale;
    const vpCentreY = this._info.height / 2 - posY / effectiveScale;
    const left = vpCentreX - vpHalfW;
    const top = vpCentreY - vpHalfH;
    const right = vpCentreX + vpHalfW;
    const bottom = vpCentreY + vpHalfH;
    const cols = Math.ceil(this._info.width / tw);
    const rows = Math.ceil(this._info.height / th);
    const colStart = Math.max(0, Math.floor(left / tw) - this._overscan);
    const colEnd = Math.min(cols - 1, Math.floor(right / tw) + this._overscan);
    const rowStart = Math.max(0, Math.floor(top / th) - this._overscan);
    const rowEnd = Math.min(rows - 1, Math.floor(bottom / th) + this._overscan);
    const needed = new Set;
    const levelKeys = [];
    for (let r = rowStart;r <= rowEnd; r++) {
      for (let c = colStart;c <= colEnd; c++) {
        const key = this.tileKey(level, c, r);
        levelKeys.push(key);
        needed.add(key);
        if (!this._tiles.has(key) && !this._loading.has(key)) {
          this.loadTile(level, c, r, sf);
        }
      }
    }
    const covered = levelKeys.every((key) => this._tiles.has(key));
    if (!covered) {
      for (const [key] of this._tiles) {
        if (this.overlaps(key, left, top, right, bottom))
          needed.add(key);
      }
    }
    for (const [key, el] of this._tiles) {
      if (!needed.has(key)) {
        el.remove();
        this._tiles.delete(key);
      }
    }
    for (const [key, img] of this._loading) {
      if (!needed.has(key)) {
        img.src = "";
        this._loading.delete(key);
      }
    }
    this._activeLevel = level;
    if (covered)
      this.enforceCache();
  }
  loadTile(level, col, row, sf) {
    if (!this._info || !this._container)
      return;
    const key = this.tileKey(level, col, row);
    const tw = this._info.tileWidth * sf;
    const th = this._info.tileHeight * sf;
    const rx = col * tw;
    const ry = row * th;
    const rw = Math.min(tw, this._info.width - rx);
    const rh = Math.min(th, this._info.height - ry);
    const outW = Math.ceil(rw / sf);
    const outH = Math.ceil(rh / sf);
    const url = `${this._info.serviceUrl}/${rx},${ry},${rw},${rh}` + `/${outW},${outH}/0/default.${this._info.format}`;
    const img = new Image;
    img.decoding = "async";
    img.style.cssText = [
      "position:absolute",
      `left:${rx}px`,
      `top:${ry}px`,
      `width:${rw}px`,
      `height:${rh}px`,
      "opacity:0",
      `z-index:${this._info.scaleFactors.length - level}`,
      `transition:opacity ${this._fadeDuration}ms`
    ].join(";");
    img.addEventListener("transitionend", (e) => e.stopPropagation());
    this._loading.set(key, img);
    img.onload = () => {
      this._loading.delete(key);
      if (!this._container)
        return;
      this._tiles.set(key, img);
      this._container.appendChild(img);
      requestAnimationFrame(() => {
        img.style.opacity = "1";
      });
    };
    img.onerror = () => {
      this._loading.delete(key);
    };
    img.src = url;
  }
  pickLevel(effectiveScale) {
    if (!this._info)
      return 0;
    const factors = this._info.scaleFactors;
    const minRequired = 1 / effectiveScale;
    let best = 0;
    for (let i = factors.length - 1;i >= 0; i--) {
      if (factors[i] <= minRequired) {
        best = i;
        break;
      }
    }
    return best;
  }
  tileKey(level, col, row) {
    return `${level}-${col}-${row}`;
  }
  overlaps(key, left, top, right, bottom) {
    if (!this._info)
      return false;
    const [level, col, row] = key.split("-").map(Number);
    const sf = this._info.scaleFactors[level];
    if (sf === undefined)
      return false;
    const tw = this._info.tileWidth * sf;
    const th = this._info.tileHeight * sf;
    const x = col * tw;
    const y = row * th;
    return x < right && x + tw > left && y < bottom && y + th > top;
  }
  clearAll() {
    for (const [, el] of this._tiles)
      el.remove();
    for (const [, img] of this._loading)
      img.src = "";
    this._tiles.clear();
    this._loading.clear();
    this._activeLevel = -1;
  }
  enforceCache() {
    if (this._tiles.size <= this._maxCached)
      return;
    const surplus = this._tiles.size - this._maxCached;
    let removed = 0;
    for (const [key, el] of this._tiles) {
      if (removed >= surplus)
        break;
      const [kLevel] = key.split("-").map(Number);
      if (kLevel !== this._activeLevel) {
        el.remove();
        this._tiles.delete(key);
        removed++;
      }
    }
  }
  dispose() {
    this.clearAll();
    this._container?.remove();
    this._container = null;
    this._info = null;
    this._ready = false;
    this._configuredWidth = 0;
  }
}

// src/extensions/Spektra/Spektra.ts
var TRANSITION_SETTLE_PX = 0.5;
var TRANSITION_SETTLE_Z = 0.005;
var TRANSITION_STEP_S = 1 / 60;
var MAX_TRANSITION_STEPS_PER_FRAME = 6;
var RASTER_SETTLE_MS = 200;
var MOVED_PX = 0.01;
var MOVED_Z = 0.0001;
var KEY_PAN_FORCE = 1;
var KEY_ZOOM_FORCE = 0.02;

class Spektra {
  static _styleInjected = false;
  static _expanded = null;
  _el;
  _imgEl;
  _img;
  _options;
  _helm;
  _kinetic;
  _resizeObserver = null;
  _baseScale = 1;
  _isActive = false;
  _frameId = null;
  _lastApplied = { x: NaN, y: NaN, z: NaN };
  _lastMovedAt = 0;
  _lastTime = 0;
  _boundsX = new Bounds;
  _boundsY = new Bounds;
  _boundsScale = new Bounds({ min: 0.5, max: 5 });
  _wasScaling = 0;
  _cursor = { x: 0, y: 0 };
  _containerWidth = 0;
  _containerHeight = 0;
  _spring = new Spring({ damping: 0.3, stiffness: 0.025 });
  _transitionSpring = new Spring({
    stiffness: 0.17,
    damping: 0.65
  });
  _transitionPanSpring = new Spring({
    stiffness: 0.07,
    damping: 0.4
  });
  _transitionClock = 0;
  _anchor = null;
  _overlay = null;
  _close = null;
  _mode = "expanded";
  _isTransitioning = false;
  _onBackgroundClick = null;
  _collapseThreshold = -0.5;
  _lastTapTime = 0;
  _doubleTapDelay = 300;
  _cachedZoomOrigin = null;
  _tileSource = null;
  _sourceToken = 0;
  _revealPending = false;
  constructor(selector, options = {}) {
    const el = document.querySelector(selector);
    if (!el) {
      throw new Error(`[Spektra] Element not found: ${selector}`);
    }
    const img = el.querySelector("img");
    if (!img) {
      throw new Error(`[Spektra] No <img> found inside: ${selector}`);
    }
    this._el = el;
    this._img = img;
    this._options = options;
    this.init();
  }
  static get isOpen() {
    return Spektra._expanded !== null;
  }
  static close() {
    Spektra._expanded?.collapse();
  }
  init() {
    this.injectStyles();
    const mode = this._options?.mode ?? "expanded";
    if (mode === "inline") {
      this.initInline();
    } else {
      this.initExpanded();
    }
    this._el.__spektra = this;
  }
  initCore() {
    this._imgEl = document.createElement("div");
    this._imgEl.classList.add("spektra-image");
    this._imgEl.appendChild(this._img);
    this._el.appendChild(this._imgEl);
    this._boundsScale = this.scaleBounds();
    this._resizeObserver = new ResizeObserver(() => {
      if (!this._el)
        return;
      const rect = this._el.getBoundingClientRect();
      this._containerWidth = rect.width;
      this._containerHeight = rect.height;
      if (this._containerWidth === 0 || this._containerHeight === 0)
        return;
      this._baseScale = this.calculateFitScale();
      this.applyTransform();
    });
    this._resizeObserver.observe(this._el);
    if (this._options?.iiif) {
      this._tileSource = new IIIFTileSource(this._imgEl, this._options.iiifOptions);
      const url = this._options.iiif;
      const isManifest = url.includes("/manifest");
      const load = isManifest ? this._tileSource.loadManifest(url) : this._tileSource.loadService(url);
      load.catch((err) => console.warn("[Spektra] IIIF load failed:", err));
    }
    const scrollModifier = this._options?.invertScroll === false ? 0.001 : -0.001;
    this._helm = new Helm({
      target: this._el,
      mouse: { drag: true },
      force: {
        mouse: { xAxis: "x", yAxis: "y", raw: true },
        touch: { xAxis: "x", yAxis: "y", raw: true },
        scroll: { axis: "z", modifier: scrollModifier },
        pinch: { axis: "z", raw: true },
        keys: [
          { keys: ["ArrowLeft"], axis: "x", force: KEY_PAN_FORCE },
          { keys: ["ArrowRight"], axis: "x", force: -KEY_PAN_FORCE },
          { keys: ["ArrowUp"], axis: "y", force: KEY_PAN_FORCE },
          { keys: ["ArrowDown"], axis: "y", force: -KEY_PAN_FORCE },
          { keys: ["ArrowUp"], modifiers: ["Shift"], axis: "z", force: KEY_ZOOM_FORCE },
          { keys: ["ArrowDown"], modifiers: ["Shift"], axis: "z", force: -KEY_ZOOM_FORCE },
          { keys: ["=", "+"], axis: "z", force: KEY_ZOOM_FORCE },
          { keys: ["-", "_"], axis: "z", force: -KEY_ZOOM_FORCE }
        ]
      }
    });
    this._kinetic = new Kinetic({
      friction: new Vector3(0.92, 0.92, 0.05),
      idleThreshold: 0.05
    });
    this.setupDoubleTap();
    if (this._img?.complete) {
      this.onImageLoad();
    } else if (this._img) {
      this._img.addEventListener("load", () => this.onImageLoad(), {
        once: true
      });
    }
  }
  initExpanded() {
    this._mode = "expanded";
    this._el?.classList.add("spektra");
    this.initCore();
    this.applyInitialScale();
    this.startLoop();
  }
  initInline() {
    this._mode = "inline";
    this._anchor = document.createElement("div");
    this._anchor.classList.add("spektra-anchor");
    const anchorImg = this._img.cloneNode();
    anchorImg.style.opacity = "0";
    this._anchor.appendChild(anchorImg);
    this._el?.parentNode?.insertBefore(this._anchor, this._el);
    document.body.appendChild(this._el);
    this._el?.classList.add("spektra", "spektra-floating");
    this.initCore();
    this.showAnchor();
    if (!(anchorImg.complete && anchorImg.naturalWidth > 0)) {
      anchorImg.style.opacity = "0";
      this._revealPending = true;
      const token = this._sourceToken;
      anchorImg.addEventListener("load", () => {
        if (token !== this._sourceToken || !this._revealPending)
          return;
        this._revealPending = false;
        anchorImg.style.opacity = "1";
      }, { once: true });
    }
    this._helm?.pause();
    if (this._options?.expandOnClick !== false) {
      this._anchor.style.cursor = "pointer";
      this._anchor.addEventListener("click", () => this.expand());
    }
  }
  applyInitialScale() {
    const initial = this._options?.initialScale;
    if (!initial || !this._kinetic)
      return;
    this._kinetic.position.z = Math.min(this._boundsScale.max, Math.max(this._boundsScale.min, Math.log2(initial)));
    this.applyTransform();
  }
  onImageLoad() {
    if (!this._img || !this._imgEl || !this._el)
      return;
    this._imgEl.style.width = `${this._img.naturalWidth}px`;
    this._imgEl.style.height = `${this._img.naturalHeight}px`;
    this._baseScale = this.calculateFitScale();
    this.applyTransform();
  }
  showAnchor(onComplete) {
    if (!this._anchor || !this._el)
      return;
    const anchorImg = this._anchor.querySelector("img");
    if (anchorImg)
      anchorImg.style.opacity = "1";
    this._el.classList.add("fading");
    this._el.addEventListener("transitionend", () => {
      this._el?.classList.remove("fading");
      this._el?.classList.add("hidden");
      onComplete?.();
    }, { once: true });
  }
  showFloating() {
    if (!this._anchor || !this._el)
      return;
    const anchorImg = this._anchor.querySelector("img");
    if (anchorImg)
      anchorImg.style.opacity = "0";
    this._revealPending = false;
    this._el.classList.remove("hidden", "fading");
    this._el.style.visibility = "visible";
  }
  calculateFitScale() {
    if (!this._img || !this._el)
      return 1;
    const fit = this._options?.fit ?? "contain";
    if (fit === "none")
      return 1;
    if (!this._img.naturalWidth || !this._img.naturalHeight)
      return 1;
    const p = resolvePadding(this._options?.padding);
    const availableWidth = this._containerWidth - p.left - p.right;
    const availableHeight = this._containerHeight - p.top - p.bottom;
    const scaleX = availableWidth / this._img.naturalWidth;
    const scaleY = availableHeight / this._img.naturalHeight;
    return fit === "contain" ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
  }
  getAnchorImageRect() {
    const containerRect = (this._anchor ?? this._el).getBoundingClientRect();
    if (!this._img || this._options?.fit !== "contain") {
      return containerRect;
    }
    const containerAspect = containerRect.width / containerRect.height;
    const imageAspect = this._img.naturalWidth / this._img.naturalHeight;
    let width;
    let height;
    if (imageAspect > containerAspect) {
      width = containerRect.width;
      height = containerRect.width / imageAspect;
    } else {
      height = containerRect.height;
      width = containerRect.height * imageAspect;
    }
    const left = containerRect.left + (containerRect.width - width) / 2;
    const top = containerRect.top + (containerRect.height - height) / 2;
    return { left, top, width, height };
  }
  startLoop() {
    if (this._isActive)
      return;
    this._isActive = true;
    this._lastTime = performance.now();
    this.tick();
  }
  cancelFrame() {
    if (this._frameId !== null) {
      cancelAnimationFrame(this._frameId);
      this._frameId = null;
    }
  }
  tick() {
    if (!this._isActive)
      return;
    this._frameId = requestAnimationFrame((t) => {
      const dt = (t - this._lastTime) / 1000;
      this._lastTime = t;
      this.update(dt);
      this.tick();
    });
  }
  update(dt) {
    if (!this._kinetic || !this._helm)
      return;
    if (this._isTransitioning) {
      this._transitionClock = Math.min(this._transitionClock + dt, TRANSITION_STEP_S * MAX_TRANSITION_STEPS_PER_FRAME);
      while (this._transitionClock >= TRANSITION_STEP_S && !this.isTransitionSettled()) {
        this._transitionClock -= TRANSITION_STEP_S;
        const prevZ = this._kinetic.position.z;
        this.applySpringForces(this._transitionSpring, this._transitionPanSpring);
        this._kinetic.update(TRANSITION_STEP_S);
        const newZ = this._kinetic.position.z;
        if (prevZ !== newZ) {
          this.applyScaleCompensation(prevZ, newZ);
        }
      }
      this.applyTransform();
      this._tileSource?.update(this._kinetic.position.x, this._kinetic.position.y, this._kinetic.position.z, this._baseScale, this._containerWidth, this._containerHeight, this._img?.naturalWidth ?? 0);
      if (this.isTransitionSettled()) {
        this.onTransitionComplete();
      }
      return;
    }
    this._transitionClock = 0;
    const force = this._helm.mapper.force;
    const isDragging = this._helm.mapper.inputForce.dragging;
    const prevZ = this._kinetic.position.z;
    if (isDragging) {
      this._el?.classList.add("spektra-dragging");
      this._kinetic.applyDisplacement(force);
    } else {
      this._el?.classList.remove("spektra-dragging");
      this._kinetic.applyForce(this.applyResistance(force));
    }
    this._helm.mapper.clearForces();
    this.calculateBounds();
    this.applySpringForces();
    this._kinetic.update(dt);
    const newZ = this._kinetic.position.z;
    if (prevZ !== newZ) {
      this.applyScaleCompensation(prevZ, newZ);
    }
    if (this._mode === "expanded" && this._anchor && !this._isTransitioning) {
      const collapseEnabled = this._options?.collapseOnZoomOut !== false;
      const threshold = this._options?.collapseThreshold ?? -0.5;
      if (collapseEnabled && this._kinetic.position.z < this._boundsScale.min + threshold) {
        this.collapse();
        return;
      }
    }
    this.applyTransform();
    this._tileSource?.update(this._kinetic.position.x, this._kinetic.position.y, this._kinetic.position.z, this._baseScale, this._containerWidth, this._containerHeight, this._img?.naturalWidth ?? 0);
  }
  applyResistance(force) {
    if (!this._kinetic)
      return force;
    const p = this._kinetic.position;
    const overX = this._boundsX.overshoot(p.x);
    const overY = this._boundsY.overshoot(p.y);
    const overZ = this._boundsScale.overshoot(p.z);
    const rangeX = this._boundsX.max - this._boundsX.min;
    const rangeY = this._boundsY.max - this._boundsY.min;
    const rangeZ = this._boundsScale.max - this._boundsScale.min;
    const rx = rangeX > 0 ? Math.min(1, Math.abs(overX) / rangeX) : 0;
    const ry = rangeY > 0 ? Math.min(1, Math.abs(overY) / rangeY) : 0;
    const rz = rangeZ > 0 ? Math.min(1, Math.abs(overZ) / rangeZ) : 0;
    return new Vector3(force.x * (1 - rx), force.y * (1 - ry), force.z * (1 - rz));
  }
  applySpringForces(spring, panSpring = spring) {
    if (!this._kinetic)
      return;
    const s = spring ?? this._spring;
    const pan = panSpring ?? s;
    const p = this._kinetic.position;
    const v = this._kinetic.velocity;
    const overshootX = this._boundsX.overshoot(p.x);
    const overshootY = this._boundsY.overshoot(p.y);
    const overshootZ = this._boundsScale.overshoot(p.z);
    if (overshootX !== 0) {
      const target = overshootX < 0 ? this._boundsX.min : this._boundsX.max;
      v.x += pan.force(p.x, target, v.x);
    }
    if (overshootY !== 0) {
      const target = overshootY < 0 ? this._boundsY.min : this._boundsY.max;
      v.y += pan.force(p.y, target, v.y);
    }
    if (overshootZ !== 0) {
      const activeForce = this._helm?.mapper.force;
      if (spring || Math.abs(activeForce?.z ?? 0) < 0.000001) {
        const target = overshootZ < 0 ? this._boundsScale.min : this._boundsScale.max;
        v.z += s.force(p.z, target, v.z);
      }
    }
  }
  isTransitionSettled() {
    if (!this._kinetic)
      return true;
    const p = this._kinetic.position;
    const v = this._kinetic.velocity;
    const settled = (value, target, velocity, epsilon) => Math.abs(velocity) < epsilon && (!Number.isFinite(target) || Math.abs(target - value) < epsilon);
    return settled(p.x, this._boundsX.min, v.x, TRANSITION_SETTLE_PX) && settled(p.y, this._boundsY.min, v.y, TRANSITION_SETTLE_PX) && settled(p.z, this._boundsScale.min, v.z, TRANSITION_SETTLE_Z);
  }
  applyTransform() {
    if (!this._imgEl || !this._kinetic)
      return;
    const p = this._kinetic.position;
    const scale = this._baseScale * Math.pow(2, p.z);
    this._imgEl.style.transform = `translate(${p.x}px, ${p.y}px) scale(${scale})`;
    const last = this._lastApplied;
    const moved = !(Math.abs(p.x - last.x) < MOVED_PX) || !(Math.abs(p.y - last.y) < MOVED_PX) || !(Math.abs(p.z - last.z) < MOVED_Z);
    const now = performance.now();
    if (moved) {
      this._lastApplied = { x: p.x, y: p.y, z: p.z };
      this._lastMovedAt = now;
      this._imgEl.classList.add("spektra-moving");
    } else if (now - this._lastMovedAt > RASTER_SETTLE_MS) {
      this._imgEl.classList.remove("spektra-moving");
    }
  }
  getPointerRelative() {
    if (!this._helm || !this._el)
      return { x: 0, y: 0 };
    const pointer = this._helm.mapper.pointer;
    const rect = this._el.getBoundingClientRect();
    return {
      x: pointer.x - rect.left - rect.width / 2,
      y: pointer.y - rect.top - rect.height / 2
    };
  }
  getZoomOrigin() {
    if (this._cachedZoomOrigin)
      return this._cachedZoomOrigin;
    if (!this._helm || !this._el || !this._kinetic || !this._img)
      return { x: 0, y: 0 };
    const pointer = this._helm.mapper.pointer;
    if (!pointer.active)
      return { x: 0, y: 0 };
    const cursor = this.getPointerRelative();
    const p = this._kinetic.position;
    const scale = this._baseScale * Math.pow(2, p.z);
    const halfImgW = this._img.naturalWidth * scale / 2;
    const halfImgH = this._img.naturalHeight * scale / 2;
    const imgLeft = p.x - halfImgW;
    const imgRight = p.x + halfImgW;
    const imgTop = p.y - halfImgH;
    const imgBottom = p.y + halfImgH;
    return {
      x: Math.max(imgLeft, Math.min(imgRight, cursor.x)),
      y: Math.max(imgTop, Math.min(imgBottom, cursor.y))
    };
  }
  applyScaleCompensation(prevZ, newZ) {
    if (!this._kinetic || !this._el)
      return;
    const origin = this.getZoomOrigin();
    const prevScale = Math.pow(2, prevZ);
    const newScale = Math.pow(2, newZ);
    const scaleRatio = newScale / prevScale;
    const p = this._kinetic.position;
    p.x = origin.x - (origin.x - p.x) * scaleRatio;
    p.y = origin.y - (origin.y - p.y) * scaleRatio;
  }
  calculateBounds() {
    if (!this._img || !this._kinetic)
      return;
    const bp = resolvePadding(this._options?.boundsPadding);
    const scale = this._baseScale * Math.pow(2, this._kinetic.position.z ?? 0);
    const scaleFactor = scale / this._baseScale;
    const imgWidth = this._img.naturalWidth * scale;
    const imgHeight = this._img.naturalHeight * scale;
    const effectiveWidth = this._containerWidth - (bp.left + bp.right) * scaleFactor;
    const effectiveHeight = this._containerHeight - (bp.top + bp.bottom) * scaleFactor;
    const idealX = Math.max(0, (imgWidth - effectiveWidth) / 2);
    const idealY = Math.max(0, (imgHeight - effectiveHeight) / 2);
    const p = this._kinetic.position;
    const isScaling = Math.abs(this._kinetic.velocity.z) > this._kinetic.idleThreshold;
    const isZoomingIn = isScaling && this._kinetic.velocity.z > 0;
    const belowMinScale = this._kinetic.position.z < this._boundsScale.min;
    if (isZoomingIn && !belowMinScale) {
      this.setBoundsInfinity();
      this._wasScaling = performance.now();
      return;
    }
    if (isScaling && this._wasScaling > 0) {
      this.snapshotBounds(idealX, idealY, p);
      this._wasScaling = 0;
    }
    if (isScaling) {
      this._boundsX.min = Math.max(-idealX, this._boundsX.min);
      this._boundsX.max = Math.min(idealX, this._boundsX.max);
      this._boundsY.min = Math.max(-idealY, this._boundsY.min);
      this._boundsY.max = Math.min(idealY, this._boundsY.max);
      return;
    }
    if (this._wasScaling > 0) {
      if (performance.now() - this._wasScaling < 100)
        return;
      this.snapshotBounds(idealX, idealY, p);
      this._wasScaling = 0;
      return;
    }
    this._boundsX.min = Math.min(-idealX, Math.max(p.x, this._boundsX.min));
    this._boundsX.max = Math.max(idealX, Math.min(p.x, this._boundsX.max));
    this._boundsY.min = Math.min(-idealY, Math.max(p.y, this._boundsY.min));
    this._boundsY.max = Math.max(idealY, Math.min(p.y, this._boundsY.max));
  }
  setBoundsInfinity() {
    this._boundsX.min = -Infinity;
    this._boundsX.max = Infinity;
    this._boundsY.min = -Infinity;
    this._boundsY.max = Infinity;
  }
  snapshotBounds(idealX, idealY, p) {
    this._boundsX.min = Math.min(-idealX, p.x);
    this._boundsX.max = Math.max(idealX, p.x);
    this._boundsY.min = Math.min(-idealY, p.y);
    this._boundsY.max = Math.max(idealY, p.y);
  }
  expand() {
    if (this._mode === "expanded")
      return;
    if (Spektra._expanded && Spektra._expanded !== this) {
      Spektra._expanded.collapse();
    }
    this._mode = "expanded";
    this._isTransitioning = true;
    Spektra._expanded = this;
    this._options?.onExpandStart?.();
    const anchorRect = this.getAnchorImageRect();
    this._el.classList.remove("hidden");
    this.showFloating();
    this._el.classList.add("spektra-expanded");
    this._overlay = document.createElement("div");
    this._overlay.classList.add("spektra-overlay");
    if (this._options?.overlayBlur) {
      this._overlay.style.setProperty("--spektra-blur", `${this._options.overlayBlur}px`);
    }
    document.body.appendChild(this._overlay);
    nextTick(() => {
      this._overlay?.classList.add("active");
    });
    this._close = this._options?.closeElement ?? (() => {
      const el = document.createElement("div");
      el.classList.add("spektra-close");
      el.textContent = "Close";
      return el;
    })();
    this._close.addEventListener("pointerup", () => {
      this.collapse();
    });
    document.body.appendChild(this._close);
    this._containerWidth = window.innerWidth;
    this._containerHeight = window.innerHeight;
    this._baseScale = this.calculateFitScale();
    const startX = anchorRect.left + anchorRect.width / 2 - this._containerWidth / 2;
    const startY = anchorRect.top + anchorRect.height / 2 - this._containerHeight / 2;
    const anchorScale = anchorRect.width / this._img.naturalWidth;
    const startZ = Math.log2(anchorScale / this._baseScale);
    this._kinetic.position.x = startX;
    this._kinetic.position.y = startY;
    this._kinetic.position.z = startZ;
    this._kinetic.velocity.set(0, 0, 0);
    this._boundsX.min = 0;
    this._boundsX.max = 0;
    this._boundsY.min = 0;
    this._boundsY.max = 0;
    this._boundsScale.min = 0;
    this._boundsScale.max = 0;
    this._onBackgroundClick = (e) => {
      if (!this._imgEl.contains(e.target)) {
        this.collapse();
      }
    };
    this._el.addEventListener("click", this._onBackgroundClick);
    this.startLoop();
    this.applyTransform();
  }
  collapse() {
    if (this._mode === "inline" || this._isTransitioning)
      return;
    this._mode = "collapsing";
    this._isTransitioning = true;
    this._options?.onCollapseStart?.();
    this._helm?.pause();
    if (this._el) {
      const rect = this._el.getBoundingClientRect();
      this._el.style.position = "absolute";
      this._el.style.left = `${rect.left + window.scrollX}px`;
      this._el.style.top = `${rect.top + window.scrollY}px`;
      this._el.style.width = `${rect.width}px`;
      this._el.style.height = `${rect.height}px`;
      this._el.style.transform = "none";
      this._el.style.pointerEvents = "none";
    }
    if (this._onBackgroundClick) {
      this._el.removeEventListener("click", this._onBackgroundClick);
      this._onBackgroundClick = null;
    }
    this._close?.remove();
    this._close = null;
    this._overlay?.classList.remove("active");
    this._overlay?.addEventListener("transitionend", () => {
      this._overlay?.remove();
      this._overlay = null;
    }, { once: true });
    const anchorRect = this.getAnchorImageRect();
    const targetX = anchorRect.left + anchorRect.width / 2 - this._containerWidth / 2;
    const targetY = anchorRect.top + anchorRect.height / 2 - this._containerHeight / 2;
    const anchorScale = anchorRect.width / this._img.naturalWidth;
    const targetZ = Math.log2(anchorScale / this._baseScale);
    this._boundsX.min = targetX;
    this._boundsX.max = targetX;
    this._boundsY.min = targetY;
    this._boundsY.max = targetY;
    this._boundsScale.min = targetZ;
    this._boundsScale.max = targetZ;
  }
  toggle() {
    this._mode === "expanded" ? this.collapse() : this.expand();
  }
  setupDoubleTap() {
    if (this._options?.doubleTapZoom === false)
      return;
    if (!this._imgEl)
      return;
    const TAP_WINDOW_MS = 300;
    const TAP_SLOP_PX = 24;
    let downX = 0;
    let downY = 0;
    let activePointers = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    const moved = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by) > TAP_SLOP_PX;
    this._imgEl.addEventListener("pointerdown", (e) => {
      activePointers++;
      downX = e.clientX;
      downY = e.clientY;
    });
    const releasePointer = () => {
      activePointers = Math.max(0, activePointers - 1);
    };
    this._imgEl.addEventListener("pointercancel", releasePointer);
    this._imgEl.addEventListener("pointerup", (e) => {
      const wasGesture = activePointers > 1;
      releasePointer();
      if (this._mode !== "expanded")
        return;
      if (wasGesture || e.pointerType === "mouse" && e.button !== 0) {
        lastTapTime = 0;
        return;
      }
      if (moved(e.clientX, e.clientY, downX, downY)) {
        lastTapTime = 0;
        return;
      }
      const now = performance.now();
      const isSecondTap = now - lastTapTime < TAP_WINDOW_MS && !moved(e.clientX, e.clientY, lastTapX, lastTapY);
      if (isSecondTap) {
        e.preventDefault();
        this._helm?.mapper.updatePointer(e.clientX, e.clientY, e.pointerType === "mouse" ? "mouse" : "touch");
        this.togglePresetZoom();
        lastTapTime = 0;
        return;
      }
      lastTapTime = now;
      lastTapX = e.clientX;
      lastTapY = e.clientY;
    });
  }
  scaleBounds() {
    return new Bounds({
      min: Math.log2(this._options?.minScale ?? 0.5),
      max: Math.log2(this._options?.maxScale ?? 5)
    });
  }
  togglePresetZoom() {
    if (!this._kinetic || this._isTransitioning || !this._el || !this._img)
      return;
    const targetZ = Math.min(this._boundsScale.max, Math.max(this._boundsScale.min, Math.log2(this._options?.doubleTapZoomLevel ?? 4)));
    const isZoomedIn = this._kinetic.position.z > targetZ * 0.5;
    const rect = this._el.getBoundingClientRect();
    this._isTransitioning = true;
    if (isZoomedIn) {
      this._helm.mapper.updatePointer(rect.left + rect.width / 2, rect.top + rect.height / 2, "mouse");
      this._boundsX.min = 0;
      this._boundsX.max = 0;
      this._boundsY.min = 0;
      this._boundsY.max = 0;
      this._boundsScale.min = 0;
      this._boundsScale.max = 0;
    } else {
      const pointer = this._helm.mapper.pointer;
      if (pointer.x === 0 && pointer.y === 0) {
        this._helm.mapper.updatePointer(rect.left + rect.width / 2, rect.top + rect.height / 2, "mouse");
      }
      this._cachedZoomOrigin = this.getPointerRelative();
      this._boundsX.min = -Infinity;
      this._boundsX.max = Infinity;
      this._boundsY.min = -Infinity;
      this._boundsY.max = Infinity;
      this._boundsScale.min = targetZ;
      this._boundsScale.max = targetZ;
    }
  }
  onTransitionComplete() {
    this._isTransitioning = false;
    this._cachedZoomOrigin = null;
    if (this._mode === "expanded") {
      this._boundsScale = this.scaleBounds();
      if (Math.abs(this._kinetic.position.x) < 1 && Math.abs(this._kinetic.position.y) < 1 && Math.abs(this._kinetic.position.z) < 1) {
        this._kinetic.position.set(0, 0, 0);
      }
      this._kinetic.velocity.set(0, 0, 0);
      this._helm?.resume();
      this.applyTransform();
      this._options?.onExpandEnd?.();
    } else if (this._mode === "collapsing") {
      this._mode = "inline";
      Spektra._expanded = null;
      this._el?.classList.add("spektra-ignore");
      this.showAnchor(() => {
        this._el?.classList.remove("spektra-expanded");
        this._el?.classList.remove("spektra-ignore");
        this._kinetic?.reset();
        if (this._el) {
          this._el.style.position = "";
          this._el.style.left = "";
          this._el.style.top = "";
          this._el.style.width = "";
          this._el.style.height = "";
          this._el.style.transform = "";
          this._el.style.pointerEvents = "";
        }
        this._boundsScale = this.scaleBounds();
        this._options?.onCollapseEnd?.();
      });
    }
  }
  setImageSource(src, iiif) {
    if (!this._img)
      return;
    const anchorImg = this._anchor?.querySelector("img");
    const token = ++this._sourceToken;
    if (anchorImg && anchorImg.src !== new URL(src, document.baseURI).href) {
      this._revealPending ||= anchorImg.style.opacity === "1";
      anchorImg.style.opacity = "0";
      const reveal = () => {
        if (token !== this._sourceToken || !this._revealPending)
          return;
        this._revealPending = false;
        anchorImg.style.opacity = "1";
      };
      const swap = () => {
        if (token !== this._sourceToken)
          return;
        anchorImg.addEventListener("load", reveal, { once: true });
        anchorImg.src = src;
      };
      const incoming = new Image;
      incoming.src = src;
      incoming.decode().then(swap, swap);
    }
    this._img.src = src;
    this._kinetic?.reset();
    this._cachedZoomOrigin = null;
    const refit = () => {
      this.onImageLoad();
      this._baseScale = this.calculateFitScale();
      this.applyTransform();
    };
    if (this._img.complete && this._img.naturalWidth > 0) {
      refit();
    } else {
      this._img.addEventListener("load", refit, { once: true });
    }
    if (iiif) {
      this.setTileSource(iiif).catch((err) => console.warn("[Spektra] IIIF load failed:", err));
    } else {
      this._tileSource?.dispose();
      this._tileSource = null;
    }
  }
  async setTileSource(url, options) {
    this._tileSource?.dispose();
    this._tileSource = new IIIFTileSource(this._imgEl, options);
    const isManifest = url.includes("/manifest");
    if (isManifest) {
      await this._tileSource.loadManifest(url);
    } else {
      await this._tileSource.loadService(url);
    }
  }
  injectStyles() {
    if (Spektra._styleInjected)
      return;
    const style = document.createElement("style");
    style.textContent = spektra_default;
    document.head.appendChild(style);
    Spektra._styleInjected = true;
  }
  static destroy(selector) {
    const el = document.querySelector(selector);
    el?.__spektra?.dispose();
    if (el)
      el.__spektra = undefined;
  }
  dispose() {
    if (!this._el)
      return;
    if (Spektra._expanded === this)
      Spektra._expanded = null;
    this._el.__spektra = undefined;
    this.cancelFrame();
    if (this._onBackgroundClick) {
      this._el.removeEventListener("click", this._onBackgroundClick);
      this._onBackgroundClick = null;
    }
    this._overlay?.remove();
    this._overlay = null;
    this._anchor?.remove();
    this._anchor = null;
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._kinetic?.reset();
    this._helm?.dispose();
    this._tileSource?.dispose();
    this._tileSource = null;
    this._el.remove();
    this._options = null;
  }
}
export {
  Spektra as default
};
