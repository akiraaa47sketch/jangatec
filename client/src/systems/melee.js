// Combate corpo a corpo entre jogador e inimigos.
// Jogador: combo leve de 4 golpes (cliques guardados emendam; quase não gasta fôlego), pesado (segurar o
// clique depois do leve e soltar), GOLPE AÉREO (atacar no ar: cai esmagando, onda de choque), bloqueio
// (botão direito; bloquear antes do impacto = finta), parry (bloquear no instante do golpe), CHUTE que
// arremessa (bate na parede, derruba outro inimigo, joga para fora da jangada) e esquiva com
// invencibilidade. Todo golpe limpo ATORDOA e interrompe o aviso do inimigo — menos os golpes com
// ARMADURA (pesados, giros, saltos): esses só param com pesado, chute, riposta ou esquiva/parry.
// Quem apanha 4 vezes seguidas REVIDA (golpe com armadura): ataque 3–4 vezes e defenda.
// Espada com espada: acertar no instante em que a lâmina dele desce faz as lâminas se chocarem.
// Inimigos: avisam antes de bater (luva brilhando + "!"/"!!"), golpeiam e ficam vulneráveis; até 2
// atacam ao mesmo tempo e os demais rodeiam perto esperando a vez.
// Parry: o "!" do inimigo fica BRANCO (com um brilho sonoro) no momento certo de defender. Parry ou
// esquiva perfeita abrem uma RIPOSTA. Golpe logo depois de esquivar = INVESTIDA.
// ESTILO (D → S) sobe variando os golpes e cai quando você apanha; FÚRIA enche lutando e, cheia,
// [R] (ou o botão FÚRIA) solta 8 s de golpes mais rápidos e fortes que atravessam guarda e armadura.
import * as THREE from '../three.js';
import { clamp, lerpAngle } from '../core/util.js';
import { sfx, setListener } from '../core/sfx.js';
import { SwingTrail } from '../core/trail.js';
import { keyOf } from '../core/keybinds.js';
import { CFG } from '../config.js';

export const MELEE = {
  stamina: { max: 100, regen: 32, delay: 0.5 },
  // combo leve de 4 golpes (o 4º é o final que derruba); stun = atordoamento de cada golpe limpo
  light: { cost: 6, combo: [1, 1.1, 1.2, 1.7], window: 0.9, knock: [1.6, 1.8, 2.2, 6], recover: 0.12, finisherRecover: 0.26, stun: [0.22, 0.22, 0.26] },
  // RITMO de esgrima: clique UMA vez por golpe, depois que ele acertar. Clicar antes do acerto não guarda
  // o próximo; 2 cliques a mais num golpe = PRECIPITADO (combo quebra e o braço demora). Clique perto
  // do instante em que o próximo golpe libera (o anel da mira pisca) = NO RITMO: mais dano, atordoa
  // mais e o próximo sai mais rápido. Combo inteiro no ritmo fecha com TOUCHÉ.
  rhythm: { lag: 0.32, before: 0.12, after: 0.15, dmg: 1.15, stun: 1.45, speed: 0.92, stamina: 3 },
  // EM GUARDA (esgrimistas piratas): guarda alta de esgrima — golpe leve de frente é APARADO. Chute,
  // pesado, pistola ou atacar de lado/costas abrem; esperar = ele avança com uma estocada.
  engarde: { types: { duelista: 1, pirata: 0.75, fantasma: 0.6, faisca: 0.9 }, dur: [1.1, 1.7], cd: [3.5, 6.5], chance: 0.16, read: 0.75, lunge: 0.3, breakStun: 1.5 },
  // PISTOLA DE PEDERNEIRA na mão esquerda: defender + atacar. Um tiro e recarrega devagar.
  pistol: { reload: 7, range: 12, close: 3.5, dmg: 32, closeMult: 1.35, launch: 9, up: 3.5, stun: 1.1, farStun: 0.5, cone: 0.8, raise: 0.16, dur: 0.7 },
  // CINEMA: execução vira finalização com câmera de filme; o último inimigo da luta ganha câmera de morte
  cine: { exec: 1.75, kill: 1.25, cd: 7, killChance: 0.45 },
  heavy: { cost: 22, minHold: 0.24, maxCharge: 0.7, mult: [1.7, 2.6], knock: 4.2 },
  block: { mult: 0.2, heavyMult: 0.5, cost: 14, parry: 0.22, heavyParry: 0.16, arc: 0.3, spamLock: 0.32, cueLead: 0.1 }, // spamLock: soltar cedo trava o parry (s); cueLead: aviso antes da janela (tempo de reação)
  riposte: { window: 1.3, mult: 3.2, dodgeMult: 2.3, range: 3.2 }, // contra-ataque depois do parry / esquiva perfeita
  dash: { window: 0.32, mult: 1.4, lunge: 7 },  // golpe logo depois da esquiva: investida
  perfectDodge: 0.16,                           // esquivar até esse tempo antes do golpe = esquiva perfeita
  chain: { window: 2.6, bonus: 0.02, max: 10 }, // combo de acertos: +2% de dano por acerto (até +20%)
  // POSTURA (equilíbrio) do inimigo: enche com defesas, choques de lâmina, parries e chutes. Cheia =
  // postura quebrada: ele fica aberto e o próximo golpe vira uma EXECUÇÃO.
  posture: { base: 55, hpK: 0.22, bossK: 1.5, regen: 13, delay: 1.7, hit: 0.45, blocked: 1.5, clash: 16, parry: 40, heavyParry: 58, kick: 24, riposte: 40, bind: 45, brokenT: 2.8 },
  exec: { range: 3.6, bossFrac: 0.15 },
  // TRAVAMENTO de lâminas: às vezes o choque vira um cabo de força — aperte atacar para empurrar
  bind: { chance: 0.2, dur: 2.6, tap: 0.17, push: [0.3, 0.5], disarm: 0.4 },
  disarm: 7,                                  // segundos desarmado (bate fraco, sem golpes pesados)
  // golpes direcionais: correndo para a frente = ESTOCADA; de lado = CORTE LARGO; para trás = CORTE RECUANDO
  dirAtk: { thrust: { mult: 1.25, range: 1.35, guard: 0.4 }, wide: { mult: 0.85 }, back: { mult: 1.05, hop: 5 } },
  dodge: { cost: 20, speed: 10, dur: 0.34, iframes: 0.28, cd: 0.5 }, // arranque que desacelera (~1,9 m)
  kick: { cost: 10, dur: 0.4, range: 1.9, dmg: 8, knock: 12, up: 4.2, breakStun: 1.3, stun: 0.9 }, // chute: quebra a guarda e ARREMESSA
  clash: { window: 0.14, recover: 0.42, guard: [0.5, 0.9] }, // depois do choque o inimigo fica em guarda (s)
  guardBreak: 2.4,                            // pesado na guarda: atordoado esse tempo (s)
  guard: { crack: 3, mult: 0.25 },            // 3 golpes leves seguidos na guarda quebram ela; cada um passa 25% do dano
  enemy: { recover: 0.3, heavyRecover: 0.55, lunge: 4.2, evade: 0.16 }, // ritmo dos inimigos
  crit: 2.2,
  swim: { drain: 5, idle: 2.5, dps: 4 },        // nadando: estamina/s (nadando / boiando parado) e vida/s sem fôlego
  tokens: 2,                                  // quantos inimigos podem atacar ao mesmo tempo
  tokenGap: [0.15, 0.45],                     // respiro (s) depois de um ataque antes do próximo inimigo começar
  // REVIDE: quem apanha `hits` golpes em `window` s não fica mais atordoado — revida com armadura
  breakout: { hits: 4, bossHits: 3, window: 1.8, armorT: 0.8 },
  // ARREMESSO (chute, golpe aéreo, fúria): voando a mais de `min` m/s ele bate em paredes e em outros
  fly: { min: 6, decay: 3.2, wallDmg: 10, wallStun: 1.4, strikeDmg: 7, strikeStun: 0.8 },
  // GOLPE AÉREO: atacar no ar cai rápido e esmaga com onda de choque ao tocar o chão
  plunge: { fall: -17, radius: 3.4, mult: 1.35, knock: 8, up: 3.2, stun: 0.9, cost: 6 },
  // FÚRIA: enche lutando; cheia, [R] solta `dur` s de golpes mais rápidos/fortes que atravessam guarda e armadura
  fury: { dur: 8, speed: 1.3, dmg: 1.4, leech: 1.5, decay: 5, idle: 5, blastR: 4.5,
    gain: { hit: 4, finisher: 8, heavy: 8, kick: 5, parry: 22, dodge: 16, kill: 12, fly: 10, plunge: 8, riposte: 12 } },
  // ESTILO: pontos por golpe (variar rende mais, repetir rende menos), cai com o tempo e ao apanhar
  style: { ranks: [['D', 'Desajeitado', 0], ['C', 'Certeiro', 45], ['B', 'Brutal', 110], ['A', 'Arrasador', 200], ['S', 'SELVAGEM', 320]],
    max: 420, decay: [4, 8, 12, 18, 26], idle: 1.5, hurt: 0.45, dmg: [0, 0.04, 0.08, 0.12, 0.18], fury: [1, 1.15, 1.3, 1.5, 1.8],
    pts: { light: 8, thrust: 10, finisher: 16, heavy: 18, kick: 12, plunge: 20, riposte: 26, exec: 34, parry: 22, dodge: 20, wall: 18, strike: 22, sea: 26, kill: 14, clash: 8, dash: 12, fury: 30, beat: 14, touche: 30, pistol: 16, guardbreak: 16 } },
};

// Repertório por tipo: wind = aviso (s), hits = golpes seguidos, heavy = pancada pesada.
// Golpes elaborados:
//   seq: [aviso do 2º, do 3º…] — combo com ritmo quebrado (um golpe rápido, uma pausa, outro rápido)
//   last: o último golpe do combo vira pancada pesada
//   feint: segura o braço armado esse tempo antes de soltar (golpe ATRASADO: quem defende cedo erra o parry)
//   dash: começa de longe (até alcance + dash m) e avança correndo durante o aviso (investida)
//   sweep: giro de 360° — acerta mesmo de lado/costas
//   unblock: IMBLOQUEÁVEL (aviso roxo ⚠): defender = guarda quebrada; só esquivando
//   shock: a pancada em área solta onda de choque no chão
const MOVES = {
  melee: [{ wind: 0.36, mult: 1, w: 3 }, { wind: 0.3, mult: 0.85, hits: 2, w: 2 }, { wind: 0.62, mult: 1.9, heavy: true, w: 1 }, { wind: 0.42, mult: 0.5, kick: true, w: 1 },
    { wind: 0.62, feint: 0.28, mult: 1.1, w: 1.2 }, { wind: 0.5, dash: 3.5, mult: 1, w: 1 }, { wind: 0.78, leap: 6, mult: 1.3, aoe: 2.4, shock: true, w: 1 }],
  rapido: [{ wind: 0.24, mult: 0.8, hits: 3, w: 3 }, { wind: 0.36, mult: 1.3, w: 1 }, { wind: 0.42, dash: 4.5, mult: 1, hits: 2, seq: [0.14], w: 2 }, { wind: 0.68, leap: 6.5, mult: 1.1, aoe: 2.2, shock: true, w: 1.2 }],
  pesado: [{ wind: 0.75, mult: 1.6, heavy: true, aoe: 3.0, shock: true, w: 2 }, { wind: 0.42, mult: 0.9, w: 1 }, { wind: 0.5, mult: 0.6, kick: true, w: 1 },
    { wind: 0.62, mult: 1.2, sweep: true, w: 1.5 }, { wind: 0.85, mult: 1.7, unblock: true, w: 1 }],
  escafandrista: [ // MINI CHEFE: âncora pesada, investida de escafandro e golpes que não dá para defender
    { wind: 0.75, mult: 1.5, heavy: true, aoe: 3.2, shock: true, w: 2 }, { wind: 0.45, mult: 0.9, hits: 3, seq: [0.3, 0.16], last: true, w: 2 },
    { wind: 0.5, mult: 0.6, kick: true, w: 1 }, { wind: 0.7, mult: 1.3, sweep: true, w: 1.5 }, { wind: 0.9, mult: 1.9, unblock: true, aoe: 2.8, shock: true, w: 1.2 },
    { wind: 0.65, dash: 5, mult: 1.3, w: 1.2 }, { wind: 0.85, feint: 0.4, mult: 1.6, heavy: true, w: 1 }],
  lanceiro: [{ wind: 0.45, mult: 1, w: 3 }, { wind: 0.35, mult: 0.8, hits: 2, w: 2 }, { wind: 0.7, mult: 1.6, heavy: true, w: 1 }, // estocadas de longe
    { wind: 0.55, dash: 4, mult: 1.25, w: 1.5 }, { wind: 0.55, mult: 0.9, sweep: true, w: 1 }],
  esquivo: [{ wind: 0.26, mult: 0.9, hits: 2, w: 3 }, { wind: 0.4, mult: 0.5, kick: true, w: 1 }, { wind: 0.3, mult: 0.8, hits: 3, seq: [0.34, 0.12], w: 1.5 }],
  duelista: [{ wind: 0.3, mult: 1, hits: 2, w: 3 }, { wind: 0.26, mult: 0.9, hits: 3, w: 2 }, { wind: 0.55, mult: 1.6, heavy: true, w: 1 },
    { wind: 0.58, feint: 0.32, mult: 1.2, w: 1.5 }, { wind: 0.28, mult: 0.9, hits: 3, seq: [0.14, 0.36], last: true, w: 1.5 }, { wind: 0.45, dash: 4, mult: 1, hits: 2, seq: [0.18], w: 1 }, { wind: 0.78, leap: 6, mult: 1.3, aoe: 2.4, shock: true, w: 1 }],
  mutante: [{ wind: 0.22, mult: 0.8, hits: 3, w: 3 }, { wind: 0.4, mult: 1.4, w: 1 }, { wind: 0.4, dash: 5, mult: 1.2, w: 2 }, { wind: 0.5, mult: 1, sweep: true, w: 1 }, { wind: 0.72, leap: 7, mult: 1.4, aoe: 2.6, shock: true, w: 1.5 }],
  ciborgue: [{ wind: 0.8, mult: 1.7, heavy: true, aoe: 3.2, shock: true, w: 2 }, { wind: 0.45, mult: 1, hits: 2, w: 2 }, { wind: 0.9, mult: 2, unblock: true, w: 1 }, { wind: 0.6, mult: 1.2, sweep: true, w: 1 }],
  // chefes da Leviatã: golpes próprios (as habilidades especiais ficam em bossskills.js)
  soldador: [{ wind: 0.5, mult: 1.2, hits: 2, w: 3 }, { wind: 0.8, mult: 1.9, heavy: true, aoe: 3.2, shock: true, w: 2 }, { wind: 0.45, mult: 0.7, kick: true, w: 1 },
    { wind: 0.45, mult: 1, hits: 4, seq: [0.2, 0.2, 0.42], last: true, w: 2 }, { wind: 0.9, mult: 2.1, unblock: true, w: 1.2 }, { wind: 0.65, mult: 1.3, sweep: true, w: 1.2 }],
  quimico: [{ wind: 0.34, mult: 0.9, hits: 3, w: 3 }, { wind: 0.4, mult: 0.6, kick: true, w: 2 }, { wind: 0.66, feint: 0.36, mult: 1.3, w: 1.5 }, { wind: 0.55, mult: 1, sweep: true, w: 1.5 }],
  perfurador: [{ wind: 0.95, mult: 2.0, heavy: true, aoe: 3.8, shock: true, w: 3 }, { wind: 0.55, mult: 1.1, hits: 2, w: 2 },
    { wind: 1.0, mult: 2.4, unblock: true, w: 1.5 }, { wind: 0.75, dash: 5.5, mult: 1.5, heavy: true, w: 1.5 }, { wind: 0.8, mult: 1.4, sweep: true, w: 1.2 }],
  faisca: [{ wind: 0.22, mult: 0.8, hits: 3, w: 3 }, { wind: 0.3, mult: 1.2, hits: 2, w: 2 }, { wind: 0.55, mult: 1.7, heavy: true, w: 1 },
    { wind: 0.36, dash: 6, mult: 1, hits: 3, seq: [0.12, 0.3], last: true, w: 2 }, { wind: 0.5, feint: 0.3, mult: 1.3, w: 1.2 }],
  pirata: [{ wind: 0.32, mult: 1, hits: 2, w: 3 }, { wind: 0.28, mult: 0.9, hits: 3, w: 1 }, { wind: 0.6, mult: 1.8, heavy: true, w: 1 }, { wind: 0.4, mult: 0.5, kick: true, w: 1.5 },
    { wind: 0.6, feint: 0.3, mult: 1.1, w: 1.2 }, { wind: 0.48, dash: 4, mult: 1.1, w: 1 }, { wind: 0.78, leap: 6, mult: 1.3, aoe: 2.4, shock: true, w: 1 }],
  fantasma: [{ wind: 0.36, mult: 1, w: 3 }, { wind: 0.3, mult: 0.85, hits: 2, w: 2 }, { wind: 0.6, feint: 0.35, mult: 1.1, w: 1.5 }],
};
const LIGHT_POSES = ['slashR', 'slashL', 'thrust', 'uppercut'];
const GUARD_CHANCE = { ciborgue: 0.5, mutante: 0, soldador: 0.35, quimico: 0.2, perfurador: 0.5, faisca: 0.3, lanceiro: 0.3, esquivo: 0.1, duelista: 0.45, melee: 0.4, pesado: 0.45, pirata: 0.5, rapido: 0.15, fantasma: 0.35, escafandrista: 0.35 };
const RIPOSTE_CHANCE = { lanceiro: 0.2, esquivo: 0.3, duelista: 0.7, melee: 0.3, pesado: 0.15, pirata: 0.55, rapido: 0.2, escafandrista: 0.2 }; // contra-ataque depois de defender
// gritos de duelo (aparecem às vezes quando o inimigo ataca ou perde a postura)
const BARKS = {
  pirata: ['Arrr!', 'Ao fundo do mar!', 'Rato de porão!', 'Pela bandeira negra!', 'Teu ouro é meu!'],
  duelista: ['En garde!', 'Lento demais!', 'Dance comigo!', 'Touché!', 'Ha! Previsível!'],
  fantasma: ['Ooooh…', 'Junte-se a nós…', 'O mar te chama…'],
  escafandrista: ['GLUB… GLUB…', 'O fundo… te espera…'],
  melee: ['Morre!', 'Essa ilha é nossa!', 'Vem!'], esquivo: ['Errou!', 'Por aqui!'], lanceiro: ['Fica longe!', 'Hah!'],
  soldador: ['Vou te soldar!'], perfurador: ['VRRRRR!'], faisca: ['Zzzap!', 'Rápido demais pra você!'], quimico: ['Respira fundo!'],
};
const BROKEN_BARKS = ['Argh!', 'Maldição!', 'Não…!', 'Ugh!'];
// HABILIDADE de duelo por tipo (0..1): quanto o inimigo lê e pune os seus hábitos —
// aparar golpes repetidos, fintar quando você defende cedo, segurar o golpe quando você esquiva
// cedo, interromper o pesado carregado de perto, punir golpe no vento e recuar depois de atacar.
const SKILL = { duelista: 1, faisca: 0.95, pirata: 0.8, escafandrista: 0.75, soldador: 0.75, esquivo: 0.7, quimico: 0.65, fantasma: 0.6, ciborgue: 0.55, perfurador: 0.55, lanceiro: 0.5, melee: 0.45, rapido: 0.4, pesado: 0.3, mutante: 0.3 };
const TACTIC = {
  parry: 0.13, parrySpam: 0.42, // chance de aparar (× habilidade): base + golpes leves repetidos no mesmo ritmo
  parryStun: 0.32,              // s cambaleando depois de ser aparado
  parryRiposte: 0.55,           // aviso do contra-golpe dele (dá para defender/esquivar se reagir rápido)
  mixup: 0.65,                  // chance de trocar o golpe por chute/imbloqueável quando você defende cedo
  readDodge: 0.55, readHold: 0.4, // segura o golpe (s) quando você esquiva cedo
  chargePunish: 0.7,            // interrompe o pesado carregado perto dele
  whiff: 0.75,                  // s para punir um golpe seu que pegou no vento
  backstep: 0.45,               // chance de recuar depois de atacar (os habilidosos)
};
const EVADE_CHANCE = { melee: 0.12, pesado: 0, pirata: 0.18, rapido: 0.3, faisca: 0.35, quimico: 0.15 }; // desviam do seu golpe

