// HUD em DOM, enxuto: vitais, arma, hotbar, objetivo curto, avisos e prompts.
import { ITEM_NAMES, BUFFS } from '../systems/survival.js';
import { WEAPONS, parseWeaponKey, starsTxt } from '../systems/combat.js';
import { keyOf, binds } from '../core/keybinds.js';
import { sfx } from '../core/sfx.js';
import { icon, weaponIcon, BUFF_ICON } from './icons.js';

// ícones e cores da janela das caixas (raridade das armas pelas estrelas)
const LOOT_ICON = { bandagem: '🩹', kit: '⛑️', municao: '🟡', cartucho: '🔴', bala_canhao: '⚫', canhao: '💣', canhao_ferro: '💣', gancho: '⚓', barra_proteina: '🍫', energetico: '🥤', chocolate: '🍫', peixe: '🐟', metal: '🔩', colete: '🦺' };
const WEAPON_ICON = (w) => (w.tool ? '🛠️' : w.melee ? '🗡️' : w.id === 'escopeta' ? '💥' : '🔫');

const $ = (id) => document.getElementById(id);
const LIFE_C = 2 * Math.PI * 27, STAM_C = 2 * Math.PI * 21; // circunferências dos anéis (r=27 e r=21)
// consumíveis da barra: item, ação (tecla configurável), ícone, nome
const CONSUMABLES = [
  ['bandagem', 'bandage', 'bandage', 'Bandagem — +30 de vida'],
  ['kit', 'medkit', 'medkit', 'Kit médico — vida cheia'],
  ['barra_proteina', 'food1', 'bar', 'Barra de proteína — +25% de dano por 4 min'],
  ['energetico', 'food2', 'drink', 'Energético — estamina gasta pela metade por 4 min'],
  ['chocolate', 'food3', 'chocolate', 'Chocolate — regenera vida por 4 min'],
  ['peixe', 'food4', 'fish', 'Peixe — +20 de vida'],
];
const RARITY = ['', '#b9c0c4', '#6fdc8c', '#5fb4ff', '#c58bff', '#ffc94d'];
const short = (nome) => nome.replace(/ (com|de|improvisado|reforçado|pirata).*$/i, '').replace(/^Rifle de precisão$/, 'Precisão');
const isTouch = () => document.body.classList.contains('touch');
// no celular não existem teclas: tira os "[E]" dos textos
const stripKeys = (t) => t.replace(/\[[^\]]{1,14}\]\s*/g, '').replace(/\s*—\s*$/, '');

