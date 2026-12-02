// Combate corpo a corpo — no estilo Sea of Thieves: rápido, livre e simples de ler.
//
// JOGADOR (arma branca)
//   • Clique: golpe da sequência corte → revés → corte forte (cada golpe dá um passo à frente e dá para
//     andar e pular golpeando). Clicar durante o golpe guarda o próximo.
//   • Segurar o clique: prepara a INVESTIDA; soltar dispara para a frente e acerta o primeiro no caminho
//     (dano alto, derruba e quebra a guarda). Tem uma recarga curta.
//   • Botão direito: DEFENDER. Segura o que vem de frente, mas gasta fôlego e passa um pouco de dano. O golpe leve do inimigo
//     REBATE na sua lâmina e ele fica aberto; o pesado te empurra; o chute e o golpe ⚠ quebram a defesa.
//   • Chute: empurra e quebra a guarda; perto da borda da jangada, joga o inimigo no mar.
//   • Esquiva (qualquer arma): passo rápido com invulnerabilidade curta.
//   • [R]: pistola de pederneira na mão esquerda — um tiro e ela recarrega sozinha.
//   • Levar um golpe interrompe o seu golpe que ainda não acertou.
//   Atacar não gasta fôlego; defender gasta (e nadar).
// INIMIGOS
//   Avisam antes de bater: o braço arma o golpe, a luva acende e aparece uma marca (! leve, !! pesado,
//   ⚠ não dá para defender — esquive ou interrompa). O dano cai quando a lâmina passa, não antes. Até 2
//   atacam juntos; os outros rodeiam esperando a vez. No fim do aviso eles param de girar: um passo para
//   o lado faz o golpe passar. Golpe limpo atordoa um instante; no 3º seguido eles defendem ou recuam.
//   Golpes pesados têm armadura: o golpe leve não os interrompe (investida, chute e pistola sim).
//   Inimigo de guarda alta defende o golpe leve (no 2º seguido ele devolve): use chute ou investida.
import * as THREE from '../three.js';
import { clamp, lerp, lerpAngle } from '../core/util.js';
import { sfx, setListener } from '../core/sfx.js';
import { SwingTrail } from '../core/trail.js';

export const MELEE = {
  stamina: { max: 100, regen: 30, delay: 0.6 }, // fôlego: defender e nadar gastam
  // duração do golpe = rate da arma × k (faca rápida, cano lento); impacto e "pode emendar" em fração
  timing: { k: 1.05, min: 0.34, max: 0.62, impact: 0.38, cancel: 0.66 },
  // sequência: corte → revés → corte forte (com um respiro no fim). fwd = passo à frente (m/s)
  chain: [
    { pose: 'slashR', mult: 0.8, stun: 0.38, push: 1.8, arc: 0.45, max: 2, fwd: 3 },
    { pose: 'slashL', mult: 0.8, stun: 0.38, push: 1.8, arc: 0.45, max: 2, fwd: 3 },
    { pose: 'slashR', mult: 1.0, stun: 0.55, push: 3.6, arc: 0.4, max: 2, fwd: 4, slow: 1.12, cancel: 0.82 },
  ],
  chainWindow: 0.7,             // s depois do golpe para seguir a sequência
  buffer: 0.28,                 // clique/chute/esquiva guardados (s)
  hold: 0.13,                   // segurar o clique mais que isso começa a preparar a investida
  // INVESTIDA: segurar até `full` s (mínimo `min` s), soltar dispara a `speed` m/s por `dash` s
  lunge: { min: 0.3, full: 0.65, mult: [1.5, 2.3], speed: [9, 13], dash: 0.34, stun: 0.9, push: 7, cd: 1.0, dur: 0.6, breakStun: 1.1 },
  open: 1.3,                    // dano extra em inimigo aberto (rebatido, guarda quebrada, derrubado)
  // DEFESA: arco de frente (cosseno), velocidade andando, tempo que o golpe rebatido o deixa aberto,
  // empurrão do golpe pesado e quanto tempo a guarda quebrada te deixa sem ação
  // Segurar a defesa NÃO é imune: cada golpe defendido gasta fôlego (o leve pouco, o pesado muito) e
  // passa um pouco de dano; o fôlego não volta enquanto defende. Sem fôlego a guarda quebra e o golpe
  // entra inteiro. Quem fica só defendendo também é cercado (chutes e ⚠ ficam mais comuns).
  block: { arc: 0.3, slow: 0.45, rebound: 0.6, heavyPush: 4.5, breakStun: 0.55, cost: 18, heavyCost: 38, chip: 0.2, heavyChip: 0.45, tiredStun: 1.2 },
  kick: { dur: 0.46, impact: 0.18, range: 1.9, dmg: 5, push: 8.5, up: 2.2, stun: 0.55, guardStun: 1.0, cd: 1.0, arc: 0.45 },
  dodge: { speed: 9.5, dur: 0.34, iframes: 0.25, cd: 0.85 },
  pistol: { reload: 6, range: 30, dmg: 42, head: 1.5, stun: 0.6, assist: 0.07, raise: 0.14, dur: 0.6 },
  poise: { hits: 3, window: 2.2 }, // golpes seguidos que o inimigo aguenta antes de reagir
  // ritmo dos inimigos: recuperação depois de atacar, passo no golpe, alcance extra, cone do golpe e
  // fração final do aviso em que ele para de girar atrás de você
  enemy: { recover: 0.5, heavyRecover: 0.8, step: 2.4, reach: 0.45, cone: 0.4, lockYaw: 0.35 },
  swim: { drain: 5, idle: 2.5, dps: 4 },  // nadando: estamina/s (nadando / boiando parado) e vida/s sem fôlego
  tokens: 2,                    // quantos inimigos podem atacar ao mesmo tempo
  tokenGap: [0.35, 0.7],        // respiro (s) depois de um ataque antes do próximo inimigo começar
};
const S_DELAY = 0.9; // s sem recuperar fôlego depois de defender um golpe
// Golpe do inimigo: duração da animação do corte, quando o dano cai (s depois de soltar) e o trecho da
// pose usado (p0 = braço armado no fim do aviso … p1 = fim do acompanhamento)
const STRIKE = {
  slashR: { dur: 0.34, hit: 0.1, p0: 0.2, p1: 1 }, slashL: { dur: 0.34, hit: 0.1, p0: 0.2, p1: 1 },
  thrust: { dur: 0.32, hit: 0.09, p0: 0.22, p1: 1 }, uppercut: { dur: 0.34, hit: 0.11, p0: 0.25, p1: 1 },
  heavyStrike: { dur: 0.46, hit: 0.12, p0: 0.2, p1: 1 }, spin: { dur: 0.42, hit: 0.17, p0: 0, p1: 1 },
  kick: { dur: 0.36, hit: 0.1, p0: 0.28, p1: 1 },
};

