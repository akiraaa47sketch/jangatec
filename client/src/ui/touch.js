// Controles de toque (celular/tablet): joystick à esquerda, arrastar a metade direita gira a
// câmera e botões à direita. Os botões disparam os MESMOS eventos de teclado/mouse do computador
// (pela tecla configurada de cada ação), então nenhum sistema do jogo precisa saber que está no celular.
//   • fixos: atacar, pular, usar, mirar/defender, esquivar, recarregar, chute e agachar
//   • lateral: inventário, largar a arma, travar o corpo na câmera
//   • topo: 1ª/3ª pessoa, tela cheia, gráficos, voz e "⋯ Mais" (zoom, banjo, trocar arma, ajuda,
//     FPS, personalizar o HUD…)
//   • contextuais: construção (todas as ações), vela, dessoldar
// Tudo pode ser arrastado/redimensionado no editor de HUD (ui/hudlayout.js).
import { binds } from '../core/keybinds.js';
import { icon } from './icons.js';

export const isTouchDevice = () =>
  (('ontouchstart' in window) || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches;

const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
const editing = () => document.body.classList.contains('hud-edit');

const svg = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const ICON = {
  jump: svg('M12 4l7 8h-4v8H9v-8H5z'),
  attack: svg('M4 20l9-9 2 2-9 9H4zm9.5-11.5l3-3 4 1-1 4-3 3z'),
  use: svg('M9 11V5.5a1.5 1.5 0 0 1 3 0V10h.5V3.5a1.5 1.5 0 0 1 3 0V10h.5V5a1.5 1.5 0 0 1 3 0v9.5c0 4-2.7 7-6.5 7-2.6 0-4.3-1.2-5.6-3.3L4.2 13.6a1.4 1.4 0 0 1 2.3-1.6L9 14.8z'),
  aim: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2"/></svg>',
  reload: svg('M12 5a7 7 0 1 0 7 7h-2.5A4.5 4.5 0 1 1 12 7.5V11l5-5-5-5z'),
  dodge: svg('M4 12l7-7v4h9v6h-9v4z'),
  kick: svg('M7 3h4v8l7 3c1.5.6 2 2 1.4 3.3L18 20H6.5A2.5 2.5 0 0 1 4 17.5V14l3-1z'),
  crouch: svg('M12 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8 9h6l2 5h3v2h-4.4L13 12.5 12 16l3 4v2h-2.4L9 17.6 8 22H5.8l1.6-8.2z'),
  bag: svg('M9 6V5a3 3 0 0 1 6 0v1h3l1 15H5L6 6zm2 0h2V5a1 1 0 0 0-2 0zM9 10a3 3 0 0 0 6 0h-2a1 1 0 0 1-2 0z'),
  drop: svg('M11 3h2v10l3.5-3.5L18 11l-6 6-6-6 1.5-1.5L11 13zM5 19h14v2H5z'),
  lock: svg('M12 2l3 4h-2v3.1A7 7 0 0 1 19 15h3l-4 3-4-3h2a4 4 0 0 0-8 0h2l-4 3-4-3h3a7 7 0 0 1 6-5.9V6H9z'),
  cam: svg('M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z'),
  gear: svg('M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.5 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5A3.5 3.5 0 1 1 13 8.5a3.5 3.5 0 0 1 0 7z'),
  full: svg('M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z'),
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>',
  mic: svg('M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3zm-7 9h2a5 5 0 0 0 10 0h2a7 7 0 0 1-6 6.9V21h-2v-3.1A7 7 0 0 1 5 11z'),
};
// menu "Mais": [ação, ícone, rótulo]
const MORE = [
  ['zoomIn', 'zoomIn', 'Aproximar'], ['zoomOut', 'zoomOut', 'Afastar'], ['cycle', 'cycle', 'Trocar arma'],
  ['banjoMenu', 'note', 'Banjo'], ['unweld', 'wrench', 'Dessoldar'], ['camera', 'eye', '1ª / 3ª pessoa'],
  ['help', 'help', 'Ajuda'], ['fps', 'chart', 'FPS'], ['hudEdit', 'move', 'Personalizar HUD'],
];

export class TouchControls {
  constructor(G) {
    this.G = G;
    this.root = document.createElement('div');
    this.root.id = 'touch';
    const btn = (act, label, extra = '') => `<button data-act="${act}" data-hud="t-${act}" data-hudlabel="${label}" aria-label="${label}" ${extra}>${ICON[act] || ''}<small>${label}</small></button>`;
    this.root.innerHTML = `
      <div id="tLook"></div>
      <div id="tStick" data-hud="t-stick" data-hudlabel="Analógico"><div id="tKnob"></div></div>
      <div class="tTop" data-hud="t-top" data-hudlabel="Botões do topo">
        <button data-act="cam" aria-label="1ª/3ª pessoa">${ICON.cam}</button>
        <button data-act="full" aria-label="Tela cheia">${ICON.full}</button>
        <button data-act="gfx" aria-label="Gráficos">${ICON.gear}</button>
        <button data-act="mic" aria-label="Segure para falar">${ICON.mic}</button>
        <button data-act="hud" aria-label="Personalizar HUD (arrastar botões)">${icon('move')}</button>
        <button data-act="more" aria-label="Mais ações">${ICON.more}</button>
      </div>
      <div class="tSide" data-hud="t-side" data-hudlabel="Inventário · largar · travar">
        <button data-act="inv" aria-label="Inventário">${ICON.bag}</button>
        <button data-act="drop" aria-label="Largar a arma da mão">${ICON.drop}</button>
        <button data-act="lock" aria-label="Travar o corpo na câmera">${ICON.lock}</button>
      </div>
      <div class="tPad">
        ${btn('attack', 'Atacar', 'class="big"')}
        ${btn('jump', 'Pular')}
        ${btn('use', 'Usar')}
        ${btn('aim', 'Mirar')}
        ${btn('dodge', 'Esquiva')}
        ${btn('reload', 'Recarga')}
        ${btn('kick', 'Chute')}
        ${btn('crouch', 'Agachar')}
      </div>
      <div class="tCtx" id="tBuild">
        <button data-bact="place">Soltar</button><button data-bact="weld">Soldar</button><button data-bact="gizmo">Girar livre</button>
        <button data-bact="turn">Girar 15°</button><button data-bact="tilt">Inclinar</button><button data-bact="straighten">Endireitar</button>
        <button data-bhold="fine" class="hold">Inverter</button><button data-bact="resetPos">Para a mira</button><button data-bact="assist">Encaixe</button>
        <button data-key="Escape" class="warn">Cancelar</button>
      </div>
      <div class="tCtx" id="tSail">
        <button data-bhold="sailLeft">${icon('left')}Vela</button><button data-bhold="sailRight">Vela${icon('right')}</button>
      </div>
      <div class="tCtx" id="tUnweld"><button data-bact="unweld">${icon('wrench')}Dessoldar peça</button></div>
      <div id="tMore" hidden>
        <div class="tMoreCard">
          <header><b>Mais ações</b><button data-more="close" aria-label="Fechar">${icon('close')}</button></header>
          <div class="tMoreGrid">${MORE.map(([a, ic, l]) => `<button data-more="${a}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
        </div>
      </div>`;
    this.root.hidden = true; // só aparece durante a partida (não cobre o menu)
    document.body.appendChild(this.root);
    document.body.appendChild(this.root.querySelector('#tMore')); // folha "Mais" acima do HUD
    document.body.classList.add('touch');
    G.input.freeLook = true;     // sem pointer lock no celular
    // toques no canvas não viram cliques de mouse (evita ataques/tiros acidentais)
    G.input.canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.look = { id: null, x: 0, y: 0 };
    this.held = new Set();
    this.bind();
  }

  // aperta/solta a tecla configurada de uma ação (botões do mouse vão direto para o Input)
  down(code) { if (!code) return; if (code.startsWith('Mouse')) this.G.input.press(code, false); else key('keydown', code); }
  up(code) { if (!code) return; if (code.startsWith('Mouse')) this.G.input.release(code); else key('keyup', code); }
  tap(act) { const c = binds[act]; this.down(c); this.up(c); }

  setKeys(down) {
    for (const [act, code] of ['forward', 'left', 'back', 'right', 'sprint'].map((a) => [a, binds[a]])) {
      const want = down.has(act), has = this.held.has(code);
      if (want && !has) { key('keydown', code); this.held.add(code); }
      if (!want && has) { key('keyup', code); this.held.delete(code); }
    }
  }

  bind() {
    const G = this.G, inp = G.input, $ = (id) => document.getElementById(id);
    const stickEl = $('tStick'), knob = $('tKnob'), lookEl = $('tLook');
    const R = 52;
    const moveStick = (t) => {
      const s = this.stick;
      let dx = t.clientX - s.ox, dy = t.clientY - s.oy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx *= R / len; dy *= R / len; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / R, ny = dy / R, keys = new Set(), dead = 0.28;
      if (ny < -dead) keys.add('forward'); if (ny > dead) keys.add('back');
      if (nx < -dead) keys.add('left'); if (nx > dead) keys.add('right');
      if (Math.hypot(nx, ny) > 0.92 && ny < 0) keys.add('sprint'); // empurrar até o fim = correr
      stickEl.classList.toggle('run', keys.has('sprint'));
      this.setKeys(keys);
    };
    stickEl.addEventListener('touchstart', (e) => {
      if (editing()) return;
      e.preventDefault();
      const t = e.changedTouches[0], r = stickEl.getBoundingClientRect();
      Object.assign(this.stick, { id: t.identifier, ox: r.left + r.width / 2, oy: r.top + r.height / 2 });
      stickEl.classList.add('on');
      moveStick(t);
    }, { passive: false });
    lookEl.addEventListener('touchstart', (e) => {
      if (editing()) return;
      e.preventDefault();
      const t = e.changedTouches[0];
      Object.assign(this.look, { id: t.identifier, x: t.clientX, y: t.clientY });
      // no modo de rotação da construção, arrastar = girar a peça pelo gizmo
      if (inp.cursorMode) {
        inp.cursor.x = t.clientX; inp.cursor.y = t.clientY;
        if (G.build.rotating) { inp.mouse.left = inp.mouse.leftPressed = true; G.build.beginGizmoDrag(); }
      }
    }, { passive: false });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) moveStick(t);
        else if (t.identifier === this.look.id) {
          const dx = t.clientX - this.look.x, dy = t.clientY - this.look.y;
          this.look.x = t.clientX; this.look.y = t.clientY;
          if (inp.cursorMode) { inp.cursor.dx += dx; inp.cursor.dy += dy; inp.cursor.x = t.clientX; inp.cursor.y = t.clientY; }
          else { inp.mouse.dx += dx * 1.7; inp.mouse.dy += dy * 1.7; }
        }
      }
    }, { passive: true });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) { this.stick.id = null; knob.style.transform = ''; stickEl.classList.remove('on', 'run'); this.setKeys(new Set()); }
        if (t.identifier === this.look.id) { this.look.id = null; if (inp.cursorMode) inp.mouse.left = false; }
      }
    };
    addEventListener('touchend', end); addEventListener('touchcancel', end);

    const press = (el, down, up) => {
      el.addEventListener('touchstart', (e) => {
        if (editing()) return; // no editor o toque arrasta o botão (hudlayout.js)
        e.preventDefault(); e.stopPropagation(); el.classList.add('on'); navigator.vibrate?.(8); down();
      }, { passive: false });
      const release = (e) => { if (!el.classList.contains('on')) return; e.preventDefault(); el.classList.remove('on'); up && up(); };
      el.addEventListener('touchend', release); el.addEventListener('touchcancel', release);
    };
    const holdAct = (act) => [() => this.down(binds[act]), () => this.up(binds[act])];
    for (const el of this.root.querySelectorAll('[data-act]')) {
      const act = el.dataset.act;
      if (act === 'attack') press(el, () => {
        // mesmo comportamento do clique: pega a peça contornada de verde; senão, ataca
        if (!G.build.active) {
          const target = G.build.updatePickupTarget();
          if (target && G.build.tryPickup(target)) return;
        }
        inp.mouse.left = inp.mouse.leftPressed = true;
      }, () => { inp.mouse.left = false; });
      else if (act === 'aim') press(el, () => {
        // arma branca: DEFENDER é segurar (toque rápido = tentativa de parry); arma de fogo: liga/desliga a mira
        const w = G.combat.weapon;
        if (w && w.melee) { this.blockHold = true; inp.mouse.right = true; inp.mouse.rightPressed = true; el.classList.add('lock'); return; }
        inp.mouse.right = !inp.mouse.right; if (inp.mouse.right) inp.mouse.rightPressed = true;
        el.classList.toggle('lock', inp.mouse.right);
      }, () => { if (this.blockHold) { this.blockHold = false; inp.mouse.right = false; el.classList.remove('lock'); } });
      else if (['dodge', 'jump', 'use', 'reload', 'kick'].includes(act)) press(el, ...holdAct({ use: 'interact' }[act] || act));
      else if (act === 'crouch') press(el, () => { // agachar: toque liga/desliga (segurar a tela toda é ruim)
        if (!this.crouchOn && G.player.sprinting) { this.tap('crouch'); return; } // correndo: toque = deslize (não fica agachado)
        this.crouchOn = !this.crouchOn; el.classList.toggle('lock', this.crouchOn);
        if (this.crouchOn) this.down(binds.crouch); else this.up(binds.crouch);
      });
      else if (act === 'inv') press(el, () => G.inventory.toggle(!G.inventory.open));
      else if (act === 'drop') press(el, () => G.inventory.quickDrop());
      else if (act === 'lock') press(el, () => this.tap('lockCam'));
      else if (act === 'cam') press(el, () => this.tap('camera'));
      else if (act === 'gfx') press(el, () => G.gfxMenu.toggle(!G.gfxMenu.open));
      else if (act === 'more') press(el, () => this.showMore(!this.moreOpen));
      else if (act === 'hud') press(el, () => G.hudLayout && G.hudLayout.open());
      else if (act === 'mic') press(el, () => { G.voice.touchTalk = true; }, () => { G.voice.touchTalk = false; });
      else if (act === 'full') press(el, () => {
        const d = document.documentElement;
        if (document.fullscreenElement) document.exitFullscreen?.();
        else (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d).then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch?.(() => {});
      });
    }
    for (const el of this.root.querySelectorAll('[data-key]')) press(el, () => key('keydown', el.dataset.key), () => key('keyup', el.dataset.key));
    // botões ligados a ações: usam a tecla configurada no momento
    for (const el of this.root.querySelectorAll('[data-bact]')) press(el, () => this.down(binds[el.dataset.bact]), () => this.up(binds[el.dataset.bact]));
    for (const el of this.root.querySelectorAll('[data-bhold]')) press(el, () => this.down(binds[el.dataset.bhold]), () => this.up(binds[el.dataset.bhold]));
    // menu "Mais"
    for (const el of document.querySelectorAll('#tMore [data-more]')) press(el, () => {
      const a = el.dataset.more;
      if (a !== 'close') this.runMore(a);
      this.showMore(false);
    });
    $('tMore').addEventListener('touchstart', (e) => { if (e.target.id === 'tMore') { e.preventDefault(); this.showMore(false); } }, { passive: false });
  }

  showMore(on) {
    this.moreOpen = on;
    document.getElementById('tMore').hidden = !on;
    this.root.querySelector('[data-act="more"]').classList.toggle('lock', on);
  }
  runMore(a) {
    const G = this.G;
    if (a === 'cycle') G.combat.cycle(1);
    else if (a === 'hudEdit') G.hudLayout && G.hudLayout.open();
    else if (a === 'fps') { key('keydown', binds.fps); key('keyup', binds.fps); }
    else this.tap(a);
  }

  // Mostra os botões que fazem sentido agora (construção, vela no mastro, arma de fogo…).
  update() {
    const G = this.G, $ = (id) => document.getElementById(id);
    const edit = editing();
    this.root.hidden = !G.started || (!edit && (G.interact.lootOpen || (G.gfxMenu && G.gfxMenu.open) || (G.keysMenu && G.keysMenu.open))) || !!G.bench;
    if (this.root.hidden) { if (this.moreOpen) this.showMore(false); return; }
    const cur = G.interact.current, build = !!G.build.active, w = G.combat.weapon;
    $('tBuild').classList.toggle('show', build && !edit);
    $('tSail').classList.toggle('show', !build && !edit && !!(cur && cur.mast && G.startup.departed));
    $('tUnweld').classList.toggle('show', !build && !edit && !!(cur && cur.remove));
    const vis = (act, on) => { const el = this.root.querySelector(`[data-act="${act}"]`); if (el) el.classList.toggle('off', !on); };
    // arma branca: o botão de recarga vira PISTOLA (a pederneira da mão esquerda; manda a mesma tecla)
    const blade = !!(w && w.melee && !w.tool), pistolReady = blade && !!(G.melee && G.melee.pistol.ready);
    vis('aim', !!w); vis('reload', !!(w && w.ammo) || blade); vis('kick', !!(w && w.melee));
    const rl = this.root.querySelector('[data-act="reload"]');
    rl.classList.toggle('pistol', pistolReady); rl.classList.toggle('wait', blade && !pistolReady);
    const rlb = blade ? (pistolReady ? 'Pistola' : `${Math.ceil(G.melee.pistol.t)} s`) : 'Recarga';
    if (rl.lastChild.textContent !== rlb) rl.lastChild.textContent = rlb;
    vis('mic', !!(G.voice && G.voice.on && G.voice.settings.mic));
    const use = this.root.querySelector('[data-act="use"]');
    use.classList.toggle('pulse', !!cur);
    const lbl = cur ? (cur.cannon ? 'Sair' : cur.label && /abrir|caixa|baú/i.test(cur.label) ? 'Abrir' : 'Usar') : 'Usar';
    if (use.lastChild.textContent !== lbl) use.lastChild.textContent = lbl;
    this.root.querySelector('[data-act="lock"]').classList.toggle('lock', !!G.player.faceCam);
    const atk = this.root.querySelector('[data-act="attack"]'), al = G.naval && G.naval.manning ? 'Disparar' : G.build.pickupTarget ? 'Pegar' : w && (w.ammo || w.noReload) ? 'Atirar' : 'Atacar';
    if (atk.lastChild.textContent !== al) atk.lastChild.textContent = al;
    const aim = this.root.querySelector('[data-act="aim"]'), ml = w && w.melee ? 'Defender' : 'Mirar';
    if (aim.lastChild.textContent !== ml) aim.lastChild.textContent = ml;
  }
}
