// Keyboard, mouse and touch input in one place. It owns no game state: main.js hears
// about slots, placing and pausing through the handlers it passes in.
export class Controls {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.lookDX = 0;
    this.lookDY = 0;
    this.mineHeld = false;
    this.jumpQueued = false;
    this.locked = false;
    this.wantLock = false;
    this.stick = { x: 0, y: 0 };
    this.stickPointer = null;
    this.lookPointer = null;
    this.touchMode = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

    document.body.classList.toggle('touch', this.touchMode);
    document.getElementById('touch')?.classList.toggle('hidden', !this.touchMode);

    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (event) => this.onMouseDown(event));
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mineHeld = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('wheel', (event) => {
      if (!this.locked) return;
      this.handlers.onSlotStep?.(event.deltaY > 0 ? 1 : -1);
    }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this.handlers.onLockChange?.(this.locked);
    });
    window.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.lookDX += event.movementX;
      this.lookDY += event.movementY;
    });

    this.bindTouch();
  }

  requestLock() {
    if (this.touchMode) return;
    if (document.pointerLockElement !== this.canvas) this.canvas.requestPointerLock?.();
  }

  releaseLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  onKeyDown(event) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    this.keys.add(event.code);
    if (event.code === 'Space') this.jumpQueued = true;
    if (event.code === 'Escape') this.handlers.onEscape?.();
    if (event.code === 'KeyR') this.handlers.onRestart?.();
    const digit = Number(event.code.replace('Digit', ''));
    if (event.code.startsWith('Digit') && digit >= 1 && digit <= 9) this.handlers.onSlot?.(digit - 1);
  }

  onMouseDown(event) {
    if (event.button === 0) {
      if (!this.locked && !this.touchMode) {
        this.requestLock();
        return;
      }
      this.mineHeld = true;
    }
    if (event.button === 2) this.handlers.onPlace?.();
  }

  bindTouch() {
    const stick = document.getElementById('stick');
    const knob = document.getElementById('stick-knob');
    if (!stick || !knob) return;
    const setKnob = (dx, dy) => {
      const radius = 38;
      const len = Math.hypot(dx, dy);
      const scale = len > radius ? radius / len : 1;
      knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
      this.stick.x = (dx * scale) / radius;
      this.stick.y = (dy * scale) / radius;
    };
    stick.addEventListener('pointerdown', (event) => {
      this.stickPointer = event.pointerId;
      stick.setPointerCapture(event.pointerId);
      const rect = stick.getBoundingClientRect();
      setKnob(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
    });
    stick.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.stickPointer) return;
      const rect = stick.getBoundingClientRect();
      setKnob(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
    });
    const release = (event) => {
      if (event.pointerId !== this.stickPointer) return;
      this.stickPointer = null;
      setKnob(0, 0);
    };
    stick.addEventListener('pointerup', release);
    stick.addEventListener('pointercancel', release);

    const mine = document.getElementById('btn-mine');
    mine?.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.mineHeld = true;
      mine.classList.add('down');
    });
    const stopMine = () => {
      this.mineHeld = false;
      mine?.classList.remove('down');
    };
    mine?.addEventListener('pointerup', stopMine);
    mine?.addEventListener('pointercancel', stopMine);
    mine?.addEventListener('pointerleave', stopMine);
    document.getElementById('btn-place')?.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.handlers.onPlace?.();
    });
    document.getElementById('btn-jump')?.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.jumpQueued = true;
    });

    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch') return;
      this.lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.lookPointer || event.pointerId !== this.lookPointer.id) return;
      this.lookDX += (event.clientX - this.lookPointer.x) * 1.5;
      this.lookDY += (event.clientY - this.lookPointer.y) * 1.5;
      this.lookPointer.x = event.clientX;
      this.lookPointer.y = event.clientY;
    });
    const endLook = (event) => {
      if (this.lookPointer?.id === event.pointerId) this.lookPointer = null;
    };
    this.canvas.addEventListener('pointerup', endLook);
    this.canvas.addEventListener('pointercancel', endLook);
  }

  isDown(code) {
    return this.keys.has(code);
  }

  // Look deltas are in pixels; the player turns them into radians and clears them.
  consumeLook() {
    const look = { x: this.lookDX, y: this.lookDY };
    this.lookDX = 0;
    this.lookDY = 0;
    return look;
  }

  consumeJump() {
    const jump = this.jumpQueued;
    this.jumpQueued = false;
    return jump;
  }

  // x is strafe right, y is forward.
  moveAxes() {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y += 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y -= 1;
    x += this.stick.x;
    y -= this.stick.y;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  get sprinting() {
    return this.isDown('ShiftLeft') || this.isDown('ShiftRight');
  }
}
