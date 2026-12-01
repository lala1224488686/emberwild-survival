// Emberwild — input. One file, one job: turn keyboard and mouse events into one tidy state
// the simulation reads each frame (held keys, edge-triggered presses, the mouse in world space).

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered: consumed by the game each frame
    this.mouse = { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 };
    this.canvas = canvas;
    this.onFirstGesture = null;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.key.toLowerCase());
      this.pressed.add(e.key.toLowerCase());
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
      if (this.onFirstGesture) this.onFirstGesture();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    canvas.addEventListener('mousemove', (e) => this.trackMouse(e));
    canvas.addEventListener('mousedown', (e) => {
      this.trackMouse(e);
      this.mouse.down = true;
      this.mouse.clicked = true;
      if (this.onFirstGesture) this.onFirstGesture();
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  trackMouse(e) {
    const rect = this.canvas.getBoundingClientRect();
    // Convert CSS pixels to the game's 1280x720 view space.
    const s = this.viewScale || 1;
    this.mouse.x = (e.clientX - rect.left) * s;
    this.mouse.y = (e.clientY - rect.top) * s;
  }

  /** Set the CSS-pixel → view-pixel scale (VIEW.width / canvas CSS width). */
  setViewScale(s) {
    this.viewScale = s;
  }

  /** True while the key is held. Accepts several aliases. */
  held(...names) {
    return names.some((n) => this.keys.has(n));
  }

  /** True once, on the frame the key went down. */
  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  /** Clear the edge-triggered set; the game calls this at the end of every frame. */
  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}