// Repertório dos inimigos. wind = aviso até o golpe (s); hits/gap = golpes seguidos e o aviso dos
// seguintes; heavy = pancada pesada (na defesa te empurra em vez de rebater); delay = segura o braço
// armado antes de soltar (golpe ATRASADO: pega quem larga a defesa cedo); dash = começa de longe e
// avança; kick = chute (quebra a defesa); unblock = não dá para defender (só esquivando); sweep = giro
// que pega dos lados; aoe/shock = pancada em área com onda de choque.
const L = (wind, mult = 1, w = 3) => ({ wind, mult, w });
const C = (wind, hits, gap, mult = 0.9, w = 2) => ({ wind, hits, gap, mult, w });
const H = (wind, mult = 1.7, w = 1, x = {}) => ({ wind, mult, heavy: true, w, ...x });
const K = (wind = 0.5, w = 1) => ({ wind, mult: 0.55, kick: true, w });
const D = (wind, dash, mult = 1.1, w = 1) => ({ wind, dash, mult, w });
const U = (wind, mult = 1.8, w = 1, x = {}) => ({ wind, mult, unblock: true, w, ...x });
const S = (wind, mult = 1.2, w = 1) => ({ wind, mult, sweep: true, w });
const F = (wind, delay, mult = 1.1, w = 1) => ({ wind, delay, mult, w });
const MOVES = {
  melee: [L(0.5), C(0.5, 2, 0.38), H(0.85), K(0.55), D(0.6, 3.5)],
  rapido: [L(0.42, 0.9), C(0.42, 3, 0.32, 0.75), D(0.5, 4.5, 1)],
  pesado: [H(0.95, 1.5, 2, { aoe: 2.8, shock: true }), L(0.6, 0.9, 1), S(0.8, 1.2, 1.5), U(1.05, 1.7), K(0.6)],
  lanceiro: [L(0.55), C(0.52, 2, 0.4, 0.85), D(0.65, 4, 1.2, 1.5), S(0.75, 0.9)],
  esquivo: [L(0.45, 0.9), C(0.45, 2, 0.34, 0.85), K(0.5)],
  duelista: [C(0.46, 2, 0.34, 0.9, 3), C(0.46, 3, 0.3, 0.8), H(0.8, 1.6), F(0.55, 0.28), D(0.55, 4, 1)],
  pirata: [L(0.5), C(0.48, 2, 0.36), H(0.85, 1.7), K(0.55, 1.2), F(0.55, 0.26), D(0.6, 4)],
  fantasma: [L(0.52), C(0.5, 2, 0.38, 0.85), F(0.6, 0.3)],
  mutante: [C(0.45, 3, 0.32, 0.8, 3), L(0.5, 1.3, 1), D(0.5, 5, 1.2, 2), S(0.6, 1)],
  ciborgue: [H(0.9, 1.7, 2, { aoe: 3, shock: true }), C(0.5, 2, 0.4), U(1.0, 2), S(0.7, 1.2)],
  escafandrista: [H(0.85, 1.5, 2, { aoe: 3.2, shock: true }), C(0.5, 3, 0.4, 0.9), K(0.55), S(0.75, 1.3, 1.5), U(1.0, 1.9, 1.2, { aoe: 2.8, shock: true }), D(0.7, 5, 1.3)],
  soldador: [C(0.55, 2, 0.4, 1.2, 3), H(0.9, 1.9, 2, { aoe: 3.2, shock: true }), K(0.55), C(0.5, 4, 0.36, 1, 2), U(1.0, 2.1, 1.2), S(0.75, 1.3, 1.2)],
  quimico: [C(0.48, 3, 0.34, 0.9, 3), K(0.5, 2), F(0.7, 0.32, 1.3, 1.5), S(0.65, 1, 1.5)],
  perfurador: [H(1.0, 2.0, 3, { aoe: 3.8, shock: true }), C(0.6, 2, 0.45, 1.1), U(1.1, 2.4, 1.5), D(0.8, 5.5, 1.5, 1.5), S(0.85, 1.4, 1.2)],
  faisca: [C(0.42, 3, 0.3, 0.8, 3), C(0.45, 2, 0.32, 1.2), H(0.75, 1.7), D(0.5, 6, 1, 2), F(0.55, 0.3, 1.3, 1.2)],
};
const LIGHT_POSES = ['slashR', 'slashL', 'thrust', 'uppercut'];
// chance de levantar a guarda quando você começa um golpe perto dele (com recarga)
const GUARD = { melee: 0.22, pesado: 0.3, rapido: 0.08, lanceiro: 0.25, esquivo: 0.1, duelista: 0.42, pirata: 0.32, fantasma: 0.22, mutante: 0, ciborgue: 0.4, escafandrista: 0.3, soldador: 0.3, quimico: 0.18, perfurador: 0.45, faisca: 0.25 };
// chance de desviar para o lado do seu golpe (com recarga)
const EVADE = { esquivo: 0.55, duelista: 0.3, rapido: 0.25, faisca: 0.35, pirata: 0.12 };
// no 3º golpe seguido: chance de recuar (senão levanta a guarda)
const BACKSTEP = { duelista: 0.6, esquivo: 0.7, rapido: 0.6, faisca: 0.6, pirata: 0.45, lanceiro: 0.55, fantasma: 0.4, melee: 0.35 };
// os mais habilidosos punem o pesado carregado colado neles
const PUNISH = { duelista: 0.6, faisca: 0.55, pirata: 0.4, escafandrista: 0.35, soldador: 0.35, esquivo: 0.3 };
// gritos de duelo (às vezes, quando o inimigo ataca)
const BARKS = {
  pirata: ['Arrr!', 'Ao fundo do mar!', 'Rato de porão!', 'Pela bandeira negra!', 'Teu ouro é meu!'],
  duelista: ['En garde!', 'Lento demais!', 'Dance comigo!', 'Ha! Previsível!'],
  fantasma: ['Ooooh…', 'Junte-se a nós…', 'O mar te chama…'],
  escafandrista: ['GLUB… GLUB…', 'O fundo… te espera…'],
  melee: ['Essa ilha é nossa!', 'Vem!'], esquivo: ['Por aqui!'], lanceiro: ['Fica longe!'],
  soldador: ['Vou te soldar!'], perfurador: ['VRRRRR!'], faisca: ['Zzzap!'], quimico: ['Respira fundo!'],
};

