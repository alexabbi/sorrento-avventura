import { el, ui } from '../ui/dom';

/**
 * Comandi touch stile giochi 3D per telefono:
 *  - metà sinistra dello schermo: joystick che compare dove appoggi il pollice
 *  - metà destra: trascina per girare la telecamera
 *  - pulsanti: salto, azione (Parla / Apri…) e, vicino ai nemici, spada e arco
 * Su computer: WASD o frecce, spazio, E, F (spada), R (arco), trascinamento col mouse.
 */
export class Controls {
  move = { x: 0, y: 0 };
  jumpPressed = false; // vero per un frame quando premi
  actionPressed = false;
  swordPressed = false;
  bowPressed = false;
  look = { dx: 0, dy: 0 };
  private keys = new Set<string>();
  private layer: HTMLDivElement;
  private stickBase: HTMLDivElement;
  private stickKnob: HTMLDivElement;
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  readonly actionBtn: HTMLButtonElement;
  private jumpBtn: HTMLButtonElement;
  private swordBtn: HTMLButtonElement;
  private bowBtn: HTMLButtonElement;
  enabled = true;

  constructor() {
    this.layer = el('div', 'touch-layer');
    this.stickBase = el('div', 'stick');
    this.stickKnob = el('div', 'knob');
    this.stickBase.appendChild(this.stickKnob);
    this.layer.appendChild(this.stickBase);
    this.jumpBtn = el('button', 'ctl3 jump', '⤒');
    this.actionBtn = el('button', 'ctl3 action', '');
    this.actionBtn.style.display = 'none';
    this.swordBtn = el('button', 'ctl3 sword', '⚔️');
    this.bowBtn = el('button', 'ctl3 bow', '🏹');
    this.setCombat(false, false);
    ui().append(this.layer, this.jumpBtn, this.actionBtn, this.swordBtn, this.bowBtn);

    this.layer.addEventListener('pointerdown', this.down);
    window.addEventListener('pointermove', this.moveH);
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.up);
    const press = (b: HTMLButtonElement, f: () => void) =>
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.enabled) f();
      });
    press(this.jumpBtn, () => (this.jumpPressed = true));
    press(this.actionBtn, () => (this.actionPressed = true));
    press(this.swordBtn, () => (this.swordPressed = true));
    press(this.bowBtn, () => (this.bowPressed = true));
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
  }

  private down = (e: PointerEvent) => {
    if (!this.enabled) return;
    const left = e.clientX < window.innerWidth * 0.45;
    if (left && this.stickId === null) {
      this.stickId = e.pointerId;
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stickBase.style.display = 'block';
      this.stickBase.style.left = `${e.clientX}px`;
      this.stickBase.style.top = `${e.clientY}px`;
      this.stickKnob.style.transform = 'translate(-50%,-50%)';
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  };
  private moveH = (e: PointerEvent) => {
    if (e.pointerId === this.stickId) {
      const R = 55;
      let dx = e.clientX - this.stickOrigin.x, dy = e.clientY - this.stickOrigin.y;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      this.move.x = dx / R;
      this.move.y = dy / R;
      this.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    } else if (e.pointerId === this.lookId) {
      this.look.dx += e.clientX - this.lookLast.x;
      this.look.dy += e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  };
  private up = (e: PointerEvent) => {
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.move.x = this.move.y = 0;
      this.stickBase.style.display = 'none';
    }
    if (e.pointerId === this.lookId) this.lookId = null;
  };
  private kd = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    this.keys.add(e.code);
    if (e.code === 'Space') this.jumpPressed = true;
    if (e.code === 'KeyF') this.swordPressed = true;
    if (e.code === 'KeyR') this.bowPressed = true;
    if (e.code === 'KeyE' || e.code === 'Enter') this.actionPressed = true;
  };
  private ku = (e: KeyboardEvent) => this.keys.delete(e.code);

  /** direzione combinata joystick + tastiera, in [-1,1] */
  axis(): { x: number; y: number } {
    let x = this.move.x, y = this.move.y;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    const d = Math.hypot(x, y);
    return d > 1 ? { x: x / d, y: y / d } : { x, y };
  }

  setAction(text: string | null) {
    if (!text) {
      if (this.actionBtn.style.display !== 'none') this.actionBtn.style.display = 'none';
      return;
    }
    if (this.actionBtn.textContent !== text) this.actionBtn.textContent = text;
    this.actionBtn.style.display = 'block';
  }

  /** Mostra i pulsanti per combattere solo quando servono. */
  setCombat(sword: boolean, bow: boolean) {
    this.swordBtn.style.display = sword ? 'block' : 'none';
    this.bowBtn.style.display = bow ? 'block' : 'none';
  }

  reset() {
    this.move.x = this.move.y = 0;
    this.stickId = this.lookId = null;
    this.stickBase.style.display = 'none';
    this.jumpPressed = this.actionPressed = this.swordPressed = this.bowPressed = false;
    this.look.dx = this.look.dy = 0;
    this.keys.clear();
  }

  destroy() {
    window.removeEventListener('pointermove', this.moveH);
    window.removeEventListener('pointerup', this.up);
    window.removeEventListener('pointercancel', this.up);
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    this.layer.remove();
    this.jumpBtn.remove();
    this.actionBtn.remove();
    this.swordBtn.remove();
    this.bowBtn.remove();
  }
}
