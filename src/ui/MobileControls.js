/**
 * Joystick virtual flotante a la izquierda, botones de acción a la derecha
 * y arrastre libre en el resto de la pantalla para girar la cámara.
 * Usa Pointer Events con seguimiento por pointerId para soportar multitáctil.
 */
export class MobileControls {
  constructor (engine) {
    this.engine = engine;
    this.root = document.getElementById('touch-controls');
    this.zone = document.getElementById('joystick-zone');
    this.base = document.getElementById('joystick-base');
    this.knob = document.getElementById('joystick-knob');
    this.joystickPointer = null;
    this.joystickOrigin = { x: 0, y: 0 };
    this.cameraPointer = null;
    this.cameraLastX = 0;
    this.buttonPointers = new Map();
    this.isTouchDevice = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.bind();
  }

  bind () {
    const input = this.engine.input;
    this.zone.addEventListener('pointerdown', (event) => {
      if (this.joystickPointer !== null) {
        return;
      }
      event.preventDefault();
      this.markTouch(event);
      this.joystickPointer = event.pointerId;
      this.zone.setPointerCapture(event.pointerId);
      const rect = this.zone.getBoundingClientRect();
      this.joystickOrigin.x = event.clientX;
      this.joystickOrigin.y = event.clientY;
      this.base.classList.add('is-floating');
      this.base.style.left = `${event.clientX - rect.left}px`;
      this.base.style.top = `${event.clientY - rect.top}px`;
      this.base.style.bottom = 'auto';
      this.updateJoystick(event.clientX, event.clientY);
    });
    this.zone.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.joystickPointer) {
        return;
      }
      event.preventDefault();
      this.updateJoystick(event.clientX, event.clientY);
    });
    const endJoystick = (event) => {
      if (event.pointerId !== this.joystickPointer) {
        return;
      }
      this.joystickPointer = null;
      input.setVirtualMove(0, 0);
      this.knob.style.transform = 'translate(0px, 0px)';
      this.base.classList.remove('is-floating');
      this.base.style.left = '';
      this.base.style.top = '';
      this.base.style.bottom = '';
    };
    this.zone.addEventListener('pointerup', endJoystick);
    this.zone.addEventListener('pointercancel', endJoystick);
    this.zone.addEventListener('lostpointercapture', endJoystick);

    for (const button of this.root.querySelectorAll('.touch-button')) {
      const action = button.dataset.action;
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.markTouch(event);
        this.engine.audio.unlock();
        button.setPointerCapture(event.pointerId);
        this.buttonPointers.set(event.pointerId, action);
        button.classList.add('is-pressed');
        input.press(action);
        if (this.engine.save.settings.vibration && navigator.vibrate) {
          try {
            navigator.vibrate(8);
          } catch (error) {
            // Algunos navegadores bloquean la vibración en marcos aislados.
          }
        }
      });
      const release = (event) => {
        if (!this.buttonPointers.has(event.pointerId)) {
          return;
        }
        this.buttonPointers.delete(event.pointerId);
        button.classList.remove('is-pressed');
        input.release(action);
      };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
      button.addEventListener('contextmenu', (event) => event.preventDefault());
    }

    const canvasHost = document.getElementById('canvas-host');
    canvasHost.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' || this.cameraPointer !== null) {
        return;
      }
      this.cameraPointer = event.pointerId;
      this.cameraLastX = event.clientX;
    });
    window.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.cameraPointer) {
        return;
      }
      input.addCameraDelta((event.clientX - this.cameraLastX) * 1.3);
      this.cameraLastX = event.clientX;
    });
    const endCamera = (event) => {
      if (event.pointerId === this.cameraPointer) {
        this.cameraPointer = null;
      }
    };
    window.addEventListener('pointerup', endCamera);
    window.addEventListener('pointercancel', endCamera);
  }

  markTouch (event) {
    if (event.pointerType === 'touch' && !this.isTouchDevice) {
      this.isTouchDevice = true;
      this.engine.ui.setTouchMode(true);
    }
  }

  updateJoystick (clientX, clientY) {
    const maxRadius = this.base.offsetWidth * 0.42 || 50;
    let deltaX = clientX - this.joystickOrigin.x;
    let deltaY = clientY - this.joystickOrigin.y;
    const length = Math.hypot(deltaX, deltaY);
    if (length > maxRadius) {
      deltaX = (deltaX / length) * maxRadius;
      deltaY = (deltaY / length) * maxRadius;
    }
    this.knob.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
    let moveX = deltaX / maxRadius;
    let moveY = -deltaY / maxRadius;
    const magnitude = Math.hypot(moveX, moveY);
    if (magnitude < 0.12) {
      moveX = 0;
      moveY = 0;
    }
    this.engine.input.setVirtualMove(moveX, moveY);
  }

  setVisible (visible) {
    this.root.classList.toggle('is-active', visible && this.isTouchDevice);
    if (!visible) {
      this.reset();
    }
  }

  reset () {
    this.joystickPointer = null;
    this.cameraPointer = null;
    this.buttonPointers.clear();
    this.knob.style.transform = 'translate(0px, 0px)';
    for (const button of this.root.querySelectorAll('.touch-button')) {
      button.classList.remove('is-pressed');
    }
  }
}
