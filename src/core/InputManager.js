const KEY_BINDINGS = {
  KeyJ: 'light',
  KeyK: 'heavy',
  Space: 'jump',
  ShiftLeft: 'dodge',
  ShiftRight: 'dodge',
  KeyL: 'block',
  KeyU: 'skill1',
  KeyI: 'skill2',
  KeyO: 'ultimate',
  Escape: 'pause',
  KeyP: 'pause'
};

const MOVE_KEYS = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0]
};

function isTypingTarget (target) {
  if (!target || !target.tagName) {
    return false;
  }
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
}

/**
 * Unifica teclado, ratón y controles táctiles en un único estado de acciones.
 */
export class InputManager {
  constructor () {
    this.moveKeys = new Set();
    this.held = new Set();
    this.pressed = new Set();
    this.virtualMove = { x: 0, y: 0 };
    this.cameraDelta = 0;
    this.listeners = [];
    this.enabled = true;
    this.mouseDragging = false;
    this.lastMouseX = 0;
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  attachMouseCamera (element) {
    element.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse') {
        return;
      }
      this.mouseDragging = true;
      this.lastMouseX = event.clientX;
    });
    window.addEventListener('pointermove', (event) => {
      if (!this.mouseDragging || event.pointerType !== 'mouse') {
        return;
      }
      this.addCameraDelta(event.clientX - this.lastMouseX);
      this.lastMouseX = event.clientX;
    });
    window.addEventListener('pointerup', (event) => {
      if (event.pointerType === 'mouse') {
        this.mouseDragging = false;
      }
    });
  }

  onAction (listener) {
    this.listeners.push(listener);
  }

  emit (action) {
    for (const listener of this.listeners) {
      listener(action);
    }
  }

  handleKeyDown (event) {
    // Al escribir en un campo de texto, las teclas son letras, no controles del juego.
    if (isTypingTarget(event.target)) {
      return;
    }
    if (MOVE_KEYS[event.code]) {
      this.moveKeys.add(event.code);
      event.preventDefault();
      return;
    }
    const action = KEY_BINDINGS[event.code];
    if (!action) {
      return;
    }
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    this.press(action);
  }

  handleKeyUp (event) {
    if (isTypingTarget(event.target)) {
      return;
    }
    if (MOVE_KEYS[event.code]) {
      this.moveKeys.delete(event.code);
      return;
    }
    const action = KEY_BINDINGS[event.code];
    if (action) {
      this.release(action);
    }
  }

  handleBlur () {
    this.clear();
  }

  press (action) {
    if (!this.enabled) {
      return;
    }
    this.pressed.add(action);
    this.held.add(action);
    this.emit(action);
  }

  release (action) {
    this.held.delete(action);
  }

  consume (action) {
    if (this.pressed.has(action)) {
      this.pressed.delete(action);
      return true;
    }
    return false;
  }

  isHeld (action) {
    return this.enabled && this.held.has(action);
  }

  setVirtualMove (x, y) {
    this.virtualMove.x = x;
    this.virtualMove.y = y;
  }

  getMove () {
    let x = this.virtualMove.x;
    let y = this.virtualMove.y;
    for (const code of this.moveKeys) {
      x += MOVE_KEYS[code][0];
      y += MOVE_KEYS[code][1];
    }
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    if (!this.enabled) {
      return { x: 0, y: 0 };
    }
    return { x, y };
  }

  addCameraDelta (deltaPixels) {
    this.cameraDelta += deltaPixels;
  }

  consumeCameraDelta () {
    const delta = this.cameraDelta;
    this.cameraDelta = 0;
    return delta;
  }

  clearPressed () {
    this.pressed.clear();
  }

  clear () {
    this.moveKeys.clear();
    this.held.clear();
    this.pressed.clear();
    this.virtualMove.x = 0;
    this.virtualMove.y = 0;
    this.cameraDelta = 0;
  }
}
