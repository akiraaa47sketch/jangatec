// Personalização do HUD e dos botões de toque. Qualquer elemento com [data-hud] pode ser arrastado
// para outro lugar e ter o tamanho mudado; há também tamanho geral e opacidade (botões e HUD).
// O layout fica salvo no navegador, separado para celular e computador.
// Abra por Gráficos → "Personalizar HUD" (ou no celular: ⋯ Mais → Personalizar HUD).
const KEY = () => 'jangatec-hud-' + (document.body.classList.contains('touch') ? 'touch' : 'pc');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEF = { size: 1, opBtn: 0.9, opHud: 1, items: {} };

export class HudLayout {
  constructor(G) {
    this.G = G; this.isOpen = false; this.sel = null;
    this.data = this.load();
    this.el = document.createElement('div');
    this.el.id = 'hudEdit'; this.el.hidden = true;
    this.el.innerHTML = `
      <div class="he-bar">
        <div class="he-title"><b>Personalizar HUD</b><button id="heFlip" type="button" title="Mover este painel para cima/baixo">⇅</button><span id="heHelp">Arraste qualquer elemento para mudar de lugar. Toque/clique para selecionar.</span></div>
        <label>Tamanho do selecionado <input id="heItem" type="range" min="50" max="200" step="5"><small id="heItemV">—</small></label>
        <label>Tamanho geral <input id="heSize" type="range" min="60" max="160" step="5"><small id="heSizeV"></small></label>
        <label class="he-touch">Opacidade dos botões <input id="heOpBtn" type="range" min="20" max="100" step="5"><small id="heOpBtnV"></small></label>
        <label>Opacidade do HUD <input id="heOpHud" type="range" min="20" max="100" step="5"><small id="heOpHudV"></small></label>
        <div class="he-btns"><button id="heResetOne" type="button">Voltar este ao padrão</button><button id="heReset" type="button">Restaurar tudo</button><button id="heDone" type="button" class="he-ok">Salvar</button></div>
      </div>`;
    document.body.appendChild(this.el);
    const $ = (id) => document.getElementById(id);
    $('heItem').oninput = (e) => { if (!this.sel) return; this.item(this.sel).s = e.target.value / 100; this.apply(); this.syncUi(); };
    $('heSize').oninput = (e) => { this.data.size = e.target.value / 100; this.apply(); this.syncUi(); };
    $('heOpBtn').oninput = (e) => { this.data.opBtn = e.target.value / 100; this.apply(); this.syncUi(); };
    $('heOpHud').oninput = (e) => { this.data.opHud = e.target.value / 100; this.apply(); this.syncUi(); };
    $('heResetOne').onclick = () => { if (this.sel) { delete this.data.items[this.sel]; this.apply(); this.syncUi(); } };
    $('heReset').onclick = () => { this.data = JSON.parse(JSON.stringify(DEF)); this.apply(); this.select(null); };
    $('heDone').onclick = () => this.close();
    $('heFlip').onclick = () => this.el.classList.toggle('bottom'); // libera a parte da tela que o painel cobre
    // arrastar: pointer events servem para mouse e toque
    addEventListener('pointerdown', (e) => this.onDown(e), true);
    addEventListener('pointermove', (e) => this.onMove(e), true);
    addEventListener('pointerup', () => { this.drag = null; }, true);
    addEventListener('pointercancel', () => { this.drag = null; }, true);
    addEventListener('keydown', (e) => { if (this.isOpen && e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); } }, true);
    addEventListener('resize', () => this.apply());
    // aplica o que estava salvo assim que o HUD existir
    requestAnimationFrame(() => this.apply());
  }

  load() {
    try { return { ...JSON.parse(JSON.stringify(DEF)), ...JSON.parse(localStorage.getItem(KEY()) || '{}') }; } catch { return JSON.parse(JSON.stringify(DEF)); }
  }
  save() { try { localStorage.setItem(KEY(), JSON.stringify(this.data)); } catch { /* ok */ } }
  item(id) { return this.data.items[id] || (this.data.items[id] = {}); }
  els() { return [...document.querySelectorAll('[data-hud]')]; }

  // Posição salva = centro do elemento em fração da tela (funciona em qualquer resolução/rotação).
  apply() {
    const d = this.data, root = document.documentElement.style;
    root.setProperty('--hud-op', d.opHud); root.setProperty('--btn-op', d.opBtn);
    for (const el of this.els()) {
      const id = el.dataset.hud;
      let it = d.items[id];
      const k = ((it && it.s) || 1) * d.size;
      if (!(it && it.x != null)) {
        for (const p of ['position', 'left', 'top', 'right', 'bottom', 'margin', 'transform']) el.style[p] = '';
        if (k === 1) continue;
        // mudou só o tamanho: fixa o elemento onde ele está (centro) para escalar sem sair do lugar
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        it = this.item(id); it.x = (r.left + r.width / 2) / innerWidth; it.y = (r.top + r.height / 2) / innerHeight;
      }
      Object.assign(el.style, { position: 'fixed', left: `${it.x * innerWidth}px`, top: `${it.y * innerHeight}px`, right: 'auto', bottom: 'auto', margin: '0', transform: `translate(-50%, -50%) scale(${k})` });
    }
  }

  open() {
    const G = this.G;
    if (this.isOpen || !G.started) return;
    this.isOpen = true; this.el.hidden = false;
    document.body.classList.add('hud-edit');
    if (G.gfxMenu && G.gfxMenu.open) G.gfxMenu.toggle(false);
    if (G.touch && G.touch.moreOpen) G.touch.showMore(false);
    G.input.setCursorMode(true);
    this.wasEnabled = G.input.enabled; G.input.enabled = false; G.input.keys.clear(); // o personagem fica parado editando
    this.backup = JSON.stringify(this.data);
    this.el.querySelector('.he-touch').hidden = !document.body.classList.contains('touch');
    this.select(null); this.syncUi();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false; this.el.hidden = true; this.drag = null;
    document.body.classList.remove('hud-edit');
    for (const el of this.els()) el.classList.remove('he-sel');
    this.save();
    this.G.input.enabled = this.wasEnabled !== false;
    this.G.input.setCursorMode(false);
    if (this.G.hud) this.G.hud.msg('Layout do HUD salvo');
  }
  select(id) {
    this.sel = id;
    for (const el of this.els()) el.classList.toggle('he-sel', el.dataset.hud === id);
    this.syncUi();
  }
  syncUi() {
    const $ = (id) => document.getElementById(id), d = this.data, it = this.sel && d.items[this.sel];
    const sel = this.sel && document.querySelector(`[data-hud="${this.sel}"]`);
    $('heItem').disabled = !this.sel; $('heResetOne').disabled = !this.sel;
    $('heItem').value = Math.round(((it && it.s) || 1) * 100); $('heItemV').textContent = this.sel ? `${sel ? sel.dataset.hudlabel || this.sel : this.sel} · ${$('heItem').value}%` : 'nada selecionado';
    $('heSize').value = Math.round(d.size * 100); $('heSizeV').textContent = `${$('heSize').value}%`;
    $('heOpBtn').value = Math.round(d.opBtn * 100); $('heOpBtnV').textContent = `${$('heOpBtn').value}%`;
    $('heOpHud').value = Math.round(d.opHud * 100); $('heOpHudV').textContent = `${$('heOpHud').value}%`;
  }

  onDown(e) {
    if (!this.isOpen || e.target.closest('#hudEdit')) return;
    const el = e.target.closest('[data-hud]');
    e.preventDefault(); e.stopPropagation();
    if (!el) { this.select(null); return; }
    const id = el.dataset.hud, r = el.getBoundingClientRect(), it = this.item(id);
    // primeira vez: fixa o elemento onde ele está agora (centro), depois arrasta a partir dali
    if (it.x == null) { it.x = (r.left + r.width / 2) / innerWidth; it.y = (r.top + r.height / 2) / innerHeight; this.apply(); }
    this.select(id);
    this.drag = { id, sx: e.clientX, sy: e.clientY, x0: it.x, y0: it.y, hw: r.width / 2 / innerWidth, hh: r.height / 2 / innerHeight };
  }
  onMove(e) {
    if (!this.isOpen || !this.drag) return;
    e.preventDefault();
    const dg = this.drag, it = this.item(dg.id);
    // o elemento inteiro fica dentro da tela
    it.x = clamp(dg.x0 + (e.clientX - dg.sx) / innerWidth, Math.min(0.5, dg.hw), Math.max(0.5, 1 - dg.hw));
    it.y = clamp(dg.y0 + (e.clientY - dg.sy) / innerHeight, Math.min(0.5, dg.hh), Math.max(0.5, 1 - dg.hh));
    this.apply();
  }
}