export class Hud {
  constructor(G) {
    this.G = G; this.msgs = []; this.acc = 0;
    // Remove o painel de construção legacy do DOM (não existe mais seletor de peças)
    const bp = $('buildPanel');
    if (bp) bp.hidden = true;
    // barra de inventário: clicar/tocar num slot equipa a arma ou usa o item
    const bar = $('hotbar');
    const pick = (ev) => {
      const el = ev.target.closest('[data-slot],[data-use]');
      if (!el) return;
      ev.preventDefault(); ev.stopPropagation();
      if (G.build.active || G.player.dead) return;
      if (el.dataset.slot != null) G.combat.select(+el.dataset.slot);
      else G.survival.use(el.dataset.use);
      this._hot = null;
    };
    bar.addEventListener('touchstart', pick, { passive: false });
    bar.addEventListener('mousedown', pick);
  }
  show() { $('hud').hidden = false; }
  msg(text) {
    if (!text) return;
    const el = document.createElement('div');
    el.textContent = isTouch() ? stripKeys(text) : text;
    $('msgs').prepend(el);
    setTimeout(() => el.remove(), 4000);
    while ($('msgs').children.length > 5) $('msgs').lastChild.remove();
  }
  flash(kind) {
    const v = $('vignette');
    v.className = ''; void v.offsetWidth; v.className = kind;
  }
  // Marcador de acerto na mira: 'hit' (branco), 'head' (cabeça, dourado), 'kill' (abate, vermelho)
  hitMarker(kind = 'hit') {
    const el = this._hm || (this._hm = $('hitmark'));
    if (!el) return;
    if (kind !== 'kill' && el.classList.contains('kill') && performance.now() - (this._hmAt || 0) < 150) return; // não apaga o abate
    el.className = ''; void el.offsetWidth; el.className = 'on ' + kind;
    this._hmAt = performance.now();
  }
  // Painel de evento persistente (atualizado pelo sistema de eventos a cada frame).
  setEvent(ev) { this.event = ev; this.eventUntil = 0; if (!ev) this._renderEvent(); }
  // Aviso temporário no mesmo painel (ex.: piratas).
  banner(title, text, kind, seconds = 4) {
    if (this.event && this.eventUntil === 0) return; // evento climático tem prioridade
    this.event = { title, text, kind };
    this.eventUntil = performance.now() + seconds * 1000;
    this._renderEvent();
  }
  _renderEvent() {
    const ev = this.event, box = $('eventBox');
    if (!ev) { box.hidden = true; return; }
    box.hidden = false;
    box.className = `${ev.kind || ''}${ev.good ? ' good' : ''}`;
    $('eventTitle').textContent = ev.title;
    $('eventText').textContent = ev.text || '';
    $('eventArrow').style.display = ev.arrow == null ? 'none' : '';
    if (ev.arrow != null) $('eventArrow').style.transform = `rotate(${ev.arrow}rad)`;
    $('eventMeter').style.display = ev.meter == null ? 'none' : 'flex';
    if (ev.meter != null) {
      $('eventMeterLabel').textContent = ev.meterLabel || 'impacto';
      $('eventMeterFill').style.width = `${Math.round(ev.meter * 100)}%`;
    }
  }
  setBuild(on) {
    // Legacy — não faz nada no novo sistema
  }

  openLoot(title, loot, onTake, onClose, pending = false) {
    const panel = $('lootPanel'), wasOpen = !panel.hidden && !panel.classList.contains('closing');
    clearTimeout(this._lootCloseT);
    $('lootTitle').textContent = title;
    $('lootKind').textContent = /cache/i.test(title) ? 'Começo da jornada' : /naufr/i.test(title) ? 'Naufrágio' : 'Baú';
    panel.hidden = false;
    if (!wasOpen) { panel.classList.remove('pop', 'closing'); void panel.offsetWidth; panel.classList.add('pop'); sfx.uiOpen(); } // tampa abre
    this.renderLoot(loot, onTake, pending, !wasOpen || (this._lootPending && !pending)); // itens saltam quando chegam
    this._lootPending = pending;
    $('lootClose').onclick = onClose;
    $('lootClose').textContent = 'Fechar [Esc]';
    // [E] pega tudo enquanto a janela está aberta
    if (!this._lootKey) {
      this._lootKey = (e) => { if (!$('lootPanel').hidden && e.code === binds.interact && !e.repeat) { e.preventDefault(); e.stopPropagation(); if (this._takeAll) this._takeAll(); } };
      addEventListener('keydown', this._lootKey, true);
    }
  }