let bangTex = {}, starTex = null;
const _tdir = new THREE.Vector3();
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
    this.combo = 0; this.comboT = 0;
    this.holdT = 0; this.charging = false; this.holdArmed = false;
    this.buffer = 0;              // clique guardado: sai assim que o golpe atual terminar
    this.blocking = false; this.blockT = 0;
    this.dodge = null; this.iframes = 0; this.dodgeCd = 0;
    this.stunT = 0;
    this.pending = null;          // golpe do jogador esperando o momento do impacto
    this.swingPose = null;        // pose de 3ª pessoa do golpe atual
    this.tokens = new Set();
    this.nums = [];
    this.numLayer = document.getElementById('dmgNums');
    this.riposte = null;          // { t, e, kind } — contra-ataque liberado
    this.parryLock = 0;           // performance.now() até quando o parry fica travado (spam)
    this.dodgeEndAt = -1e9;
    this.chain = 0; this.chainT = 0; // combo de acertos
    this.bind = null;             // travamento de lâminas em andamento { e, t, push }
    this.hab = { atk: [], block: 0, dodge: [] }; // hábitos recentes do jogador (os inimigos leem)
    this.punish = null;           // { e, until } — inimigo autorizado a punir um golpe no vento
    this.threatEls = [];
    this.hudEl = document.getElementById('meleeHud');
    this.trail = new SwingTrail(G.scene, { refSpeed: 7, life: 0.16, strength: 0.55, baseFrac: 0.45 }); // rastro da arma na 3ª pessoa
    this.trailColor = 0xffffff;
    this.fury = 0; this.furyT = 0; this.combatT = 99; // fúria (0..100) e quanto tempo ainda dura
    this.style = { pts: 0, rank: 0, idle: 0, last: [] };
    this.plunge = null;           // golpe aéreo em andamento
    this.lock = null;             // trava suave da câmera no alvo { e, t }
    this.clock = 0;               // relógio do jogo (s) para o ritmo dos golpes
    this.readyAt = -9; this.pressAt = -9; this.mash = 0; this.stumbleNext = false; this.beats = 0; this.beatCued = true;
    this.hab.mash = [];           // cliques afobados recentes (os esgrimistas leem)
    this.pistol = { ready: true, t: 0 }; this.pistolAnim = null; // pederneira da mão esquerda
    this.cine = null; this.cineAt = -1e9; this.salute = null;   // finalização com câmera de cinema / saudação
    this.styleEl = document.createElement('div'); this.styleEl.id = 'styleHud';
    this.styleEl.innerHTML = '<b></b><span></span><i class="sb"><s></s></i><em class="fu"><s></s><u></u></em><i class="pi"></i>';
    this.cineBars = document.createElement('div'); this.cineBars.id = 'cineBars'; document.body.appendChild(this.cineBars); // barras de cinema
    this.furyFx = document.createElement('div'); this.furyFx.id = 'furyFx';
    { const hud = document.getElementById('hud'); if (hud) { hud.appendChild(this.furyFx); hud.appendChild(this.styleEl); } }
    setListener(G.camera);
  }

  get weapon() { const w = this.G.combat.weapon; return w && w.melee ? w : null; }
  spend(n) { this.stamina = Math.max(0, this.stamina - n * (this.G.survival ? this.G.survival.staminaMul : 1)); this.stamDelay = MELEE.stamina.delay; }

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
    const G = this.G, inp = G.input, pl = G.player, w = this.weapon;
    if (this.stamDelay > 0) this.stamDelay -= dt;
    else this.stamina = Math.min(MELEE.stamina.max, this.stamina + MELEE.stamina.regen * dt * (this.blocking ? 0.35 : 1) * (this.furyT > 0 ? 3 : 1));
    this.swimTick(dt);
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    this.hab.block = this.blocking ? Math.min(4, this.hab.block + dt) : Math.max(0, this.hab.block - dt * 0.5);
    this.updateThreats();
    this.iframes = Math.max(0, this.iframes - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.stunT = Math.max(0, this.stunT - dt);
    this.buffer = Math.max(0, this.buffer - dt);
    if (this.dodge) { this.dodge.t += dt; if (this.dodge.t >= MELEE.dodge.dur) { this.dodge = null; this.dodgeEndAt = performance.now(); } }
    if (this.riposte && (this.riposte.t -= dt) <= 0) this.riposte = null;
    if (this.chain && (this.chainT -= dt) <= 0) this.chain = 0;
    this.updateNums(dt);
    this.updateTrail(dt);
    this.updateHud();
    this.updateStyle(dt);
    this.clock += dt;
    this.updatePistol(dt);
    this.updateBeat();
    if (this.salute) { this.salute.t += dt; if (this.salute.t >= this.salute.dur) this.salute = null; }
    // finalização com câmera de cinema: o jogador só assiste (invulnerável)
    if (this.cine) {
      this.updateCine(dt);
      if (this.cine) { pl.speedMul = 0; this.blocking = false; this.cancelCharge(); this.buffer = 0; this.updateSparks(dt); if (this.swingPose) { this.swingPose.t += dt; if (this.swingPose.t >= this.swingPose.dur) this.swingPose = null; } return; }
    }

    const free = !G.build.active && !(G.naval && G.naval.manning) && !(G.tools && G.tools.menuOpen) && !G.interact.lootOpen && !pl.dead && !pl.downed && !pl.mantle && !pl.swimming && !(G.gfxMenu && G.gfxMenu.open) && !(G.keysMenu && G.keysMenu.open) && !G.bench;
    // esquiva (com qualquer arma) — cancela o golpe que ainda não acertou (finta) e a recuperação
    if (free && inp.act('dodge') && !this.dodge && this.dodgeCd <= 0 && this.stunT <= 0 && this.stamina >= MELEE.dodge.cost * 0.5) {
      this.spend(MELEE.dodge.cost);
      const [fx, fz] = pl.forward(), rx = Math.cos(pl.camYaw), rz = -Math.sin(pl.camYaw);
      const f = (inp.held('forward') ? 1 : 0) - (inp.held('back') ? 1 : 0), sd = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0);
      let dx = fx * f + rx * sd, dz = fz * f + rz * sd;
      if (!dx && !dz) { dx = -fx; dz = -fz; } // parado: pula para trás
      const l = Math.hypot(dx, dz); dx /= l; dz /= l;
      // cambalhota para frente/trás, passo lateral para os lados
      const along = dx * fx + dz * fz, side = dx * rx + dz * rz;
      const anim = Math.abs(along) >= Math.abs(side) ? 'roll' : 'sidestep';
      this.dodge = { vx: dx * MELEE.dodge.speed, vz: dz * MELEE.dodge.speed, t: 0, dur: MELEE.dodge.dur, anim, dir: anim === 'roll' ? Math.sign(along) || -1 : -Math.sign(side) || 1, side };
      this.iframes = MELEE.dodge.iframes; this.dodgeCd = MELEE.dodge.cd;
      this.hab.dodge.push(performance.now()); if (this.hab.dodge.length > 6) this.hab.dodge.shift();
      this.cancelCharge(); this.pending = null; G.combat.cooldown = 0; this.buffer = 0;
      if (G.viewmodel && pl.firstPerson) G.viewmodel.springs.kickRx.kick(1.5);
      if (G.vfx && pl.body.grounded) G.vfx.dust(pl.body.pos, 10); // poeira da esquiva
    }
    pl.dash = this.dodge;
    this.airT = pl.body.grounded || pl.swimming || pl.onLadder || pl.mantle ? 0 : (this.airT || 0) + dt; // no ar há quanto tempo (golpe aéreo)
    if (this.plunge) this.updatePlunge(dt); // golpe aéreo: caindo até tocar o chão
    this.updateLock(dt);
    // FÚRIA cheia: [R] (ou o botão FÚRIA no celular) solta
    if (free && w && inp.act('reload') && this.fury >= 100 && this.furyT <= 0 && !this.bind) this.activateFury();
    // carga máxima do pesado: brilho de faíscas na arma + som curto (solta agora!)
    if (this.charging && !this.chargeFull && this.holdT >= MELEE.heavy.maxCharge) {
      this.chargeFull = true;
      const [fx, fz] = pl.forward(), p = pl.body.pos;
      const at = new THREE.Vector3(p.x + fx * 0.35 + fz * 0.25, p.y + 1.75, p.z + fz * 0.35 - fx * 0.25);
      sfx.block(at);
      if (pl.firstPerson) { if (G.viewmodel) G.viewmodel.springs.kickRx.kick(-0.8); } // em 1ª pessoa as faíscas ficariam na cara da câmera
      else this.sparks(at, 10);
      if (G.events) G.events.shake = Math.max(G.events.shake, 0.06);
    }
    if (!this.charging) this.chargeFull = false;

    // pancada do jogador no momento certo da animação
    if (this.pending) {
      this.pending.t -= dt;
      if (this.pending.t <= 0) { const p = this.pending; this.pending = null; if (p.kick) this.kickStrike(p.magnet); else this.strike(p); }
    }
    if (this.swingPose) { this.swingPose.t += dt; if (this.swingPose.t >= this.swingPose.dur) this.swingPose = null; }
    this.updateSparks(dt);

    if (this.bind) { this.updateBind(dt, w, free); if (this.bind) { pl.speedMul = 0; this.blocking = false; return; } }
    if (!w || !free || this.stunT > 0) { this.blocking = false; this.cancelCharge(); pl.speedMul = this.stunT > 0 ? 0.3 : G.combat.weaponId === 'minigun' ? 0.72 : 1; return; } // minigun é pesada
    // PRECIPITADO: martelou o clique no meio do golpe — o combo quebra e o braço demora a voltar
    if (this.stumbleNext && !this.pending && G.combat.cooldown <= 0) {
      this.stumbleNext = false; this.combo = 0; this.comboT = 0; this.buffer = 0; this.mash = 0; this.beats = 0;
      G.combat.cooldown = MELEE.rhythm.lag; this.spend(5);
      if (performance.now() - (this.stumbleSaid || 0) > 1100) { this.stumbleSaid = performance.now(); this.say(pl.body.pos, 'PRECIPITADO', '#9fb4c8'); }
      if (G.viewmodel && pl.firstPerson) { G.viewmodel.springs.kickRx.kick(-1.4); G.viewmodel.springs.shakeR.kick(1.6); }
    }
    const ready = !this.pending && !this.dodge && G.combat.cooldown <= 0;
    // GOLPE AÉREO: atacar no ar (pulo, queda) — cai rápido e esmaga quem estiver embaixo
    if (this.airT > 0.1 && !this.plunge && !inp.mouse.right && inp.mouse.leftPressed && !this.pending && !this.dodge && G.combat.cooldown <= 0.15) this.startPlunge(w);
    if (this.plunge) { this.blocking = false; pl.speedMul = 1; return; }
    // PISTOLA DE PEDERNEIRA: segurando DEFENDER, o clique de ataque saca a pistola da mão esquerda
    // (vale mesmo sem fôlego para defender; cancela o golpe que ainda não acertou)
    if (inp.mouse.right && inp.mouse.leftPressed && !this.dodge) {
      if (this.pistol.ready && !this.pistolAnim) { this.pending = null; this.firePistol(); }
      else if (!this.pistol.ready && performance.now() - (this.pistolSaid || 0) > 900) { this.pistolSaid = performance.now(); this.say(pl.body.pos, `pistola recarregando… ${Math.ceil(this.pistol.t)} s`, '#c8b89a'); }
      this.buffer = 0;
    }
    // bloqueio (segurar mirar/bloquear). Bloquear antes do impacto cancela o próprio golpe (finta).
    const wantBlock = inp.mouse.right && !this.dodge && this.stamina > 0;
    if (wantBlock && this.pending && !this.pending.kick && this.pending.t > 0.03) {
      this.pending = null; this.swingPose = null; G.combat.cooldown = 0.12; this.spend(5);
      if (G.viewmodel) G.viewmodel.swingDur = 0;
      this.say(pl.body.pos, 'FINTA', '#c8d2da');
    }
    if (wantBlock && !this.blocking && !this.pending) { // começou a defender agora
      this.blockT = 0; this.parried = false;
      this.parryOk = performance.now() >= this.parryLock;
    }
    // soltou a defesa logo depois de apertar (sem ter feito parry) = tentativa errada: trava o parry um instante
    if (this.blocking && !wantBlock && !this.parried && this.blockT < 0.45) this.parryLock = performance.now() + MELEE.block.spamLock * 1000;
    this.blocking = wantBlock && !this.pending;
    if (this.blocking) { this.blockT += dt; this.cancelCharge(); this.buffer = 0; }

    // chute: quebra a guarda de quem está defendendo
    if (!this.blocking && inp.act('kick') && ready) this.kick();
    // ataque: o clique já golpeia (sem esperar soltar). Clicar durante um golpe guarda o próximo
    // do combo. Segurar o botão depois do golpe leve carrega o pesado; soltar descarrega.
    if (!this.blocking) {
      if (inp.mouse.leftPressed) this.press(); // ritmo: um clique por golpe, depois do acerto
      if (this.charging) {
        this.holdT += dt;
        if (!inp.mouse.left) { this.charging = false; this.attack(true, clamp(this.holdT / MELEE.heavy.maxCharge, 0, 1)); this.holdT = 0; }
      } else if (this.buffer > 0 && ready) {
        this.buffer = 0; this.attack(false, 0);
        this.holdArmed = inp.mouse.left; this.holdT = 0;
      } else if (this.holdArmed) {
        if (!inp.mouse.left) this.holdArmed = false;
        else if ((this.holdT += dt) >= MELEE.heavy.minHold && ready && this.stamina >= MELEE.heavy.cost * 0.6) {
          this.holdArmed = false; this.charging = true; this.holdT = 0;
        }
      }
    }
    pl.speedMul = this.blocking ? 0.45 : this.charging ? 0.55 : 1;
  }

  // ---------- golpe aéreo ----------
  startPlunge(w) {
    const G = this.G, pl = G.player, b = pl.body;
    this.plunge = { t: 0, w, y0: b.pos.y };
    this.spend(MELEE.plunge.cost); this.cancelCharge(); this.buffer = 0; this.pending = null;
    b.vel.y = Math.min(b.vel.y, -4);
    // puxa a queda na direção do inimigo mais perto à frente
    const near = this.targets(7, 0.3).filter((t) => !t.e.creature).sort((a, c) => a.d - c.d)[0];
    if (near) {
      const v = clamp((near.d - 1) * 2.6, 0, 9);
      b.vel.x = near.dx / near.d * v; b.vel.z = near.dz / near.d * v; pl.yaw = Math.atan2(near.dx, near.dz); this.setLock(near.e);
    }
    G.combat.cooldown = 9; G.combat.swing = G.combat.swingDuration = 0.5;
    this.swingPose = { pose: 'slam', t: 0, dur: 99 }; // braços lá em cima até tocar o chão
    if (pl.firstPerson && G.viewmodel) G.viewmodel.onSwing(w, 'overhead', 0.5);
    this.setTrailColor(this.furyT > 0 ? 0xff5a2a : 0xffc070);
    sfx.swing(b.pos, true);
  }
  updatePlunge(dt) {
    const G = this.G, pl = G.player, b = pl.body, P = this.plunge;
    P.t += dt;
    if (pl.swimming || pl.dead || pl.downed || pl.onLadder || P.t > 2.5) { this.plunge = null; this.swingPose = null; G.combat.cooldown = 0.2; return; }
    if (b.grounded) { this.plungeImpact(); return; }
    b.vel.y = Math.min(b.vel.y - 30 * dt, -6, b.vel.y); if (b.vel.y < MELEE.plunge.fall) b.vel.y = MELEE.plunge.fall;
    this.swingPose.t = 0;
    const vm = G.viewmodel; if (vm && pl.firstPerson && vm.swingDur > 0) vm.swingT = Math.min(vm.swingT, vm.swingDur * 0.3); // arma erguida
  }
  plungeImpact() {
    const G = this.G, pl = G.player, pp = pl.body.pos, P = this.plunge, w = P.w, fury = this.furyT > 0;
    this.plunge = null;
    const drop = Math.max(0, P.y0 - pp.y), pw = 1 + Math.min(0.6, drop * 0.15), Rr = MELEE.plunge.radius * (0.9 + 0.1 * pw);
    let hits = 0, kills = 0, lastKilled = null;
    for (const e of G.enemies.list) {
      if (e.state === 'dead' || e.creature) continue;
      const dx = e.body.pos.x - pp.x, dz = e.body.pos.z - pp.z, d = Math.hypot(dx, dz) || 0.01;
      if (d - (e.def.hitR || 0) > Rr || Math.abs(e.body.pos.y - pp.y) > 2.2) continue;
      if (G.colliders.segmentBlocked(pp.x, pp.y + 0.8, pp.z, e.body.pos.x, e.body.pos.y + 0.8, e.body.pos.z)) continue;
      hits++;
      const fall = 1 - 0.45 * clamp(d / Rr, 0, 1);
      const dmg = Math.round(G.combat.dmgOf(w) * MELEE.plunge.mult * pw * fall * G.survival.dmgMul * (1 + MELEE.style.dmg[this.style.rank]) * (fury ? MELEE.fury.dmg : 1));
      G.enemies.damage(e, dmg);
      if (e.state === 'dead') { kills++; lastKilled = e; this.fling(e, dx / d, dz / d, 7); }
      else {
        this.addPosture(e, dmg * MELEE.posture.hit * 1.4);
        if (!e.def.boss && G.enemies.knockDown(e, 1.1)) { this.staggerEnemy(e, 1.1); e.hitsTaken = []; }
        else this.hitstunEnemy(e, e.def.boss ? 0.35 : MELEE.plunge.stun);
        this.launch(e, dx / d, dz / d, MELEE.plunge.knock * fall, MELEE.plunge.up);
      }
      this.num(e.body.pos, dmg, '#ffb347', 'ESMAGOU');
    }
    if (G.vfx) {
      G.vfx.shock({ x: pp.x, y: pp.y, z: pp.z }, fury ? 0xff6a3a : 0xe8d2a0, Rr * 1.7);
      G.vfx.dust(pp, 22, 0xcbbf9e, 4); G.vfx.ring({ x: pp.x, y: pp.y + 0.05, z: pp.z }, { color: 0xffd27a, from: 0.4, to: Rr * 1.2, life: 0.35, opacity: 0.7 });
    }
    sfx.kick(pp); sfx.hit(pp, true); if (hits) sfx.guardBreak(pp);
    G.hitStop = hits ? 0.1 : 0.04;
    if (G.events) G.events.shake = Math.max(G.events.shake, hits ? 0.6 : 0.35);
    if (pl.punchFov) pl.punchFov(hits ? -6 : -3);
    const vm = G.viewmodel; if (vm && pl.firstPerson) { vm.swingT = vm.swingDur * 0.4; vm.onMeleeHit(hits ? 2.2 : 1.2); }
    this.swingPose = { pose: 'slam', t: 0.15, dur: 0.5 };
    G.combat.cooldown = 0.3;
    if (hits) { this.gainFury(MELEE.fury.gain.plunge * Math.min(3, hits)); this.addStyle('plunge'); this.chain += hits; this.chainT = MELEE.chain.window; this.combatT = 0; }
    if (kills) this.onKills(kills, lastKilled, true);
    if (w.tool === 'martelo' && G.naval) G.naval.hammer();
  }

  // ---------- trava suave da câmera no alvo ----------
  // Depois de golpear/chutar alguém, a câmera acompanha esse inimigo por um instante (no celular
  // bem mais forte: girar a câmera com o dedo no meio da luta é difícil). Mexer a câmera solta.
  setLock(e) { if (e && !e.creature) this.lock = { e, t: 1.6 }; }
  updateLock(dt) {
    const G = this.G, L = this.lock, pl = G.player, inp = G.input;
    if (!L) return;
    L.t -= dt;
    const e = L.e, pp = pl.body.pos;
    if (L.t <= 0 || !e || e.state === 'dead' || !this.weapon || pl.dead || G.naval && G.naval.manning) { this.lock = null; return; }
    const dx = e.body.pos.x - pp.x, dz = e.body.pos.z - pp.z, d = Math.hypot(dx, dz);
    if (d > 7 || d < 0.4) { if (d > 7) this.lock = null; return; }
    const touch = document.body.classList.contains('touch');
    const manual = Math.abs(inp.mouse.dx) + Math.abs(inp.mouse.dy) > 2;
    if (manual) { L.t = Math.min(L.t, 0.25); return; }
    const want = Math.atan2(-dx, -dz), rate = touch ? 7 : (G.combat.swing > 0 || this.pending ? 4 : 1.5);
    pl.camYaw = lerpAngle(pl.camYaw, want, Math.min(1, rate * dt));
  }

  // ---------- fúria ----------
  gainFury(n) {
    if (this.furyT > 0 || !(n > 0)) return;
    const was = this.fury;
    this.fury = Math.min(100, this.fury + n * MELEE.style.fury[this.style.rank]);
    this.combatT = 0;
    if (was < 100 && this.fury >= 100) {
      const touch = document.body.classList.contains('touch');
      this.say(this.G.player.body.pos, touch ? 'FÚRIA PRONTA — toque FÚRIA' : `FÚRIA PRONTA — [${keyOf('reload')}]`, '#ff7a3a', true);
      sfx.glint(this.G.player.body.pos);
    }
  }
  activateFury() {
    const G = this.G, pl = G.player, pp = pl.body.pos, F = MELEE.fury;
    this.fury = 0; this.furyT = F.dur; this.combatT = 0;
    this.stamina = MELEE.stamina.max;
    document.body.classList.add('fury');
    this.say(pp, 'FÚRIA!', '#ff5b2b', true);
    sfx.riposte(pp); sfx.guardBreak(pp);
    G.slowMo = 0.35; G.slowMoScale = 0.3; G.hitStop = 0.08;
    if (pl.punchFov) pl.punchFov(-8);
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.5);
    if (G.vfx) { // em 1ª pessoa as faíscas saem à frente (no corpo elas nasciam dentro da câmera)
      G.vfx.ring({ x: pp.x, y: pp.y + 0.05, z: pp.z }, { color: 0xff5a2a, from: 0.5, to: F.blastR * 1.6, life: 0.45, opacity: 0.8 });
      const [fx, fz] = pl.forward(), o = pl.firstPerson ? 2 : 0;
      G.vfx.sparks({ x: pp.x + fx * o, y: pp.y + (pl.firstPerson ? 0.4 : 1), z: pp.z + fz * o }, 24, 0xff8a3a, 8, 0.5);
    }
    // o grito da fúria empurra quem estiver em volta
    for (const e of G.enemies.list) {
      if (e.state === 'dead' || e.creature) continue;
      const dx = e.body.pos.x - pp.x, dz = e.body.pos.z - pp.z, d = Math.hypot(dx, dz) || 0.01;
      if (d > F.blastR || Math.abs(e.body.pos.y - pp.y) > 2.2) continue;
      G.enemies.damage(e, 10);
      if (e.state === 'dead') { this.fling(e, dx / d, dz / d, 7); continue; }
      this.hitstunEnemy(e, e.def.boss ? 0.4 : 1);
      this.launch(e, dx / d, dz / d, 9 * (1 - 0.4 * d / F.blastR), 3.2);
    }
    this.addStyle('fury');
  }

  // ---------- estilo ----------
  // Pontos por golpe: variar (um golpe diferente dos 2 últimos) rende 1,6×, repetir rende 0,7×.
  addStyle(kind) {
    const S = MELEE.style, st = this.style, base = S.pts[kind] || 8;
    const fresh = !st.last.includes(kind);
    st.pts = Math.min(S.max, st.pts + base * (fresh ? 1.6 : 0.7));
    st.last.push(kind); if (st.last.length > 2) st.last.shift();
    st.idle = 0;
  }
  // levou dano: o estilo despenca (e a fúria para de esperar)
  onPlayerHurt(n) {
    if (n < 3) return;
    const st = this.style;
    st.pts *= MELEE.style.hurt; st.idle = 0; this.combatT = 0;
  }
  updateStyle(dt) {
    const S = MELEE.style, st = this.style, F = MELEE.fury;
    this.combatT += dt;
    if ((st.idle += dt) > S.idle) st.pts = Math.max(0, st.pts - S.decay[st.rank] * dt);
    let r = 0; for (let i = 0; i < S.ranks.length; i++) if (st.pts >= S.ranks[i][2]) r = i;
    const up = r > st.rank; st.rank = r;
    if (this.furyT > 0) {
      this.furyT -= dt;
      if (this.furyT <= 0) { this.furyT = 0; document.body.classList.remove('fury'); this.say(this.G.player.body.pos, 'a fúria passou', '#e8b090'); }
    } else if (this.combatT > F.idle && this.fury > 0 && this.fury < 100) this.fury = Math.max(0, this.fury - F.decay * dt);
    // HUD: letra do estilo + barra até o próximo + barra da fúria
    const el = this.styleEl; if (!el) return;
    const pi = this.pistol, show = !!this.weapon && this.G.started && (st.pts > 1 || this.fury > 0 || this.furyT > 0 || !pi.ready || this.combatT < 6);
    const [L, name, min] = S.ranks[r], next = S.ranks[r + 1], k = next ? (st.pts - min) / (next[2] - min) : Math.min(1, (st.pts - min) / (S.max - min));
    const fk = this.furyT > 0 ? this.furyT / F.dur : this.fury / 100, ready = this.fury >= 100 && this.furyT <= 0;
    const key = `${show ? 1 : 0}${L}${Math.round(k * 40)}${Math.round(fk * 60)}${ready ? 1 : 0}${this.furyT > 0 ? 1 : 0}${pi.ready ? 'P' : Math.ceil(pi.t)}`;
    if (key === this.styleKey) return;
    this.styleKey = key;
    el.className = (show ? 'on ' : '') + 'r' + L + (ready ? ' ready' : '') + (this.furyT > 0 ? ' active' : '') + (up ? ' up' : '');
    if (up) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
    el.children[0].textContent = L; el.children[1].textContent = name;
    el.children[2].firstChild.style.width = `${Math.round(clamp(k, 0, 1) * 100)}%`;
    el.children[3].firstChild.style.width = `${Math.round(clamp(fk, 0, 1) * 100)}%`;
    const touch = document.body.classList.contains('touch');
    el.children[3].lastChild.textContent = this.furyT > 0 ? 'FÚRIA!' : ready ? (touch ? 'FÚRIA PRONTA' : `FÚRIA [${keyOf('reload')}]`) : 'fúria';
    el.children[4].textContent = pi.ready ? 'pistola ✓' : `pistola ${Math.ceil(pi.t)} s`;
    el.children[4].className = 'pi' + (pi.ready ? ' ok' : '');
  }

  // ---------- ritmo de esgrima ----------
  // Um clique por golpe: antes do acerto ele não é guardado (afobado); depois do acerto guarda o próximo.
  // Regra: UM clique por golpe. Clicou antes do acerto = guarda o próximo, mas sem bônus de ritmo.
  // Clicou de novo no mesmo golpe (martelando) = PRECIPITADO no fim dele.
  press() {
    const G = this.G, R = MELEE.rhythm;
    const busy = !!this.pending || G.combat.cooldown > 0;
    if (!busy) { this.buffer = 0.15; this.pressAt = this.clock; return; }
    if (this.buffer > 0) { this.noteMash(); this.stumbleNext = true; return; } // segundo clique no mesmo golpe
    this.buffer = G.combat.cooldown + R.after + 0.05;
    if (this.pending && !this.pending.kick) { this.pressAt = -99; this.noteMash(); return; } // antes de acertar: afobado (sem ritmo)
    this.pressAt = this.clock;
  }
  noteMash() {
    this.mash++;
    const t = performance.now(); this.hab.mash.push(t); if (this.hab.mash.length > 8) this.hab.mash.shift();
  }
  // 0..1: quanto o jogador anda martelando o clique (os esgrimistas leem isso e levantam a guarda)
  mashScore() { const now = performance.now(); return clamp(this.hab.mash.filter((t) => now - t < 2500).length / 4, 0, 1); }
  // o anel da mira pisca quando abre a janela do próximo golpe no ritmo
  updateBeat() {
    if (this.beatCued || !this.combo || !this.weapon || this.clock < this.readyAt - MELEE.rhythm.before) return;
    this.beatCued = true;
    const xh = this._xh || (this._xh = document.getElementById('crosshair'));
    if (xh) { xh.classList.remove('beat'); void xh.offsetWidth; xh.classList.add('beat'); }
  }

  // ---------- EM GUARDA (esgrima) ----------
  breakEngarde(e) {
    this.staggerEnemy(e, MELEE.engarde.breakStun);
    this.say(e.body.pos, 'GUARDA QUEBRADA', '#ffd166', true);
    sfx.guardBreak(e.body.pos);
    this.addStyle('guardbreak'); this.gainFury(6);
  }

  // ---------- pistola de pederneira (mão esquerda) ----------
  // Defendendo + atacar: a mão esquerda sobe com a pistola e dispara (um tiro, recarga lenta).
  // De perto (À QUEIMA-ROUPA) arremessa e quebra guarda/EM GUARDA/armadura; de longe só atordoa.
  firePistol() {
    const G = this.G, pl = G.player, P = MELEE.pistol;
    this.pistol.ready = false; this.pistol.t = P.reload;
    this.pistolAnim = { t: 0, dur: P.dur, fired: false, raise: P.raise };
    G.combat.cooldown = Math.max(G.combat.cooldown, 0.4);
    this.swingPose = { pose: 'pistolL', t: 0, dur: P.dur };
    const t = this.pistolTarget(); if (t) { pl.yaw = Math.atan2(t.dx, t.dz); this.setLock(t.e); }
    sfx.click(pl.body.pos, 0.9); // cão da pederneira armando
  }
  pistolTarget() {
    const G = this.G, P = MELEE.pistol, pl = G.player, p = pl.body.pos, [fx, fz] = pl.forward();
    let best = null, bs = Infinity;
    for (const e of G.enemies.list) {
      if (e.state === 'dead' || !e.body) continue;
      const dx = e.body.pos.x - p.x, dz = e.body.pos.z - p.z, d = Math.hypot(dx, dz) || 0.01;
      if (d > P.range || Math.abs(e.body.pos.y - p.y) > 3) continue;
      const locked = this.lock && this.lock.e === e, c = (dx * fx + dz * fz) / d;
      if (c < (locked ? 0.3 : P.cone)) continue;
      if (G.colliders.segmentBlocked(p.x, p.y + 1.3, p.z, e.body.pos.x, e.body.pos.y + 1.1, e.body.pos.z)) continue;
      const sc = d * (1.25 - c) - (locked ? 2 : 0);
      if (sc < bs) { bs = sc; best = { e, dx, dz, d }; }
    }
    return best;
  }
  updatePistol(dt) {
    const P = MELEE.pistol, pi = this.pistol;
    if (!pi.ready) { pi.t -= dt; if (pi.t <= 0) { pi.ready = true; pi.t = 0; if (this.weapon) sfx.click(this.G.player.body.pos, 1.3); } }
    const a = this.pistolAnim; if (!a) return;
    a.t += dt;
    if (!a.fired && a.t >= P.raise) { a.fired = true; this.pistolShot(); }
    if (a.t >= a.dur) this.pistolAnim = null;
  }
  pistolShot() {
    const G = this.G, P = MELEE.pistol, pl = G.player, p = pl.body.pos, [fx, fz] = pl.forward();
    const rx = Math.cos(pl.camYaw), rz = -Math.sin(pl.camYaw), f = pl.firstPerson ? 1.1 : 0.75;
    const muzzle = new THREE.Vector3(p.x + fx * f - rx * 0.22, p.y + 1.3, p.z + fz * f - rz * 0.22);
    const t = this.pistolTarget();
    let to;
    if (t) {
      const e = t.e, close = t.d <= P.close, nx = t.dx / t.d, nz = t.dz / t.d, ms = e.m || (e.m = { state: 'idle', t: 0 });
      to = new THREE.Vector3(e.body.pos.x, e.body.pos.y + 1.1 * ((e.def && e.def.scale) || 1), e.body.pos.z);
      const dmg = Math.round(P.dmg * (close ? P.closeMult : 1) * G.survival.dmgMul * (this.furyT > 0 ? MELEE.fury.dmg : 1));
      let label = close ? 'À QUEIMA-ROUPA' : 'BANG!';
      if (!e.creature && (ms.state === 'engarde' || ms.state === 'guard')) { this.breakEngarde(e); label = 'GUARDA ESTOURADA'; }
      if (!e.creature) e.armorT = 0;
      G.enemies.damage(e, dmg);
      if (e.state === 'dead') { this.fling(e, nx, nz, close ? 9 : 5); this.onKills(1, e, true); }
      else if (!e.creature) {
        if (close) { this.hitstunEnemy(e, e.def.boss ? 0.4 : P.stun); this.launch(e, nx, nz, P.launch, P.up); }
        else { this.hitstunEnemy(e, e.def.boss ? 0.2 : P.farStun); this.knockEnemy(e, nx * 3, nz * 3); }
        e.hitsTaken = [];
      }
      this.num(e.body.pos, dmg, '#ffd090', label);
      if (G.vfx) G.vfx.sparks(to, 10, 0xffc070, 5, 0.35);
      this.gainFury(6); this.addStyle('pistol'); this.combatT = 0;
    } else to = new THREE.Vector3(muzzle.x + fx * P.range, muzzle.y, muzzle.z + fz * P.range);
    if (G.combat.tracer) G.combat.tracer(muzzle, to, 0xffd090);
    sfx.gun(muzzle, 'shotgun');
    if (G.vfx) {
      G.vfx.flash(muzzle, { color: 0xffd27a, size: 1.5, life: 0.12 });
      G.vfx.dust(muzzle, 18, 0xb0aca4, 1.2); // fumaça grossa da pólvora negra
      G.vfx.sparks(muzzle, 8, 0xffb060, 4, 0.25);
    }
    G.hitStop = Math.max(G.hitStop || 0, t ? 0.07 : 0.03);
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.3);
    if (pl.punchFov) pl.punchFov(-3.5);
    if (G.viewmodel && pl.firstPerson && G.viewmodel.onPistol) G.viewmodel.onPistol();
  }

  // ---------- cinema ----------
  // A EXECUÇÃO (postura quebrada) vira uma cena: a câmera sai do corpo e filma de lado, em câmera lenta,
  // com barras de cinema, e o jogador faz um golpe coreografado (estocada que atravessa, giro ou chute
  // para fora da jangada). O último inimigo da luta (e às vezes um golpe forte que mata) ganha câmera de morte.
  cineOn() { const gs = this.G.gfx && this.G.gfx.settings; return !gs || gs.cine !== false; }
  startCine(e, kind) {
    const G = this.G, pl = G.player, pp = pl.body.pos, ep = e.body.pos, C = MELEE.cine;
    const dx = ep.x - pp.x, dz = ep.z - pp.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
    let move = null, impact = 0;
    if (kind === 'exec') {
      const onRaft = e.pirate && e.state === 'boarded';
      move = onRaft && Math.random() < 0.55 ? 'kick' : Math.random() < 0.5 ? 'stab' : 'spin';
      const want = move === 'kick' ? 1.3 : 1.5; // encosta no inimigo: a cena precisa dos dois juntos
      if (d > want) { pp.x = ep.x - nx * want; pp.z = ep.z - nz * want; }
      pl.yaw = Math.atan2(nx, nz); e.yaw = Math.atan2(-nx, -nz);
      this.pending = null; this.riposte = null; this.combo = 0;
      const ms = e.m || (e.m = {}); Object.assign(ms, { state: 'stagger', t: 9, move: null, hit: 0 }); this.setTell(e, null);
      e.knock = null; e.downT = 0;
      const dur = move === 'spin' ? 0.62 : move === 'kick' ? 0.45 : 0.55;
      impact = move === 'spin' ? 0.33 : move === 'kick' ? 0.19 : 0.24;
      this.swingPose = { pose: move === 'stab' ? 'thrust' : move, t: 0, dur };
    }
    // os outros param de atacar durante a cena
    for (const o of G.enemies.list) {
      if (o === e || !o.m || (o.m.state !== 'windup' && o.m.state !== 'strike')) continue;
      Object.assign(o.m, { state: 'idle', t: 0, move: null, hit: 0 }); this.setTell(o, null);
      if (o.m.token) { this.tokens.delete(o); o.m.token = false; }
      o.cd = Math.max(o.cd || 0, 1);
    }
    const side = Math.random() < 0.5 ? 1 : -1;
    this.cine = { e, kind, move, impact, t0: performance.now(), t: 0, gt: 0, dur: kind === 'exec' ? C.exec : C.kill, side, hit: kind !== 'exec',
      a0: side * (1.0 + Math.random() * 0.35), a1: side * (0.35 + Math.random() * 0.25), nx, nz };
    this.cineAt = performance.now();
    document.body.classList.add('cine');
    if (kind === 'exec') { this.say(pp, 'FINALIZAÇÃO', '#ff7a4a', true); sfx.swing(pp, true); }
  }
  updateCine(dt) {
    const G = this.G, c = this.cine, pl = G.player;
    c.t = (performance.now() - c.t0) / 1000; c.gt += dt;
    // câmera lenta: devagar até o impacto, quase parando logo depois, e solta no fim
    const slow = c.kind === 'exec' ? (!c.hit ? 0.45 : c.gt - c.hitAt < 0.22 ? 0.18 : 0.45) : (c.t < 0.7 ? 0.25 : 0.55);
    G.slowMo = 0.2; G.slowMoScale = slow;
    // o golpe acontece no tempo do jogo (aparelho lento demora mais quadros, mas o golpe sempre sai)
    if (c.kind === 'exec' && !c.hit && (c.gt >= c.impact || c.t > c.dur * 1.6)) { c.hit = true; c.hitAt = c.gt; this.cineImpact(); }
    const done = c.kind === 'exec' ? c.hit && ((c.gt - c.hitAt >= 0.3 && c.t >= c.dur) || c.t >= c.dur * 2.4) : c.t >= c.dur;
    if (done || pl.dead) this.endCine();
  }
  cineImpact() {
    const G = this.G, c = this.cine, e = c.e, w = this.weapon || G.combat.weapon;
    const ep = e.body.pos, at = new THREE.Vector3(ep.x - c.nx * 0.3, ep.y + 1.2, ep.z - c.nz * 0.3);
    e.brokenT = 0;
    const dmg = Math.max((w && w.melee ? G.combat.dmgOf(w) : 30) * 4, e.hp + 1);
    G.enemies.damage(e, Math.round(dmg));
    // o corpo voa conforme o golpe: estocada empurra para trás, giro joga de lado, chute arremessa longe
    const sx = -c.nz * c.side, sz = c.nx * c.side;
    if (c.move === 'kick') this.fling(e, c.nx, c.nz, 11);
    else if (c.move === 'spin') this.fling(e, c.nx * 0.5 + sx * 0.85, c.nz * 0.5 + sz * 0.85, 7);
    else this.fling(e, c.nx, c.nz, 4.5);
    if (e.fling) e.fling.vy += c.move === 'kick' ? 3 : 1;
    sfx.riposte(at); sfx.hit(at, true);
    if (G.vfx) { G.vfx.slash(at, c.nx, c.nz, e.def.cor || 0xaa3333, 2.4); G.vfx.sparks(at, 18, 0xffd27a, 7, 0.5); G.vfx.flash(at, { color: 0xfff0c0, size: 1.4, life: 0.15 }); }
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.45);
    this.num(ep, Math.round(dmg), '#ff7a4a', 'EXECUÇÃO');
    this.gainFury(MELEE.fury.gain.kill); this.addStyle('exec');
    this.chain++; this.chainT = MELEE.chain.window;
    if (G.hud.flash) G.hud.flash('parry');
    if (c.move !== 'kick') this.swingPose = { pose: 'salute', t: 0.25, dur: 1.0 }; // e já gira a espada no fim da cena
  }
  // câmera de cinema: de lado, girando devagar em volta da cena e chegando mais perto
  cineCamera(cam) {
    const c = this.cine; if (!c) return false;
    const G = this.G, pl = G.player, pp = pl.body.pos, ep = c.e.body.pos;
    const u = clamp(c.t / c.dur, 0, 1), k = u * u * (3 - 2 * u);
    const exec = c.kind === 'exec';
    const mx = exec ? (pp.x + ep.x) / 2 : ep.x * 0.7 + pp.x * 0.3, mz = exec ? (pp.z + ep.z) / 2 : ep.z * 0.7 + pp.z * 0.3;
    const my = Math.min(pp.y, ep.y) + 1.05;
    const ang = c.a0 + (c.a1 - c.a0) * k, ca = Math.cos(ang), sa = Math.sin(ang);
    const px = -c.nz, pz = c.nx; // perpendicular ao eixo da luta, girando em direção ao eixo
    const dx = px * ca + c.nx * sa, dz = pz * ca + c.nz * sa;
    let R = (exec ? 3.4 : 4) - 0.8 * k;
    const h = 0.7 - 0.35 * k;
    const origin = this._co || (this._co = new THREE.Vector3()), dir = this._cd || (this._cd = new THREE.Vector3());
    origin.set(mx, my, mz); dir.set(dx, h / R, dz).normalize();
    pl.ray.set(origin, dir); pl.ray.far = R + 0.3;
    const hit = pl.ray.intersectObjects(G.solids, false)[0];
    if (hit) R = Math.max(1.1, hit.distance - 0.3);
    cam.position.copy(origin).addScaledVector(dir, R);
    cam.up.set(0, 1, 0);
    cam.lookAt(mx, my + 0.05, mz);
    cam.rotateZ(c.side * 0.05 * (1 - k)); // leve inclinação de câmera na mão
    cam.fov = 52 - 8 * k; cam.updateProjectionMatrix();
    c.focus = R; // foco da profundidade de campo nos personagens
    if (!c.cut) { c.cut = true; if (G.gfx && G.gfx.cut) G.gfx.cut(); } // corte seco para a câmera de cinema
    return true;
  }
  endCine() {
    const G = this.G, c = this.cine, pl = G.player; if (!c) return;
    this.cine = null; this.cineAt = performance.now();
    document.body.classList.remove('cine');
    if (c.e.state !== 'dead' && c.e.m) c.e.m.t = Math.min(c.e.m.t, 0.4);
    G.slowMo = 0; G.hitStop = 0;
    this.swingPose = null; G.combat.cooldown = 0.15;
    pl.camYaw = Math.atan2(-c.nx, -c.nz); // volta olhando para onde a cena aconteceu
    if (G.gfx && G.gfx.cut) G.gfx.cut();
    if (!this.enemiesNear(9)) this.startSalute(); // acabou a luta: saudação de esgrimista
  }
  enemiesNear(r) {
    const pp = this.G.player.body.pos;
    return this.G.enemies.list.some((e) => e.state !== 'dead' && !e.creature && Math.hypot(e.body.pos.x - pp.x, e.body.pos.z - pp.z) < r && ['chase', 'attack', 'boarded', 'retreat'].includes(e.state));
  }
  // saudação de esgrimista: espada na frente do rosto e um floreio para baixo
  startSalute() {
    const G = this.G, pl = G.player, w = this.weapon; if (!w || w.tool) return;
    this.salute = { t: 0, dur: 1.15 };
    this.swingPose = { pose: 'salute', t: 0, dur: 1.15 };
    if (pl.firstPerson && G.viewmodel) G.viewmodel.onSwing(w, 'salute', 1.15);
    G.combat.cooldown = Math.max(G.combat.cooldown, 0.3);
  }

  cancelCharge() { this.holdT = 0; this.charging = false; this.holdArmed = false; }

  attack(heavy, charge) {
    const G = this.G, w = this.weapon, pl = G.player;
    if (!w) return;
    const cfg = heavy ? MELEE.heavy : MELEE.light;
    if (this.stamina < cfg.cost * 0.4) { if (performance.now() - (this.tiredSaid || 0) > 1200) { this.tiredSaid = performance.now(); this.say(pl.body.pos, 'SEM FÔLEGO', '#9fb4c8'); } return; }
    // contra-ataque liberado (parry/esquiva perfeita) ou golpe logo depois da esquiva
    // postura quebrada por perto: o golpe vira EXECUÇÃO (vale até para o golpe pesado)
    const ex = this.execTarget();
    if (ex) { // EXECUÇÃO: nos comuns vira uma cena de cinema; nos chefes, o golpe direto
      if (!ex.e.def.boss && !ex.e.replica && this.cineOn()) return this.startCine(ex.e, 'exec');
      return this.special(w, { kind: 'exec', e: ex.e }, false);
    }
    const rip = !heavy && this.riposte ? this.riposte : null;
    const dash = !heavy && !rip && performance.now() - this.dodgeEndAt < MELEE.dash.window * 1000;
    if (rip || dash) return this.special(w, rip, dash);
    this.spend(cfg.cost);
    if (!heavy) { this.hab.atk.push(performance.now()); if (this.hab.atk.length > 6) this.hab.atk.shift(); }
    const step = heavy ? 0 : this.combo, fury = this.furyT > 0, Rh = MELEE.rhythm;
    // NO RITMO: clicou perto do instante em que este golpe liberou
    const beat = !heavy && step > 0 && this.pressAt - this.readyAt >= -Rh.before && this.pressAt - this.readyAt <= Rh.after;
    this.beats = step === 0 ? 0 : beat ? this.beats + 1 : this.beats;
    if (beat) { this.stamina = Math.min(MELEE.stamina.max, this.stamina + Rh.stamina); this.addStyle('beat'); }
    this.mash = 0; this.stumbleNext = false; this.beatCued = false;
    const spd = (fury ? MELEE.fury.speed : 1) / (beat ? Rh.speed : 1);
    const mult = (heavy ? MELEE.heavy.mult[0] + (MELEE.heavy.mult[1] - MELEE.heavy.mult[0]) * charge : MELEE.light.combo[step]) * (beat ? Rh.dmg : 1);
    const finisher = !heavy && step === 3;
    this.combo = heavy ? 0 : (step + 1) % 4; this.comboT = MELEE.light.window;
    // combo de 4: corte, revés, estocada rápida e um final que derruba (giro ou de baixo para cima)
    // golpe com um leve atraso (peso da arma): o leve leva ~0,3 s e o impacto vem perto da metade
    const dur = (heavy ? clamp(w.rate * 1.15, 0.5, 0.68) : clamp(w.rate * (finisher ? 0.82 : step === 2 ? 0.58 : 0.66), 0.25, 0.44)) / spd;
    const pick = (l) => l[(Math.random() * l.length) | 0];
    let pose = heavy ? 'heavyStrike' : finisher ? pick(['spin', 'uppercut']) : step === 0 ? 'slashR' : step === 1 ? 'slashL' : 'thrust';
    if (w.tool === 'martelo') pose = heavy ? 'slam' : finisher ? 'slam' : 'hammer'; // martelo: marteladas de cima para baixo
    let style = heavy ? (pose === 'slam' ? 'overhead' : 'heavy') : finisher ? (pose === 'spin' ? 'slashB' : 'overhead') : step === 0 ? 'slashA' : step === 1 ? 'slashB' : 'stab';
    if (w.tool === 'martelo' && !heavy) style = finisher ? 'overhead' : step % 2 ? 'slashB' : 'overhead';
    // golpe direcional (só o leve, não no final do combo): a direção do movimento muda o golpe
    const inp = G.input, fwd = (inp.held('forward') ? 1 : 0) - (inp.held('back') ? 1 : 0), side = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0);
    const spdNow = Math.hypot(pl.body.vel.x, pl.body.vel.z);
    const mode = heavy || finisher || w.tool ? null : fwd > 0 && !side && spdNow > 3.4 ? 'thrust' : side && fwd <= 0 ? 'wide' : fwd < 0 && !side ? 'back' : null;
    let dmode = 1;
    if (mode === 'thrust') { pose = 'thrust'; style = 'stab'; dmode = MELEE.dirAtk.thrust.mult; }
    else if (mode === 'wide') { pose = side > 0 ? 'slashL' : 'slashR'; style = side > 0 ? 'slashB' : 'slashA'; dmode = MELEE.dirAtk.wide.mult; }
    else if (mode === 'back') dmode = MELEE.dirAtk.back.mult;
    let impact = dur * (pose === 'spin' ? 0.55 : pose === 'heavyStrike' ? 0.42 : 0.4);
    if (pl.firstPerson && G.viewmodel) impact = G.viewmodel.onSwing(w, style, dur) * G.viewmodel.strikeFraction(w);
    G.combat.swing = G.combat.swingDuration = dur;
    // o resto da animação do golpe leve é cancelável: o próximo do combo sai logo depois do impacto
    G.combat.cooldown = (heavy ? Math.max(impact + 0.06, dur * 0.82) : Math.max(impact + 0.07, dur * 0.7) + (finisher ? MELEE.light.finisherRecover : MELEE.light.recover * 0.45)) / (fury ? 1.15 : 1);
    this.readyAt = this.clock + G.combat.cooldown; // quando o próximo golpe libera (janela do ritmo)
    const [fx, fz] = pl.forward(); pl.yaw = Math.atan2(fx, fz);
    this.swingPose = { heavy, pose, t: 0, dur };
    // ímã de alvo: o inimigo mais perto num cone à frente (~60°) puxa o golpe — vira para ele e dá
    // um passo até o alcance da arma (o golpe acerta mesmo com a mira um pouco fora)
    const near = this.targets(w.range + 1.8, 0.5).filter((t) => !t.e.creature).sort((a, b) => a.d - b.d)[0];
    let lx = fx, lz = fz, step2 = heavy ? 3.5 : finisher ? 3 : 2.2;
    if (near) {
      lx = near.dx / near.d; lz = near.dz / near.d; pl.yaw = Math.atan2(lx, lz);
      const gap = near.d - (near.e.def.hitR || 0) - w.range * 0.7;
      step2 = clamp(gap * 3.4, 1.2, heavy ? 6.5 : 5.5);
      this.setLock(near.e);
    }
    if (mode === 'thrust') step2 = Math.max(step2, 6.5);           // estocada correndo: avança bem mais
    if (mode === 'back') step2 = -MELEE.dirAtk.back.hop;            // corte recuando: corta e pula para trás
    pl.body.vel.x += lx * step2; pl.body.vel.z += lz * step2; // passo à frente no golpe
    this.pending = { w, heavy, mult: mult * dmode, finisher, charge, step, beat, touche: finisher && this.beats >= 3, t: impact, knock: heavy ? MELEE.heavy.knock : MELEE.light.knock[step] * (mode === 'thrust' ? 1.6 : 1), magnet: near ? near.e : null, mode };
    this.setTrailColor(fury ? 0xff5a2a : beat ? 0xffd86a : heavy ? 0xffa64a : finisher ? 0xffe2b0 : mode === 'thrust' ? 0xbfe6ff : mode === 'wide' ? 0xfff1c8 : 0xdfe9ff);
    sfx.swing(pl.body.pos, heavy || finisher);
    G.combat._useDurability(w);
  }

  // Golpes especiais: RIPOSTA (depois do parry / esquiva perfeita) e INVESTIDA (logo depois da esquiva).
  // Os dois são uma estocada rápida que avança até o alvo; a riposta é muito mais forte e não é defendida.
  special(w, rip, dash) {
    const G = this.G, pl = G.player, exec = rip && rip.kind === 'exec';
    if (!exec) this.riposte = null;
    this.spend(rip ? 4 : MELEE.light.cost);
    if (exec) { G.slowMo = 0.5; G.slowMoScale = 0.3; this.say(pl.body.pos, 'EXECUÇÃO', '#ff7a4a', true); }
    const dur = exec ? 0.42 : rip ? 0.36 : clamp(w.rate * 0.7, 0.28, 0.4);
    let impact = dur * 0.42;
    if (pl.firstPerson && G.viewmodel) impact = G.viewmodel.onSwing(w, rip ? 'riposte' : 'stab', dur) * (rip ? 0.42 : G.viewmodel.strikeFraction(w));
    G.combat.swing = G.combat.swingDuration = dur;
    G.combat.cooldown = impact + (rip ? 0.18 : 0.12);
    this.readyAt = this.clock + G.combat.cooldown; this.mash = 0; this.stumbleNext = false; this.beatCued = false;
    this.combo = 1; this.comboT = MELEE.light.window; // depois dele o combo segue no revés
    this.swingPose = { heavy: false, pose: 'thrust', t: 0, dur };
    // alvo: quem levou o parry (se ainda estiver por perto) ou o mais próximo à frente
    let target = rip && rip.e && rip.e.state !== 'dead' ? this.targets(MELEE.riposte.range + 2, -1.01).find((t) => t.e === rip.e) : null;
    if (!target) target = this.targets(w.range + 2.2, 0.35).filter((t) => !t.e.creature).sort((a, b) => a.d - b.d)[0];
    const [fx, fz] = pl.forward();
    let lx = fx, lz = fz, lunge = dash ? MELEE.dash.lunge : 3;
    if (target) {
      lx = target.dx / target.d; lz = target.dz / target.d;
      lunge = clamp((target.d - (target.e.def.hitR || 0) - w.range * 0.6) * 3.6, 1.5, rip ? 8 : MELEE.dash.lunge);
    }
    pl.yaw = Math.atan2(lx, lz);
    pl.body.vel.x += lx * lunge; pl.body.vel.z += lz * lunge;
    this.pending = { w, heavy: false, finisher: false, t: impact, knock: rip ? 4.5 : 2.6, magnet: target ? target.e : null,
      mult: rip ? (rip.kind === 'dodge' ? MELEE.riposte.dodgeMult : MELEE.riposte.mult) : MELEE.dash.mult, riposte: !!rip, dash, exec };
    this.setTrailColor(exec ? 0xff6a3a : rip ? 0xffd23f : 0x9fe8ff);
    sfx.swing(pl.body.pos, !!rip);
    if (rip && !exec) { G.slowMo = 0; pl.punchFov && pl.punchFov(-2); }
  }

  // ---------- leitura dos hábitos do jogador ----------
  // 0..1: golpes leves repetidos (3+ em 1,8 s) — mais ainda no mesmo ritmo (intervalos parecidos)
  spamScore() {
    const now = performance.now(), a = this.hab.atk.filter((t) => now - t < 1800);
    if (a.length < 3) return a.length === 2 ? 0.25 : 0;
    const gaps = a.slice(1).map((t, i) => t - a[i]), m = gaps.reduce((x, y) => x + y, 0) / gaps.length;
    const vary = Math.sqrt(gaps.reduce((x, g) => x + (g - m) ** 2, 0) / gaps.length) / Math.max(1, m);
    return clamp(0.6 + (a.length - 3) * 0.2 + (vary < 0.18 ? 0.4 : 0), 0, 1);
  }
  blockHabit() { return clamp(this.hab.block / 2.5, 0, 1); }
  dodgeHabit() { const now = performance.now(); return clamp(this.hab.dodge.filter((t) => now - t < 4500).length / 3, 0, 1); }

  // O inimigo APAROU seu golpe: você cambaleia um instante e ele devolve logo (dá para defender se reagir)
  enemyParry(e, nx, nz) {
    const G = this.G, pl = G.player, pp = pl.body.pos, ms = e.m;
    this.stunT = TACTIC.parryStun; this.combo = 0; this.cancelCharge(); this.buffer = 0; this.breakChain();
    pl.body.vel.x -= nx * 4.5; pl.body.vel.z -= nz * 4.5;
    G.combat.cooldown = Math.max(G.combat.cooldown, TACTIC.parryStun + 0.05);
    this.swingPose = { pose: 'clash', t: 0, dur: 0.35 };
    if (G.viewmodel && pl.firstPerson) G.viewmodel.onClash();
    const at = new THREE.Vector3(pp.x + nx * (pl.firstPerson ? 1.2 : 0.8), pp.y + 1.35, pp.z + nz * (pl.firstPerson ? 1.2 : 0.8));
    this.sparks(at, pl.firstPerson ? 10 : 22); sfx.parry(at);
    this.say(e.body.pos, 'APARADO!', '#ff8a5c', true);
    this.bark(e);
    G.hitStop = 0.08;
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.2);
    // contra-golpe dele: passa na frente da fila de ataque
    if (ms.token === false || !ms.token) { ms.token = true; this.tokens.add(e); }
    Object.assign(ms, { state: 'windup', t: TACTIC.parryRiposte, move: { wind: TACTIC.parryRiposte, mult: 1.15 }, hit: 0, base: null, mixed: true, read: true, cued: false });
  }

  // setas na borda da tela: inimigo fora da vista armando um golpe em você
  updateThreats() {
    const G = this.G, cam = G.camera, pp = G.player.body.pos;
    let layer = document.getElementById('threats');
    if (!layer) { layer = document.createElement('div'); layer.id = 'threats'; const hud = document.getElementById('hud'); if (!hud) return; hud.appendChild(layer); }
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
        if (Math.abs(rel) < 0.62) continue; // está na tela: o aviso "!" em cima dele basta
        list.push({ rel, cue: ms.cued, heavy: ms.move && (ms.move.heavy || ms.move.unblock), kick: ms.move && ms.move.kick });
      }
    }
    while (this.threatEls.length < list.length) { const el = document.createElement('i'); layer.appendChild(el); this.threatEls.push(el); }
    this.threatEls.forEach((el, i) => {
      const t = list[i];
      if (!t) { el.style.display = 'none'; return; }
      el.style.display = '';
      // ângulo 0 = à frente (topo da tela); positivo = esquerda (o mundo usa +X à esquerda da câmera)
      const a = -t.rel, x = 50 + Math.sin(a) * 44, y = 50 - Math.cos(a) * (Math.cos(a) < 0 ? 30 : 40); // embaixo fica acima da barra rápida
      el.style.left = x + '%'; el.style.top = y + '%'; el.style.transform = `translate(-50%, -50%) rotate(${a}rad)`;
      el.className = t.cue ? 'cue' : t.kick ? 'kick' : t.heavy ? 'heavy' : '';
    });
  }

  // inimigo com a postura quebrada perto e à frente (alvo da execução)
  execTarget() {
    return this.targets(MELEE.exec.range, -0.2).filter((t) => t.e.brokenT > 0 && !t.e.creature).sort((a, b) => a.d - b.d)[0] || null;
  }

  // ---------- postura (equilíbrio) ----------
  postureMax(e) { return (MELEE.posture.base + (e.max || e.def.hp) * MELEE.posture.hpK) * (e.def.boss ? MELEE.posture.bossK : 1); }
  addPosture(e, n) {
    if (!e || e.creature || e.state === 'dead' || e.brokenT > 0 || !(n > 0)) return;
    e.posture = (e.posture || 0) + n; e.postureHold = MELEE.posture.delay;
    if (e.posture >= this.postureMax(e)) this.breakPosture(e);
  }
  breakPosture(e) {
    const G = this.G, P = MELEE.posture;
    e.posture = 0; e.brokenT = P.brokenT;
    this.staggerEnemy(e, P.brokenT);
    this.say(e.body.pos, 'POSTURA QUEBRADA!', '#ffb347', true);
    this.bark(e, BROKEN_BARKS[(Math.random() * BROKEN_BARKS.length) | 0], true);
    sfx.guardBreak(e.body.pos);
    if (G.vfx) { const p = e.body.pos; G.vfx.ring({ x: p.x, y: p.y, z: p.z }, { color: 0xffb347, from: 0.4, to: 3, life: 0.4, opacity: 0.7 }); G.vfx.sparks({ x: p.x, y: p.y + 1.5, z: p.z }, 18, 0xffd27a, 6, 0.5); }
    G.hitStop = Math.max(G.hitStop || 0, 0.08);
  }
  // barra de postura em cima do inimigo: enche do centro para as pontas (dourada → vermelha)
  updatePosture(e, dt) {
    if (e.brokenT > 0) e.brokenT = Math.max(0, e.brokenT - dt);
    if (e.posture > 0) {
      if ((e.postureHold -= dt) <= 0) e.posture = Math.max(0, e.posture - MELEE.posture.regen * dt * (e.m && e.m.state === 'guard' ? 1.6 : 1));
    }
    const k = e.brokenT > 0 ? 1 : clamp((e.posture || 0) / this.postureMax(e), 0, 1), show = k > 0.02 && e.state !== 'dead';
    if (!e.postBar && !show) return;
    if (!e.postBar) {
      const c = document.createElement('canvas'); c.width = 96; c.height = 12;
      const tex = new THREE.CanvasTexture(c);
      e.postBar = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      e.postBar.scale.set(1.1, 0.14, 1); e.postBar.renderOrder = 10; e.postBar.position.y = (e.mesh.userData.tellY || 2.2) - 0.32;
      e.postBar.userData.c = c; e.mesh.add(e.postBar);
    }
    e.postBar.visible = show;
    const q = Math.round(k * 48) + (e.brokenT > 0 ? 100 + (Math.floor(performance.now() / 120) % 2) : 0);
    if (!show || q === e.postBar.userData.q) return;
    e.postBar.userData.q = q;
    const c = e.postBar.userData.c, g = c.getContext('2d'), W = c.width, H = c.height, half = (W - 4) / 2 * k;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(10,8,6,0.75)'; g.fillRect(0, 0, W, H);
    g.fillStyle = e.brokenT > 0 ? (q % 2 ? '#fff2c0' : '#ff7a3a') : k > 0.75 ? '#ff6a3a' : k > 0.45 ? '#ffb347' : '#f3cf7e';
    g.fillRect(W / 2 - half, 2, half * 2, H - 4);
    g.fillStyle = '#fff7e0'; g.fillRect(W / 2 - 1, 1, 2, H - 2);
    e.postBar.material.map.needsUpdate = true;
  }
  // grito de duelo (balão rápido acima da cabeça)
  bark(e, text = null, force = false) {
    const now = performance.now();
    if (!force && (now < (e.barkAt || 0) || Math.random() > 0.22)) return;
    const list = BARKS[e.type]; if (!text && !list) return;
    e.barkAt = now + 6000 + Math.random() * 5000;
    const p = e.body.pos;
    this.say({ x: p.x, y: p.y + 0.5, z: p.z }, text || list[(Math.random() * list.length) | 0], '#f2e4c4');
  }
  // desarmado: larga a arma (some da mão), bate fraco e sem golpes pesados até pegar de novo
  disarm(e) {
    if (!e || e.creature || e.def.boss || e.disarmedT > 0) return;
    e.disarmedT = MELEE.disarm;
    const wo = e.mesh.userData.weaponObj; if (wo) wo.visible = false;
    this.say(e.body.pos, 'DESARMADO!', '#9fe8ff', true);
    sfx.clash(e.body.pos);
    if (this.G.vfx) { const p = e.body.pos; this.G.vfx.sparks({ x: p.x, y: p.y + 1.4, z: p.z }, 14, 0xdfe9ff, 7, 0.4); }
  }

  // ---------- travamento de lâminas ----------
  startBind(e) {
    const G = this.G, ms = e.m;
    if (ms.token) { this.tokens.delete(e); ms.token = false; }
    Object.assign(ms, { state: 'bind', t: 99, move: null, hit: 0 });
    this.setTell(e, null);
    this.bind = { e, t: 0, push: 0, rate: MELEE.bind.push[0] + Math.random() * (MELEE.bind.push[1] - MELEE.bind.push[0]) * (e.def.boss ? 1.5 : 1), spark: 0 };
    this.pending = null; this.combo = 0; this.cancelCharge(); this.buffer = 0;
    this.swingPose = { pose: 'clash', t: 0, dur: 99 };
    e.knock = null;
    const at = this.bindPoint(e);
    this.sparks(at, G.player.firstPerson ? 10 : 26); sfx.clash(at);
    this.say(e.body.pos, 'TRAVADOS!', '#ffe9a8', true);
    this.bark(e, null, true);
    G.hitStop = 0.1;
    if (G.player.punchFov) G.player.punchFov(-5);
  }
  // onde as lâminas se cruzam: em 1ª pessoa mais perto do inimigo (faíscas coladas na câmera ofuscavam tudo)
  bindPoint(e) {
    const pp = this.G.player.body.pos, p = e.body.pos, k = this.G.player.firstPerson ? 0.72 : 0.5;
    return new THREE.Vector3(pp.x + (p.x - pp.x) * k, pp.y + 1.35, pp.z + (p.z - pp.z) * k);
  }
  updateBind(dt, w, free) {
    const G = this.G, b = this.bind, e = b.e, inp = G.input, pl = G.player;
    const pp = pl.body.pos, p = e.body.pos, d = Math.hypot(pp.x - p.x, pp.z - p.z);
    if (!w || !free || e.state === 'dead' || d > 3.2 || !e.m || e.m.state !== 'bind') { this.endBind(0); return; }
    b.t += dt;
    b.push -= b.rate * dt * (0.8 + 0.4 * Math.sin(b.t * 7)); // ele empurra em trancos
    if (inp.mouse.leftPressed) { b.push += MELEE.bind.tap; this.spend(2); if (G.viewmodel && pl.firstPerson) G.viewmodel.springs.kickZ.kick(-1.2); }
    // os dois ficam cara a cara, encostando as lâminas
    const ax = (p.x - pp.x) / (d || 1), az = (p.z - pp.z) / (d || 1);
    pl.yaw = Math.atan2(ax, az); e.yaw = Math.atan2(-ax, -az);
    const want = 1.35 + b.push * 0.25; // quem está ganhando empurra o outro um pouco
    p.x = pp.x + ax * want; p.z = pp.z + az * want;
    if ((b.spark -= dt) <= 0) {
      b.spark = 0.11 + Math.random() * 0.08;
      const at = this.bindPoint(e);
      this.sparks(at, pl.firstPerson ? 2 : 4); if (Math.random() < 0.5) sfx.block(at);
    }
    if (G.viewmodel && pl.firstPerson) { G.viewmodel.springs.shake.kick((Math.random() - 0.5) * 0.25); G.viewmodel.springs.shakeR.kick((Math.random() - 0.5) * 0.25); }
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.06);
    if (b.push >= 1) this.endBind(1);
    else if (b.push <= -1) this.endBind(-1);
    else if (b.t >= MELEE.bind.dur) this.endBind(b.push >= 0 ? 1 : -1);
  }
  endBind(result) {
    const G = this.G, b = this.bind; if (!b) return;
    this.bind = null; this.swingPose = null;
    const e = b.e, pl = G.player, pp = pl.body.pos, p = e.body.pos, d = Math.hypot(p.x - pp.x, p.z - pp.z) || 1, nx = (p.x - pp.x) / d, nz = (p.z - pp.z) / d;
    if (e.m && e.m.state === 'bind') e.m.state = 'idle';
    if (!result || e.state === 'dead') return;
    const at = this.bindPoint(e);
    this.sparks(at, pl.firstPerson ? 12 : 30); sfx.clash(at);
    if (result > 0) { // ganhou: joga a lâmina dele para o lado, ele cambaleia e às vezes perde a arma
      this.knockEnemy(e, nx * 5, nz * 5);
      this.staggerEnemy(e, 1.8);
      this.say(p, 'EMPURROU!', '#ffe14d', true);
      this.addPosture(e, MELEE.posture.bind);
      if (Math.random() < MELEE.bind.disarm) this.disarm(e);
      G.hitStop = 0.1; if (pl.punchFov) pl.punchFov(-4);
      G.combat.cooldown = 0;
    } else { // perdeu: ele te empurra, você cambaleia e leva um corte
      pl.body.vel.x -= nx * 7; pl.body.vel.z -= nz * 7;
      this.stunT = 0.6; this.spend(20);
      this.say(pp, 'PERDEU O TRAVAMENTO', '#ff8a5c', true);
      G.survival.damage(e.def.dmg * 0.6, e.def.nome); this.breakChain();
      e.cd = Math.min(e.cd, 0.15);
    }
  }

  setTrailColor(c) { this.trailColor = c; if (this.G.viewmodel) this.G.viewmodel.trailColor = c; }

  // rastro da arma em 3ª pessoa (a 1ª pessoa tem o dela no viewmodel)
  updateTrail(dt) {
    const G = this.G, pl = G.player, mesh = pl.weaponMesh, model = mesh && mesh.children[0];
    const w = this.weapon;
    if (!w || !model || pl.firstPerson) { if (this.trailModel) { this.trail.clear(); this.trailModel = null; } return; }
    if (model !== this.trailModel) { this.trailModel = model; this.trail.setWeapon(mesh, model); }
    const sp = this.swingPose, u = sp ? sp.t / sp.dur : -1;
    const on = !!sp && sp.pose !== 'kick' && sp.pose !== 'clash' && u > 0.22 && u < 0.72 && mesh.visible;
    this.trail.update(dt, on, this.trailColor);
  }

  // combo e aviso de contra-ataque (canto da mira)
  updateHud() {
    const el = this.hudEl; if (!el) return;
    const touch = document.body.classList.contains('touch');
    const bind = this.bind, ex = !bind && this.weapon && this.execTarget();
    const rip = !bind && !ex && this.riposte && this.weapon, n = this.chain >= 2 ? this.chain : 0;
    const bq = bind ? Math.round((bind.push + 1) * 10) : 0;
    const key = bind ? 'B' + bq : ex ? 'X' : rip ? 'R' + (this.riposte.kind || '') : n ? 'C' + n : '';
    if (key === this.hudKey) return;
    const pop = !this.hudKey || this.hudKey[0] !== key[0];
    this.hudKey = key;
    el.className = bind ? 'bind' : ex ? 'riposte exec' : rip ? 'riposte' : n ? 'combo' : '';
    el.innerHTML = bind ? `<b>TRAVADOS!</b><span>${touch ? 'toque em atacar sem parar' : 'aperte ATACAR sem parar'}</span><i class="tug"><s style="width:${bq * 5}%"></s></i>`
      : ex ? `<b>EXECUTAR!</b><span>${touch ? 'toque em atacar' : 'ataque agora'}</span>` : rip ? '<b>CONTRA-ATAQUE!</b><span>clique agora</span>' : n ? `<b>${n}×</b><span>combo</span>` : '';
    if (!pop) return;
    if (key) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; } // reinicia o "pop"
  }

  kick() {
    const G = this.G, pl = G.player, k = MELEE.kick;
    if (this.stamina < k.cost * 0.5) { this.say(pl.body.pos, 'SEM FÔLEGO', '#9fb4c8'); return; }
    this.spend(k.cost); this.cancelCharge(); this.buffer = 0;
    const [fx, fz] = pl.forward(); pl.yaw = Math.atan2(fx, fz);
    this.swingPose = { pose: 'kick', t: 0, dur: k.dur };
    // ímã: vira para o inimigo mais perto à frente e dá um passo até ele (o chute pega mesmo meio torto)
    const near = this.targets(k.range + 1.4, 0.45).filter((t) => !t.e.creature).sort((a, b) => a.d - b.d)[0];
    let lx = fx, lz = fz, st = 1.5;
    if (near) { lx = near.dx / near.d; lz = near.dz / near.d; pl.yaw = Math.atan2(lx, lz); st = clamp((near.d - (near.e.def.hitR || 0) - k.range * 0.75) * 3.4, 1.5, 5.5); this.setLock(near.e); }
    this.pending = { kick: true, t: k.dur * 0.42, magnet: near ? near.e : null };
    G.combat.cooldown = k.dur * 0.85;
    pl.body.vel.x += lx * st; pl.body.vel.z += lz * st;
    if (G.viewmodel && pl.firstPerson) G.viewmodel.onKick(k.dur);
  }

  // Alvos no arco à frente do jogador.
  targets(range, arc) {
    const G = this.G, p = G.player.body.pos, [fx, fz] = G.player.forward(), out = [];
    for (const e of G.enemies.list) {
      if (e.state === 'dead') continue;
      const dx = e.body.pos.x - p.x, dz = e.body.pos.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d - (e.def.hitR || 0) > range + 0.3 || Math.abs(e.body.pos.y - p.y) > 2.4 || (d > 0.8 && (dx * fx + dz * fz) / d < arc)) continue;
      if (G.colliders.segmentBlocked(p.x, p.y + 1.0, p.z, e.body.pos.x, e.body.pos.y + 1.0, e.body.pos.z)) continue; // não bate através da parede
      const front = ((p.x - e.body.pos.x) * Math.sin(e.yaw) + (p.z - e.body.pos.z) * Math.cos(e.yaw)) / d > 0.3;
      out.push({ e, dx, dz, d, front, ms: e.m || (e.m = { state: 'idle', t: 0 }) });
    }
    return out;
  }

  kickStrike(magnet = null) {
    const G = this.G, k = MELEE.kick, fury = this.furyT > 0;
    let hits = 0;
    const list = this.targets(k.range, 0.3);
    if (magnet && magnet.state !== 'dead' && !list.some((t) => t.e === magnet)) { const x = this.targets(k.range + 0.8, -0.3).find((t) => t.e === magnet); if (x) list.push(x); }
    for (const { e, dx, dz, d, front, ms } of list) {
      hits++;
      let label = 'CHUTE', color = '#ffd166', dmg = k.dmg * (fury ? MELEE.fury.dmg : 1), stun = k.stun;
      if ((ms.state === 'guard' || ms.state === 'engarde') && front) { this.staggerEnemy(e, k.breakStun); label = 'GUARDA QUEBRADA'; color = '#ffb347'; sfx.guardBreak(e.body.pos); stun = 0; this.addStyle('guardbreak'); }
      else if (ms.state === 'windup') { label = 'INTERROMPIDO'; sfx.kick(e.body.pos); }
      else sfx.kick(e.body.pos);
      G.enemies.damage(e, dmg);
      if (e.state === 'dead') { this.fling(e, dx / d, dz / d, 9); this.onKills(1, e, true); }
      else {
        this.addPosture(e, MELEE.posture.kick);
        if (stun) this.hitstunEnemy(e, e.def.boss ? 0.3 : stun);
        e.hitsTaken = [];
        // o chute ARREMESSA: voando ele bate em paredes, derruba quem estiver no caminho e pode cair no mar
        this.launch(e, dx / d, dz / d, k.knock * (e.def.scale > 1.2 ? 0.55 : 1), k.up);
      }
      this.num(e.body.pos, Math.round(dmg), color, label);
      this.gainFury(MELEE.fury.gain.kick); this.addStyle('kick');
    }
    if (hits) { G.hitStop = 0.08; if (G.events) G.events.shake = Math.max(G.events.shake, 0.25); if (G.player.punchFov) G.player.punchFov(-2.5); this.combatT = 0; }
    else sfx.whiff(G.player.body.pos);
  }

  // Aplica o golpe do jogador nos inimigos no arco à frente.
  // Golpe limpo = dano + ATORDOAMENTO curto (interrompe o aviso dele). Exceções: guarda (racha a cada
  // golpe e quebra no 3º), ARMADURA (golpes pesados/giro/salto dele: o seu leve entra mas não para),
  // choque de lâminas (bateu bem quando a lâmina dele descia) e o REVIDE depois de 4 golpes seguidos.
  strike({ w, heavy, mult, finisher, knock, magnet, charge = 0, riposte = false, dash = false, exec = false, mode = null, step = 0, beat = false, touche = false }) {
    const G = this.G, pl = G.player, p = pl.body.pos, fury = this.furyT > 0;
    const spin = this.swingPose && this.swingPose.pose === 'spin';
    const range = w.range * (heavy ? 1.2 : finisher ? 1.15 : riposte ? 1.25 : mode === 'thrust' ? MELEE.dirAtk.thrust.range : 1);
    const arc = spin ? -1.01 : heavy ? -0.1 : finisher ? 0 : mode === 'wide' ? -0.35 : mode === 'thrust' ? 0.55 : 0.25;
    const power = heavy || riposte || exec || fury; // atravessa guarda e armadura
    let hits = 0, clashed = false, clean = 0, kills = 0, lastKilled = null;
    const list = this.targets(range, arc);
    // o alvo do ímã conta mesmo se saiu um pouco do arco (ele se mexeu durante o golpe)
    if (magnet && magnet.state !== 'dead' && !list.some((t) => t.e === magnet)) {
      const extra = this.targets(range + 0.9, -0.2).find((t) => t.e === magnet); if (extra) list.push(extra);
    }
    for (const t of list) {
      const { e, dx, dz, d, front, ms } = t;
      if (riposte && e !== magnet && magnet && magnet.state !== 'dead') continue; // a riposta é para um alvo só
      if (ms.state === 'evade' && !riposte && !fury) { this.say(e.body.pos, 'DESVIOU', '#c8d2da'); continue; }
      // os espadachins habilidosos APARAM o 1º golpe de uma sequência martelada no mesmo ritmo
      // (atordoado ele não apara; pesado, chute, riposta, execução e fúria não dá para aparar)
      if (!power && !dash && front && !e.replica && !e.creature && !(e.disarmedT > 0) && !(e.brokenT > 0)
        && (ms.state === 'idle' || ms.state === 'recover' || ms.state === 'guard')) {
        const sk = SKILL[e.type] || 0, ch = sk >= 0.75 ? sk * TACTIC.parrySpam * this.mashScore() * (mode === 'thrust' ? 0.5 : 1) : 0;
        if (Math.random() < ch) { this.enemyParry(e, dx / d, dz / d); return 1; }
      }
      // EM GUARDA (esgrima): golpe leve de frente é aparado — pesado/fúria quebram; de lado ou de costas entra
      if (ms.state === 'engarde' && front && !e.replica && !riposte && !exec) {
        if (heavy || fury) { this.breakEngarde(e); }
        else { this.enemyParry(e, dx / d, dz / d); return 1; }
      }
      hits++;
      const armored = this.armored(e);
      // espada com espada: acertar no instante em que a lâmina dele desce → as lâminas se chocam
      const late = ms.state === 'strike' && ms.anim !== 'kick' && !(ms.move && (ms.move.unblock || ms.move.kick)) && !armored;
      if (late && front && !power && !dash) {
        clashed = true;
        const bindK = MELEE.bind.chance * (e.type === 'duelista' || e.type === 'pirata' || e.type === 'fantasma' ? 1.3 : e.def.boss ? 0.8 : 0.7);
        if (!this.bind && !e.replica && !(e.disarmedT > 0) && !e.creature && Math.random() < bindK) { this.startBind(e); return 1; }
        this.clashEnemy(e, dx / d, dz / d);
        this.addPosture(e, MELEE.posture.clash);
        this.addStyle('clash');
        continue;
      }
      const R = this.style.rank;
      let dmg = G.combat.dmgOf(w) * mult * G.survival.dmgMul * (1 + MELEE.style.dmg[R]) * (fury ? MELEE.fury.dmg : 1);
      let label = null, color = '#ffffff', sound = 'hit', stun = 0, kn = knock;
      if (exec) { // execução: mata os comuns; tira um bom pedaço dos chefes
        dmg = e.def.boss ? Math.max(dmg * 2, (e.max || e.def.hp) * MELEE.exec.bossFrac) : Math.max(dmg * 4, e.hp + 1);
        label = 'EXECUÇÃO'; color = '#ff7a4a'; sound = 'riposte'; e.brokenT = 0;
      } else if (riposte) { label = 'RIPOSTA'; color = '#ffd23f'; sound = 'riposte'; stun = 0.6; } // já é o golpe forte: não soma o crítico
      else if (ms.state === 'stagger' && !(e.downT > 0)) { dmg *= MELEE.crit; label = 'CRÍTICO'; color = '#ffb347'; } // aberto de verdade (no chão não conta)
      else if (ms.state === 'stagger') { stun = 0; } // caído: apanha normal e continua no chão
      else if (ms.state === 'clashed') { dmg *= 1.4; label = 'ABERTO'; color = '#ffe9a8'; stun = 0.4; }
      else if (ms.state === 'guard' && front && !fury) {
        if (heavy) { this.staggerEnemy(e, MELEE.guardBreak); label = 'GUARDA QUEBRADA'; color = '#ffd166'; dmg *= 0.8; sound = 'break'; } // pesado abre a guarda
        else if (mode === 'thrust') { // estocada correndo fura a guarda (parte do dano passa) e desequilibra
          dmg *= MELEE.dirAtk.thrust.guard; label = 'PERFUROU'; color = '#bfe6ff'; ms.t = Math.min(ms.t, 0.15); stun = 0.3;
          this.addPosture(e, G.combat.dmgOf(w) * MELEE.posture.blocked * 1.4);
        } else { // a guarda RACHA: cada golpe leve empurra, passa um pouco de dano e o 3º quebra a guarda
          ms.crack = (ms.crack || 0) + 1;
          this.addPosture(e, G.combat.dmgOf(w) * mult * MELEE.posture.blocked);
          if (ms.crack >= MELEE.guard.crack) {
            ms.crack = 0; this.staggerEnemy(e, 1.1); label = 'GUARDA QUEBRADA'; color = '#ffd166'; sound = 'break'; dmg *= 0.6;
          } else {
            dmg *= MELEE.guard.mult; label = ms.crack === 1 ? 'DEFENDEU' : null; color = '#8fd3ff'; kn *= 0.6; sound = 'block';
            ms.t = Math.max(0.3, ms.t - 0.25);
            // alguns devolvem rápido depois de defender (use o chute para abrir a guarda de vez)
            if (ms.crack === 1 && Math.random() < (RIPOSTE_CHANCE[e.type] || 0) * 0.6) { ms.riposte = true; ms.t = Math.min(ms.t, 0.14); }
          }
        }
      } else if (armored && !power) { // ARMADURA: o golpe entra, mas ele não para (esquive/apare ou use pesado/chute)
        dmg *= 0.75; kn = 0; sound = 'armor';
        if (!ms.armorSaid) { ms.armorSaid = true; label = 'ARMADURA'; color = '#ff9a3a'; }
      } else { // golpe limpo: atordoa e interrompe o aviso
        if (ms.state === 'windup' && ms.move && !ms.move.kick) { label = 'INTERROMPIDO'; color = '#ffd166'; }
        stun = heavy ? 0.9 + charge * 0.3 : finisher ? 0.7 : dash ? 0.45 : (MELEE.light.stun[Math.min(2, step)] || 0.22) * (beat ? MELEE.rhythm.stun : 1);
        if (fury) stun = Math.max(stun, 0.45);
        if (e.def.boss) stun *= 0.4; // chefes só cambaleiam um instante
      }
      const at = new THREE.Vector3(e.body.pos.x - dx / d * 0.3, e.body.pos.y + 1.2, e.body.pos.z - dz / d * 0.3);
      if (sound === 'block') { sfx.block(at); this.sparks(at, 8); }
      else if (sound === 'armor') { sfx.metalHit(at); this.sparks(at, 10); if (G.vfx) G.vfx.sparks(at, 10, 0xff9a3a, 5, 0.3); }
      else if (sound === 'break') sfx.guardBreak(at);
      else if (sound === 'riposte') sfx.riposte(at);
      else sfx.hit(at, heavy || finisher);
      if (sound !== 'block' && sound !== 'armor') { // acerto limpo: jato de faíscas/pedaços na direção do golpe
        clean++;
        if (G.vfx) G.vfx.slash(at, dx / d, dz / d, e.def.cor || 0xaa3333, riposte ? 2.2 : heavy ? 1.4 + charge * 0.6 : finisher ? 1.2 : fury ? 1 : 0.6);
      }
      G.enemies.damage(e, Math.round(dmg));
      if (fury && sound !== 'block') G.survival.vida = Math.min(100, G.survival.vida + MELEE.fury.leech); // fúria: cada acerto devolve um pouco de vida
      if (e.state === 'dead') {
        kills++; lastKilled = e;
        this.fling(e, dx / d, dz / d, heavy || finisher || riposte || exec ? 8 : 4.5);
      } else {
        if (sound !== 'block' && sound !== 'armor') this.addPosture(e, riposte ? MELEE.posture.riposte : dmg * MELEE.posture.hit * (heavy ? 1.5 : 1));
        // golpe pesado, final do combo ou riposta que entrou limpo: ARREMESSA e derruba (cai de costas e levanta)
        if ((heavy || finisher || riposte) && stun > 0 && G.enemies.knockDown(e, heavy || riposte ? 1.35 : 1.1)) {
          this.staggerEnemy(e, heavy || riposte ? 1.35 : 1.1); e.hitsTaken = [];
          this.launch(e, dx / d, dz / d, (heavy ? 7 + charge * 4 : finisher ? 6.5 : 5) * (e.def.scale > 1.2 ? 0.6 : 1), heavy ? 3.4 : 2.6);
          kn = 0;
          if (!label) { label = heavy ? 'ARREMESSOU' : 'DERRUBOU'; color = '#ffb347'; }
        } else if (stun > 0) {
          // apanhou 4 seguidos: em vez de cambalear, REVIDA com armadura (a sua deixa para defender)
          if (!fury && !exec && this.countHit(e)) { stun = 0; this.revide(e); }
          else this.hitstunEnemy(e, stun);
        }
      }
      if (kn && e.state !== 'dead') this.knockEnemy(e, dx / d * kn, dz / d * kn);
      if (touche && sound !== 'block' && sound !== 'armor') { label = 'TOUCHÉ!'; color = '#ffd86a'; }
      this.num(e.body.pos, Math.round(dmg), color, label);
      if (sound !== 'block' && sound !== 'armor') {
        if (touche) this.addStyle('touche');
        this.gainFury(exec ? MELEE.fury.gain.kill : heavy ? MELEE.fury.gain.heavy : finisher ? MELEE.fury.gain.finisher : riposte ? MELEE.fury.gain.riposte : MELEE.fury.gain.hit);
        this.addStyle(exec ? 'exec' : riposte ? 'riposte' : heavy ? 'heavy' : finisher ? 'finisher' : dash ? 'dash' : mode === 'thrust' ? 'thrust' : 'light');
      }
    }
    // martelo: martelar uma peça da jangada conserta ela
    if (w.tool === 'martelo' && G.naval && G.naval.hammer()) hits++;
    if (clashed) {
      // o jogador também é empurrado e perde o combo, mas pode emendar logo (ritmo de duelo)
      const [fx, fz] = pl.forward();
      pl.body.vel.x -= fx * 4; pl.body.vel.z -= fz * 4;
      this.combo = 0; G.combat.cooldown = Math.min(G.combat.cooldown, 0.12);
      G.hitStop = 0.09;
      if (G.viewmodel && pl.firstPerson) G.viewmodel.onClash();
      this.swingPose = { pose: 'clash', t: 0, dur: 0.3 };
    } else if (hits) {
      // impacto: quanto mais forte o golpe, mais o mundo "trava", a câmera dá tranco e o FOV fecha
      const pw = riposte ? 2.6 : heavy ? 1.6 + charge * 0.6 : finisher ? 1.45 : dash ? 1.2 : fury ? 1.25 : 1;
      const extra = Math.min(2, hits - 1) * 0.012;
      G.hitStop = (riposte ? 0.13 : heavy ? 0.09 + charge * 0.04 : finisher ? 0.09 : dash ? 0.07 : clean ? 0.06 : 0.04) + extra;
      if (G.events) G.events.shake = Math.max(G.events.shake, riposte ? 0.45 : heavy ? 0.3 + charge * 0.15 : finisher ? 0.24 : 0.13);
      if (G.viewmodel && pl.firstPerson) G.viewmodel.onMeleeHit(clean ? pw : 0.6);
      if (pl.punchFov && clean) pl.punchFov(-(pw - 0.6) * 2.8);
      if (clean) { this.chain++; this.chainT = MELEE.chain.window; this.combatT = 0; }
      if (exec) { G.slowMo = 0.55; G.slowMoScale = 0.25; G.hitStop = 0.16; if (pl.punchFov) pl.punchFov(-8); if (G.events) G.events.shake = Math.max(G.events.shake, 0.6); }
      else if (riposte || (kills && (heavy || finisher))) { G.slowMo = riposte ? 0.32 : 0.2; G.slowMoScale = 0.35; }
      if (kills) this.onKills(kills, lastKilled, heavy || finisher || riposte || exec || touche);
    } else {
      if (riposte || dash) sfx.whiff(p);
      // golpe no vento perto de um inimigo habilidoso: ele aproveita a abertura
      {
        const cand = G.enemies.list.filter((e) => e.state !== 'dead' && !e.creature && !e.replica && e.m && (e.m.state === 'idle' || e.m.state === 'recover') && (SKILL[e.type] || 0) >= 0.5
          && Math.hypot(e.body.pos.x - p.x, e.body.pos.z - p.z) < e.def.range + 1.6).sort((a, b) => (SKILL[b.type] || 0) - (SKILL[a.type] || 0))[0];
        if (cand && Math.random() < (SKILL[cand.type] || 0)) { cand.cd = 0; if (cand.m.state === 'recover') cand.m.t = Math.min(cand.m.t, 0.05); this.punish = { e: cand, until: performance.now() + TACTIC.whiff * 1000 }; }
      }
    }
    return hits;
  }

  // ---------- reação dos inimigos aos golpes ----------
  // Golpe dele com ARMADURA: pesados, imbloqueáveis, giros e saltos (e o revide); chefes no meio do golpe.
  armored(e) {
    const ms = e.m; if (!ms) return false;
    if (e.armorT > 0) return true;
    if (ms.state !== 'windup' && ms.state !== 'strike') return false;
    if (e.def.boss) return true;
    const mv = ms.move; return !!mv && !!(mv.heavy || mv.unblock || mv.sweep || mv.leap);
  }
  // Atordoamento curto de um golpe limpo (sem estrelinhas): larga o golpe que estava armando.
  hitstunEnemy(e, dur) {
    const ms = e.m || (e.m = { state: 'idle', t: 0 });
    if (e.replica) { this.G.net.send({ t: 'emod', id: e.id, hs: Math.round(dur * 100) / 100 }); return; }
    if (e.def.ranged) { e.cd = Math.max(e.cd || 0, dur + 0.25); e.burstLeft = 0; e.aim = 0; return; } // atirador: perde o tiro e a mira
    if (ms.state === 'stagger' && ms.t >= dur) return; // já está mais atordoado
    if (ms.token) { this.tokens.delete(e); ms.token = false; } // a vez de atacar passa para outro (a pressão continua)
    Object.assign(ms, { state: 'hitstun', t: dur, dur, move: null, base: null, hit: 0, riposte: false, flinch: 0, armorSaid: false });
    this.setTell(e, null);
  }
  // conta os golpes seguidos que ele levou; true = chegou a hora do REVIDE
  countHit(e) {
    if (e.creature || e.replica || e.def.ranged || e.disarmedT > 0 || e.brokenT > 0) return false;
    const B = MELEE.breakout, now = performance.now();
    e.hitsTaken = (e.hitsTaken || []).filter((t) => now - t < B.window * 1000);
    e.hitsTaken.push(now);
    if (e.hitsTaken.length < (e.def.boss ? B.bossHits : B.hits)) return false;
    e.hitsTaken = [];
    return true;
  }
  // REVIDE: ele aguenta a sequência e devolve logo — empurrão (chute) ou um golpe pesado com armadura
  revide(e) {
    const G = this.G, ms = e.m;
    e.armorT = MELEE.breakout.armorT;
    if (!ms.token) { ms.token = true; this.tokens.add(e); }
    const kick = Math.random() < 0.4 && !(e.disarmedT > 0);
    Object.assign(ms, { state: 'windup', t: kick ? 0.34 : 0.42, move: kick ? { wind: 0.34, mult: 0.7, kick: true } : { wind: 0.42, mult: 1.1, heavy: true },
      hit: 0, base: null, mixed: true, read: true, cued: false, armorSaid: false });
    this.say(e.body.pos, 'REVIDE!', '#ff5b4b', true);
    sfx.swing(e.body.pos, true);
    if (G.vfx) { const p = e.body.pos; G.vfx.ring({ x: p.x, y: p.y + 0.05, z: p.z }, { color: 0xff5b3a, from: 0.3, to: 2.2, life: 0.3, opacity: 0.7 }); }
  }
  // ARREMESSO: empurrão forte com pulinho; voando ele bate em paredes e em outros inimigos
  launch(e, nx, nz, v, up) {
    if (e.creature || e.state === 'dead') return;
    const boss = !!e.def.boss, k = boss ? 0.3 : 1;
    this.knockEnemy(e, nx * v * k, nz * v * k, boss ? 0 : up);
    if (boss || e.replica) return;
    e.flyT = 0.75; e.flyBy = 'L'; e.flyHit = new Set([e]);
    e.body.vel.y = Math.max(e.body.vel.y || 0, up); e.body.grounded = false;
  }
  // voando: bateu na parede (PAREDE!) ou em outro inimigo (STRIKE! derruba os dois)
  flyCheck(e) {
    const G = this.G, k = e.knock, sp = Math.hypot(k.x, k.z);
    if (sp < MELEE.fly.min) return;
    const p = e.body.pos, nx = k.x / sp, nz = k.z / sp, y = p.y + 1.0 * (e.def.scale || 1), mine = e.flyBy === 'L';
    if (G.colliders.segmentBlocked(p.x, y, p.z, p.x + nx * 0.75, y, p.z + nz * 0.75)) {
      e.knock = null; e.flyT = 0;
      G.enemies.damage(e, MELEE.fly.wallDmg, e.flyBy || 'L');
      if (e.state !== 'dead') { this.staggerEnemy(e, MELEE.fly.wallStun); G.enemies.knockDown(e, 1.2); }
      const at = { x: p.x + nx * 0.5, y, z: p.z + nz * 0.5 };
      this.say(p, 'PAREDE!', '#ffb347', true); sfx.kick(p); sfx.hit(p, true);
      if (G.vfx) { G.vfx.dust(at, 14, 0xcbbf9e, 3); G.vfx.sparks(at, 10, 0xffd27a, 5, 0.35); }
      G.hitStop = Math.max(G.hitStop || 0, 0.07);
      if (G.events) G.events.shake = Math.max(G.events.shake, 0.3);
      if (mine) { this.gainFury(MELEE.fury.gain.fly); this.addStyle('wall'); }
      return;
    }
    for (const o of G.enemies.list) {
      if (o === e || o.state === 'dead' || o.creature || (e.flyHit && e.flyHit.has(o)) || Math.abs(o.body.pos.y - p.y) > 1.6) continue;
      const d = Math.hypot(o.body.pos.x - p.x, o.body.pos.z - p.z);
      if (d > 1.15 + (o.def.hitR || 0)) continue;
      if (e.flyHit) e.flyHit.add(o);
      G.enemies.damage(o, MELEE.fly.strikeDmg, e.flyBy || 'L'); G.enemies.damage(e, MELEE.fly.strikeDmg * 0.5, e.flyBy || 'L');
      if (o.state !== 'dead' && !o.def.boss) {
        this.hitstunEnemy(o, MELEE.fly.strikeStun); G.enemies.knockDown(o, 1.1);
        o.knock = { x: k.x * 0.6, z: k.z * 0.6 }; o.flyT = 0.4; o.flyBy = e.flyBy; o.flyHit = new Set([o, e]);
      }
      k.x *= 0.35; k.z *= 0.35;
      this.say(o.body.pos, 'STRIKE!', '#9fe8ff', true); sfx.kick(o.body.pos);
      G.hitStop = Math.max(G.hitStop || 0, 0.06);
      if (G.events) G.events.shake = Math.max(G.events.shake, 0.25);
      if (mine) { this.gainFury(MELEE.fury.gain.fly); this.addStyle('strike'); }
      break;
    }
  }
  // inimigo morto pelo golpe: o corpo é arremessado na direção do golpe
  fling(e, nx, nz, v) {
    if (e.replica || e.creature) return;
    e.fling = { vx: nx * v, vz: nz * v, vy: 2.5 + v * 0.25, y0: e.body.pos.y };
  }
  // matou: o último inimigo da luta ganha câmera lenta de cinema
  onKills(n, killed = null, big = false) {
    const G = this.G, pp = G.player.body.pos;
    this.gainFury(MELEE.fury.gain.kill * n); this.addStyle('kill');
    if (killed && !this.cine && !killed.replica && this.cineOn()) { // câmera de morte: último da luta, ou às vezes um golpe forte
      const last = !this.enemiesNear(16), okCd = performance.now() - this.cineAt > MELEE.cine.cd * 1000;
      if ((last && performance.now() - this.cineAt > 2500) || (big && okCd && !this.enemiesNear(5) && Math.random() < MELEE.cine.killChance)) { this.startCine(killed, 'kill'); return; }
    }
    const left = G.enemies.list.some((e) => e.state !== 'dead' && !e.creature && !e.def.ranged && Math.hypot(e.body.pos.x - pp.x, e.body.pos.z - pp.z) < 16 && (e.state === 'chase' || e.state === 'attack' || e.state === 'boarded'))
      || G.enemies.list.some((e) => e.state !== 'dead' && !e.creature && e.def.ranged && Math.hypot(e.body.pos.x - pp.x, e.body.pos.z - pp.z) < 22 && (e.state === 'chase' || e.state === 'attack' || e.state === 'boarded'));
    if (left) return;
    G.slowMo = 0.85; G.slowMoScale = 0.22; G.hitStop = Math.max(G.hitStop || 0, 0.12);
    if (G.player.punchFov) G.player.punchFov(-9);
    if (G.events) G.events.shake = Math.max(G.events.shake, 0.4);
    if (G.hud.flash) G.hud.flash('parry');
  }

  clashEnemy(e, nx, nz) {
    const ms = e.m, pp = this.G.player.body.pos;
    if (e.replica) this.G.net.send({ t: 'emod', id: e.id, cl: [Math.round(nx * 100) / 100, Math.round(nz * 100) / 100] });
    if (ms.token) { this.tokens.delete(e); ms.token = false; }
    Object.assign(ms, { state: 'clashed', t: MELEE.clash.recover, move: null, hit: 0 });
    this.setTell(e, null);
    e.knock = { x: nx * 2.8, z: nz * 2.8 };
    const at = new THREE.Vector3((pp.x + e.body.pos.x) / 2, pp.y + 1.35, (pp.z + e.body.pos.z) / 2);
    this.sparks(at, 22); sfx.clash(at);
    this.say(e.body.pos, 'CLANG!', '#ffe9a8', true);
  }

  // ---------- inimigos ----------
  // Empurrão causado pelo jogador local: num inimigo-réplica (multiplayer) o host é que aplica.
  knockEnemy(e, x, z, up = 0) {
    e.knock = { x, z };
    if (e.replica) this.G.net.send({ t: 'emod', id: e.id, kn: [Math.round(x * 10) / 10, Math.round(z * 10) / 10], ...(up ? { up: Math.round(up * 10) / 10 } : {}) });
  }
  // devolve a vez de atacar: o próximo só começa depois de um respiro curto
  releaseToken(e) {
    this.tokens.delete(e); if (e.m) e.m.token = false;
    const [a, b] = MELEE.tokenGap;
    this.gapUntil = performance.now() + (a + Math.random() * (b - a)) * 1000;
  }
  staggerEnemy(e, dur) {
    const ms = e.m || (e.m = {});
    if (e.replica) this.G.net.send({ t: 'emod', id: e.id, st: Math.round(dur * 100) / 100 });
    if (ms.token) { this.tokens.delete(e); ms.token = false; }
    Object.assign(ms, { state: 'stagger', t: dur, move: null, riposte: false, flinch: 0 });
    this.setTell(e, null);
  }

  // Empurrão/arremesso a cada quadro (corpo a corpo pelo enemyTick; atiradores direto pela IA deles)
  applyKnock(e, dt) {
    if (e.knock) {
      const fly = e.flyT > 0;
      if (fly) this.flyCheck(e); // arremessado: parede / outro inimigo no caminho
      if (e.knock) {
        e.body.pos.x += e.knock.x * dt; e.body.pos.z += e.knock.z * dt;
        const k = Math.exp(-(fly ? MELEE.fly.decay : 7) * dt); e.knock.x *= k; e.knock.z *= k;
        if (Math.abs(e.knock.x) + Math.abs(e.knock.z) < 0.05) e.knock = null;
      }
    }
    if (e.flyT > 0) e.flyT -= dt;
    if (e.armorT > 0) e.armorT -= dt;
  }

  // Chamado a cada quadro para inimigos de corpo a corpo próximos do jogador.
  // Retorna { pose, progress, hold } — hold = parar de andar.
  enemyTick(e, dt, dist) {
    const G = this.G, ms = e.m || (e.m = { state: 'idle', t: 0 }), def = e.def;
    if (this.cine && this.cine.e !== e) { this.applyKnock(e, dt); this.updatePosture(e, dt); ms.t -= dt; return { pose: 'walk', hold: true }; } // cena de cinema: os outros esperam
    this.applyKnock(e, dt);
    this.updateStars(e, dt, ms.state === 'stagger');
    this.updatePosture(e, dt);
    if (e.disarmedT > 0 && (e.disarmedT -= dt) <= 0) { // pega a arma de volta
      const wo = e.mesh.userData.weaponObj; if (wo) wo.visible = true;
      this.say(e.body.pos, 'pegou a arma de volta', '#c8d2da');
    }
    ms.t -= dt;
    switch (ms.state) {
      case 'bind': // lâminas travadas com o jogador (a força é decidida em updateBind)
        if (!this.bind || this.bind.e !== e) { ms.state = 'idle'; break; }
        return { pose: 'clash', progress: clamp(0.5 - this.bind.push * 0.35, 0.1, 0.9), hold: true };
      case 'stagger':
        if (ms.t <= 0) ms.state = 'idle';
        return { pose: 'stagger', hold: true };
      case 'engarde': { // guarda alta de esgrima: apara golpe leve de frente; no fim avança com uma estocada
        this.setTell(e, { engarde: true }, clamp(1 - ms.t / (ms.dur || 1.4), 0, 1));
        if (ms.t <= 0) {
          const L = MELEE.engarde.lunge;
          Object.assign(ms, { state: 'windup', t: L, move: { wind: L, mult: 1.1, dash: 2.6 }, hit: 0, base: null, cued: false, mixed: true, read: true });
          if (!ms.token) { ms.token = true; this.tokens.add(e); }
          return { pose: 'windup', progress: 0, hold: false };
        }
        return { pose: 'guard', progress: 0, hold: true };
      }
      case 'hitstun': // golpe limpo: cambaleia um instante e perde o golpe que estava armando
        if (ms.t <= 0) { ms.state = 'idle'; e.cd = Math.max(e.cd, 0.12); }
        return { pose: 'stagger', progress: clamp(1 - ms.t / (ms.dur || 0.3), 0, 1), hold: true };
      case 'guard':
        if (ms.t <= 0) {
          ms.state = 'idle'; e.cd = Math.min(e.cd, 0.2);
          if (ms.riposte) { // riposta: devolve o golpe logo depois de defender
            ms.riposte = false;
            ms.state = 'windup'; ms.move = { wind: 0.22, mult: 0.9 }; ms.t = 0.22; ms.hit = 0;
            if (!ms.token) { ms.token = true; this.tokens.add(e); }
            return { pose: 'windup', progress: 0, hold: true };
          }
        }
        return { pose: 'guard', hold: true };
      case 'clashed': // lâminas se chocaram: braço jogado para trás, vulnerável por um instante
        if (ms.t <= 0) { // se recompõe e fecha a guarda: agora só um golpe pesado (ou chute) abre
          const [a, b] = MELEE.clash.guard;
          ms.state = 'guard'; ms.t = a + Math.random() * (b - a); e.cd = Math.max(e.cd, 0.3);
          return { pose: 'guard', hold: true };
        }
        return { pose: 'clash', progress: 1 - ms.t / MELEE.clash.recover, hold: true };
      case 'windup': {
        // LEITURA: contra o jogador local, os habilidosos mudam o golpe no meio do aviso
        const sk0 = SKILL[e.type] || 0, local0 = !e.tgt || e.tgt.local !== false;
        if (local0 && sk0 > 0 && ms.hit === 0) {
          // defendeu cedo demais (antes da janela do parry): troca para chute ou golpe imbloqueável
          if (!ms.mixed && !ms.move.kick && !ms.move.unblock && this.blocking && this.blockT > 0.16 && ms.t > MELEE.block.parry + 0.14) {
            ms.mixed = true;
            if (Math.random() < sk0 * TACTIC.mixup * (0.45 + this.blockHabit())) {
              const kick = Math.random() < 0.55 || e.disarmedT > 0;
              ms.move = kick ? { wind: 0.4, mult: 0.6, kick: true } : { wind: 0.6, mult: 1.4, unblock: true }; ms.t = ms.move.wind; ms.base = null; ms.cued = false;
              this.say(e.body.pos, kick ? 'FINTA → CHUTE' : 'FINTA → IMBLOQUEÁVEL', kick ? '#5cc8ff' : '#c88aff');
            }
          }
          // esquivou cedo: ele SEGURA o golpe até a esquiva acabar
          if (!ms.read && this.dodge && this.dodge.t < 0.2 && ms.t > 0.06 && !ms.move.dash) {
            ms.read = true;
            if (Math.random() < sk0 * TACTIC.readDodge * (0.5 + this.dodgeHabit())) {
              ms.move = { ...ms.move, wind: ms.move.wind + TACTIC.readHold, feint: (ms.move.feint || 0) + TACTIC.readHold }; ms.t += TACTIC.readHold; ms.cued = false;
              this.say(e.body.pos, 'LEU A ESQUIVA', '#ffd0a0');
            }
          }
        }
        const mv = ms.move, feint = mv.feint || 0;
        // golpe atrasado: o braço chega no alto e SEGURA (p fica em 1) até soltar
        const p = Math.min(1, (1 - ms.t / mv.wind) * mv.wind / Math.max(0.05, mv.wind - feint));
        if (mv.dash && ms.hit === 0) this._dashIn(e, ms.t, mv); // investida: corre até o alvo durante o aviso
        if (mv.leap && ms.hit === 0) this._leapIn(e, ms.t, mv, ms); // salto: pula em cima do alvo
        // aviso de parry: o "!" fica branco no tempo certo (um pouco antes da janela, pelo tempo de reação)
        const tgtLocal = !e.tgt || e.tgt.local !== false;
        const cue = !ms.move.kick && !ms.move.unblock && tgtLocal && ms.t <= (ms.move.heavy ? MELEE.block.heavyParry : MELEE.block.parry) + MELEE.block.cueLead;
        if (cue && !ms.cued) { ms.cued = true; if (dist < 9) sfx.glint(e.body.pos); }
        this.setTell(e, ms.move, p, cue);
        if (ms.t <= 0) {
          ms.state = 'strike'; ms.t = 0.16; ms.hit = ms.hit || ms.move.hits || 1; ms.cued = false;
          ms.anim = ms.move.kick ? 'kick' : ms.move.heavy || ms.move.leap ? 'slam' : ms.move.sweep ? 'spin' : ms.move.dash ? 'thrust' : LIGHT_POSES[(Math.random() * LIGHT_POSES.length) | 0];
          ms.leapt = false;
          if (ms.move.sweep) ms.t = 0.26; // o giro leva mais tempo
          if (!ms.move.kick) sfx.swing(e.body.pos, !!(ms.move.heavy || ms.move.unblock));
          // investida: o golpe avança em direção ao jogador (recuar um passo não basta)
          const pp = (e.tgt && e.tgt.pos) || G.player.body.pos, dx = pp.x - e.body.pos.x, dz = pp.z - e.body.pos.z, l = Math.hypot(dx, dz) || 1;
          if (l > 1.1 && !ms.move.sweep && !ms.move.leap) e.knock = { x: dx / l * MELEE.enemy.lunge, z: dz / l * MELEE.enemy.lunge };
          if (ms.move.shock && G.vfx) G.vfx.shock({ x: e.body.pos.x + dx / l * 1.2, y: e.body.pos.y, z: e.body.pos.z + dz / l * 1.2 }, ms.move.unblock ? 0xb06aff : 0xe8d2a0, (ms.move.aoe || 3) * 1.4);
          if (ms.move.shock && G.events) G.events.shake = Math.max(G.events.shake, 0.25 * clamp(1 - dist / 12, 0, 1));
          this.enemyHit(e, ms.move, dist);
        }
        if (mv.kick) return { pose: 'kick', progress: p * 0.28, hold: true };
        if (mv.leap) return { pose: ms.leapt ? 'jump' : 'heavyWindup', progress: ms.leapt ? 0.5 : p, hold: true };
        return { pose: mv.heavy || mv.unblock ? 'heavyWindup' : mv.sweep ? 'charge' : 'windup', progress: p, hold: !mv.dash || ms.hit > 0 };
      }
      case 'strike': {
        const p = 1 - ms.t / 0.16;
        if (ms.anim === 'kick') { // o chute tem a animação inteira dentro do "golpe"
          if (ms.t <= 0) { ms.state = 'recover'; ms.hit = 0; ms.t = MELEE.enemy.recover; this.setTell(e, null); }
          return { pose: 'kick', progress: 0.3 + p * 0.5, hold: true };
        }
        if (ms.t <= 0) {
          ms.hit--;
          if (ms.hit > 0) { // combo: próximo golpe quase sem aviso (ou no ritmo do seq) — o último pode ser pesado
            const done = (ms.move.hits || 1) - ms.hit, base = ms.base || ms.move;
            ms.base = base;
            const gap = base.seq ? base.seq[Math.min(base.seq.length - 1, done - 1)] : 0.16, last = ms.hit === 1 && base.last;
            ms.state = 'windup'; ms.t = gap * (e.enraged ? 0.85 : 1);
            ms.move = { ...base, wind: ms.t, feint: 0, dash: 0, heavy: base.heavy || last, mult: base.mult * (last ? 1.5 : 1), aoe: last ? 0 : base.aoe, shock: last ? false : base.shock };
          }
          else {
            ms.state = 'recover'; ms.hit = 0; ms.base = null; ms.t = (ms.move.heavy || ms.move.unblock ? MELEE.enemy.heavyRecover : MELEE.enemy.recover) * (ms.move.sweep ? 1.3 : 1); this.setTell(e, null);
            // os habilidosos recuam um passo depois de atacar (não ficam parados esperando o troco)
            const sk = SKILL[e.type] || 0, T = e.tgt || G.enemies.localT, tp = T.pos || G.player.body.pos;
            if (sk >= 0.6 && Math.random() < TACTIC.backstep * sk && !ms.move.heavy) {
              const bx = e.body.pos.x - tp.x, bz = e.body.pos.z - tp.z, bl = Math.hypot(bx, bz) || 1;
              e.knock = { x: bx / bl * 5.5, z: bz / bl * 5.5 }; ms.t *= 0.6;
            }
          }
        }
        return { pose: ms.anim || 'slashR', progress: ms.anim === 'spin' ? 1 - ms.t / 0.26 : p, hold: true };
      }
      case 'evade':
        if (ms.t <= 0) ms.state = 'idle';
        return { pose: 'sidestep', progress: 1 - ms.t / 0.3, hold: true };
      case 'recover':
        if (ms.t <= 0) {
          ms.state = 'idle'; e.cd = def.cd * (0.25 + Math.random() * 0.35);
          if (ms.token) { this.releaseToken(e); }
        }
        return { pose: 'walk', hold: true };
      default: break;
    }
    if (ms.flinch > 0) { ms.flinch -= dt; return { pose: 'stagger', hold: true }; }
    // EM GUARDA: os esgrimistas leem quem martela o clique (e às vezes levantam a guarda sozinhos)
    {
      const EG = MELEE.engarde, egk = EG.types[e.type], who = e.tgt || G.enemies.localT;
      if (egk && who.local !== false && dist < 3.6 && !ms.token && !(e.disarmedT > 0) && !(e.brokenT > 0) && performance.now() > (e.egAt || 0)) {
        const read = this.mashScore() > 0.45;
        if (Math.random() < (read ? EG.read : EG.chance * dt) * egk) {
          e.egAt = performance.now() + (EG.cd[0] + Math.random() * (EG.cd[1] - EG.cd[0])) * 1000;
          const dur = EG.dur[0] + Math.random() * (EG.dur[1] - EG.dur[0]);
          Object.assign(ms, { state: 'engarde', t: dur, dur, move: null, hit: 0, base: null });
          this.say(e.body.pos, read ? 'LEU VOCÊ — EM GUARDA' : 'EM GUARDA', '#7fe8ff');
          sfx.glint(e.body.pos);
          this.setTell(e, { engarde: true }, 0);
          return { pose: 'guard', hold: true };
        }
      }
    }
    // ocioso: defende quando o jogador carrega um pesado ou ataca de perto
    // alvo do inimigo (jogador local ou aliado); as reações ao seu golpe só valem contra o jogador local
    const pl = e.tgt || G.enemies.localT, mine = pl.local !== false;
    if (mine && dist < 3.2 && (this.charging || (G.combat.swing > 0 && this.pending)) && !ms.guardTried) {
      ms.guardTried = true;
      const hitNow = e.hitsTaken && e.hitsTaken.length && performance.now() - e.hitsTaken[e.hitsTaken.length - 1] < 1200; // apanhando: não dá tempo de levantar a guarda
      if (!hitNow && Math.random() < (GUARD_CHANCE[e.type] || 0) * 0.6) { ms.state = 'guard'; ms.t = 0.8 + Math.random() * 0.5; ms.crack = 0; return { pose: 'guard', hold: true }; }
    }
    if (!this.pending && !this.charging) ms.guardTried = false;
    // carregando o pesado colado nele: os habilidosos interrompem com um golpe rápido
    if (mine && this.charging && dist < def.range + 1 && !ms.chargeReact && !(e.disarmedT > 0)) {
      ms.chargeReact = true;
      if (Math.random() < (SKILL[e.type] || 0) * TACTIC.chargePunish) {
        if (!ms.token) { ms.token = true; this.tokens.add(e); }
        Object.assign(ms, { state: 'windup', t: 0.3, move: { wind: 0.3, mult: 0.75 }, hit: 0, base: null, mixed: true, read: true, cued: false });
        this.say(e.body.pos, 'INTERROMPE!', '#ffd0a0');
        return { pose: 'windup', progress: 0, hold: true };
      }
    }
    if (!this.charging) ms.chargeReact = false;
    // desvia do seu golpe que está vindo (pulo lateral)
    if (mine && this.pending && dist < 2.8 && !ms.evadeTried) {
      ms.evadeTried = true;
      const dg = def.dodge, ready = !dg || performance.now() >= (e.dodgeAt || 0); // esquivos: chance alta, mas com recarga
      if (ready && Math.random() < (dg ? dg.chance * 0.6 : (EVADE_CHANCE[e.type] || 0) * 0.7)) {
        if (dg) e.dodgeAt = performance.now() + dg.cd * 1000;
        const pp = pl.pos || G.player.body.pos, dx = pp.x - e.body.pos.x, dz = pp.z - e.body.pos.z, l = Math.hypot(dx, dz) || 1, sd = Math.random() < 0.5 ? 1 : -1;
        e.knock = { x: -dz / l * 7 * sd - dx / l * 2, z: dx / l * 7 * sd - dz / l * 2 };
        e.mesh.userData.pill && (e.mesh.userData.pill.userData.rollDir = sd);
        ms.state = 'evade'; ms.t = 0.3;
        return { pose: 'sidestep', progress: 0, hold: true };
      }
    }
    if (!this.pending) ms.evadeTried = false;
    // começa um ataque se estiver perto, sem recarga e com "vaga" (no máximo N atacando juntos)
    // e só quem o diretor de combate deixou chegar perto (os outros esperam a vez mais afastados)
    // vagas contadas por jogador alvo: cada aliado também só apanha de 1 por vez
    const key = pl.key || 'L', busy = [...this.tokens].filter((x) => ((x.tgt && x.tgt.key) || 'L') === key).length;
    // ataque em conjunto (diretor de combate): por um instante 2 podem atacar juntos, sem o respiro entre eles
    const gang = this.gang && performance.now() < (this.gang[key] || 0);
    const punisher = this.punish && this.punish.e === e && performance.now() < this.punish.until; // golpe seu no vento: ele não espera a vez
    const free = ms.token || punisher || (gang ? busy < 2 : busy < MELEE.tokens && performance.now() >= (this.gapUntil || 0));
    const all = MOVES[e.type] || MOVES.melee, near = dist < def.range + 0.4;
    // longe demais para o golpe normal, mas no alcance de uma investida?
    let moves = near ? all : all.filter((m) => (m.dash && dist < def.range + m.dash) || (m.leap && dist > def.range + 1.2 && dist < def.range + m.leap));
    if (e.disarmedT > 0) moves = moves.filter((m) => !m.heavy && !m.unblock && !m.sweep && !m.aoe); // sem arma: só socos e chutes
    if (!pl.dead && !pl.downed && moves.length && e.cd <= 0 && e.los !== false && e.engaged !== false && free) {
      // contra quem fica só defendendo, o chute e o golpe imbloqueável ficam bem mais prováveis
      const turtle = mine ? this.blocking : pl.guard;
      const wOf = (m) => m.w * ((m.kick || m.unblock) && turtle ? 4 : 1) * (m.dash && near ? 0.35 : 1) * (m.leap ? (near ? 0 : 2.5) : 1), total = moves.reduce((s, m) => s + wOf(m), 0);
      let r = Math.random() * total, move = moves[0];
      for (const m of moves) { r -= wOf(m); if (r <= 0) { move = m; break; } }
      if (e.enraged) move = { ...move, wind: move.wind * 0.82, hits: move.hits ? move.hits + 1 : move.heavy || move.unblock ? 1 : 2, seq: move.seq ? [...move.seq, 0.16] : move.seq }; // fúria: mais rápido e um golpe a mais
      if (punisher) { move = { ...move, wind: move.wind * 0.75, feint: 0 }; this.punish = null; }
      ms.state = 'windup'; ms.t = move.wind; ms.move = move; ms.base = null; ms.hit = 0; ms.token = true; this.tokens.add(e);
      ms.mixed = false; ms.read = false;
      if (move.unblock && mine && dist < 10) this.say(e.body.pos, 'IMBLOQUEÁVEL', '#c88aff');
      else if (mine && dist < 10) this.bark(e);
      ms.leapt = false; ms.armorSaid = false;
      if (move.leap && mine && dist < 12) this.say(e.body.pos, 'SALTO!', '#ffb347');
      return { pose: move.heavy || move.unblock || move.leap ? 'heavyWindup' : move.kick ? 'kick' : 'windup', progress: 0, hold: !move.dash };
    }
    return null; // segue a IA normal (perseguir/rodear)
  }

  // Investida: na 2ª metade do aviso o inimigo dispara em direção ao alvo e chega no alcance do golpe.
  _dashIn(e, remain, mv) {
    if (remain > mv.wind * 0.55) return;
    const T = e.tgt || this.G.enemies.localT, pp = T.pos || this.G.player.body.pos, p = e.body.pos;
    const dx = pp.x - p.x, dz = pp.z - p.z, l = Math.hypot(dx, dz) || 1, gap = l - e.def.range * 0.75 - (e.def.hitR || 0);
    if (gap <= 0) { e.knock = null; return; }
    const v = clamp(gap / Math.max(0.08, remain), 0, 15);
    e.knock = { x: dx / l * v, z: dz / l * v };
    e.yaw = Math.atan2(dx, dz);
    if (this.G.vfx && Math.random() < 0.5 && e.body.grounded !== false) this.G.vfx.dust(p, 2, 0xcbbf9e, 1.5);
  }

  // Salto: no meio do aviso ele pula e cai em cima do alvo (golpe em área ao pousar, com armadura).
  _leapIn(e, remain, mv, ms) {
    if (remain > mv.wind * 0.75) return; // agacha um instante (aviso) e decola
    const T = e.tgt || this.G.enemies.localT, pp = T.pos || this.G.player.body.pos, p = e.body.pos;
    const dx = pp.x - p.x, dz = pp.z - p.z, l = Math.hypot(dx, dz) || 1, gap = l - e.def.range * 0.6 - (e.def.hitR || 0);
    if (!ms.leapt) { // decola
      ms.leapt = true;
      e.body.vel.y = CFG.gravity * Math.max(0.2, remain) * 0.5; e.body.grounded = false;
      if (this.G.vfx) this.G.vfx.dust(p, 8, 0xcbbf9e, 2.5);
      sfx.swing(p, true);
    }
    if (gap <= 0) { e.knock = null; return; }
    const v = clamp(gap / Math.max(0.08, remain), 0, 16);
    e.knock = { x: dx / l * v, z: dz / l * v };
    e.yaw = Math.atan2(dx, dz);
  }

  enemyHit(e, move, dist) {
    const G = this.G, T = e.tgt || G.enemies.localT, pl = T, pp = T.pos || G.player.body.pos, p = e.body.pos;
    const d = Math.hypot(pp.x - p.x, pp.z - p.z);
    const reach = move.aoe || e.def.range + (move.sweep ? 0.9 : move.dash ? 1 : 0.5);
    if (pl.dead || pl.downed || d > reach || Math.abs(pp.y - p.y) > 1.8) { this.say(e.body.pos, 'ERROU', '#c8d2da'); return; }
    if (G.colliders.segmentBlocked(p.x, p.y + 1.0, p.z, pp.x, pp.y + 1.0, pp.z)) { this.say(e.body.pos, 'ERROU', '#c8d2da'); return; } // parede no meio
    // golpe direcional: só acerta quem está na frente (exceto a pancada em área)
    if (!move.aoe && !move.sweep && d > 0.6 && ((pp.x - p.x) * Math.sin(e.yaw) + (pp.z - p.z) * Math.cos(e.yaw)) / d < 0.25) { this.say(e.body.pos, 'ERROU', '#c8d2da'); return; }
    if (T.local === false) { // aliado: ele recebe o golpe e se defende (bloqueio/parry/esquiva) do lado dele
      G.enemies.hurt(T, e.def.dmg * move.mult * (e.disarmedT > 0 ? 0.45 : 1), e.def.nome, e, { k: move.kick ? 'kick' : 'melee', h: move.heavy ? 1 : 0, u: move.unblock ? 1 : 0 });
      return;
    }
    const dm = e.disarmedT > 0 ? 0.45 : 1; // desarmado bate fraco
    if (move.kick) { this.incomingKick(e, e.def.dmg * move.mult * dm); return; }
    this.incoming(e.def.dmg * move.mult * dm, e.def.nome, e, !!move.heavy, !!move.unblock);
  }

  // Esquiva que pegou o golpe no comecinho dela: câmera lenta + contra-ataque liberado.
  dodged(attacker) {
    const G = this.G, pp = G.player.body.pos, dg = this.dodge;
    if (dg && !dg.perfect && dg.t <= MELEE.perfectDodge && attacker && attacker.state !== 'dead') {
      dg.perfect = true;
      this.say(pp, 'ESQUIVA PERFEITA', '#8fffb0', true);
      sfx.perfectDodge(pp);
      G.slowMo = 0.45; G.slowMoScale = 0.3;
      this.riposte = { t: MELEE.riposte.window, e: attacker, kind: 'dodge' };
      this.stamina = Math.min(MELEE.stamina.max, this.stamina + 10);
      this.gainFury(MELEE.fury.gain.dodge); this.addStyle('dodge');
      if (G.player.punchFov) G.player.punchFov(3);
      return;
    }
    this.say(pp, 'ESQUIVOU', '#8fffb0');
  }
  breakChain() { this.chain = 0; this.chainT = 0; }

  // Chute do inimigo: atravessa o bloqueio e quebra a guarda. Esquive ou bata nele antes.
  incomingKick(e, dmg) {
    const G = this.G, pl = G.player, pp = pl.body.pos;
    if (this.iframes > 0) { this.dodged(e); return; }
    this.breakChain();
    const ax = pp.x - e.body.pos.x, az = pp.z - e.body.pos.z, l = Math.hypot(ax, az) || 1;
    if (this.blocking) {
      this.stunT = 0.75; this.blocking = false; this.spend(25);
      this.say(pp, 'GUARDA QUEBRADA', '#ff8a5c', true);
      sfx.guardBreak(pp);
      G.survival.damage(dmg * 0.5, e.def.nome);
    } else { sfx.kick(pp); G.survival.damage(dmg, e.def.nome); }
    pl.body.vel.x += ax / l * 6; pl.body.vel.z += az / l * 6; pl.body.vel.y = 2.5; pl.body.grounded = false;
    G.hitStop = 0.06;
  }

  // Dano corpo a corpo chegando no jogador: esquiva, parry, bloqueio ou dano cheio.
  incoming(dmg, source, attacker, heavy, unblock = false) {
    const G = this.G, pl = G.player, pp = pl.body.pos;
    if (this.iframes > 0) { if (attacker) this.dodged(attacker); else this.say(pp, 'ESQUIVOU', '#8fffb0'); return; }
    if (unblock && this.blocking) { // imbloqueável: a defesa não segura — guarda quebrada e dano cheio
      this.stunT = 0.8; this.blocking = false; this.spend(30);
      this.say(pp, 'GUARDA QUEBRADA', '#c88aff', true);
      sfx.guardBreak(pp);
      this.blocking = false;
    }
    if (this.blocking && attacker) {
      const [fx, fz] = pl.forward(), ax = attacker.body.pos.x - pp.x, az = attacker.body.pos.z - pp.z, l = Math.hypot(ax, az) || 1;
      if ((ax * fx + az * fz) / l > MELEE.block.arc) {
        if (this.parryOk && this.blockT <= (heavy ? MELEE.block.heavyParry : MELEE.block.parry)) { // PARRY
          this.parried = true;
          this.staggerEnemy(attacker, heavy ? 2.0 : 1.6);
          this.addPosture(attacker, heavy ? MELEE.posture.heavyParry : MELEE.posture.parry);
          if (heavy && Math.random() < 0.3) this.disarm(attacker); // parry perfeito no pesado: às vezes arranca a arma dele
          this.knockEnemy(attacker, ax / l * 2.4, az / l * 2.4);
          this.stamina = Math.min(MELEE.stamina.max, this.stamina + 15);
          this.riposte = { t: MELEE.riposte.window, e: attacker, kind: 'parry' };
          this.gainFury(MELEE.fury.gain.parry); this.addStyle('parry');
          this.say(attacker.body.pos, heavy ? 'PARRY PERFEITO!' : 'PARRY!', '#ffe14d', true);
          sfx.parry(pp);
          // trava curta + câmera lenta: dá tempo de ver o inimigo aberto e mandar a riposta
          G.hitStop = 0.07; G.slowMo = heavy ? 0.5 : 0.38; G.slowMoScale = 0.28;
          this.parryAnim = { t: 0, dur: 0.42 };
          G.hud.flash('parry'); // borda dourada rápida
          if (G.events) G.events.shake = Math.max(G.events.shake, 0.3);
          if (pl.punchFov) pl.punchFov(-6);
          const at = new THREE.Vector3((pp.x + attacker.body.pos.x) / 2, pp.y + 1.3, (pp.z + attacker.body.pos.z) / 2);
          this.sparks(at, 26);
          if (G.vfx) { G.vfx.sparks(at, 22, 0xffd86a, 9, 0.5); G.vfx.flash(at, { color: 0xfff0b0, size: 1.6, life: 0.2 }); G.vfx.ring({ x: pp.x, y: pp.y, z: pp.z }, { color: 0xffd86a, from: 0.4, to: 3.4, life: 0.4, opacity: 0.6 }); }
          if (G.viewmodel && pl.firstPerson && this.weapon) G.viewmodel.onSwing(this.weapon, 'parry', 0.28);
          return;
        }
        this.spend(MELEE.block.cost * (heavy ? 2 : 1));
        if (this.stamina <= 0) { // guarda quebrada: atordoado e toma metade
          this.stunT = 0.9; this.blocking = false;
          this.say(pp, 'GUARDA QUEBRADA', '#ff8a5c', true);
          sfx.guardBreak(pp);
          G.survival.damage(dmg * 0.5, source);
          this.breakChain();
          return;
        }
        this.say(pp, 'BLOQUEOU', '#8fd3ff');
        sfx.block(pp);
        this.sparks(new THREE.Vector3(pp.x + ax / l * 0.6, pp.y + 1.3, pp.z + az / l * 0.6), heavy ? 18 : 10);
        G.survival.damage(dmg * (heavy ? MELEE.block.heavyMult : MELEE.block.mult), source);
        G.hitStop = 0.05;
        // tranco da defesa: a arma é empurrada contra você e você escorrega um passo para trás
        this.blockHit = { t: 0, dur: heavy ? 0.38 : 0.26, heavy: !!heavy };
        pl.body.vel.x -= ax / l * (heavy ? 4.5 : 2.2); pl.body.vel.z -= az / l * (heavy ? 4.5 : 2.2);
        if (G.viewmodel && pl.firstPerson) G.viewmodel.onBlockHit(heavy);
        if (G.events) G.events.shake = Math.max(G.events.shake, heavy ? 0.3 : 0.12);
        return;
      }
    }
    G.survival.damage(dmg, source);
    this.cancelCharge(); // apanhou: perde o pesado que estava carregando
    sfx.hit(pp, heavy);
    this.breakChain();
    if (heavy || unblock) { // pancada pesada empurra o jogador
      const ax = pp.x - attacker.body.pos.x, az = pp.z - attacker.body.pos.z, l = Math.hypot(ax, az) || 1;
      pl.body.vel.x += ax / l * 6; pl.body.vel.z += az / l * 6; pl.body.vel.y = 4; pl.body.grounded = false;
    }
  }

  // Aviso do golpe: luva brilhando (vermelho = leve, amarelo = pesado) + "!" sobre a cabeça.
  setTell(e, move, p = 0, cue = false) {
    const pill = e.mesh.userData.pill;
    if (!e.tell) {
      e.tell = new THREE.Sprite(new THREE.SpriteMaterial({ map: bang('!', '#ff3b2b'), depthTest: false, transparent: true }));
      e.tell.scale.setScalar(0.3); e.tell.position.y = e.mesh.userData.tellY || 2.2; e.tell.renderOrder = 10; e.mesh.add(e.tell);
      e.gloveMats = pill && pill.userData.parts.gloveMat ? [pill.userData.parts.gloveMat] : [];
    }
    if (!move) { e.tell.visible = false; for (const m of e.gloveMats) m.emissive && m.emissive.setRGB(0, 0, 0); return; }
    e.tell.visible = true;
    if (move.unblock || move.engarde) cue = false; // imbloqueável não tem parry: o aviso fica roxo até o fim
    e.tell.material.map = move.engarde ? bang('⚔', '#7fe8ff') : move.unblock ? bang('⚠', '#c070ff') : move.kick ? bang('✋', '#5cc8ff') : cue ? bang(move.heavy ? '!!' : '!', '#ffffff') : bang(move.heavy ? '!!' : '!', move.heavy ? '#ffd23f' : '#ff3b2b');
    e.tell.scale.setScalar(cue ? 0.44 : 0.26 + p * 0.1 + Math.sin(p * 30) * 0.02); // agora! = branco e maior
    const k = 0.3 + p * 0.9;
    for (const m of e.gloveMats) if (m.emissive) { if (move.engarde) m.emissive.setRGB(0, 0.5 + p * 0.3, 0.9); else if (move.unblock) m.emissive.setRGB(k * 0.7, 0, k * 1.2); else if (move.kick) m.emissive.setRGB(0, k * 0.5, k); else if (cue) m.emissive.setRGB(1.4, 1.3, 1.1); else m.emissive.setRGB(k, move.heavy ? k * 0.75 : k * 0.08, 0); }
  }

  updateStars(e, dt, on) {
    if (!on && !e.stars) return;
    if (!e.stars) {
      e.stars = new THREE.Group(); e.stars.position.y = (e.mesh.userData.tellY || 2.2) + 0.05;
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: star(), depthTest: false, transparent: true }));
        s.scale.setScalar(0.28); s.renderOrder = 10; e.stars.add(s);
      }
      e.mesh.add(e.stars);
    }
    e.stars.visible = on;
    if (!on) return;
    e.starA = (e.starA || 0) + dt * 5;
    e.stars.children.forEach((s, i) => { const a = e.starA + i * 2.094; s.position.set(Math.cos(a) * 0.45, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.45); });
  }

  // ---------- faíscas (parry/bloqueio) ----------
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
    if (this.parryAnim) { this.parryAnim.t += dt; if (this.parryAnim.t >= this.parryAnim.dur) this.parryAnim = null; }
    if (this.blockHit) { this.blockHit.t += dt; if (this.blockHit.t >= this.blockHit.dur) this.blockHit = null; }
    if (!this.sparkPts) return;
    const a = this.sparkPts.geometry.attributes.position.array;
    this.sparkData.forEach((s, i) => {
      if (s.life > 0) { s.life -= dt; s.v.y -= 18 * dt; s.p.addScaledVector(s.v, dt); if (s.life <= 0) s.p.y = -999; }
      a[i * 3] = s.p.x; a[i * 3 + 1] = s.p.y; a[i * 3 + 2] = s.p.z;
    });
    this.sparkPts.geometry.attributes.position.needsUpdate = true;
  }

  // ---------- números de dano / avisos ----------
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
    const cam = this.G.camera, v = new THREE.Vector3();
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