let bangTex = {}, starTex = null;
const _tdir = new THREE.Vector3(), _o = new THREE.Vector3(), _dir = new THREE.Vector3();
function bang(text, color) {
  const key = text + color;
  if (bangTex[key]) return bangTex[key];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 100px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.strokeStyle = '#1a0a05'; g.strokeText(text, 64, 70);
  g.fillStyle = color; g.fillText(text, 64, 70);
  return (bangTex[key] = new THREE.CanvasTexture(c));
}
function star() {
  if (starTex) return starTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#ffe14d'; g.strokeStyle = '#7a5a00'; g.lineWidth = 4;
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 12 : 28; g[i ? 'lineTo' : 'moveTo'](32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke();
  return (starTex = new THREE.CanvasTexture(c));
}

export class Melee {
  constructor(G) {
    this.G = G;
    this.stamina = MELEE.stamina.max; this.stamDelay = 0;
    this.act = null;              // golpe/chute em andamento { kind, t, dur, impact, cancel, hit, ... }
    this.combo = 0; this.comboT = 0;
    this.buffer = 0; this.bufferKind = null;
    this.press = null;            // clique ainda decidindo: soltar logo = golpe, segurar = investida
    this.charging = false; this.holdT = 0;
    this.blocking = false; this.blockT = 0;
    this.dodge = null; this.iframes = 0; this.dodgeCd = 0; this.kickCd = 0; this.lungeCd = 0;
    this.stunT = 0;               // guarda quebrada / chutado: sem ação nenhuma
    this.flinchT = 0;             // apanhou ou bateu na guarda: sem atacar por um instante (defender e esquivar valem)
    this.swingPose = null; this.blockHit = null;
    this.pistol = { ready: true, t: 0 }; this.pistolAnim = null;
    this.tokens = new Set(); this.gapUntil = 0;
    this.clock = 0;
    this.nums = []; this.numLayer = document.getElementById('dmgNums');
    this.threatEls = [];
    this.trail = new SwingTrail(G.scene, { refSpeed: 7, life: 0.16, strength: 0.55, baseFrac: 0.45 }); // rastro da arma na 3ª pessoa
    this.trailColor = 0xffffff;
    this.ray = new THREE.Raycaster();
    setListener(G.camera);
  }

  get weapon() { const w = this.G.combat.weapon; return w && w.melee ? w : null; }
  get pending() { return !!(this.act && !this.act.hit); } // golpe que ainda não acertou (o inventário espera)
  timing(w) { const T = MELEE.timing; return clamp(w.rate * T.k, T.min, T.max); }

  // Nadar cansa: a estamina desce (e não volta) enquanto está na água. Sem fôlego, a vida cai aos
  // poucos (afogamento) — cair da jangada é perigoso de verdade.
  swimTick(dt) {
    const G = this.G, pl = G.player, S = MELEE.swim;
    if (!G.started || !pl.swimming || pl.dead || pl.downed) { this.drownT = 0; this.swimWarn = 0; return; }
    const moving = Math.hypot(pl.body.vel.x, pl.body.vel.z) > 0.6;
    this.stamina = Math.max(0, this.stamina - (moving ? S.drain : S.idle) * (G.survival ? G.survival.staminaMul : 1) * dt);
    this.stamDelay = Math.max(this.stamDelay, 0.5); // não recupera dentro d'água
    if (this.stamina < 35 && this.swimWarn < 1) { this.swimWarn = 1; G.hud.msg('Você está cansando na água — volte para a jangada!'); }
    if (this.stamina > 0) { this.drownT = 0; return; }
    if (this.swimWarn < 2) { this.swimWarn = 2; G.hud.msg('Sem fôlego! Você está se afogando'); }
    this.drownT = (this.drownT || 0) + dt;
    if (this.drownT >= 1) { this.drownT -= 1; G.survival.damage(S.dps, 'Afogamento'); }
  }

  // ---------- jogador ----------
  update(dt) {
    const G = this.G, inp = G.input, pl = G.player, w = this.weapon, S = MELEE.stamina;
    this.clock += dt;
    if (this.stamDelay > 0) this.stamDelay -= dt;
    else if (!this.blocking) this.stamina = Math.min(S.max, this.stamina + S.regen * dt); // defendendo: o fôlego não volta
    this.swimTick(dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.kickCd = Math.max(0, this.kickCd - dt);
    this.lungeCd = Math.max(0, this.lungeCd - dt);
    this.stunT = Math.max(0, this.stunT - dt);
    this.flinchT = Math.max(0, this.flinchT - dt);
    this.buffer = Math.max(0, this.buffer - dt);
    if ((this.comboT -= dt) <= 0) this.combo = 0;
    if (this.dodge && (this.dodge.t += dt) >= this.dodge.dur) this.dodge = null;
    pl.dash = this.dodge;
    this.tickAnims(dt);
    this.updatePistol(dt);
    this.updateThreats();
    this.updateNums(dt);
    this.updateTrail(dt);
    this.updateSparks(dt);
    if (this.act) this.tickAct(dt);

    const free = G.started && !G.build.active && !(G.naval && G.naval.manning) && !(G.tools && G.tools.menuOpen) && !G.interact.lootOpen && !pl.dead && !pl.downed && !pl.mantle && !pl.swimming && !pl.onLadder
      && !(G.gfxMenu && G.gfxMenu.open) && !(G.keysMenu && G.keysMenu.open) && !G.bench;
    if (!free) { this.blocking = false; this.cancelCharge(); this.buffer = 0; pl.speedMul = 1; return; }
    if (inp.act('dodge')) this.queue('dodge');
    if (!w) { // arma de fogo, ferramenta ou mãos vazias: só a esquiva
      this.blocking = false; this.cancelCharge();
      if (this.bufferKind === 'dodge') this.flush(null);
      pl.speedMul = this.stunT > 0 ? 0.35 : G.combat.weaponId === 'minigun' ? 0.72 : 1;
      return;
    }
    if (inp.act('reload') && !w.tool) this.firePistol();
    if (inp.act('kick')) this.queue('kick');
    const wantBlock = inp.mouse.right && this.stunT <= 0 && !this.dodge;
    // clique: soltar logo = golpe; segurar = prepara a investida (soltar dispara)
    if (inp.mouse.leftPressed) {
      if (this.canAct('attack') && !wantBlock) this.press = { t: 0 };
      else this.queue('attack');
    }
    if (this.press) {
      this.press.t += dt;
      if (wantBlock || this.stunT > 0) this.press = null;
      else if (!inp.mouse.left) { this.press = null; this.queue('attack'); }
      else if (this.press.t >= MELEE.hold && this.lungeCd <= 0 && this.canAct('attack')) {
        this.holdT = this.press.t; this.press = null; this.charging = true; this.act = null; this.swingPose = null;
        this.punishCharge();
      }
    }
    if (this.charging) {
      if (wantBlock || this.stunT > 0 || this.flinchT > 0 || this.dodge) this.cancelCharge();
      else {
        this.holdT += dt;
        if (!inp.mouse.left) {
          const t = this.holdT, Lg = MELEE.lunge; this.cancelCharge();
          if (t >= Lg.min) this.startLunge(clamp((t - Lg.min) / (Lg.full - Lg.min), 0, 1)); else this.startAttack();
        }
      }
    }
    if (this.bufferKind === 'dodge' && this.buffer > 0 && this.charging) this.cancelCharge();
    // DEFESA: larga o golpe que está na recuperação
    const busy = !!this.act && this.act.t < this.act.cancel;
    const nowBlock = wantBlock && !busy && !this.charging;
    if (nowBlock && !this.blocking) { this.blockT = 0; if (this.act) { this.act = null; this.swingPose = null; } }
    this.blocking = nowBlock;
    if (this.blocking) this.blockT += dt;
    this.flush(w);
    pl.speedMul = this.stunT > 0 ? 0.35 : this.blocking ? MELEE.block.slow : this.charging ? 0.5 : busy ? 0.8 : 1;
  }

  queue(kind) { this.buffer = MELEE.buffer; this.bufferKind = kind; }
  canAct(kind) {
    if (this.stunT > 0 || this.dodge || this.charging) return false;
    if (kind !== 'dodge' && this.flinchT > 0) return false;
    return !this.act || this.act.t >= this.act.cancel;
  }
  // entrada guardada sai assim que der
  flush(w) {
    if (this.buffer <= 0 || !this.canAct(this.bufferKind)) return;
    const k = this.bufferKind; this.buffer = 0; this.bufferKind = null;
    if (k === 'dodge') this.startDodge();
    else if (!w) return;
    else if (k === 'kick') this.startKick();
    else if (k === 'attack') this.startAttack();
  }
  tickAct(dt) {
    const a = this.act, pl = this.G.player;
    a.t += dt;
    if (!a.hit && a.t >= a.impact) {
      if (a.kind === 'kick') { a.hit = true; this.kickStrike(a); }
      else if (a.sweep) { // investida: acerta o primeiro que alcançar enquanto avança
        const t = this.targets(a.w.range + 0.25, 0.6)[0];
        if (t || a.t >= a.impact + a.dash) {
          a.hit = true; if (t) a.target = t.e;
          this.strike(a);
          if (t) { pl.body.vel.x *= 0.2; pl.body.vel.z *= 0.2; pl.ctrlLock = 0; } // trombou: para em cima dele
        }
      } else { a.hit = true; this.strike(a); }
    }
    if (this.act === a && a.t >= a.dur) this.act = null;
  }
  tickAnims(dt) {
    if (this.swingPose && (this.swingPose.t += dt) >= this.swingPose.dur) this.swingPose = null;
    if (this.blockHit && (this.blockHit.t += dt) >= this.blockHit.dur) this.blockHit = null;
  }
  cancelCharge() { this.holdT = 0; this.charging = false; this.press = null; }

  // estilo do golpe em 1ª pessoa: cada arma tem os seus (faca curta, cano de cima para baixo…)
  styleFor(w, step) {
    const vm = this.G.viewmodel, spec = vm && vm.specFor ? vm.specFor(w.id) : null, sw = (spec && spec.swing) || [];
    return sw[step] || ['slashA', 'slashB', 'slashC'][step];
  }

  startAttack() {
    const w = this.weapon; if (!w) return;
    this.blocking = false;
    const T = MELEE.timing, step = this.combo % 3, c = MELEE.chain[step], d = this.timing(w) * (c.slow || 1), hammer = w.tool === 'martelo';
    const a = { kind: 'light', step, t: 0, dur: d, impact: d * T.impact, cancel: d * (c.cancel || T.cancel), hit: false, w,
      mult: c.mult, stun: c.stun, push: c.push, arc: c.arc, max: c.max, reach: 0, fwd: c.fwd };
    this.combo = step + 1; this.comboT = d + MELEE.chainWindow;
    this.begin(a, this.styleFor(w, step), hammer ? 'hammer' : c.pose);
  }
  // INVESTIDA (segurou e soltou): dispara para a frente com a lâmina estendida; o martelo vira pancada de cima
  startLunge(k) {
    const pl = this.G.player, w = this.weapon, Lg = MELEE.lunge; if (!w) return;
    const hammer = w.tool === 'martelo';
    const a = { kind: 'heavy', t: 0, dur: Lg.dur, impact: hammer ? 0.24 : 0.07, cancel: Lg.dur * 0.85, hit: false, w, charge: k,
      mult: lerp(Lg.mult[0], Lg.mult[1], k), stun: Lg.stun, push: Lg.push * (0.8 + 0.4 * k), arc: 0.55, max: hammer ? 3 : 1, reach: 0.2,
      dash: hammer ? 0 : Lg.dash, sweep: !hammer };
    this.combo = 0; this.lungeCd = Lg.cd;
    if (!hammer && pl.shove) { const [fx, fz] = pl.forward(), v = lerp(Lg.speed[0], Lg.speed[1], k); pl.shove(fx * v, fz * v, Lg.dash); }
    this.begin(a, hammer ? 'overhead' : 'lunge', hammer ? 'slam' : 'lunge');
  }
  // começo comum dos golpes: vira para a mira, passo à frente, animação, som e reação dos inimigos
  begin(a, style, pose) {
    const G = this.G, pl = G.player, w = a.w;
    this.act = a; this.buffer = 0;
    const [fx, fz] = pl.forward(); pl.yaw = Math.atan2(fx, fz);
    this.assist(a, w.range + (a.reach || 0));
    this.swingPose = { pose, t: 0, dur: a.dur, heavy: a.kind === 'heavy' };
    if (G.viewmodel && pl.firstPerson) G.viewmodel.onSwing(w, style, a.dur);
    this.trailColor = a.kind === 'heavy' ? 0xffd2a0 : 0xe6eef8;
    if (G.viewmodel) G.viewmodel.trailColor = this.trailColor;
    sfx.swing(pl.body.pos, a.kind === 'heavy');
    this.reactToSwing(a);
  }
  // passo do golpe: à frente; se tem alguém um pouco fora do alcance num cone à frente, o passo leva
  // até ele (em 3ª pessoa o corpo vira para ele; no celular a câmera acompanha)
  assist(a, reach) {
    const G = this.G, pl = G.player;
    const t = this.targets(reach + 1.4, 0.7).filter((x) => !x.e.creature)[0];
    a.target = t ? t.e : null;
    if (a.sweep) return; // a investida já avança sozinha
    const [fx, fz] = pl.forward();
    if (!t) { if (pl.shove) pl.shove(fx * (a.fwd || 1.5) * 0.6, fz * (a.fwd || 1.5) * 0.6, 0.1); return; }
    const gap = t.d - (t.e.def.hitR || 0) - reach * 0.8, v = gap > 0 ? clamp(gap * 4.2, 1, 5.5) : 0.6;
    if (pl.shove) pl.shove(t.nx * v, t.nz * v, 0.14);
    if (!pl.firstPerson) pl.yaw = Math.atan2(t.nx, t.nz);
    if (document.body.classList.contains('touch')) pl.camYaw = lerpAngle(pl.camYaw, Math.atan2(-t.nx, -t.nz), 0.45);
  }

  startKick() {
    const G = this.G, pl = G.player, Kc = MELEE.kick;
    if (this.kickCd > 0) return;
    this.blocking = false; this.kickCd = Kc.cd;
    const a = { kind: 'kick', t: 0, dur: Kc.dur, impact: Kc.impact, cancel: Kc.dur * 0.8, hit: false, w: this.weapon, arc: Kc.arc };
    this.act = a; this.buffer = 0;
    const [fx, fz] = pl.forward(); pl.yaw = Math.atan2(fx, fz);
    this.assist(a, Kc.range);
    this.swingPose = { pose: 'kick', t: 0, dur: Kc.dur };
    if (G.viewmodel && pl.firstPerson) G.viewmodel.onKick(Kc.dur);
  }

  startDodge() {
    const G = this.G, pl = G.player, inp = G.input, Dg = MELEE.dodge;
    if (this.dodgeCd > 0 || !pl.body.grounded || pl.sliding) return;
    const [fx, fz] = pl.forward(), rx = Math.cos(pl.camYaw), rz = -Math.sin(pl.camYaw);
    const f = (inp.held('forward') ? 1 : 0) - (inp.held('back') ? 1 : 0), s = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0);
    let dx = fx * f + rx * s, dz = fz * f + rz * s;
    if (!dx && !dz) { dx = -fx; dz = -fz; } // parado: pula para trás
    const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    const along = dx * fx + dz * fz, side = dx * rx + dz * rz;
    const anim = Math.abs(along) >= Math.abs(side) ? 'roll' : 'sidestep'; // cambalhota para frente/trás, passo lateral para os lados
    this.dodge = { vx: dx * Dg.speed, vz: dz * Dg.speed, t: 0, dur: Dg.dur, anim, dir: anim === 'roll' ? Math.sign(along) || -1 : -Math.sign(side) || 1, side };
    this.iframes = Dg.iframes; this.dodgeCd = Dg.cd + Dg.dur;
    this.act = null; this.cancelCharge(); this.blocking = false; this.swingPose = null;
    if (G.viewmodel && pl.firstPerson) { G.viewmodel.springs.kickRx.kick(1.2); G.viewmodel.swingDur = 0; }
    if (G.vfx) G.vfx.dust(pl.body.pos, 8);
  }

  // ---------- acerto do jogador ----------
  // Alvos no arco à frente (cosMin = cosseno do meio-ângulo), do mais perto para o mais longe.
  targets(range, cosMin = 0.4) {
    const G = this.G, pl = G.player, p = pl.body.pos, [fx, fz] = pl.forward(), out = [];
    for (const e of G.enemies.list) {
      if (e.state === 'dead' || !e.body) continue;
      const dx = e.body.pos.x - p.x, dz = e.body.pos.z - p.z, d = Math.hypot(dx, dz) || 0.01;
      if (d - ((e.def && e.def.hitR) || 0) > range || Math.abs(e.body.pos.y - p.y) > 2.2) continue;
      const nx = dx / d, nz = dz / d, cos = nx * fx + nz * fz;
      if (d > 0.7 && cos < cosMin) continue;
      if (G.colliders.segmentBlocked(p.x, p.y + 1.0, p.z, e.body.pos.x, e.body.pos.y + 1.0, e.body.pos.z)) continue; // não bate através da parede
      const front = -nx * Math.sin(e.yaw || 0) - nz * Math.cos(e.yaw || 0) > 0.3; // ele está de frente para você
      out.push({ e, dx, dz, d, nx, nz, cos, front, ms: e.m || (e.m = { state: 'idle', t: 0 }) });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  strike(a) {
    const G = this.G, pl = G.player, w = a.w || this.weapon;
    if (!w) return;
    const reach = w.range + (a.reach || 0);
    let list = this.targets(reach, a.arc);
    if (a.target && a.target.state !== 'dead' && !list.some((t) => t.e === a.target)) { // o alvo se mexeu um pouco: ainda conta
      const x = this.targets(reach + 0.6, Math.min(a.arc, 0) - 0.3).find((t) => t.e === a.target);
      if (x) list.unshift(x);
    }
    if (a.target) list.sort((p, q) => (p.e === a.target ? -1 : q.e === a.target ? 1 : p.d - q.d));
    list = list.slice(0, a.max || 1);
    let landed = 0, clean = 0, kills = 0, blocked = 0;
    for (const t of list) {
      const r = this.hitEnemy(t, a);
      if (r === 'miss') continue;
      landed++;
      if (r === 'blocked') blocked++; else clean++;
      if (r === 'kill') kills++;
    }
    if (w.tool === 'martelo' && G.naval && G.naval.hammer()) landed++; // martelo: martelar uma peça da jangada conserta
    if (!landed) { sfx.whiff(pl.body.pos); return; }
    const [fx, fz] = pl.forward();
    if (blocked && !clean) { // bateu na guarda dele: a lâmina rebate, a sequência recomeça e o braço demora
      this.combo = 0; this.act = null; this.swingPose = { pose: 'clash', t: 0, dur: 0.32 };
      this.flinchT = Math.max(this.flinchT, 0.32);
      if (pl.shove) pl.shove(-fx * 2.5, -fz * 2.5, 0.12);
      G.hitStop = Math.max(G.hitStop || 0, 0.05);
      if (G.viewmodel && pl.firstPerson) G.viewmodel.onClash();
      return;
    }
    const power = a.kind === 'heavy';
    const pw = power ? 1.5 + (a.charge || 0) * 0.6 : a.step === 2 ? 1.25 : 1;
    G.hitStop = Math.max(G.hitStop || 0, power ? 0.075 : 0.045);
    if (G.events) G.events.shake = Math.max(G.events.shake, power ? 0.22 : 0.08);
    if (G.viewmodel && pl.firstPerson) G.viewmodel.onMeleeHit(pw);
    if (power && pl.punchFov) pl.punchFov(-2.2);
    if (G.hud.hitMarker && clean) G.hud.hitMarker(kills ? 'kill' : 'hit');
  }

  // Regras de um golpe num inimigo. Devolve 'miss' | 'blocked' | 'hit' | 'kill'.
  hitEnemy(t, a) {
    const G = this.G, e = t.e, ms = t.ms, w = a.w;
    const sc = (e.def && e.def.scale) || 1;
    const at = new THREE.Vector3(e.body.pos.x - t.nx * 0.3, e.body.pos.y + 1.0 * sc, e.body.pos.z - t.nz * 0.3);
    const base = G.combat.dmgOf(w) * G.survival.dmgMul, power = a.kind === 'heavy';
    if (e.creature) { // tentáculo, tubarão…: só o dano (quem reage é o evento)
      G.enemies.damage(e, Math.round(base * a.mult));
      sfx.hit(at, power);
      return e.state === 'dead' ? 'kill' : 'hit';
    }
    if (ms.state === 'evade') return 'miss';
    // GUARDA alta de frente: o golpe leve é defendido (no 2º seguido ele devolve rápido); a investida quebra
    if (ms.state === 'guard' && t.front) {
      if (a.kind === 'heavy') {
        this.guardBreak(e, MELEE.lunge.breakStun);
        G.enemies.damage(e, Math.round(base * a.mult * 0.5));
        if (e.state === 'dead') { this.fling(e, t.nx, t.nz, 5); return 'kill'; }
        this.knockEnemy(e, t.nx * 3, t.nz * 3);
        return 'hit';
      }
      ms.blocked = (ms.blocked || 0) + 1; ms.t = Math.max(ms.t, 0.4);
      sfx.block(at); this.sparks(at, 8);
      this.knockEnemy(e, t.nx * 1.4, t.nz * 1.4);
      if (ms.blocked >= 2) this.enemyCounter(e);
      return 'blocked';
    }
    const armored = !power && this.armored(e);
    const dmg = base * a.mult * (e.openT > 0 || e.downT > 0 ? MELEE.open : 1);
    G.enemies.damage(e, Math.round(dmg));
    if (G.vfx) G.vfx.slash(at, t.nx, t.nz, e.def.cor || 0xaa3333, power ? 1.4 : 0.6);
    if (e.state === 'dead') {
      sfx.hit(at, true);
      this.fling(e, t.nx, t.nz, power ? 5.5 : a.step === 2 ? 4 : 2.6);
      return 'kill';
    }
    if (armored) { sfx.metalHit(at); this.sparks(at, 6); return 'hit'; } // armadura: entra, mas não para o golpe dele
    sfx.hit(at, power || a.step === 2);
    e.pushedBy = 'L'; e.pushedAt = performance.now();
    this.knockEnemy(e, t.nx * a.push, t.nz * a.push);
    if (e.def.boss) this.hitstunEnemy(e, power ? 0.4 : 0.12);
    else if (power && this.G.enemies.knockDown(e, a.kind === 'heavy' ? 0.9 + (a.charge || 0) * 0.4 : 0.9)) this.staggerEnemy(e, 1.0); // derruba (cai de costas e levanta)
    else if (!power && this.poiseBreak(e)) this.enemyReact(e, t);
    else this.hitstunEnemy(e, a.stun);
    return 'hit';
  }

  kickStrike(a) {
    const G = this.G, Kc = MELEE.kick, pl = G.player;
    let list = this.targets(Kc.range, Kc.arc);
    if (a.target && a.target.state !== 'dead' && !list.some((t) => t.e === a.target)) {
      const x = this.targets(Kc.range + 0.6, -0.3).find((t) => t.e === a.target); if (x) list.unshift(x);
    }
    list = list.slice(0, 2);
    let n = 0, kills = 0;
    for (const t of list) {
      const e = t.e, ms = t.ms, at = new THREE.Vector3(e.body.pos.x - t.nx * 0.3, e.body.pos.y + 0.8, e.body.pos.z - t.nz * 0.3);
      n++; sfx.kick(at);
      G.enemies.damage(e, Math.round(Kc.dmg * G.survival.dmgMul));
      if (e.creature) continue;
      if (e.state === 'dead') { kills++; this.fling(e, t.nx, t.nz, 6.5); continue; }
      const big = (e.def.scale || 1) > 1.25 || !!e.def.boss;
      if (ms.state === 'guard' && t.front) this.guardBreak(e, Kc.guardStun);
      else if (!e.def.boss) this.hitstunEnemy(e, Kc.stun);
      e.pushedBy = 'L'; e.pushedAt = performance.now();
      this.knockEnemy(e, t.nx * Kc.push * (big ? 0.45 : 1), t.nz * Kc.push * (big ? 0.45 : 1), big ? 0 : Kc.up);
    }
    if (!n) { sfx.whiff(pl.body.pos); return; }
    G.hitStop = Math.max(G.hitStop || 0, 0.05);
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.12);
    if (G.hud.hitMarker) G.hud.hitMarker(kills ? 'kill' : 'hit');
  }

  // ---------- reações dos inimigos ----------
  // Golpe dele com ARMADURA: pesados, indefensáveis e giros; chefes no meio de qualquer golpe.
  armored(e) {
    const ms = e.m; if (!ms || (ms.state !== 'windup' && ms.state !== 'strike')) return false;
    if (e.def.boss) return true;
    const mv = ms.move; return !!mv && !!(mv.heavy || mv.unblock || mv.sweep);
  }
  // conta os golpes seguidos que ele levou; true = no 3º ele reage (defende ou recua)
  poiseBreak(e) {
    if (e.def.boss || e.replica || e.openT > 0) return false;
    const now = performance.now(), W = MELEE.poise.window * 1000;
    e.poiseHits = (e.poiseHits || []).filter((t) => now - t < W);
    e.poiseHits.push(now);
    if (e.poiseHits.length < MELEE.poise.hits) return false;
    e.poiseHits = [];
    return true;
  }
  enemyReact(e, t) {
    const ms = e.m;
    if (ms.token) this.releaseToken(e);
    if (Math.random() < (BACKSTEP[e.type] ?? 0.4)) { // recua para fora do alcance
      Object.assign(ms, { state: 'evade', t: 0.4, move: null, n: 0 });
      this.knockEnemy(e, t.nx * 7, t.nz * 7);
      const pill = e.mesh.userData.pill; if (pill) pill.userData.rollDir = Math.random() < 0.5 ? 1 : -1;
    } else Object.assign(ms, { state: 'guard', t: 0.7 + Math.random() * 0.4, blocked: 0, move: null, n: 0 });
    this.setTell(e, null);
  }
  // devolve rápido depois de defender dois golpes seguidos
  enemyCounter(e) {
    const ms = e.m; ms.blocked = 0;
    if (e.replica) return;
    if (!ms.token) { ms.token = true; this.tokens.add(e); }
    Object.assign(ms, { state: 'windup', t: 0.36, move: { wind: 0.36, mult: 0.9 }, base: null, n: 0 });
  }
  guardBreak(e, dur) {
    const p = e.body.pos;
    this.staggerEnemy(e, dur);
    if (e.m) e.m.blocked = 0;
    sfx.guardBreak(p);
    this.sparks(new THREE.Vector3(p.x, p.y + 1.2, p.z), 14);
  }
  // Você começou um golpe: quem está perto e de frente pode levantar a guarda ou desviar.
  reactToSwing(a) {
    const G = this.G, pp = G.player.body.pos, now = performance.now(), reach = (a.w ? a.w.range : 2) + 1.2;
    for (const e of G.enemies.list) {
      if (e.state === 'dead' || e.creature || e.replica || e.def.ranged || !e.m) continue;
      const ms = e.m;
      if ((ms.state !== 'idle' && ms.state !== 'recover') || e.openT > 0 || e.downT > 0 || now < (e.reactAt || 0)) continue;
      if (e.tgt && e.tgt.local === false) continue; // está lutando com outro jogador
      const dx = pp.x - e.body.pos.x, dz = pp.z - e.body.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d > reach || Math.abs(pp.y - e.body.pos.y) > 1.8 || (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / d < 0.5) continue;
      const ev = (EVADE[e.type] || 0) * (a.kind === 'heavy' ? 1.3 : 0.6), gd = a.kind === 'heavy' ? 0 : GUARD[e.type] || 0;
      if (Math.random() < ev) {
        e.reactAt = now + 2600;
        if (ms.token) this.releaseToken(e);
        const sd = Math.random() < 0.5 ? 1 : -1;
        Object.assign(ms, { state: 'evade', t: 0.4, move: null, n: 0 });
        this.knockEnemy(e, (-dz / d * 6.5 * sd) - dx / d * 2, (dx / d * 6.5 * sd) - dz / d * 2);
        const pill = e.mesh.userData.pill; if (pill) pill.userData.rollDir = sd;
        this.setTell(e, null);
      } else if (Math.random() < gd) {
        e.reactAt = now + 1800;
        if (ms.token) this.releaseToken(e);
        Object.assign(ms, { state: 'guard', t: Math.max(0.5, a.impact - a.t + 0.45), blocked: 0, move: null, n: 0 });
        this.setTell(e, null);
      }
    }
  }
  // carregar o pesado colado num habilidoso: ele interrompe com um golpe rápido
  punishCharge() {
    const G = this.G, pp = G.player.body.pos;
    for (const e of G.enemies.list) {
      if (e.state === 'dead' || e.creature || e.replica || e.def.ranged || !e.m || e.m.state !== 'idle' || e.openT > 0) continue;
      const d = Math.hypot(e.body.pos.x - pp.x, e.body.pos.z - pp.z);
      if (d > e.def.range + 0.8 || Math.random() > (PUNISH[e.type] || 0)) continue;
      if (!e.m.token) { e.m.token = true; this.tokens.add(e); }
      Object.assign(e.m, { state: 'windup', t: 0.34, move: { wind: 0.34, mult: 0.8 }, base: null, n: 0 });
      return;
    }
  }
  // Atordoamento curto de um golpe limpo: larga o golpe que estava armando.
  hitstunEnemy(e, dur) {
    const ms = e.m || (e.m = { state: 'idle', t: 0 });
    if (e.replica) { this.G.net.send({ t: 'emod', id: e.id, hs: Math.round(dur * 100) / 100 }); return; }
    if (e.def.ranged) { e.cd = Math.max(e.cd || 0, dur + 0.25); e.burstLeft = 0; e.aim = 0; return; } // atirador: perde o tiro e a mira
    if (ms.state === 'stagger' && ms.t >= dur) return; // já está mais atordoado
    if (ms.token) this.releaseToken(e);
    Object.assign(ms, { state: 'hitstun', t: dur, dur, move: null, base: null, n: 0 });
    this.setTell(e, null);
  }
  // Aberto de verdade (aparado, guarda quebrada, derrubado): estrelinhas e dano extra
  staggerEnemy(e, dur) {
    const ms = e.m || (e.m = {});
    if (e.replica) { this.G.net.send({ t: 'emod', id: e.id, st: Math.round(dur * 100) / 100 }); return; }
    if (ms.token) this.releaseToken(e);
    Object.assign(ms, { state: 'stagger', t: dur, move: null, base: null, n: 0 });
    e.openT = dur;
    this.setTell(e, null);
  }
  // Empurrão causado pelo jogador local: num inimigo-réplica (multiplayer) o host é que aplica.
  knockEnemy(e, x, z, up = 0) {
    e.knock = { x, z };
    if (up > 0 && !e.replica && e.body) { e.body.vel.y = Math.max(e.body.vel.y || 0, up); e.body.grounded = false; }
    if (e.replica) this.G.net.send({ t: 'emod', id: e.id, kn: [Math.round(x * 10) / 10, Math.round(z * 10) / 10] });
  }
  // inimigo morto pelo golpe: o corpo é arremessado na direção do golpe
  fling(e, nx, nz, v) {
    if (e.replica || e.creature) return;
    e.fling = { vx: nx * v, vz: nz * v, vy: 2 + v * 0.25, y0: e.body.pos.y };
  }
  // devolve a vez de atacar: o próximo só começa depois de um respiro curto
  releaseToken(e) {
    this.tokens.delete(e); if (e.m) e.m.token = false;
    const [a, b] = MELEE.tokenGap;
    this.gapUntil = performance.now() + (a + Math.random() * (b - a)) * 1000;
  }
  // no fim do aviso e durante o golpe ele não gira mais atrás de você (dá para sair do caminho)
  lockYaw(e) {
    const ms = e.m; if (!ms) return false;
    return ms.state === 'strike' || (ms.state === 'windup' && ms.move && !ms.move.dash && ms.t < ms.move.wind * MELEE.enemy.lockYaw);
  }
  // morreu / sumiu: limpa vez de atacar, avisos, estrelinhas e barra de vida
  clearMarks(e) {
    this.tokens.delete(e);
    this.setTell(e, null);
    this.updateStars(e, 0, false);
    if (e.hpBar) e.hpBar.visible = false;
  }

  // Empurrão a cada quadro (corpo a corpo pelo enemyTick; atiradores direto pela IA deles)
  applyKnock(e, dt) {
    if (!e.knock) return;
    e.body.pos.x += e.knock.x * dt; e.body.pos.z += e.knock.z * dt;
    const k = Math.exp(-6 * dt); e.knock.x *= k; e.knock.z *= k;
    if (Math.abs(e.knock.x) + Math.abs(e.knock.z) < 0.05) e.knock = null;
  }

  // Chamado a cada quadro para inimigos de corpo a corpo perto do jogador.
  // Retorna { pose, progress, hold } — hold = parar de andar.
  enemyTick(e, dt, dist) {
    const G = this.G, ms = e.m || (e.m = { state: 'idle', t: 0 }), def = e.def;
    this.applyKnock(e, dt);
    if (e.openT > 0) e.openT = Math.max(0, e.openT - dt);
    this.updateStars(e, dt, ms.state === 'stagger');
    ms.t -= dt;
    switch (ms.state) {
      case 'stagger':
        if (ms.t <= 0) { ms.state = 'idle'; e.openT = 0; e.cd = Math.max(e.cd, 0.2); }
        return { pose: 'stagger', hold: true };
      case 'hitstun':
        if (ms.t <= 0) { ms.state = 'idle'; e.cd = Math.max(e.cd, 0.15); }
        return { pose: 'stagger', progress: clamp(1 - ms.t / (ms.dur || 0.3), 0, 1), hold: true };
      case 'guard':
        if (ms.t <= 0) { ms.state = 'idle'; ms.blocked = 0; e.cd = Math.min(e.cd, 0.25); }
        return { pose: 'guard', hold: true };
      case 'evade':
        if (ms.t <= 0) ms.state = 'idle';
        return { pose: 'sidestep', progress: clamp(1 - ms.t / 0.4, 0, 1), hold: true };
      case 'rebound': // a lâmina dele bateu na sua defesa e voltou: aberto por um instante
        if (ms.t <= 0) { ms.state = 'idle'; e.openT = 0; e.cd = Math.max(e.cd, 0.35); }
        return { pose: 'clash', progress: clamp(1 - ms.t / MELEE.block.rebound, 0, 1), hold: true };
      case 'windup': {
        const mv = ms.move, delay = mv.delay || 0;
        // golpe atrasado: o braço chega lá em cima e SEGURA até soltar
        const p = clamp((1 - ms.t / mv.wind) * mv.wind / Math.max(0.05, mv.wind - delay), 0, 1);
        if (mv.dash && !ms.n) this._dashIn(e, ms.t, mv);
        this.setTell(e, mv, p);
        if (ms.t <= 0) return this.enemyStrike(e, ms);
        // armar = o começo da própria animação do golpe (um movimento só: arma devagar e solta rápido)
        if (mv.sweep) return { pose: 'charge', progress: p, hold: true };
        const S = STRIKE[ms.anim] || STRIKE.slashR;
        return { pose: ms.anim, progress: S.p0 * p, hold: !mv.dash || ms.n > 0 };
      }
      case 'strike': {
        const S = STRIKE[ms.anim] || STRIKE.slashR, el = S.dur - ms.t, mv = ms.move;
        if (!ms.hitDone && el >= S.hit) { ms.hitDone = true; this.setTell(e, null); this.enemyHit(e, mv); } // o dano cai quando a lâmina passa
        if (ms.t <= 0) {
          const base = ms.base || mv;
          if ((ms.n || 0) < (base.hits || 1)) { // próximo golpe da sequência (alterna o lado do corte)
            ms.base = base;
            const gap = (base.gap || 0.36) * (e.enraged ? 0.85 : 1);
            ms.state = 'windup'; ms.t = gap;
            ms.move = { ...base, wind: gap, delay: 0, dash: 0 };
            ms.anim = this.enemyAnim(ms.move, ms.anim);
            return { pose: ms.anim, progress: 0, hold: true };
          }
          ms.state = 'recover'; ms.base = null; ms.n = 0;
          ms.t = (mv.heavy || mv.unblock ? MELEE.enemy.heavyRecover : MELEE.enemy.recover) * (mv.sweep ? 1.25 : 1);
          return { pose: ms.anim, progress: S.p1, hold: true };
        }
        return { pose: ms.anim, progress: S.p0 + (S.p1 - S.p0) * clamp(el / S.dur, 0, 1), hold: true };
      }
      case 'recover':
        if (ms.t <= 0) {
          ms.state = 'idle'; e.cd = def.cd * (0.45 + Math.random() * 0.4);
          if (ms.token) this.releaseToken(e);
        }
        return { pose: 'walk', hold: true };
      default: break;
    }
    // começa um ataque: perto (ou no alcance de uma investida), sem recarga e com vaga (no máximo 2 juntos;
    // cada aliado também só apanha de 2 por vez) — e só quem o diretor de combate deixou chegar perto
    const T = e.tgt || G.enemies.localT, mine = T.local !== false, key = T.key || 'L', now = performance.now();
    if (T.dead || T.downed || e.cd > 0 || e.los === false || e.engaged === false) return null;
    let busy = 0; for (const x of this.tokens) if (((x.tgt && x.tgt.key) || 'L') === key) busy++;
    const gang = this.gang && now < (this.gang[key] || 0);
    const free = ms.token || (gang ? busy < 2 : busy < MELEE.tokens && now >= this.gapUntil);
    if (!free) return null;
    const all = MOVES[e.type] || MOVES.melee, near = dist < def.range + 0.4;
    const moves = near ? all : all.filter((m) => m.dash && dist < def.range + m.dash);
    if (!moves.length) return null;
    // contra quem fica só defendendo, chute e golpe indefensável ficam mais prováveis
    const turtle = mine ? this.blocking : !!T.guard;
    const wOf = (m) => m.w * ((m.kick || m.unblock) && turtle ? 3 : 1) * (m.dash && near ? 0.3 : 1);
    let r = Math.random() * moves.reduce((s, m) => s + wOf(m), 0), move = moves[0];
    for (const m of moves) { r -= wOf(m); if (r <= 0) { move = m; break; } }
    if (e.enraged) move = { ...move, wind: move.wind * 0.85, hits: (move.hits || 1) + (move.heavy || move.unblock ? 0 : 1), gap: move.gap || 0.34 }; // chefe furioso: mais rápido e um golpe a mais
    Object.assign(ms, { state: 'windup', t: move.wind, move, base: null, n: 0, token: true });
    ms.anim = this.enemyAnim(move, null);
    this.tokens.add(e);
    if (move.unblock && mine && dist < 12) sfx.glint(e.body.pos);
    else if (mine) this.bark(e);
    return { pose: move.sweep ? 'charge' : ms.anim, progress: 0, hold: !move.dash };
  }
  // animação do golpe: chute, pancada pesada (por cima do ombro), giro, estocada da investida ou um corte
  // (na sequência os cortes alternam de lado)
  enemyAnim(mv, prev) {
    if (mv.kick) return 'kick';
    if (mv.heavy || mv.unblock) return 'heavyStrike';
    if (mv.sweep) return 'spin';
    if (mv.dash) return 'thrust';
    if (prev === 'slashR') return 'slashL';
    if (prev === 'slashL') return Math.random() < 0.5 ? 'slashR' : 'thrust';
    return LIGHT_POSES[(Math.random() * LIGHT_POSES.length) | 0];
  }

  // fim do aviso: o golpe sai na direção em que ele está virado (com um passo curto); o dano cai um pouco
  // depois, quando a lâmina passa (ver 'strike')
  enemyStrike(e, ms) {
    const G = this.G, mv = ms.move, p = e.body.pos;
    const S = STRIKE[ms.anim] || STRIKE.slashR;
    ms.state = 'strike'; ms.t = S.dur; ms.n = (ms.n || 0) + 1; ms.hitDone = false;
    if (!mv.kick) sfx.swing(p, !!(mv.heavy || mv.unblock));
    const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    if (!mv.sweep && !mv.aoe) e.knock = { x: fx * MELEE.enemy.step, z: fz * MELEE.enemy.step };
    if (mv.shock && G.vfx) G.vfx.shock({ x: p.x + fx * 1.2, y: p.y, z: p.z + fz * 1.2 }, mv.unblock ? 0xff6a4a : 0xe8d2a0, (mv.aoe || 3) * 1.4);
    if (mv.shock && G.events) {
      const pp = G.player.body.pos;
      G.events.shake = Math.max(G.events.shake, 0.22 * clamp(1 - Math.hypot(pp.x - p.x, pp.z - p.z) / 12, 0, 1));
    }
    return { pose: ms.anim, progress: S.p0, hold: true };
  }

  // Investida: na 2ª metade do aviso o inimigo dispara em direção ao alvo e chega no alcance do golpe.
  _dashIn(e, remain, mv) {
    if (remain > mv.wind * 0.55) return;
    const T = e.tgt || this.G.enemies.localT, pp = T.pos || this.G.player.body.pos, p = e.body.pos;
    const dx = pp.x - p.x, dz = pp.z - p.z, l = Math.hypot(dx, dz) || 1, gap = l - e.def.range * 0.75 - (e.def.hitR || 0);
    e.yaw = Math.atan2(dx, dz);
    if (gap <= 0) { e.knock = null; return; }
    const v = clamp(gap / Math.max(0.08, remain), 0, 14);
    e.knock = { x: dx / l * v, z: dz / l * v };
    if (this.G.vfx && Math.random() < 0.4 && e.body.grounded !== false) this.G.vfx.dust(p, 2, 0xcbbf9e, 1.5);
  }

  enemyHit(e, move) {
    const G = this.G, T = e.tgt || G.enemies.localT, pp = T.pos || G.player.body.pos, p = e.body.pos;
    const d = Math.hypot(pp.x - p.x, pp.z - p.z);
    const reach = move.aoe || e.def.range + (move.sweep ? 0.9 : MELEE.enemy.reach) + (move.dash ? 0.4 : 0);
    if (T.dead || T.downed || d > reach || Math.abs(pp.y - p.y) > 1.8) return;
    if (G.colliders.segmentBlocked(p.x, p.y + 1.0, p.z, pp.x, pp.y + 1.0, pp.z)) return; // parede no meio
    // golpe direcional: só acerta quem está na frente (a pancada em área e o giro pegam em volta)
    if (!move.aoe && !move.sweep && d > 0.6 && ((pp.x - p.x) * Math.sin(e.yaw) + (pp.z - p.z) * Math.cos(e.yaw)) / d < MELEE.enemy.cone) return;
    const dmg = e.def.dmg * move.mult;
    if (T.local === false) { // aliado: ele recebe o golpe e se defende (bloqueio/aparo/esquiva) do lado dele
      G.enemies.hurt(T, dmg, e.def.nome, e, { k: move.kick ? 'kick' : 'melee', h: move.heavy ? 1 : 0, u: move.unblock ? 1 : 0 });
      return;
    }
    if (move.kick) { this.incomingKick(e, dmg); return; }
    this.incoming(dmg, e.def.nome, e, !!move.heavy, !!move.unblock);
  }

  // ---------- golpes chegando no jogador ----------
  // guarda do jogador cedeu (chute, golpe indefensável)
  breakGuard(stun = MELEE.block.breakStun) {
    const G = this.G, pl = G.player;
    this.blocking = false; this.cancelCharge(); this.act = null;
    this.stunT = Math.max(this.stunT, stun);
    sfx.guardBreak(pl.body.pos);
    this.say(pl.body.pos, 'GUARDA QUEBRADA', '#ff8a5c', true);
    if (G.viewmodel && pl.firstPerson) G.viewmodel.onBlockHit(true);
  }
  // Chute do inimigo: atravessa a defesa e empurra (cuidado com a borda da jangada!). Esquive ou bata antes.
  incomingKick(e, dmg) {
    const G = this.G, pl = G.player, pp = pl.body.pos;
    if (this.iframes > 0) return;
    const ax = pp.x - e.body.pos.x, az = pp.z - e.body.pos.z, l = Math.hypot(ax, az) || 1;
    if (this.blocking) { this.breakGuard(); G.survival.damage(dmg * 0.5, e.def.nome); }
    else G.survival.damage(dmg, e.def.nome);
    sfx.kick(pp);
    if (pl.shove) pl.shove(ax / l * 6.5, az / l * 6.5, 0.3);
    pl.body.vel.y = Math.max(pl.body.vel.y, 2.5); pl.body.grounded = false;
    G.hitStop = Math.max(G.hitStop || 0, 0.05);
  }
  // Golpe chegando no jogador: esquiva (invulnerável), defesa de frente ou dano cheio.
  // Na defesa: o golpe leve REBATE (ele fica aberto), o pesado te empurra, o indefensável quebra a guarda.
  incoming(dmg, source, attacker, heavy = false, unblock = false) {
    const G = this.G, pl = G.player, pp = pl.body.pos, B = MELEE.block;
    if (this.iframes > 0) return;
    const ax = attacker ? attacker.body.pos.x - pp.x : 0, az = attacker ? attacker.body.pos.z - pp.z : 0, l = Math.hypot(ax, az) || 1;
    const [fx, fz] = pl.forward(), front = !attacker || (ax * fx + az * fz) / l > B.arc;
    if (this.blocking && front) {
      if (unblock) {
        this.breakGuard();
        G.survival.damage(dmg, source);
        if (pl.shove) pl.shove(-ax / l * 5, -az / l * 5, 0.25);
        return;
      }
      const cost = (heavy ? B.heavyCost : B.cost) * (G.survival ? G.survival.staminaMul : 1);
      if (this.stamina < cost) { // sem fôlego: a guarda cede e o golpe entra inteiro
        this.stamina = 0; this.stamDelay = S_DELAY;
        this.breakGuard(B.tiredStun);
        G.survival.damage(dmg, source);
        if (pl.shove) pl.shove(-ax / l * 4, -az / l * 4, 0.25);
        if (G.events) G.events.shake = Math.max(G.events.shake, 0.3);
        return;
      }
      this.stamina -= cost; this.stamDelay = S_DELAY;
      G.survival.damage(dmg * (heavy ? B.heavyChip : B.chip), source); // um pouco passa pela lâmina
      const at = new THREE.Vector3(pp.x + ax / l * 0.75, pp.y + 1.3, pp.z + az / l * 0.75);
      this.sparks(at, heavy ? 16 : 12);
      if (G.vfx) G.vfx.sparks(at, heavy ? 10 : 6, 0xffd27a, 6, 0.3);
      this.blockHit = { t: 0, dur: heavy ? 0.38 : 0.26, heavy: !!heavy };
      if (G.viewmodel && pl.firstPerson) G.viewmodel.onBlockHit(heavy);
      if (heavy) { // pancada pesada: segura, mas te arrasta para trás
        sfx.block(pp);
        if (pl.shove) pl.shove(-ax / l * B.heavyPush, -az / l * B.heavyPush, 0.25);
        G.hitStop = Math.max(G.hitStop || 0, 0.05);
        if (G.events) G.events.shake = Math.max(G.events.shake, 0.22);
        return;
      }
      sfx.clash(at);
      if (attacker && !attacker.creature && attacker.m) this.reboundEnemy(attacker, ax / l, az / l);
      if (pl.shove) pl.shove(-ax / l * 1.5, -az / l * 1.5, 0.1);
      G.hitStop = Math.max(G.hitStop || 0, 0.05);
      if (G.events) G.events.shake = Math.max(G.events.shake, 0.1);
      return;
    }
    G.survival.damage(dmg, source);
    sfx.hit(pp, heavy);
    if ((heavy || unblock) && attacker && pl.shove) { pl.shove(-ax / l * 6, -az / l * 6, 0.3); pl.body.vel.y = Math.max(pl.body.vel.y, 3); pl.body.grounded = false; }
  }
  // a lâmina dele bateu na sua defesa e voltou: braço jogado para trás, aberto por um instante
  reboundEnemy(e, nx, nz) {
    if (e.replica) { this.staggerEnemy(e, MELEE.block.rebound); return; }
    const ms = e.m || (e.m = {});
    if (ms.token) this.releaseToken(e);
    Object.assign(ms, { state: 'rebound', t: MELEE.block.rebound, move: null, base: null, n: 0 });
    e.openT = MELEE.block.rebound;
    this.knockEnemy(e, nx * 2.2, nz * 2.2);
    this.setTell(e, null);
  }
  // apanhou (qualquer dano): o golpe que ainda não acertou é interrompido e o braço demora um instante
  onPlayerHurt(n) {
    if (n < 6) return;
    if (this.act && !this.act.hit) {
      this.act = null; this.swingPose = null;
      if (this.G.viewmodel) this.G.viewmodel.swingDur = 0;
    }
    this.cancelCharge();
    this.flinchT = Math.max(this.flinchT, 0.2 + Math.min(0.25, n / 90));
  }

  // ---------- pistola de pederneira (mão esquerda) ----------
  // [R] com arma branca: a mão esquerda sobe com a pistola e dispara para onde a mira aponta (com uma
  // pequena ajuda de mira). Interrompe golpes (até os com armadura) e quebra a guarda. Recarrega sozinha.
  firePistol() {
    const G = this.G, pl = G.player, P = MELEE.pistol;
    if (this.pistolAnim || this.dodge || this.stunT > 0) return;
    if (!this.pistol.ready) {
      if (performance.now() - (this.pistolSaid || 0) > 1200) { this.pistolSaid = performance.now(); G.hud.msg(`Pistola recarregando… ${Math.ceil(this.pistol.t)} s`); }
      return;
    }
    this.pistol.ready = false; this.pistol.t = P.reload;
    this.pistolAnim = { t: 0, dur: P.dur, raise: P.raise, fired: false };
    sfx.click(pl.body.pos, 0.9); // cão da pederneira armando
  }
  updatePistol(dt) {
    const pi = this.pistol;
    if (!pi.ready && (pi.t -= dt) <= 0) { pi.ready = true; pi.t = 0; if (this.weapon) sfx.click(this.G.player.body.pos, 1.3); }
    const a = this.pistolAnim; if (!a) return;
    a.t += dt;
    if (!a.fired && a.t >= a.raise) { a.fired = true; this.pistolShot(); }
    if (a.t >= a.dur) this.pistolAnim = null;
  }
  pistolShot() {
    const G = this.G, P = MELEE.pistol, pl = G.player, cam = G.camera, pp = pl.body.pos;
    cam.getWorldPosition(_o); cam.getWorldDirection(_dir);
    const [fx, fz] = pl.forward(), rx = Math.cos(pl.camYaw), rz = -Math.sin(pl.camYaw);
    const muzzle = pl.firstPerson
      ? new THREE.Vector3(_o.x + _dir.x * 0.9 - rx * 0.18, _o.y + _dir.y * 0.9 - 0.12, _o.z + _dir.z * 0.9 - rz * 0.18)
      : new THREE.Vector3(pp.x + fx * 0.75 - rx * 0.22, pp.y + 1.3, pp.z + fz * 0.75 - rz * 0.22);
    // ajuda de mira: o inimigo mais perto do centro da mira (até ~4°) vira o alvo se o raio passar raspando
    let best = null, bc = Math.cos(P.assist);
    for (const e of G.enemies.list) {
      if (e.state === 'dead' || !e.body) continue;
      const ty = e.body.pos.y + 0.85 * ((e.def && e.def.scale) || 1);
      const vx = e.body.pos.x - _o.x, vy = ty - _o.y, vz = e.body.pos.z - _o.z, l = Math.hypot(vx, vy, vz);
      if (l > P.range || l < 0.3) continue;
      const c = (vx * _dir.x + vy * _dir.y + vz * _dir.z) / l;
      if (c < bc || G.colliders.segmentBlocked(_o.x, _o.y, _o.z, e.body.pos.x, ty, e.body.pos.z)) continue;
      bc = c; best = { e, to: new THREE.Vector3(e.body.pos.x, ty, e.body.pos.z) };
    }
    this.ray.set(_o, _dir); this.ray.near = pl.camDist * 0.7; this.ray.far = P.range + pl.camDist;
    const hit = this.ray.intersectObjects(G.enemies.hitMeshes.concat(G.solids), false)[0];
    let e = hit && hit.object.userData.enemy, to = hit ? hit.point.clone() : _o.clone().addScaledVector(_dir, P.range);
    if (e && e.state === 'dead') e = null;
    const exact = !!e;
    if (!e && best) { e = best.e; to = best.to; }
    if (e) {
      const sc = (e.def && e.def.scale) || 1, head = exact && !e.creature && to.y - e.body.pos.y > 1.0 * sc;
      G.enemies.damage(e, Math.round(P.dmg * (head ? P.head : 1) * G.survival.dmgMul));
      if (!e.creature) {
        const dx = e.body.pos.x - pp.x, dz = e.body.pos.z - pp.z, d = Math.hypot(dx, dz) || 1, ms = e.m || (e.m = { state: 'idle', t: 0 });
        if (e.state === 'dead') this.fling(e, dx / d, dz / d, 4.5);
        else if (!e.def.boss) {
          if (ms.state === 'guard') this.guardBreak(e, 0.9); else this.hitstunEnemy(e, P.stun);
          e.pushedBy = 'L'; e.pushedAt = performance.now();
          this.knockEnemy(e, dx / d * 2.5, dz / d * 2.5);
        }
      }
      if (G.vfx) G.vfx.hit(to, (e.def && e.def.cor) || 0xaa3333, true);
      if (G.hud.hitMarker) G.hud.hitMarker(e.state === 'dead' ? 'kill' : head ? 'head' : 'hit');
    }
    if (G.combat.tracer) G.combat.tracer(muzzle, to, 0xffd090);
    if (G.enemyNet) G.enemyNet.playerShot(muzzle, [to], 'pistola', 'shotgun'); // os aliados veem e ouvem
    sfx.gun(muzzle, 'shotgun');
    if (G.vfx) {
      G.vfx.flash(muzzle, { color: 0xffd27a, size: 1.3, life: 0.1 });
      G.vfx.dust(muzzle, 16, 0xb0aca4, 1.2); // fumaça grossa da pólvora negra
      G.vfx.sparks(muzzle, 6, 0xffb060, 4, 0.25);
    }
    G.hitStop = Math.max(G.hitStop || 0, e ? 0.05 : 0.02);
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.22);
    if (pl.punchFov) pl.punchFov(-2.5);
    if (G.viewmodel && pl.firstPerson && G.viewmodel.onPistol) G.viewmodel.onPistol();
  }

  // ---------- avisos ----------
  // setas na borda da tela: inimigo fora da vista armando um golpe em você
  updateThreats() {
    const G = this.G, cam = G.camera, pp = G.player.body.pos;
    let layer = this._threats;
    if (!layer) { layer = document.getElementById('threats'); if (!layer) { const hud = document.getElementById('hud'); if (!hud) return; layer = document.createElement('div'); layer.id = 'threats'; hud.appendChild(layer); } this._threats = layer; }
    const list = [];
    if (G.started && !G.player.dead) {
      cam.getWorldDirection(_tdir);
      const camA = Math.atan2(_tdir.x, _tdir.z);
      for (const e of G.enemies.list) {
        const ms = e.m;
        if (!ms || ms.state !== 'windup' || e.state === 'dead' || (e.tgt && e.tgt.local === false)) continue;
        const dx = e.body.pos.x - pp.x, dz = e.body.pos.z - pp.z, d = Math.hypot(dx, dz);
        if (d > 14) continue;
        const rel = Math.atan2(Math.sin(Math.atan2(dx, dz) - camA), Math.cos(Math.atan2(dx, dz) - camA));
        if (Math.abs(rel) < 0.62) continue; // está na tela: a marca em cima dele basta
        const mv = ms.move || {};
        list.push({ rel, danger: !!(mv.unblock || mv.kick), heavy: !!mv.heavy });
      }
    }
    while (this.threatEls.length < list.length) { const el = document.createElement('i'); layer.appendChild(el); this.threatEls.push(el); }
    this.threatEls.forEach((el, i) => {
      const t = list[i];
      if (!t) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
      el.style.display = '';
      // ângulo 0 = à frente (topo da tela); positivo = esquerda (o mundo usa +X à esquerda da câmera)
      const a = -t.rel, x = 50 + Math.sin(a) * 44, y = 50 - Math.cos(a) * (Math.cos(a) < 0 ? 30 : 40); // embaixo fica acima da barra rápida
      el.style.left = x + '%'; el.style.top = y + '%'; el.style.transform = `translate(-50%, -50%) rotate(${a}rad)`;
      el.className = t.danger ? 'danger' : t.heavy ? 'heavy' : '';
    });
  }
  // Aviso do golpe: luva acendendo + marca sobre a cabeça (! leve, !! pesado, ⚠ não dá para defender).
  setTell(e, move, p = 0) {
    if (!e.mesh) return;
    const pill = e.mesh.userData.pill;
    if (!e.tell) {
      if (!move) return;
      e.tell = new THREE.Sprite(new THREE.SpriteMaterial({ map: bang('!', '#ff8a5a'), depthTest: false, transparent: true }));
      e.tell.scale.setScalar(0.26); e.tell.position.y = e.mesh.userData.tellY || 2.2; e.tell.renderOrder = 10; e.mesh.add(e.tell);
      e.gloveMats = pill && pill.userData.parts.gloveMat ? [pill.userData.parts.gloveMat] : [];
    }
    if (!move) {
      if (e.tell.visible) { e.tell.visible = false; for (const m of e.gloveMats) if (m.emissive) m.emissive.setRGB(0, 0, 0); }
      return;
    }
    const danger = !!(move.unblock || move.kick), heavy = !!move.heavy;
    e.tell.visible = true;
    e.tell.material.map = danger ? bang('⚠', '#ff4b3a') : heavy ? bang('!!', '#ffc23a') : bang('!', '#ff8a5a');
    e.tell.scale.setScalar((danger || heavy ? 0.34 : 0.24) * (0.85 + 0.15 * p));
    const k = 0.25 + p * 0.95;
    for (const m of e.gloveMats) if (m.emissive) {
      if (danger) m.emissive.setRGB(k * 1.1, k * 0.05, k * 0.05);
      else if (heavy) m.emissive.setRGB(k, k * 0.62, 0);
      else m.emissive.setRGB(k * 0.85, k * 0.2, 0.02);
    }
  }
  // estrelinhas: inimigo ABERTO (aparado, guarda quebrada, derrubado) — hora de bater
  updateStars(e, dt, on) {
    if (!on && !e.stars) return;
    if (!e.stars) {
      e.stars = new THREE.Group(); e.stars.position.y = (e.mesh.userData.tellY || 2.2) + 0.05;
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: star(), depthTest: false, transparent: true }));
        s.scale.setScalar(0.24); s.renderOrder = 10; e.stars.add(s);
      }
      e.mesh.add(e.stars);
    }
    e.stars.visible = on;
    if (!on) return;
    e.starA = (e.starA || 0) + dt * 5;
    e.stars.children.forEach((s, i) => { const a = e.starA + i * 2.094; s.position.set(Math.cos(a) * 0.42, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.42); });
  }
  // barra de vida discreta sobre o inimigo (aparece por alguns segundos depois de apanhar)
  hpBar(e) {
    if (e.creature || !e.def || e.def.boss || !e.mesh) return;
    const max = e.max || e.def.hp, hp = Math.max(0, e.hp), now = performance.now();
    if (e._hpSeen !== undefined && hp < e._hpSeen) e.hurtAt = now;
    e._hpSeen = hp;
    const show = e.state !== 'dead' && hp < max && now - (e.hurtAt || -1e9) < 7000;
    if (!e.hpBar && !show) return;
    if (!e.hpBar) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 8;
      e.hpBar = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
      e.hpBar.scale.set(0.8, 0.1, 1); e.hpBar.renderOrder = 10; e.hpBar.position.y = (e.mesh.userData.tellY || 2.2) - 0.24;
      e.hpBar.userData.c = c; e.mesh.add(e.hpBar);
    }
    e.hpBar.visible = show;
    if (!show) return;
    const k = clamp(hp / max, 0, 1), q = Math.round(k * 60);
    if (q === e.hpBar.userData.q) return;
    e.hpBar.userData.q = q;
    const c = e.hpBar.userData.c, g = c.getContext('2d');
    g.clearRect(0, 0, 64, 8);
    g.fillStyle = 'rgba(12,8,6,0.78)'; g.fillRect(0, 0, 64, 8);
    g.fillStyle = k > 0.5 ? '#e05a40' : k > 0.25 ? '#e8823a' : '#ff3b2b';
    g.fillRect(1, 1, Math.max(0, Math.round(62 * k)), 6);
    e.hpBar.material.map.needsUpdate = true;
  }
  // grito de duelo (balão rápido acima da cabeça, de vez em quando)
  bark(e) {
    const now = performance.now();
    if (now < (e.barkAt || 0) || Math.random() > 0.15) return;
    const list = BARKS[e.type]; if (!list) return;
    e.barkAt = now + 9000 + Math.random() * 7000;
    const p = e.body.pos;
    this.say({ x: p.x, y: p.y + 0.5, z: p.z }, list[(Math.random() * list.length) | 0], '#f2e4c4');
  }

  // rastro da arma em 3ª pessoa (a 1ª pessoa tem o dela no viewmodel)
  updateTrail(dt) {
    const G = this.G, pl = G.player, mesh = pl.weaponMesh, model = mesh && mesh.children[0];
    const w = this.weapon;
    if (!w || !model || pl.firstPerson) { if (this.trailModel) { this.trail.clear(); this.trailModel = null; } return; }
    if (model !== this.trailModel) { this.trailModel = model; this.trail.setWeapon(mesh, model); }
    const sp = this.swingPose, u = sp ? sp.t / sp.dur : -1;
    const on = !!sp && sp.pose !== 'kick' && u > 0.22 && u < 0.72 && mesh.visible;
    this.trail.update(dt, on, this.trailColor);
  }

  // ---------- faíscas (defesa/aparo/guarda) ----------
  sparks(pos, n) {
    if (!this.sparkPts) {
      const N = 64, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      this.sparkPts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.sparkPts.frustumCulled = false; this.G.scene.add(this.sparkPts);
      this.sparkData = Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), life: 0 }));
      this.sparkI = 0;
    }
    for (let i = 0; i < n; i++) {
      const s = this.sparkData[this.sparkI++ % this.sparkData.length];
      s.p.copy(pos); s.v.set((Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9); s.life = 0.25 + Math.random() * 0.2;
    }
  }
  updateSparks(dt) {
    if (!this.sparkPts) return;
    const a = this.sparkPts.geometry.attributes.position.array;
    let alive = false;
    this.sparkData.forEach((s, i) => {
      if (s.life > 0) { alive = true; s.life -= dt; s.v.y -= 18 * dt; s.p.addScaledVector(s.v, dt); if (s.life <= 0) s.p.y = -999; }
      a[i * 3] = s.p.x; a[i * 3 + 1] = s.p.y; a[i * 3 + 2] = s.p.z;
    });
    if (alive || this.sparkAlive) this.sparkPts.geometry.attributes.position.needsUpdate = true;
    this.sparkAlive = alive;
  }

  // ---------- textos flutuantes (usados também por outros sistemas) ----------
  num(pos, value, color, label) { this.say(pos, label ? `${value} ${label}` : String(value), color, !!label); }
  say(pos, text, color, big = false) {
    if (!this.numLayer) return;
    const el = document.createElement('div');
    el.className = 'dmg' + (big ? ' big' : ''); el.textContent = text; el.style.color = color;
    this.numLayer.appendChild(el);
    // empilha avisos que saem quase juntos no mesmo lugar (não se sobrepõem)
    const near = this.nums.filter((n) => n.t < 0.5 && Math.abs(n.pos.x - pos.x) + Math.abs(n.pos.z - pos.z) < 1.5).length;
    this.nums.push({ el, pos: new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.5, pos.y + 2.1 + near * 0.42, pos.z), t: 0 });
    while (this.nums.length > 24) this.nums.shift().el.remove();
  }
  updateNums(dt) {
    const cam = this.G.camera, v = this._nv || (this._nv = new THREE.Vector3());
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.t += dt; n.pos.y += dt * 0.9;
      v.copy(n.pos).project(cam);
      const show = v.z < 1 && n.t < 1.1;
      n.el.style.display = show ? '' : 'none';
      if (show) {
        n.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%) scale(${1 + Math.max(0, 0.25 - n.t) * 2})`;
        n.el.style.opacity = String(Math.min(1, (1.1 - n.t) * 3));
      }
      if (n.t >= 1.1) { n.el.remove(); this.nums.splice(i, 1); }
    }
  }
}