  renderLoot(loot, onTake, pending = false, stagger = false) {
    const list = $('lootItems');
    list.replaceChildren();
    const items = Object.entries(loot || {}).filter(([, amount]) => amount > 0);
    const all = $('lootAll');
    if (pending) {
      $('lootStatus').textContent = 'Abrindo a caixa…';
      list.innerHTML = '<div class="loot-loading"><i></i><i></i><i></i></div>';
      if (all) all.hidden = true;
      this._takeAll = null;
      return;
    }
    const touch = isTouch();
    $('lootStatus').textContent = items.length ? `${items.length} ${items.length === 1 ? 'item' : 'itens'} dentro` : '';
    $('lootTip').innerHTML = items.length ? (touch ? 'Toque num item para pegar' : `Clique num item para pegar · <kbd>${keyOf('interact')}</kbd> pega tudo · <kbd>Esc</kbd> fecha`) : '';
    if (!items.length) list.innerHTML = '<div class="loot-empty">Vazio — você já pegou tudo daqui.</div>';
    this._takeAll = items.length && onTake ? () => { for (const [id, amount] of items) onTake(id, amount); } : null;
    if (all) { all.hidden = !items.length; all.textContent = `Pegar tudo [${keyOf('interact')}]`; all.onclick = () => this._takeAll && this._takeAll(); }
    // armas primeiro, depois pelo nome
    items.sort((a, b) => (b[0].startsWith('arma_') - a[0].startsWith('arma_')) || a[0].localeCompare(b[0]));
    items.forEach(([id, amount], i) => {
      const pk = id.startsWith('arma_') && parseWeaponKey(id), weapon = pk && WEAPONS.find((entry) => entry.id === pk.id);
      const wr = weapon ? pk.rar || 0 : 0; // 0 = estrelas sorteadas ao pegar
      const name = weapon ? weapon.nome : ITEM_NAMES[id] || id;
      const color = weapon ? RARITY[wr || 1] : id === 'colete' || id.startsWith('canhao') || id === 'gancho' ? RARITY[3] : id === 'kit' ? RARITY[2] : RARITY[1];
      const sub = weapon ? (wr ? `<span class="stars">${starsTxt(wr)}</span>` : '<span>arma</span>') : `<span>${id === 'colete' ? 'equipamento' : ['bandagem', 'kit'].includes(id) ? 'cura' : ['barra_proteina', 'energetico', 'chocolate', 'peixe'].includes(id) ? 'comida' : ['municao', 'cartucho', 'bala_canhao'].includes(id) ? 'munição' : 'item'}</span>`;
      const card = document.createElement('button');
      card.type = 'button'; card.className = 'loot-card';
      card.style.setProperty('--rar', color);
      if (stagger) card.style.animationDelay = `${0.32 + i * 0.07}s`; else card.style.animation = 'none';
      card.title = `Pegar ${name}`;
      card.innerHTML = `<span class="ic">${weapon ? WEAPON_ICON(weapon) : LOOT_ICON[id] || '📦'}</span><span class="nm"><b>${name}</b>${sub}</span><span class="qt">${amount}</span>`;
      card.onclick = () => { card.classList.add('taken'); setTimeout(() => onTake && onTake(id, amount), 160); };
      list.append(card);
    });
  }

  closeLoot() {
    const panel = $('lootPanel');
    this._takeAll = null;
    if (panel.hidden) return;
    panel.classList.remove('pop'); panel.classList.add('closing'); sfx.uiClose(); // tampa fecha
    clearTimeout(this._lootCloseT);
    this._lootCloseT = setTimeout(() => { panel.hidden = true; panel.classList.remove('closing'); $('lootItems').replaceChildren(); }, 190);
  }

