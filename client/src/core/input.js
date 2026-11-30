// Teclado + mouse. Usa pointer lock (mouse preso no jogo). Se a trava cair (Esc, Alt+Tab, menu fechado
// fora de um clique, navegador recusou), NÃO cai mais no "freeLook" de vez — era isso que deixava o
// cursor solto no meio da tela e saindo da janela. Agora aparece "Clique para voltar ao jogo" e o
// próximo clique trava de novo. freeLook fica só para o celular (sem mouse).
// Botões do mouse entram no mesmo conjunto das teclas como Mouse0..Mouse4, então qualquer ação
// pode usar mouse ou teclado (veja keybinds.js). mouse.left/right seguem as ações atacar/mirar.
import { binds } from './keybinds.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { dx: 0, dy: 0, left: false, right: false, leftPressed: false, rightPressed: false, wheel: 0 };
    this.cursor = { x: innerWidth / 2, y: innerHeight / 2, dx: 0, dy: 0 };
    this.locked = false;
    this.freeLook = false;
    this.cursorMode = false;
    this._enabled = false;

    addEventListener('keydown', (e) => {
      if (!this.enabled || e.target.tagName === 'INPUT') return;
      if (this.capture) { e.preventDefault(); return; } // tela de trocar tecla
      this.press(e.code, e.repeat);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'AltLeft', 'AltRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.release(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = false; });
    addEventListener('mousemove', (e) => {
      const dx = e.clientX - this.cursor.x, dy = e.clientY - this.cursor.y;
      this.cursor.x = e.clientX;
      this.cursor.y = e.clientY;
      if (this.cursorMode) {
        this.cursor.dx += dx;
        this.cursor.dy += dy;
      } else if (this.locked || this.freeLook) {
        const mx = e.movementX || 0, my = e.movementY || 0;
        // alguns navegadores mandam um pulo gigante logo ao travar/destravar: ignora (a câmera "teleportava")
        if (Math.abs(mx) > 400 || Math.abs(my) > 400) return;
        this.mouse.dx += mx;
        this.mouse.dy += my;
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      this.cursor.x = e.clientX;
      this.cursor.y = e.clientY;
      if (!this.cursorMode && !this.locked && !this.freeLook) { this.requestLock(); return; } // clique só re-trava (não ataca)
      if (e.button === 1) e.preventDefault(); // botão do meio não faz auto-scroll
      this.press('Mouse' + e.button, false);
    });
    addEventListener('mouseup', (e) => this.release('Mouse' + e.button));
    canvas.addEventListener('auxclick', (e) => e.preventDefault());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) { this.mouse.dx = this.mouse.dy = 0; this.lockFails = 0; }
      this.syncResume();
    });
    document.addEventListener('pointerlockerror', () => { this.lockFails = (this.lockFails || 0) + 1; this.syncResume(); });
    addEventListener('blur', () => this.syncResume());
    // aviso "clique para voltar": o próprio aviso (e qualquer clique no jogo) trava o mouse de novo
    this.resumeEl = document.createElement('button');
    this.resumeEl.id = 'lockResume'; this.resumeEl.type = 'button'; this.resumeEl.hidden = true;
    this.resumeEl.innerHTML = '<b>Clique para voltar ao jogo</b><span>o mouse fica preso na tela · Esc solta</span>';
    this.resumeEl.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); this.requestLock(); });
    document.body.appendChild(this.resumeEl);
  }
  get enabled() { return this._enabled; }
  set enabled(v) { this._enabled = !!v; this.syncResume(); }
  // mostra o aviso quando o jogo está rodando, sem menu aberto e o mouse não está preso
  syncResume() {
    if (!this.resumeEl) return;
    const want = this.enabled && !this.cursorMode && !this.freeLook && !this.locked && !this.capture;
    clearTimeout(this._resumeT);
    if (!want) { this.resumeEl.hidden = true; return; }
    // espera um instante: fechar um menu pede a trava de volta e ela pode chegar logo em seguida
    this._resumeT = setTimeout(() => { this.resumeEl.hidden = !(this.enabled && !this.cursorMode && !this.freeLook && !this.locked && !this.capture); }, 250);
  }
  setCursorMode(enabled) {
    this.cursorMode = enabled;
    this.mouse.dx = this.mouse.dy = 0;
    if (enabled) {
      if (this.locked) document.exitPointerLock();
    } else if (this.enabled) {
      this.requestLock();
    }
    this.syncResume();
  }
  requestLock() {
    if (this.cursorMode || this.freeLook || this.locked) return;
    const fail = () => { this.lockFails = (this.lockFails || 0) + 1; this.syncResume(); };
    try {
      // movimento "cru" (sem aceleração do sistema) quando o navegador deixa; senão o normal
      let p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch((err) => {
        if (err && err.name === 'NotSupportedError') {
          try { const q = this.canvas.requestPointerLock(); if (q && q.catch) q.catch(fail); } catch { fail(); }
        } else fail();
      });
    } catch { try { this.canvas.requestPointerLock(); } catch { fail(); } }
  }
  press(code, repeat) {
    if (!repeat) this.pressed.add(code);
    this.keys.add(code);
    if (code === binds.attack) { this.mouse.left = true; if (!repeat) this.mouse.leftPressed = true; }
    if (code === binds.aim) { this.mouse.right = true; if (!repeat) this.mouse.rightPressed = true; }
  }
  release(code) {
    this.keys.delete(code);
    if (code === binds.attack) this.mouse.left = false;
    if (code === binds.aim) this.mouse.right = false;
  }
  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  // por ação (tecla configurável)
  held(action) { const c = binds[action]; return !!c && this.keys.has(c); }
  act(action) { const c = binds[action]; return !!c && this.pressed.has(c); }
  endFrame() {
    this.pressed.clear();
    const m = this.mouse;
    m.dx = m.dy = m.wheel = 0;
    m.leftPressed = m.rightPressed = false;
    this.cursor.dx = this.cursor.dy = 0;
  }
}