  update(dt) {
    this.acc += dt;
    if (this.eventUntil && performance.now() > this.eventUntil) { this.event = null; this.eventUntil = 0; this._renderEvent(); }
    if (this.acc < 0.1) return; // 10 Hz basta para o HUD
    this._renderEvent();
    this.acc = 0;
    const G = this.G, s = G.survival, inv = s.inv, c = G.combat, w = c.weapon;
    if (!this.hintAt) this.hintAt = performance.now();
    if (performance.now() - this.hintAt > 25000) $('hint').classList.add('gone');
    // Vida: só o anel (sem painel); estamina no anel de dentro
    const vida = Math.max(0, Math.round(s.vida));
    const down = !!G.player.downed;
    document.body.classList.toggle('downed', down);
    $('downed').hidden = !down;
    if (down) {
      const left = Math.max(0, G.survival.bleed);
      $('bleedFill').style.width = `${(left / 45) * 100}%`;
      $('downedText').textContent = `Arraste-se até um aliado — ele te reanima segurando ${isTouch() ? 'o botão de usar' : 'E'} (${Math.ceil(left)} s)`;
    }
    const st = G.melee ? G.melee.stamina : 100;
    $('stamArc').style.strokeDashoffset = String(STAM_C * (1 - st / 100));
    $('lifeRing').classList.toggle('tired', st < 25);
    $('lifeRing').classList.toggle('fullStam', st >= 99.5);
    $('vidaNum').textContent = vida;
    $('lifeArc').style.strokeDashoffset = String(LIFE_C * (1 - vida / 100));
    $('lifeRing').classList.toggle('low', vida <= 30);
    $('lockTag').hidden = !G.player.faceCam || G.player.firstPerson;
    $('objective').textContent = G.startup.objective;
    // barra de vida do chefe mais perto (escafandrista / Metralhador)
    const pp = G.player.body.pos;
    const boss = G.enemies.list.filter((e) => e.def.boss && e.state !== 'dead' && Math.hypot(e.body.pos.x - pp.x, e.body.pos.z - pp.z) < 70 && Math.abs(e.body.pos.y - pp.y) < 5) // mesmo andar
      .sort((a, b) => Math.hypot(a.body.pos.x - pp.x, a.body.pos.z - pp.z) - Math.hypot(b.body.pos.x - pp.x, b.body.pos.z - pp.z))[0];
    $('bossBar').hidden = !boss; document.body.classList.toggle('bossfight', !!boss);
    if (boss) { $('bossName').textContent = boss.def.nome; $('bossFill').style.width = `${Math.max(0, Math.min(100, boss.hp / (boss.max || boss.def.hp) * 100))}%`; $('bossBar').className = boss.def.boss; }
    // itens de instalar (sem tecla): fichinhas discretas acima da barra
    const chip = (ic, label, n) => n ? `<span class="chip" title="${label}">${icon(ic)}${n}</span>` : '';
    const invHtml = chip('cannon', 'Canhão improvisado (instale a bordo)', inv.canhao || 0) +
      chip('ball', 'Balas de canhão', inv.bala_canhao || 0);
    if (invHtml !== this._inv) { $('inv').innerHTML = invHtml; this._inv = invHtml; }
    // buffs ativos com o tempo que falta
    const arm = G.survival.armor || 0; // colete balístico vestido
    const armorHtml = arm > 0 ? `<span class="buff armor" title="Colete balístico: corta metade do dano de tiros">${icon('shield')}Colete</span>` : '';
    const bf = G.survival.buffs, buffHtml = armorHtml + Object.keys(bf).map((k) => {
      const t = Math.ceil(bf[k]), b = BUFFS[k];
      return `<span class="buff${b.debuff ? ' debuff' : t <= 20 ? ' low' : ''}" title="${b.nome}: ${b.desc}">${icon(BUFF_ICON[k])}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</span>`;
    }).join('');
    if (buffHtml !== this._buffs) { $('buffs').innerHTML = buffHtml; this._buffs = buffHtml; }
    // Arma equipada: só texto, sem painel
    // arma branca: status da pistola de pederneira da mão esquerda (pronta / recarregando)
    const pi = G.melee && G.melee.pistol, blade = w && w.melee && !w.tool && pi;
    const pistolHtml = blade ? `<div class="flint${pi.ready ? ' ok' : ''}">${pi.ready ? (isTouch() ? 'Pistola pronta' : `Pistola pronta <kbd>${keyOf('reload')}</kbd>`) : `Pistola em ${Math.ceil(pi.t)} s`}</div>` : '';
    const weaponHtml = w
      ? `<div class="wname" style="--rar:${RARITY[c.rarOf(w.id)]}">${w.nome} <small>${'★'.repeat(c.rarOf(w.id))}</small></div>` +
        (w.noReload ? `<div class="ammo">${c.mags[w.id]}<small> sem recarga</small></div>` : w.ammo ? `<div class="ammo">${c.reloading > 0 && !c.reloadPlan ? '<small>recarregando…</small>' : `${c.mags[w.id]}<small> / ${inv[w.ammo]}</small>`}</div>` : '') + pistolHtml
      : '<div class="wname">Mãos vazias</div>';
    if (weaponHtml !== this._weapon) { $('weapon').innerHTML = weaponHtml; this._weapon = weaponHtml; }
    // Barra de inventário: armas (slots) | consumíveis — cada um mostra a tecla configurada
    const touch = isTouch();
    let hot = '';
    for (let i = 0; i < c.hotbar.length; i++) {
      const id = c.hotbar[i], weapon = id && WEAPONS.find((entry) => entry.id === id);
      if ((i >= 3 || touch) && !id) continue; // slots extras e (no celular) vazios só quando ocupados
      const k = keyOf('slot' + (i + 1));
      const ammo = weapon && (weapon.ammo || weapon.noReload) ? `<em>${c.mags[id]}</em>` : '';
      hot += `<button type="button" data-slot="${i}" class="slot wpn${id === c.weaponId ? ' active' : ''}${weapon ? '' : ' empty'}"` +
        `${weapon ? ` title="${weapon.nome} ${'★'.repeat(c.rarOf(id))}" style="--rar:${RARITY[c.rarOf(id)]}"` : ''}>` +
        `<kbd>${k}</kbd>${weapon ? `<span class="wi">${weaponIcon(weapon)}</span>` : ''}<span class="nm">${weapon ? short(weapon.nome) : ''}</span>${ammo}</button>`;
    }
    hot += '<i class="sep"></i>';
    for (const [item, act, ic, label] of CONSUMABLES) {
      const n = inv[item] || 0;
      if (touch && !n) continue;
      hot += `<button type="button" data-use="${item}" class="slot use${n ? '' : ' empty'}" title="${label}">` +
        `<kbd>${keyOf(act)}</kbd><span class="ic">${icon(ic)}</span><em>${n}</em></button>`;
    }
    if (hot !== this._hot) { $('hotbar').innerHTML = hot; this._hot = hot; }

    const build = G.build;
    $('invBar').classList.toggle('dim', !!build.active);
    const crosshair = $('crosshair');
    crosshair.classList.toggle('build', build.active);
    crosshair.style.display = G.naval && G.naval.manning ? 'none' : '';
    const carryText = !build.active ? '' : build.rotating
      ? `${build.held.def.nome} · arraste anel · botão direito: câmera · [${keyOf('gizmo')}] voltar · [${keyOf('weld')}] solda · Esc cancela`
      : `${build.held.def.nome} · roda aproxima/afasta · Shift+roda/[${keyOf('turn')}] gira · [${keyOf('tilt')}] inclina · [${keyOf('straighten')}] endireita · [${keyOf('resetPos')}] reposiciona · [${keyOf('place')}] solta · [${keyOf('gizmo')}] gizmo · [${keyOf('weld')}] solda · [${keyOf('assist')}] encaixe · Esc cancela`;

    const it = G.interact.current;
    const pickupText = build.pickupTarget
      ? `Clique esquerdo para pegar ${build.pickupTarget.def.nome}`
      : '';
    const promptText = G.player.dead ? '' : carryText || (pickupText && touch ? 'Toque em atacar para pegar ' + build.pickupTarget.def.nome : pickupText) ||
      (it ? `${it.remove ? '' : `[${keyOf('interact')}]` + ' '}${it.label}` : G.player.swimming ? `[${keyOf('jump')}] subir em uma borda` : '');
    // [X] vira tecla desenhada
    const esc = (t) => t.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
    const promptHtml = esc(touch ? stripKeys(promptText) : promptText).replace(/\[([^\]]{1,12})\]/g, '<kbd>$1</kbd>');
    if (promptHtml !== this._prompt) { $('prompt').innerHTML = promptHtml; this._prompt = promptHtml; }
  }
}
