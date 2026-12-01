// IA de inimigos com máquina de estados reutilizável:
// idle -> patrulha -> (percepção) perseguição -> ataque / recuo -> procura -> morte.
// Só "pensam" a 5 Hz e apenas quando o jogador está por perto (ativação por distância).
import * as THREE from '../three.js';
import { mulberry32, hash2, lerpAngle, rot, clamp, clock } from '../core/util.js';
import { waveHeight, sea } from '../world/ocean.js';
import { woodTexture, woodBump, repeated, scaleBoxUVs } from '../world/textures.js';
import { CFG } from '../config.js';
import { makeEnemyPill, animateEnemy } from './evilpills.js';
import { inRoom } from '../world/camp.js';
import { SHIP, shipHalfWidth } from '../world/navalmodels.js';
import { SIEGE } from './siege.js';
const SIEGE_MORTAR = () => SIEGE.mortar;
import { ZONES, zoneOf } from './zones.js';
import { rollRarity } from './loot.js';
import { sfx } from '../core/sfx.js';

export const ENEMY_TYPES = {
  melee:    { nome: 'Saqueador', hp: 85,  speed: 3.2, dmg: 10, range: 1.8, cd: 1.0, cor: 0xa83a32, scale: 1 },
  atirador: { nome: 'Atirador',  hp: 55,  speed: 2.4, dmg: 7,  range: 22,  cd: 1.7, cor: 0x7a6a2a, scale: 1, ranged: true },
  pesado:   { nome: 'Brutamontes', hp: 190, speed: 1.9, dmg: 22, range: 2.2, cd: 1.6, cor: 0x4a2a5a, scale: 1.3 },
  rapido:   { nome: 'Corredor',  hp: 50,  speed: 5.2, dmg: 6,  range: 1.6, cd: 0.6, cor: 0xc56a1e, scale: 0.85 },
  // --- sobreviventes (acampamentos das ilhas) ---
  lanceiro: { nome: 'Lanceiro', hp: 70, speed: 3.0, dmg: 11, range: 2.6, cd: 1.2, cor: 0x8a6a3a, scale: 1, ring: 2.6, hitR: 0 },          // lança: alcance longo
  esquivo:  { nome: 'Esquivo', hp: 70, speed: 3.8, dmg: 9, range: 1.8, cd: 0.9, cor: 0x3a7a5a, scale: 0.95, dodge: { cd: 3.5, chance: 0.8 } }, // desvia (com recarga)
  // --- piratas (balsas e abordagem) ---
  duelista: { nome: 'Pirata duelista', hp: 90, speed: 4.6, dmg: 12, range: 1.9, cd: 1.0, cor: 0x7a1e2a, scale: 1.05, dodge: { cd: 3, chance: 0.75 } },
  pistoleiro: { nome: 'Pirata pistoleiro', hp: 70, speed: 3.6, dmg: 9, range: 16, cd: 3.4, cor: 0x3b2a1d, scale: 1, ranged: true, acc: 0.55, keep: 6 }, // tiro único, recarga lenta
  bombardeiro: { nome: 'Pirata bombardeiro', hp: 65, speed: 3.4, dmg: 0, range: 16, cd: 99, cor: 0x2a2a2a, scale: 1, ranged: true, burst: 0, skill: 'bomb', keep: 7 },
  // --- soldados (bases militares e bunkers) ---
  escopeteiro: { nome: 'Escopeteiro', hp: 105, speed: 3.2, dmg: 4, range: 11, cd: 2.4, cor: 0x4b5530, scale: 1.05, ranged: true, pellets: 6, acc: 0.45, close: true },
  elite: { nome: 'Atirador de elite', hp: 70, speed: 2.6, dmg: 0, range: 45, cd: 99, cor: 0x3f4a2a, scale: 1, ranged: true, burst: 0, skill: 'snipe' }, // mira laser antes do tiro
  morteiro: { nome: 'Morteiro', hp: 55, speed: 0, dmg: 0, range: 80, cd: 6.5, cor: 0x4a4a3a, scale: 1, ranged: true, mortar: true },
  soldado:  { nome: 'Soldado', hp: 115, speed: 3.0, dmg: 7, range: 28, cd: 1.9, cor: 0x4b5530, scale: 1.05, ranged: true, burst: 3, acc: 0.6 },
  pirata:   { nome: 'Pirata', hp: 95, speed: 5.4, dmg: 13, range: 1.8, cd: 1.2, cor: 0x553b2d, scale: 1.05, raftSpeed: 7.2 },
  // chefes da seca (ver bosses.js): ring = distância em que rodeia o jogador, hitR = raio do corpo
  // (o alcance da sua arma conta a partir da borda), armor = dano que passa pelo casco fechado
  escafandrista: { nome: 'Escafandrista amaldiçoado', hp: 320, speed: 2.4, dmg: 15, range: 2.3, cd: 1.6, cor: 0x4d5d62, scale: 1.3, boss: 'mini', ring: 2.5, hitR: 0.35 },
  // chefe das bases militares: gira a minigun (aviso), solta uma rajada longa e superaquece
  metralhador: { nome: 'Metralhador', hp: 700, speed: 1.7, dmg: 5, range: 30, cd: 4.2, cor: 0x3a4226, scale: 1.35, ranged: true, boss: 'minigun', burst: 34, burstGap: 0.07, acc: 0.4, spinUp: 1.2, hitR: 0.4 },
  // --- Zona 51 (fim de jogo): agentes de terno, cientistas com gás, mutantes e ciborgues ---
  agente:   { nome: 'Agente', hp: 125, speed: 3.5, dmg: 9, range: 26, cd: 1.6, cor: 0x1a1a1e, scale: 1.02, ranged: true, burst: 2, acc: 0.64, keep: 7, dodge: { cd: 4, chance: 0.5 } },
  cientista: { nome: 'Cientista louco', hp: 85, speed: 3.0, dmg: 0, range: 15, cd: 99, cor: 0xe8e4d6, scale: 1, ranged: true, burst: 0, skill: 'bomb', keep: 8 },
  mutante:  { nome: 'Mutante', hp: 150, speed: 4.6, dmg: 14, range: 1.9, cd: 0.9, cor: 0x5aff6a, scale: 1.1 },
  ciborgue: { nome: 'Ciborgue', hp: 280, speed: 2.3, dmg: 24, range: 2.4, cd: 1.6, cor: 0x7a8088, scale: 1.3, hitR: 0.35 },
  // chefes da plataforma Leviatã (evento SOS) — habilidades em bossskills.js
  soldador:   { nome: 'O Soldador', hp: 650, speed: 2.8, dmg: 16, range: 2.4, cd: 1.4, cor: 0xd8731a, scale: 1.4, boss: 'solda', hitR: 0.4 },
  quimico:    { nome: 'Dr. Gás', hp: 620, speed: 2.7, dmg: 13, range: 2.2, cd: 1.2, cor: 0x5f8a2a, scale: 1.3, boss: 'gas', hitR: 0.35 },
  perfurador: { nome: 'O Perfurador', hp: 1000, speed: 2.1, dmg: 26, range: 2.9, cd: 1.8, cor: 0x8a6a2a, scale: 1.6, boss: 'broca', hitR: 0.55 },
  faisca:     { nome: 'Faísca', hp: 820, speed: 3.7, dmg: 14, range: 2.0, cd: 1.0, cor: 0x3a6ad8, scale: 1.3, boss: 'raio', hitR: 0.35 },
  fantasma: { nome: 'Pirata fantasma', hp: 80, speed: 4.6, dmg: 6, range: 1.8, cd: 1.5, cor: 0x8fe8d8, scale: 1.05 }, // fraco, mas atravessa a névoa
};
// Quem aparece onde (por dificuldade = distância na rota):
//   sobreviventes nos acampamentos (cabana, tendas, forte, vigia, sucata); soldados nas bases
//   militares e bunkers; piratas no mar (balsas e navios de abordagem); fantasmas no navio-fantasma.
const BY_DIFF = [['melee', 'melee', 'lanceiro'], ['melee', 'rapido', 'lanceiro'], ['melee', 'lanceiro', 'atirador', 'esquivo', 'rapido'], ['lanceiro', 'atirador', 'pesado', 'esquivo', 'rapido'], ['atirador', 'pesado', 'esquivo', 'lanceiro', 'pesado']];
const SOLDIERS = (r, high, diff) => high ? (diff >= 2 && r() < 0.45 ? 'elite' : 'soldado') : (() => { const x = r(); return x < 0.45 ? 'soldado' : x < 0.7 ? 'escopeteiro' : x < 0.85 ? 'pesado' : 'melee'; })();
export function pirateType(diff, roll = Math.random()) {
  if (diff < 1) return roll < 0.8 ? 'pirata' : 'pistoleiro';
  return roll < 0.45 ? 'pirata' : roll < 0.65 ? 'duelista' : roll < 0.85 ? 'pistoleiro' : 'bombardeiro';
}
const SIGHT = 22, LOSE = 36, ACTIVE = 75;
const FOV_COS = Math.cos(65 * Math.PI / 180); // cone de visão: 130° à frente
const HEAR = 3.5;                              // perto assim ele percebe mesmo de costas
// Diretor de combate: evita que todos se atropelem em cima do jogador.
// Só alguns corpo a corpo ficam "engajados" (perto); os outros esperam num anel mais afastado,
// rodeando devagar, e entram aos poucos (rodízio). Atiradores também revezam as rajadas.
export const COMBAT_DIRECTOR = {
  engaged: 3,          // corpo a corpo perto do jogador ao mesmo tempo (até 2 golpeiam juntos — ver MELEE.tokens)
  waitRadius: 4.6,     // anel de espera dos demais
  rotateAfter: 7,      // s engajado antes de dar a vez para quem está esperando
  gangChance: 0.35,    // por segundo, com 2 engajados: chance de atacarem JUNTOS (um de cada lado)
  gangDur: 2.2,        // s de janela do ataque em conjunto
  gangCooldown: 4,     // s mínimo entre ataques em conjunto
  flank: 0.7,          // rad: os dois engajados se posicionam assim para cada lado
  separation: 1.35,    // m: inimigos se afastam uns dos outros (sem empilhar)
  bursts: 2,           // atiradores disparando ao mesmo tempo
  burstGap: 0.45,      // s mínimo entre o início de duas rajadas
  reaction: [0.6, 1.3],// s entre ver o jogador e o primeiro tiro
};
// Invasões piratas: raras e anunciadas. Intervalo em segundos depois da partida.
// Escala por jogador na sessão (1 a 6): +12% de vida por aliado nos inimigos, +20% nos chefes,
// e +1 pirata nas invasões a cada 2 aliados. Dano e velocidade não mudam.
export const PARTY = { hp: 0.12, bossHp: 0.2, extraPirateEvery: 2 };
// Inimigos ARMADOS: dano por zona (Zona Pirata bem mais leve), pontaria que "esquenta" (os primeiros
// tiros depois de te ver saem tortos) e erro maior com a distância e com você se mexendo.
// tripulação dos navios de canhão: z dos 4 canhões de cada bordo, z dos mosqueteiros na amurada
export const CREW = { gunZ: [-4.2, -1.6, 1.0, 3.4], musketZ: [5.6, -6.0], walk: 2.8, musketRange: 65, musketCd: [4.5, 7], aimTell: 1.1, reload: [5, 7.5] };
export const RANGED = {
  dmgByDiff: [0.55, 0.7, 0.78, 1, 1],  // dificuldade 0–4 (0–1 = Zona Pirata, 2 = Zona Militar)
  aimTime: 1.6,                         // s vendo você até a pontaria chegar no máximo
  aimStart: 0.45,                       // pontaria no primeiro tiro (fração da pontaria total)
  distLoss: 0.02, pelletLoss: 0.035,    // pontaria perdida por metro
  moveLoss: [0.1, 0.22],                // andando / correndo
  maxHit: 0.7, minHit: 0.05,
};
export const PIRATE_BALANCE = {
  firstWave: [75, 115],    // primeira invasão
  interval: [95, 160],     // entre invasões (conta só depois que a anterior acabou)
  spawnDistance: 42,       // as balsas aparecem longe o bastante para serem vistas
};
const between = ([a, b]) => a + Math.random() * (b - a);

// Loot dos chefes da seca (vai num saco no chão)
function bossLoot(kind) {
  const r = Math.random();
  if (kind === 'minigun') return { arma_minigun: 140, municao: 20, kit: 1, bandagem: 2 }; // a minigun vem com 140 balas
  if (['solda', 'gas', 'broca', 'raio'].includes(kind)) return { municao: 25, cartucho: 8, kit: 1, bandagem: 2, energetico: 1 }; // chefes da Leviatã
  const loot = { municao: 10, bandagem: 2, chocolate: 1 };
  if (r < 0.35) { const W = ['revolver', 'pistola', 'facao', 'sabre', 'escopeta', 'martelo']; loot['arma_' + W[(Math.random() * W.length) | 0]] = 1; }
  else if (r < 0.7) loot.kit = 1;
  return loot;
}

// Pirata fantasma: translúcido e esverdeado (o brilho de dano e o sumiço na morte continuam valendo)
export function ghostify(e) {
  for (const m of e.mats) {
    m.transparent = true; m.opacity = 0.55; m.depthWrite = false;
    if (m.color) m.color.lerp(new THREE.Color(0x9ff5e4), 0.55);
    if (m.emissive) { m.emissive.setHex(0x1a6a5a); m.userData.ghost = true; }
  }
  e.ghost = true;
}

export class Enemies {
  constructor(G) {
    this.G = G; this.list = []; this.hitMeshes = []; this.tick = 0; this.ids = new Map(); this.P = [];
    this.localT = { key: 'L', local: true, pos: null, vel: null };
    this.pirateSpawnTimer = between(PIRATE_BALANCE.firstWave); this.pirateWave = 0;
  }

  // Multiplayer: só o host simula os inimigos (os outros recebem réplicas — ver enemynet.js).
  get auth() { const n = this.G.net; return !n.online || n.isHost; }
  // Grupo maior = um pouco mais difícil (não muito): vida dos inimigos e dos chefes e piratas extras.
  get party() { const n = this.G.net; return n.online ? 1 + Math.min(5, n.remotes.size) : 1; }
  partyMul(boss = false) { return 1 + (this.party - 1) * (boss ? PARTY.bossHp : PARTY.hp); }
  byId(id) { return this.ids.get(id); }

  // Jogadores que os inimigos podem caçar: o local + os aliados (posição interpolada no mundo).
  players() {
    const G = this.G, pl = G.player, L = this.localT;
    Object.assign(L, { pos: pl.body.pos, vel: pl.body.vel, dead: pl.dead, downed: pl.downed, aboard: pl.aboard, swimming: pl.swimming });
    const out = [L];
    if (G.net.online) for (const [id, r] of G.net.remotes) {
      if (!r.s || !r.mesh) continue;
      const T = r.tgt || (r.tgt = { key: id, id, local: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), last: null });
      r.mesh.getWorldPosition(T.pos);
      if (T.last) T.vel.subVectors(T.pos, T.last).multiplyScalar(30); else T.last = new THREE.Vector3();
      T.last.copy(T.pos);
      T.dead = !!r.s.dead; T.downed = !!r.s.dn; T.aboard = !!r.s.ab; T.swimming = !!r.s.sw; T.guard = r.s.po === 'guard';
      out.push(T);
    }
    return out;
  }
  // Alvo de um inimigo: o jogador vivo mais perto (mantém o atual se a diferença for pequena).
  pickTarget(e) {
    const p = e.body.pos;
    let best = null, bd = Infinity;
    for (const T of this.P) {
      if (T.dead || T.downed) continue;
      let d = Math.hypot(T.pos.x - p.x, T.pos.z - p.z);
      if (e.tgt && e.tgt.key === T.key) d -= 3;
      if (d < bd) { bd = d; best = T; }
    }
    return best || e.tgt || this.localT;
  }
  // Dano de inimigo num jogador: o local leva aqui; o aliado recebe pela rede (e se defende lá).
  hurt(T, dmg, src, e, extra = {}) {
    if (T.local) { this.G.survival.damage(dmg, src, extra.k === 'shot' ? 'bala' : null); return; } // tiro: o colete segura parte
    this.G.net.send({ t: 'pdmg', to: T.id, dmg: Math.round(dmg * 10) / 10, src, eid: e.id, ex: Math.round(e.body.pos.x * 10) / 10, ez: Math.round(e.body.pos.z * 10) / 10, ...extra });
  }

  spawnForIsland(isl, _r) {
    if (isl.starter || !this.auth) return;
    const G = this.G, r = mulberry32(hash2(G.world.seed, Math.round(isl.x) + 9, Math.round(isl.z) - 9));
    if (isl.seaSite) { this._spawnSeaSite(isl, r); return; }
    const Z = ZONES[isl.zone] || zoneOf(isl.diff); // zona da ilha: quem vive nela
    const pool = Z.enemies || BY_DIFF[isl.diff];
    const baseCount = isl.diff === 0 ? (r() < 0.5 ? 1 : 0) : 1 + isl.diff + ((r() * 2) | 0);
    const n = Math.max(isl.siteType === 'fort' ? 3 : 2, baseCount);
    // não nasce dentro de parede/móvel (tenta alguns pontos em volta do pátio)
    const blocked = (lx, lz) => isl.set.items.some((c) => c.type === 'box' && c.hy > 0.15 && c.y - c.hy < 1.5 && (() => {
      let [x, z] = [lx - c.x, lz - c.z]; if (c.yaw) [x, z] = rot(x, z, -c.yaw);
      return Math.abs(x) < c.hx + 0.5 && Math.abs(z) < c.hz + 0.5;
    })());
    // forte de sucata: artilheiro de morteiro em cada torre de pé e gente dentro dos barracos
    if (isl.siteType === 'scrap') {
      for (const t of isl.towers || []) {
        const id = `${t.id}m`;
        if (G.world.collected.has(id)) continue;
        const e = this.spawn(id, 'morteiro', isl, isl.x + t.lx + 0.2, isl.z + t.lz - 0.3);
        e.body.pos.y = isl.set.y + 0.55 + t.top + 0.25; e.tower = t; e.state = 'idle'; e.cd = 3 + r() * 3;
      }
    }
    // inimigos espalhados por igual nos pontos da base (dentro das construções, pátio, alto das
    // torres); os pontos altos ficam com quem atira
    const spots = (isl.spawnSpots || []).slice();
    for (let i = spots.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [spots[i], spots[j]] = [spots[j], spots[i]]; }
    const military = isl.siteType === 'militar';
    if (military) { // salas da torre-espiral: sempre ocupadas; resto (prédio, pátio, torres) alternando térreo/alto
      const keep = spots.filter((p) => p.keep), hi = spots.filter((p) => !p.keep && p.high), lo = spots.filter((p) => !p.keep && !p.high);
      spots.length = 0;
      const rest = [];
      while (hi.length || lo.length) { if (lo.length) rest.push(lo.shift()); if (hi.length) rest.push(hi.shift()); }
      spots.push(...keep, ...rest.slice(0, 3 + isl.diff));
    } else spots.sort((a, b) => (b.high ? 1 : 0) - (a.high ? 1 : 0)); // torres primeiro (sempre ocupadas)
    // base militar: um inimigo por ponto (espalhados pelas salas), sem amontoar
    const count = military ? spots.length : Math.max(n, Math.min(spots.length, n + 1));
    for (let i = 0; i < count; i++) {
      const id = `${isl.id}e${i}`, sp = spots.length ? spots[i % spots.length] : null;
      let type = pool[(r() * pool.length) | 0];
      if (military || isl.siteType === 'bunker' || Z.id === 'militar') type = SOLDIERS(r, sp && sp.high, isl.diff); // soldados: a maioria atira
      else if (sp && sp.high) type = Z.high ? Z.high[(r() * Z.high.length) | 0] : isl.diff >= 3 && r() < 0.5 ? 'soldado' : 'atirador';
      let lx = sp ? sp.x : isl.siteCenter[0], lz = sp ? sp.z : isl.siteCenter[1];
      if (i >= spots.length || !sp) { // mais inimigos que pontos: em volta de um ponto livre
        for (let k = 0; k < 12; k++) {
          const a = r() * 6.28, d = 0.9 + r() * 1.8, cx = lx + Math.cos(a) * d, cz = lz + Math.sin(a) * d;
          if (!blocked(cx, cz)) { lx = cx; lz = cz; break; }
        }
      }
      if (G.world.collected.has(id)) continue;
      const e = this.spawn(id, type, isl, isl.x + lx, isl.z + lz);
      if (sp && sp.keep) { // sala da torre-espiral: nasce na altura da sala e não sai dela
        e.body.pos.y = isl.set.y + 0.55 + sp.y + 0.3;
        if (sp.zone) e.zone = { ...sp.zone, x: isl.x + sp.zone.x, z: isl.z + sp.zone.z };
      } else if (sp && sp.high && i < spots.length) { e.body.pos.y = isl.set.y + 0.55 + sp.y + 0.1; e.post = true; } // fica no posto
      e.yaw = r() * 6.28;
    }
    // base militar: o chefe com a minigun fica no pátio
    // chefe forte: só nas bases militares do meio/fim da rota (dificuldade 2+) e nem sempre
    if (military && isl.bossSpot && !G.world.collected.has(`${isl.id}boss`)) { // dentro da esfera, no alto da torre-espiral
      const sp = isl.bossSpot, b = this.spawn(`${isl.id}boss`, 'metralhador', isl, isl.x + sp.x, isl.z + sp.z);
      b.body.pos.y = isl.set.y + 0.55 + sp.y + 0.3; b.yaw = r() * 6.28;
      b.zone = { x: isl.x + sp.x, z: isl.z + sp.z, yaw: 0, hw: 9, hd: 6 };
    } else if (military && isl.diff >= 2 && r() < 0.6 && !G.world.collected.has(`${isl.id}boss`)) {
      const b = this.spawn(`${isl.id}boss`, 'metralhador', isl, isl.x + isl.siteCenter[0], isl.z + isl.siteCenter[1]);
      b.yaw = r() * 6.28;
    }
    // o modelo nasce na altura certa (quem está longe "dorme" e não atualiza a malha até acordar:
    // sem isto o boneco ficava enfiado no chão/rampa embaixo do andar dele)
    for (const e of isl.enemies) { e.mesh.position.copy(e.body.pos); e.mesh.rotation.y = e.yaw; }
  }

  // Estruturas no meio do mar: torre = artilheiro de morteiro + 1–2 atiradores no pontão;
  // prédio inclinado = às vezes (55%) um bando na sala de cima.
  _spawnSeaSite(isl, r) {
    const G = this.G, spots = isl.spawnSpots || [];
    const put = (id, type, sp, y) => {
      if (G.world.collected.has(id)) return null;
      const e = this.spawn(id, type, isl, isl.x + sp.x, isl.z + sp.z);
      e.body.pos.y = y; e.yaw = r() * 6.28; e.mesh.position.copy(e.body.pos); e.mesh.rotation.y = e.yaw; return e;
    };
    if (isl.siteType === 'seatower') {
      for (const t of isl.towers || []) {
        const e = put(`${t.id}m`, 'morteiro', { x: t.lx + 0.2, z: t.lz - 0.3 }, isl.set.y + 0.55 + t.top + 0.25);
        if (e) { e.tower = t; e.state = 'idle'; e.cd = 3 + r() * 3; }
      }
      const n = 1 + (isl.diff >= 3 ? 1 : 0);
      for (let i = 0; i < n && i < spots.length; i++) put(`${isl.id}e${i}`, isl.diff >= 2 && r() < 0.5 ? 'soldado' : r() < 0.5 ? 'pistoleiro' : 'atirador', spots[i], isl.set.y + 0.75);
      return;
    }
    if (isl.siteType === 'tralha' || isl.siteType === 'barraco') { // zona pirata: poucos inimigos (1, às vezes 2)
      const pool = ZONES.pirata.enemies, n = r() < 0.3 ? 2 : 1;
      for (let i = 0; i < n && i < spots.length; i++) {
        const sp = spots[i], e = put(`${isl.id}e${i}`, sp.high ? 'pistoleiro' : pool[(r() * pool.length) | 0], sp, isl.set.y + 0.75 + (sp.y || 0));
        if (e && sp.high) e.post = true;
      }
      return;
    }
    if (r() >= 0.55) return;
    const pool = BY_DIFF[isl.diff], n = Math.min(spots.length, 1 + ((r() * 2) | 0) + (isl.diff >= 2 ? 1 : 0));
    for (let i = 0; i < n; i++) put(`${isl.id}e${i}`, pool[(r() * pool.length) | 0], spots[i], isl.set.y + 0.75);
  }

  spawn(id, type, isl, x, z) {
    const def = ENEMY_TYPES[type];
    let seed = 0; for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) | 0;
    const mesh = makeEnemyPill(type, seed); // pílula malvada (visual por tipo + variação sorteada pelo id)
    mesh.scale.setScalar(def.scale);
    mesh.rotation.order = 'YXZ';
    const e = {
      id, type, def, isl, mesh, hp: Math.round(def.hp * this.partyMul(!!def.boss)), state: 'idle', timer: 1 + Math.random() * 3, cd: 0, yaw: 0, goal: null, moving: false,
      pirate: false,
      body: { pos: new THREE.Vector3(x, isl ? isl.set.y + 1.2 : 1.2, z), vel: new THREE.Vector3(), radius: def.radius || 0.35, height: 1.7 * def.scale, grounded: false, groundSet: null },
    };
    e.max = e.hp;
    e.mats = new Set();
    mesh.traverse((o) => { if (o.isMesh) { o.userData.enemy = e; this.hitMeshes.push(o); e.mats.add(o.material); } });
    e.hitT = 0; e.deathT = 0; e.deathSide = Math.random() < 0.5 ? 1 : -1;
    mesh.position.copy(e.body.pos);
    this.G.scene.add(mesh);
    this.list.push(e); this.ids.set(id, e);
    if (isl) isl.enemies.push(e);
    return e;
  }
  // Criaturas dos eventos do mar (tentáculo do kraken, tubarão, peixe voador): ficam na lista para
  // as armas e o corpo a corpo acertarem, mas quem move e decide é o próprio evento (e.ai).
  addCreature(e) {
    e.creature = true; e.state = e.state || 'creature'; e.def = e.def || { nome: 'Criatura' };
    e.yaw = e.yaw || 0; e.hitT = 0; e.mats = new Set(); e.m = { state: 'idle', t: 0 };
    e.mesh.traverse((o) => { if (o.isMesh) { o.userData.enemy = e; this.hitMeshes.push(o); e.mats.add(o.material); } });
    this.list.push(e); this.ids.set(e.id, e);
    return e;
  }
  remove(e) {
    if (this.G.melee) this.G.melee.tokens.delete(e);
    this.G.scene.remove(e.mesh);
    this._removeHook(e);
    this._removeRaft(e);
    e.mesh.traverse((o) => { if (o.isMesh) { const i = this.hitMeshes.indexOf(o); if (i >= 0) this.hitMeshes.splice(i, 1); } });
    const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1);
    if (this.ids.get(e.id) === e) this.ids.delete(e.id);
    if (e.isl) {
      const j = e.isl.enemies.indexOf(e);
      if (j >= 0) e.isl.enemies.splice(j, 1);
    }
  }
  // Morre sem loot (ex.: o escafandrista afogado quando a água volta)
  killSilently(e, msg) {
    if (e.state === 'dead') return;
    e.state = 'dead'; e.timer = 5; e.deathT = 0; e.hp = 0;
    if (this.G.melee) { this.G.melee.tokens.delete(e); this.G.melee.setTell(e, null); this.G.melee.updateStars(e, 0, false); if (e.postBar) e.postBar.visible = false; }
    if (msg) this.G.hud.msg(msg);
    if (this.G.net.online) this.G.net.send({ t: 'edie', id: e.id, side: e.deathSide, to: null, loot: null });
  }
  removeIsland(isl) { for (const e of isl.enemies.slice()) this.remove(e); isl.enemies.length = 0; }

  // by = quem bateu ('L' = jogador local, ou o id do aliado); remote = veio pela rede (não reenviar)
  damage(e, n, by = 'L', remote = false) {
    if (e.state === 'dead' || (e.immune && !e.creature)) return;
    const G = this.G;
    if (e.creature) { // quem decide o que acontece é o evento (todos os clientes aplicam o mesmo dano)
      if (e.immune) return;
      if (!remote && G.net.online) G.net.send({ t: 'chit', id: e.id, n: Math.round(n) });
      e.hp -= n; e.hitT = 0.22;
      if (e.ai && e.ai.onHit) e.ai.onHit(e, n);
      if (e.hp <= 0) { e.state = 'dead'; if (e.ai && e.ai.onDeath) e.ai.onDeath(e, by); }
      return;
    }
    if (e.def.armor && !e.replica && !['stagger', 'recover', 'clashed'].includes(e.m && e.m.state)) { // casco fechado
      n *= e.def.armor;
      if (G.melee && Math.random() < 0.35) G.melee.say(e.body.pos.clone().setY(e.body.pos.y + 1.6), 'CASCO', '#c8d2da');
    }
    if (G.vfx && n > 0 && !e.creature) { // faíscas e pedacinhos da cor do inimigo no acerto
      const p = e.body.pos; G.vfx.hit({ x: p.x, y: p.y + 1.1 * (e.def.scale || 1), z: p.z }, e.def.cor || 0xaa3333, n >= 25);
    }
    if (e.replica) { // inimigo de outro jogador (host): o acerto vai para ele decidir
      e.hp -= n; e.hitT = 0.22; e.whiteT = 0.07; this.react(e, n, by);
      G.net.send({ t: 'ehit', id: e.id, n: Math.round(n) });
      return;
    }
    e.hp -= n;
    e.hitT = 0.22; e.whiteT = 0.07; // clarão branco no instante do acerto, depois o vermelho
    this.react(e, n, by);
    if (!e.pirate && !e.def.mortar && e.state !== 'chase' && e.state !== 'attack') this.alert(e); // levou tiro: ele e o grupo percebem
    if (e.hp <= 0) {
      e.state = 'dead'; e.timer = 5; e.deathT = 0;
      e.downT = 0; e.reactT = 0;
      { const pl = e.mesh.userData.pill; if (pl) { pl.rotation.x = 0; pl.position.y = 0; pl.scale.set(1, 1, 1); } }
      sfx.enemyDown(e.body.pos);
      if (G.vfx) { const p = e.body.pos; G.vfx.death({ x: p.x, y: p.y + 1.0 * (e.def.scale || 1), z: p.z }, e.def.cor || 0xaa3333); }
      if (this.G.melee) { this.G.melee.tokens.delete(e); this.G.melee.setTell(e, null); this.G.melee.updateStars(e, 0, false); if (e.postBar) e.postBar.visible = false; }
      this.G.world.collected.add(e.id);
      const r = Math.random();
      let loot = r < 0.4 ? { municao: 6 } : r < 0.52 ? { bandagem: 1 } : r < 0.64 ? { cartucho: 4 } : null; // curativo só às vezes
      // piratas (e às vezes saqueadores) largam o sabre
      const dropChance = e.type === 'pirata' || e.type === 'fantasma' ? 0.45 : e.type === 'melee' ? 0.12 : 0;
      const sabre = dropChance && Math.random() < dropChance;
      if (by === 'L' || !G.net.online) { // o loot vai para quem matou
        this.G.hud.msg(`${e.def.nome} derrotado` + (loot ? '  ' + this.G.survival.add(loot) : ''));
        if (sabre && !this.G.combat.owned.has('sabre') && this.G.combat.unlockWeapon('sabre', rollRarity(e.isl ? e.isl.diff || 0 : 0) + 1) === true) this.G.hud.msg(`Você pegou um Sabre pirata ${'★'.repeat(this.G.combat.rarOf('sabre'))}!`);
      } else this.G.hud.msg(`${e.def.nome} derrotado`);
      if (e.def.boss && G.drops) { // chefe: saco de loot no chão para quem pegar primeiro
        G.drops.dropAt(e.body.pos, bossLoot(e.def.boss));
        G.hud.msg(`${e.def.nome} caiu! Pegue o saco de loot`);
        if (G.enemyNet) G.enemyNet.banner(`${e.def.nome.toUpperCase()} DERROTADO`, 'O loot ficou no chão — pegue com E.', 'good');
      }
      if (G.net.online) {
        G.net.send({ t: 'edie', id: e.id, side: e.deathSide, to: by === 'L' ? null : by, loot: loot ? { ...loot, ...(sabre ? { arma_sabre: 1 } : {}) } : sabre ? { arma_sabre: 1 } : null });
        if (!e.pirate) G.net.send({ t: 'collect', id: e.id }); // quem entrar depois não vê ele de novo
      }
    }
  }

  updatePirateWaves(dt) {
    const G = this.G;
    if (!G.startup.departed || !this.auth) return;
    this.pirateSpawnTimer -= dt;
    if (this.pirateSpawnTimer > 0) return;
    if (G.startup.waterLevel < 0.5) { this.pirateSpawnTimer = 20; return; } // oceano seco: sem balsas
    // Nunca junto com uma onda gigante/furacão, nem com outra invasão em andamento.
    if ((G.events && G.events.active) || (G.naval && G.naval.active) || this.list.some((e) => e.pirate && e.state !== 'dead')) {
      this.pirateSpawnTimer = 20;
      return;
    }
    const wave = this.pirateWave++;
    // a partir da 2ª invasão, metade das vezes é um navio de abordagem (quem decide é o host) —
    // só depois que a jangada tem um CANHÃO instalado (antes disso vêm só balsas)
    if (wave >= 1 && Math.random() < 0.6 && G.naval && G.naval._isHost() && G.naval.cannons.length) {
      G.naval.startBoarding();
      this.pirateSpawnTimer = between(PIRATE_BALANCE.interval);
      return;
    }
    const count = (wave === 0 ? 1 : wave < 3 ? 2 : 2 + (Math.random() < 0.4 ? 1 : 0)) + Math.floor((this.party - 1) / PARTY.extraPirateEvery);
    const forwardX = Math.sin(G.boat.yaw), forwardZ = Math.cos(G.boat.yaw);
    const sideX = forwardZ, sideZ = -forwardX;
    const flank = Math.random() < 0.5 ? 1 : -1, D = PIRATE_BALANCE.spawnDistance;
    for (let i = 0; i < count; i++) {
      const id = `pirate-${G.world.seed}-${wave}-${i}`;
      if (G.world.collected.has(id)) continue;
      const side = (i - (count - 1) / 2) * 4;
      this.spawnPirate(id,
        G.boat.x - forwardX * D * 0.55 + sideX * (flank * D * 0.8 + side),
        G.boat.z - forwardZ * D * 0.55 + sideZ * (flank * D * 0.8 + side));
    }
    G.hud.msg(count === 1 ? 'Uma balsa pirata se aproxima!' : `${count} balsas piratas se aproximam — prepare-se para o gancho!`);
    if (G.hud.banner) G.hud.banner('☠ PIRATAS', 'Balsas a ' + (flank > 0 ? 'bombordo' : 'estibordo') + ' — defenda a jangada!', 'pirate', 5);
    this.pirateSpawnTimer = between(PIRATE_BALANCE.interval);
  }

  // Tripulação do navio de abordagem: espera no convés do navio e pula de corda, um por vez.
  spawnBoarders(s) {
    if (!this.auth) return; // a tripulação chega aos outros como réplica
    const n = 3 + Math.min(3, Math.floor(s.diff / 1.5)) + Math.floor((this.party - 1) / PARTY.extraPirateEvery);
    for (let i = 0; i < n; i++) {
      const id = `${s.id}-b${i}`;
      if (this.G.world.collected.has(id)) continue;
      const e = this.spawn(id, s.ghost ? 'fantasma' : pirateType(s.diff || 0), null, s.x, s.z);
      if (s.ghost) ghostify(e);
      e.pirate = true; e.ship = s; e.state = 'onShip'; e.boardDelay = 0.4 + i * 0.75; e.deckZ = -5 + i * (10 / Math.max(1, n - 1));
      this._placeOnShip(e);
    }
  }
  // Tripulação dos NAVIOS DE CANHÃO: fica nos canhões do convés. Se alguém invadir o navio, todos
  // largam os canhões (o navio para de atirar) e defendem o convés. Tripulação toda morta = o navio
  // afunda alguns segundos depois (naval.js).
  spawnGunners(s) {
    if (!this.auth) return;
    const spots = [[1.2, 4.5], [-1.4, 0.2], [1.6, -2.6], [-0.6, -6.5], [-1.5, -3.8], [1.3, 1.9], [-1.2, 5.6]];
    const n = Math.min(spots.length, 3 + Math.min(2, Math.floor((s.diff || 0) / 1.5)) + Math.floor((this.party - 1) / PARTY.extraPirateEvery));
    let guns = 0, muskets = 0;
    for (let i = 0; i < n; i++) {
      const id = `${s.id}-g${i}`;
      if (this.G.world.collected.has(id)) continue;
      // papéis: 3º e 6º são MOSQUETEIROS (atiram em quem está na jangada); o resto opera os canhões
      const musket = i === 2 || i === 5;
      const e = this.spawn(id, musket ? 'pistoleiro' : pirateType(s.diff || 0), null, s.x, s.z);
      e.pirate = true; e.ship = s; e.onDeckOf = s; e.state = 'gunner';
      e.deckX = spots[i][0]; e.deckZ = spots[i][1];
      e.role = musket ? 'musket' : 'gun'; e.slot = musket ? muskets++ : guns++ % CREW.gunZ.length;
      e.reloadT = 1 + Math.random() * 2; e.musketT = 3 + Math.random() * 3; e.gunReady = false;
      this._placeOnShip(e);
    }
  }
  // Tripulante no convés do navio de canhão (host): anda até o canhão do bordo virado para a jangada,
  // soca a pólvora (recarga), fica pronto e o navio só dispara pelas portinholas com alguém pronto
  // nelas. Mosqueteiros vão para a amurada e atiram em quem está na jangada. Acerto no casco derruba.
  _crewTick(e, dt) {
    const s = e.ship, p = e.body.pos, G = this.G, side = s.facing || 1;
    const z = e.role === 'gun' ? CREW.gunZ[e.slot] : CREW.musketZ[e.slot % CREW.musketZ.length];
    const tx = side * (shipHalfWidth(z) - 0.8), tz = z;
    // atravessa o convés pelo meio (não corta caminho por cima da amurada)
    let gx = tx, gz = tz;
    if (Math.sign(e.deckX) !== Math.sign(tx) && Math.abs(e.deckX) > 0.4) { gx = 0; gz = e.deckZ + (tz - e.deckZ) * 0.5; }
    const dx = gx - e.deckX, dz = gz - e.deckZ, d = Math.hypot(dx, dz);
    let pose = 'walk', spd = 0, prog = 0;
    if (e.staggerT > 0) { e.staggerT -= dt; pose = 'stagger'; prog = 1 - e.staggerT / 0.6; }
    else if (d > 0.08) {
      const step = Math.min(d, CREW.walk * dt);
      e.deckX += dx / d * step; e.deckZ += dz / d * step; spd = CREW.walk;
      e.gunReady = false;
      const [wx, wz] = rot(dx, dz, s.yaw);
      e.yaw = lerpAngle(e.yaw, Math.atan2(wx, wz), Math.min(1, 10 * dt));
    } else {
      e.yaw = lerpAngle(e.yaw, Math.atan2(G.boat.x - p.x, G.boat.z - p.z), Math.min(1, 5 * dt)); // de frente para a jangada
      if (e.role === 'gun') {
        if (e.reloadT > 0) { e.reloadT -= dt; pose = 'hammer'; prog = (e.reloadT * 1.6) % 1; e.gunReady = false; } // socando a pólvora
        else { e.gunReady = true; e.gunSide = side; pose = 'aim'; }
      } else {
        const T = this.pickTarget(e); e.tgt = T;
        const dist = Math.hypot(T.pos.x - p.x, T.pos.z - p.z);
        if (e.musketT > 0) { e.musketT -= dt; pose = e.musketT > CREW.musketCd[0] - 1.2 ? 'reload' : 'walk'; }
        if (e.musketT <= CREW.aimTell && dist < CREW.musketRange && !T.dead && !T.downed) pose = 'aim'; // aviso: mirando
        if (e.musketT <= 0) {
          e.musketT = between(CREW.musketCd);
          if (dist < CREW.musketRange && !T.dead && !T.downed) {
            e.los = this.hasLos(e); e.aim = RANGED.aimTime * 0.6; e.burstLeft = 1; e.burstT = 0;
            this._burst(e, T, dist, dt);
          }
        }
      }
    }
    this._placeOnShip(e);
    e.mesh.rotation.y = e.yaw;
    e.netPose = pose; e.netSpd = spd; e.netProg = prog;
    animateEnemy(e.mesh, spd, dt, pose, prog);
  }
  // Navio encalhado na seca: a tripulação (que ainda não pulou) desce pelo costado e corre a pé.
  spawnDisembark(s) {
    if (!this.auth) return;
    const n = 2 + Math.min(3, Math.floor((s.diff || 0) / 1.5)) + Math.floor((this.party - 1) / PARTY.extraPirateEvery);
    const bx = this.G.boat.x - s.x, bz = this.G.boat.z - s.z;
    const [lx] = rot(bx, bz, -s.yaw), side = lx > 0 ? 1 : -1; // desce pelo lado virado para a jangada
    for (let i = 0; i < n; i++) {
      const id = `${s.id}-w${i}`;
      if (this.G.world.collected.has(id)) continue;
      const [ox, oz] = rot(side * (SHIP.W / 2 + 1.2), -5 + i * (10 / Math.max(1, n - 1)), s.yaw);
      const e = this.spawn(id, s.ghost ? 'fantasma' : pirateType(s.diff || 0), null, s.x + ox, s.z + oz);
      if (s.ghost) ghostify(e);
      this.toLand(e, s.x + ox, s.z + oz);
      e.cd = 0.6 + i * 0.4;
    }
  }
  _defendDeck(e) {
    const s = e.ship;
    e.pirate = false; e.walker = false; e.onDeckOf = s; e.isl = s.deckIsl; e.zone = s.deckZone;
    if (!s.deckIsl.enemies.includes(e)) s.deckIsl.enemies.push(e);
    e.state = 'chase'; e.timer = 0; e.cd = 0.4 + Math.random() * 0.6; e.m = { state: 'idle', t: 0 };
    e.body.vel.set(0, 0, 0); e.body.grounded = false;
  }
  _placeOnShip(e) {
    const s = e.ship, [ox, oz] = rot(e.deckX || 0, e.deckZ, s.yaw);
    e.body.pos.set(s.x + ox, s.y + SHIP.deck + 0.1, s.z + oz);
    e.mesh.position.copy(e.body.pos);
  }

  spawnPirate(id, x, z) {
    const b = this.G.boat, e = this.spawn(id, pirateType(this.G.world.difficulty(b.x, b.z)), null, x, z);
    e.pirate = true;
    e.state = 'approach';
    e.body.pos.y = this.G.startup.waterLevel + 0.55;
    e.mesh.position.copy(e.body.pos);
    e.raft = this._makePirateRaft();
    this.G.scene.add(e.raft);
    return e;
  }

  _makePirateRaft() {
    const raft = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6e5034, map: woodTexture(), bumpMap: woodBump(), bumpScale: 1.5, roughness: 0.95 });
    const float = new THREE.MeshStandardMaterial({ color: 0x4a3828, map: repeated(woodTexture(), 0.5, 2), roughness: 1 });
    for (const x of [-0.58, 0, 0.58]) {
      const plank = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(0.52, 0.14, 3.5), 0.52, 0.14, 3.5), wood);
      plank.position.set(x, 0.24, 0);
      raft.add(plank);
    }
    for (const x of [-0.82, 0.82]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 3.7, 8), float);
      log.rotation.x = Math.PI / 2;
      log.position.set(x, 0.08, 0);
      raft.add(log);
    }
    const rope = new THREE.MeshStandardMaterial({ color: 0xa48b5c, roughness: 1 });
    for (const z of [-1.3, 0, 1.3]) {
      const lash = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.08), rope);
      lash.position.set(0, 0.32, z);
      raft.add(lash);
    }
    // Bandeirinha pirata num mastro curto.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.6, 6), float);
    pole.position.set(-0.6, 1.1, -1.4);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38, 6, 1),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1, side: THREE.DoubleSide }));
    flag.position.set(-0.3, 1.7, -1.4);
    const skull = new THREE.Mesh(new THREE.CircleGeometry(0.07, 8), new THREE.MeshBasicMaterial({ color: 0xe8e2d0, side: THREE.DoubleSide }));
    skull.position.set(0, 0, 0.002);
    flag.add(skull);
    raft.add(pole, flag);
    raft.userData.flag = flag;
    raft.userData.flagBase = flag.geometry.attributes.position.array.slice();
    // Remo: gira em volta do pirata enquanto ele rema.
    const oar = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), wood);
    shaft.rotation.z = Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.2), wood);
    blade.position.x = 1.15;
    oar.add(shaft, blade);
    oar.position.set(0, 1.0, 0.3);
    raft.add(oar);
    raft.userData.oar = oar;
    return raft;
  }

  // Balsa acompanha as ondas (altura + inclinação) e o pirata rema ajoelhado.
  _rideRaft(e, dt) {
    const p = e.body.pos, t = clock();
    const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    const h = Math.max(waveHeight(p.x, p.z, t), this.G.world.seabedHeight(p.x, p.z) + 0.15); // no seco a balsa fica na areia
    const hf = waveHeight(p.x + fx * 1.6, p.z + fz * 1.6, t), hb = waveHeight(p.x - fx * 1.6, p.z - fz * 1.6, t);
    const hr = waveHeight(p.x + fz * 0.9, p.z - fx * 0.9, t), hl = waveHeight(p.x - fz * 0.9, p.z + fx * 0.9, t);
    p.y = h + 0.3;
    if (e.raft) {
      const raft = e.raft;
      raft.rotation.order = 'YXZ';
      raft.position.set(p.x, h - 0.12, p.z);
      raft.rotation.set(-Math.atan2(hf - hb, 3.2) * 0.9, e.yaw, Math.atan2(hr - hl, 1.8) * 0.9);
      const oar = raft.userData.oar;
      e.rowT = (e.rowT || 0) + dt * 3.4;
      if (oar) {
        oar.rotation.y = Math.sin(e.rowT) * 0.7;
        oar.rotation.z = 0.25 + Math.cos(e.rowT) * 0.2;
      }
      const flag = raft.userData.flag;
      if (flag) {
        const a = flag.geometry.attributes.position, b = raft.userData.flagBase;
        for (let i = 0; i < a.count; i++) {
          const x = b[i * 3] + 0.3;
          a.array[i * 3 + 2] = Math.sin(t * 7 + x * 9) * 0.06 * x;
        }
        a.needsUpdate = true;
      }
      e.mesh.rotation.order = 'YXZ';
      e.mesh.rotation.x = raft.rotation.x;
      e.mesh.rotation.z = raft.rotation.z;
    }
    e.mesh.position.copy(p);
    e.mesh.rotation.y = e.yaw;
    animateEnemy(e.mesh, 0, dt, 'row', (e.rowT % (Math.PI * 2)) / (Math.PI * 2));
  }

  // Reação a dano: guarda de onde veio o golpe e a força dele. Cada acerto sai um pouco diferente
  // (torce para um lado e para o outro); golpes fortes jogam o corpo bem mais.
  react(e, n, by = 'L') {
    const G = this.G, p = e.body.pos;
    let src = null;
    if (by === 'L') src = G.player.body.pos;
    else { const r = G.net && G.net.remotes.get(by); if (r && r.mesh) src = r.mesh.getWorldPosition(this._rv || (this._rv = new THREE.Vector3())); }
    e.reactAng = src ? Math.atan2(src.x - p.x, src.z - p.z) : e.yaw + (Math.random() - 0.5) * 2;
    e.reactStr = clamp(n / 28, 0.35, 1.5) * (e.def.boss ? 0.45 : 1);
    e.reactDur = 0.3 + 0.14 * e.reactStr;
    e.reactT = e.reactDur;
    e.reactTwist = -(e.reactTwist || (Math.random() < 0.5 ? 1 : -1)); // alterna o lado a cada acerto
  }
  // Derrubado (golpe pesado / final do combo): cai de costas, fica no chão um instante e levanta.
  knockDown(e, dur = 1.25) {
    if (e.def.boss || e.state === 'dead' || e.creature) return false;
    e.downT = dur; e.downDur = dur;
    return true;
  }

  // Reação a dano: brilho vermelho + o corpo reage (tranco na direção do golpe, braços soltos,
  // amassa e estica) e, se foi derrubado, cai e levanta.
  _animateHit(e, dt) {
    if (e.hitT > 0 || e.hitGlow) {
      e.hitT = Math.max(0, e.hitT - dt);
      const k = e.hitT / 0.22, wk = e.whiteT > 0 ? Math.max(0, (e.whiteT -= dt) / 0.07) * 1.3 : 0;
      for (const m of e.mats) if (m.emissive) { if (m.userData.ghost && k <= 0) m.emissive.setHex(0x1a6a5a); else m.emissive.setRGB(0.9 * k + wk, 0.1 * k + wk, 0.05 * k + wk); }
      e.hitGlow = k > 0;
    }
    const pill = e.mesh.userData.pill;
    if (pill && pill.userData.parts) { this._pillReact(e, pill, dt); return; }
    const parts = e.mesh.userData.parts, k = e.hitT / 0.22;
    if (parts && parts.torso) { parts.torso.rotation.x -= Math.sin(k * Math.PI) * 0.45; parts.head.rotation.x -= Math.sin(k * Math.PI) * 0.3; }
  }
  _pillReact(e, pill, dt) {
    const P = pill.userData.parts;
    let active = false;
    if (e.reactT > 0) {
      active = true;
      e.reactT = Math.max(0, e.reactT - dt);
      const u = 1 - e.reactT / e.reactDur, str = e.reactStr || 0.5;
      // sobe rápido (~25% do tempo) e volta devagar, com um leve repique
      const s = (u < 0.25 ? Math.sin(u / 0.25 * Math.PI / 2) : Math.cos((u - 0.25) / 0.75 * Math.PI / 2) ** 2) * str;
      const rel = (e.reactAng ?? e.yaw) - e.yaw, fwd = Math.cos(rel), side = Math.sin(rel), tw = e.reactTwist || 1;
      P.body.rotation.x -= fwd * 0.6 * s;            // golpe pela frente: joga o tronco para trás
      P.body.rotation.z -= side * 0.5 * s;           // pelo lado: tomba para o outro lado
      P.body.rotation.y += tw * 0.45 * s;            // torce (alterna o lado a cada acerto)
      P.armL.rotation.z += (0.7 + 0.3 * tw) * s; P.armR.rotation.z -= (0.7 - 0.3 * tw) * s;
      P.armL.rotation.x -= 0.55 * s; P.armR.rotation.x -= 0.45 * s;
      P.legL.rotation.x += 0.25 * s * fwd; P.legR.rotation.x -= 0.2 * s * fwd; // tropeça
      const sq = Math.sin(Math.min(1, u * 2.2) * Math.PI) * 0.11 * str;
      pill.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6); // amassa com o impacto
    }
    if (e.downT > 0) {
      active = true;
      e.downT = Math.max(0, e.downT - dt);
      const u = 1 - e.downT / e.downDur, sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
      const a = u < 0.26 ? sm(u / 0.26) : u < 0.62 ? 1 : 1 - sm((u - 0.62) / 0.38);
      const bounce = u > 0.26 && u < 0.4 ? Math.sin((u - 0.26) / 0.14 * Math.PI) * 0.12 : 0;
      pill.rotation.x = -1.4 * a + bounce;           // de costas no chão
      pill.position.y = u < 0.26 ? Math.sin(u / 0.26 * Math.PI) * 0.25 : 0; // pulinho ao ser arremessado
      P.armL.rotation.z += 1.1 * a; P.armR.rotation.z -= 1.1 * a;
      P.legL.rotation.x -= 0.5 * a; P.legR.rotation.x -= 0.2 * a;
      if (u >= 0.26 && !e.downThud) { e.downThud = true; sfx.kick(e.body.pos); if (this.G.vfx) this.G.vfx.dust(e.body.pos, 6, 0xcbb894, 2); }
      if (e.downT <= 0) { pill.rotation.x = 0; pill.position.y = 0; e.downThud = false; }
    }
    if (!active && (pill.scale.y !== 1 || pill.rotation.x !== 0)) { pill.scale.set(1, 1, 1); pill.rotation.x = 0; pill.position.y = 0; }
  }

  // ---------- piratas no seco ----------
  isDry(x, z) { return sea.level < this.G.world.seabedHeight(x, z) + 0.3; }
  // Pirata vira "andarilho": anda pelo fundo seco atrás dos jogadores (IA de terra numa arena de areia).
  // keepY: caiu da jangada — continua caindo de onde está (gravidade), sem pular para o chão
  toLand(e, x = e.body.pos.x, z = e.body.pos.z, keepY = false) {
    const G = this.G, gy = G.world.seabedHeight(x, z), fromY = e.body.pos.y;
    this._removeRaft(e); this._removeHook(e);
    e.pirate = false; e.walker = true; e.ship = null; e.grapple = null;
    e.isl = { id: `seco-${e.id}`, x, z, R: 90, rooms: [], enemies: [], minY: gy - 6, set: { y: gy - 0.6 } };
    e.body.pos.set(x, keepY ? Math.max(fromY, gy) : gy + 0.4, z); e.body.vel.set(0, keepY ? e.body.vel.y : 0, 0); e.body.grounded = false; e.body.groundSet = null;
    e.mesh.rotation.set(0, e.yaw, 0);
    e.state = 'chase'; e.timer = 0; e.cd = 0.5; e.m = { state: 'idle', t: 0 };
  }
  // Água voltou: o andarilho volta para a balsa e rema até a jangada de novo.
  toSea(e) {
    const G = this.G, p = e.body.pos;
    e.walker = false; e.pirate = true; e.isl = null; e.state = 'approach';
    p.y = G.startup.waterLevel + 0.55; e.body.vel.set(0, 0, 0); e.body.groundSet = null;
    e.raft = this._makePirateRaft(); G.scene.add(e.raft);
  }
  // Andarilhos: perto da jangada e o alvo a bordo → sobe de gancho; água subindo → balsa.
  _walkerTick(e) {
    const G = this.G, boat = G.boat, p = e.body.pos;
    if (!this.isDry(p.x, p.z)) { this.toSea(e); return true; }
    const T = e.tgt;
    const bd = Math.hypot(boat.x - p.x, boat.z - p.z);
    if (T && T.aboard && bd < boat.set.radius + 5) {
      // colado na jangada: pula e escala a borda (parkour); mais longe: lança o gancho
      e.walker = false; e.pirate = true; e.isl = null;
      this._startPirateGrapple(e, this._findPirateLanding(p, boat), bd < boat.set.radius + 2); return true;
    }
    return false;
  }

  // Esquivos: se você está mirando neles (a mira em cima), dão um passo para o lado — com recarga.
  _dodgeAim(e, T, dist) {
    const G = this.G, c = G.combat, w = c.weapon, now = performance.now();
    if (!T.local || !w || w.melee || dist > 35 || now < (e.dodgeAt || 0)) return;
    if (!(c.aiming || c.cooldown > 0)) return; // mirando ou acabou de atirar
    const cam = G.camera, dir = this._dv || (this._dv = new THREE.Vector3()); cam.getWorldDirection(dir);
    const tx = e.body.pos.x - cam.position.x, ty = e.body.pos.y + 1 - cam.position.y, tz = e.body.pos.z - cam.position.z, l = Math.hypot(tx, ty, tz) || 1;
    if ((tx * dir.x + ty * dir.y + tz * dir.z) / l < 0.997) return; // a mira não está nele
    if (Math.random() > e.def.dodge.chance) { e.dodgeAt = now + 600; return; }
    e.dodgeAt = now + e.def.dodge.cd * 1000;
    const sd = Math.random() < 0.5 ? 1 : -1, px = -dir.z, pz = dir.x, pl = Math.hypot(px, pz) || 1;
    e.dashV = { x: px / pl * 7 * sd, z: pz / pl * 7 * sd, t: 0.3 };
    e.skillPose = 'sidestep'; e.skillHold = 0.3;
    if (e.mesh.userData.pill) e.mesh.userData.pill.userData.rollDir = sd;
  }

  // Rajada de tiros (inimigos com arma de fogo). Escopeta: vários chumbos por tiro.
  _burst(e, T, dist, dt) {
    const G = this.G, p = e.body.pos, pp = T.pos;
    if (!(e.burstLeft > 0) || (e.burstT -= dt) > 0) return;
    e.burstLeft--; e.burstT = e.def.burstGap || 0.13;
    if (e.def.spinUp && e.burstLeft === 0) { e.heat = 1; e.cd = e.def.cd * (0.9 + Math.random() * 0.3); } // superaqueceu: janela para atacar
    if (e.los === false || T.dead) return;
    // confere a linha de visão NA HORA do tiro (antes valia a de até 0,2 s atrás — e os piratas no
    // convés "sempre enxergavam": atiravam através das paredes da jangada)
    if (!this.hasLos(e)) { e.aim = 0; return; }
    const spd = Math.hypot(T.vel.x, T.vel.z), R = RANGED;
    const moving = spd > 4.5 ? R.moveLoss[1] : spd > 1.2 ? R.moveLoss[0] : 0; // andando/correndo é mais difícil de acertar
    const aimK = R.aimStart + (1 - R.aimStart) * Math.min(1, (e.aim || 0) / R.aimTime);
    const diff = Math.min(4, Math.max(0, this.G.world.difficulty(p.x, p.z) | 0)), dmgMul = R.dmgByDiff[diff];
    const from = new THREE.Vector3(p.x, p.y + 1.3, p.z), n = e.def.pellets || 1;
    const snd = e.type === 'soldado' || e.type === 'metralhador' ? 'rifle' : e.def.pellets ? 'shotgun' : e.type === 'pistoleiro' ? 'revolver' : 'pistol';
    let hits = 0;
    for (let k = 0; k < n; k++) {
      const chance = clamp((e.def.acc || 0.55) * aimK - dist * (e.def.pellets ? R.pelletLoss : R.distLoss) - moving, R.minHit, R.maxHit);
      const hit = Math.random() < chance;
      const miss = hit ? 0 : 1.2 + Math.random() * 2.2, ma = Math.random() * 6.28; // erro bem visível (passa longe)
      const to = new THREE.Vector3(pp.x + Math.cos(ma) * miss, pp.y + 1.2 + (hit ? 0 : 0.4), pp.z + Math.sin(ma) * miss);
      G.combat.tracer(from, to, 0xffb060);
      if (k === 0) G.enemyNet.shotFx(from, to, snd);
      if (hit) hits++;
    }
    sfx.gun(p, snd);
    if (hits) this.hurt(T, Math.max(1, Math.round(e.def.dmg * dmgMul)) * hits, e.def.nome, e, { k: 'shot' });
    e.swing = 0.25;
  }

  // Minigun do chefe: canos giram enquanto aquece/atira; depois da rajada brilham vermelhos (superaquecida).
  spinGun(e, dt, on) {
    const parts = e.mesh.userData.gunParts;
    if (!parts || !parts.spin) return;
    e.gunSpin = (e.gunSpin || 0) + ((on ? 30 : 0) - (e.gunSpin || 0)) * Math.min(1, dt * 3);
    parts.spin.rotation.z += e.gunSpin * dt;
    e.heat = Math.max(0, (e.heat || 0) - dt * 0.3);
    if (!parts.heatMats) { parts.heatMats = []; parts.spin.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); parts.heatMats.push(o.material); } }); }
    for (const m of parts.heatMats) if (m.emissive) m.emissive.setRGB(e.heat * 0.9, e.heat * 0.2, 0);
  }

  // Morte: tomba de lado com quique, afunda e some aos poucos.
  // Artilheiro de morteiro: fica na torre, vira para o jogador e atira em arco de tempos em tempos.
  _updateMortar(e, dt, dist, pdx, pdz) {
    const G = this.G, b = e.body, p = b.pos, M = G.siege ? SIEGE_MORTAR() : null;
    const prevY = p.y;
    b.vel.y = Math.max(b.vel.y - CFG.gravity * dt, -20); p.y += b.vel.y * dt;
    G.colliders.resolve(b, prevY);
    e.cd -= dt;
    const T = e.tgt || this.localT, alive = !T.dead && !T.downed;
    if (alive && dist < (M ? M.range : 80)) {
      e.yaw = lerpAngle(e.yaw, Math.atan2(pdx, pdz), Math.min(1, 4 * dt));
      if (M && e.cd <= 0 && dist > M.minRange) { e.cd = M.cd[0] + Math.random() * (M.cd[1] - M.cd[0]); G.siege.mortarShot(e, T); }
    }
    e.mesh.position.copy(p); e.mesh.rotation.y = e.yaw;
    e.netPose = e.swing > 0 ? 'throw' : 'walk'; e.netProg = e.swing > 0 ? 1 - e.swing / 0.3 : 0; e.netSpd = 0;
    animateEnemy(e.mesh, 0, dt, e.swing > 0 ? 'throw' : 'walk', e.swing > 0 ? 1 - e.swing / 0.3 : 0);
    this._animateHit(e, dt);
    if (e.swing > 0) e.swing = Math.max(0, e.swing - dt);
  }

  _animateDeath(e, dt) {
    if (e.fling) { // morto pelo golpe: o corpo voa na direção do golpe e quica no chão
      const f = e.fling, p = e.body.pos;
      f.vy -= CFG.gravity * dt;
      const nx = p.x + f.vx * dt, nz = p.z + f.vz * dt;
      if (this.G.colliders.segmentBlocked(p.x, p.y + 0.8, p.z, nx, p.y + 0.8, nz)) { f.vx *= -0.25; f.vz *= -0.25; } // bateu na parede
      else { p.x = nx; p.z = nz; }
      p.y += f.vy * dt;
      if (p.y <= f.y0) { p.y = f.y0; if (f.vy < -3) f.vy *= -0.3; else f.vy = 0; f.vx *= 0.6; f.vz *= 0.6; }
      if (p.y === f.y0 && Math.abs(f.vx) + Math.abs(f.vz) < 0.3) e.fling = null;
      if (e.deathT < 0.6) e.mesh.rotation.y += (f.vx * 0.3 + f.vz * 0.2) * dt * 3; // gira no ar
      e.mesh.position.copy(p);
    }
    if (e.flung) { // caiu da torre derrubada
      const f = e.flung, gy = (e.isl ? e.isl.set.y : 0) + 0.6;
      f.vy -= 9.8 * dt; e.body.pos.x += f.vx * dt; e.body.pos.z += f.vz * dt; e.body.pos.y += f.vy * dt;
      if (e.body.pos.y <= gy) { e.body.pos.y = gy; e.flung = null; }
      e.mesh.position.copy(e.body.pos);
    }
    e.deathT += dt;
    const t = e.deathT, fall = Math.min(1, t / 0.55);
    const ease = 1 - Math.pow(1 - fall, 3), bounce = fall >= 1 ? Math.sin(Math.min(1, (t - 0.55) / 0.35) * Math.PI) * 0.12 : 0;
    e.mesh.rotation.x = (-Math.PI / 2 + bounce) * ease;
    e.mesh.rotation.z = e.deathSide * 0.25 * ease;
    const parts = e.mesh.userData.parts;
    if (parts && t < 0.6) {
      parts.armL.rotation.x = parts.armR.rotation.x = -2.2 * ease;
      parts.legL.rotation.x = -0.3 * ease; parts.legR.rotation.x = 0.2 * ease;
      parts.kneeL.rotation.x = parts.kneeR.rotation.x = 0.4 * ease;
    }
    if (t > 3.2) {
      const fade = Math.max(0, 1 - (t - 3.2) / 1.6);
      e.mesh.position.y -= dt * 0.35;
      for (const m of e.mats) { m.transparent = true; m.opacity = fade; }
    }
    if (e.raft) {
      e.raft.position.y -= dt * 0.25;
      e.raft.rotation.z += dt * 0.15 * e.deathSide;
    }
    e.timer -= dt;
    if (e.timer <= 0) this.remove(e);
  }

  _findPirateLanding(p, boat) {
    const [px, pz] = boat.toLocal(p.x, p.z);
    let best = null, bestDistance = Infinity;
    for (const collider of boat.set.items) {
      if (collider.type === 'cyl' && collider.hy > 1.5) continue;
      const yaw = collider.yaw || 0;
      const [dx, dz] = rot(px - collider.x, pz - collider.z, -yaw);
      let qx, qz;
      if (collider.type === 'cyl') {
        const distance = Math.hypot(dx, dz);
        const radius = Math.max(0.05, collider.hx - 0.18);
        const scale = distance > collider.hx ? radius / distance : 1;
        qx = dx * scale; qz = dz * scale;
      } else {
        qx = clamp(dx, -collider.hx, collider.hx);
        qz = clamp(dz, -collider.hz, collider.hz);
        if (Math.abs(dx) > collider.hx || Math.abs(dz) > collider.hz) {
          const distance = Math.hypot(qx, qz);
          const inset = Math.min(0.25, collider.hx * 0.4, collider.hz * 0.4);
          if (distance > 1e-5) {
            qx *= (distance - inset) / distance;
            qz *= (distance - inset) / distance;
          }
        }
      }
      const [ox, oz] = rot(qx, qz, yaw);
      const x = collider.x + ox, z = collider.z + oz;
      const distance = Math.hypot(px - x, pz - z);
      if (distance >= bestDistance) continue;
      let y = collider.y + collider.hy;
      if (collider.type === 'ramp') {
        y = collider.y - collider.hy +
          ((clamp(qz, -collider.hz, collider.hz) + collider.hz) / (2 * collider.hz)) * 2 * collider.hy;
      }
      best = { x, z, y: y + 0.04, distance };
      bestDistance = distance;
    }
    return best;
  }

  // parkour = pulo curto até a borda da jangada (sem gancho), usado por quem está a pé ao lado dela
  _startPirateGrapple(e, landing = this._findPirateLanding(e.body.pos, this.G.boat), parkour = false) {
    const boat = this.G.boat, p = e.body.pos;
    const [lx, lz] = boat.toLocal(p.x, p.z);
    const length = Math.hypot(lx, lz) || 1;
    const targetRadius = Math.max(1.7, Math.min(boat.set.radius - 0.65, 3.8));
    e.grapple = {
      from: p.clone(),
      local: landing
        ? { x: landing.x, z: landing.z, y: landing.y }
        : { x: lx / length * targetRadius, z: lz / length * targetRadius, y: 0.3 },
      elapsed: 0,
      duration: parkour ? 0.55 : 0.72,
      arc: parkour ? 1.1 : 2.4,
    };
    e.state = 'grapple';
    if (parkour) return; // sem corda nem gancho

    const positions = new Float32Array(6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x59462f }));
    line.frustumCulled = false;
    const hook = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x969da0, metalness: 0.7, roughness: 0.4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 10, Math.PI * 1.55), metal);
    ring.rotation.x = Math.PI / 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 6), metal);
    stem.rotation.z = Math.PI / 2;
    hook.add(ring, stem);
    this.G.scene.add(line, hook);
    e.hookVisual = { line, hook };
  }

  _updateHookVisual(e, progress) {
    if (!e.hookVisual) return;
    const p = e.body.pos, boat = this.G.boat, local = e.grapple.local;
    const start = new THREE.Vector3(
      p.x + Math.cos(e.yaw) * 0.3, p.y + 1.25, p.z - Math.sin(e.yaw) * 0.3
    );
    const [x, z] = boat.toWorld(local.x, local.z);
    const target = new THREE.Vector3(x, boat.set.y + local.y, z);
    e.hookVisual.hook.position.lerpVectors(start, target, Math.min(1, progress * 1.8));
    const positions = e.hookVisual.line.geometry.attributes.position;
    positions.setXYZ(0, start.x, start.y, start.z);
    positions.setXYZ(1, e.hookVisual.hook.position.x, e.hookVisual.hook.position.y, e.hookVisual.hook.position.z);
    positions.needsUpdate = true;
    e.hookVisual.line.geometry.computeBoundingSphere();
  }

  _removeHook(e) {
    if (!e.hookVisual) return;
    const { line, hook } = e.hookVisual;
    this.G.scene.remove(line, hook);
    line.geometry.dispose();
    line.material.dispose();
    hook.traverse((o) => {
      if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
    });
    e.hookVisual = null;
  }

  _removeRaft(e) {
    if (!e.raft) return;
    this.G.scene.remove(e.raft);
    e.raft.traverse((o) => {
      if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
    });
    e.raft = null;
  }

  updatePirate(e, dt) {
    const G = this.G, boat = G.boat, b = e.body, p = b.pos;
    if (e.state === 'dead') { this._animateDeath(e, dt); return; }
    const T = this.pickTarget(e), pp = T.pos; e.tgt = T;
    e.netPose = e.state === 'approach' ? 'row' : e.state === 'grapple' ? 'leap' : e.state === 'swim' ? 'swim' : 'walk'; e.netProg = 0; e.netSpd = 0;
    e.cd -= dt;
    if (e.skillHold > 0) e.skillHold -= dt; else e.skillPose = null;
    if (e.state === 'gunner') { // nos canhões do navio de batalha
      const s = e.ship;
      if (!s || s.sinkT > 0) { this.damage(e, 9999); return; }
      if (s.stranded) { this.toLand(e, s.x + Math.sin(s.yaw + Math.PI / 2) * 4, s.z + Math.cos(s.yaw + Math.PI / 2) * 4); return; }
      // invadiram o navio: TODA a tripulação larga os canhões e vem defender o convés
      if (s.alert || this.P.some((T) => !T.dead && this.G.naval.onShip(s, T.pos))) {
        if (!s.alert) { s.alert = true; if (G.melee) G.melee.say(p.clone(), 'ALERTA!', '#ff6a4a', true); }
        this._defendDeck(e); e.cd = 0.3 + Math.random() * 0.9; e.alertT = 0.4;
        return;
      }
      this._crewTick(e, dt);
      return;
    }
    if (e.state === 'onShip') { // no navio esperando a vez de pular
      if (!e.ship || e.ship.sinkT > 0) { this.damage(e, 9999); return; }
      if (e.ship.stranded) { this.toLand(e, e.ship.x + Math.sin(e.ship.yaw + Math.PI / 2) * 4, e.ship.z + Math.cos(e.ship.yaw + Math.PI / 2) * 4); return; } // navio encalhado: desce e vai a pé
      // invadiram o navio: a tripulação larga a abordagem e defende o convés
      if (this.P.some((T) => !T.dead && this.G.naval.onShip(e.ship, T.pos))) { this._defendDeck(e); return; }
      this._placeOnShip(e);
      e.yaw = lerpAngle(e.yaw, Math.atan2(boat.x - p.x, boat.z - p.z), Math.min(1, 6 * dt));
      e.mesh.rotation.y = e.yaw;
      animateEnemy(e.mesh, 0, dt, 'walk', 0);
      if ((e.boardDelay -= dt) <= 0) {
        this._startPirateGrapple(e);
        e.grapple.duration = Math.max(0.72, e.grapple.from.distanceTo(new THREE.Vector3(boat.x, boat.set.y, boat.z)) / 11);
      }
      return;
    }
    if (e.state === 'approach') {
      const dx = boat.x - p.x, dz = boat.z - p.z, centerDistance = Math.hypot(dx, dz) || 1;
      const landing = this._findPirateLanding(p, boat);
      const distance = landing ? landing.distance : centerDistance;
      e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), Math.min(1, 8 * dt));
      if (distance <= 8) {
        this._startPirateGrapple(e, landing);
        return;
      }
      const speed = e.def.raftSpeed || e.def.speed;
      p.x += dx / centerDistance * speed * dt;
      p.z += dz / centerDistance * speed * dt;
      this._rideRaft(e, dt);
      return;
    }
    if (e.state === 'grapple') {
      const action = e.grapple;
      action.elapsed += dt;
      const progress = Math.min(1, action.elapsed / action.duration);
      const [x, z] = boat.toWorld(action.local.x, action.local.z);
      const targetY = boat.set.y + action.local.y;
      p.set(
        action.from.x + (x - action.from.x) * progress,
        action.from.y + (targetY - action.from.y) * progress + Math.sin(progress * Math.PI) * (action.arc ?? 2.4),
        action.from.z + (z - action.from.z) * progress
      );
      this._updateHookVisual(e, progress);
      e.mesh.position.copy(p);
      e.mesh.rotation.y = e.yaw;
      e.mesh.rotation.x = -Math.sin(progress * Math.PI) * 0.35;
      e.mesh.rotation.z = 0;
      animateEnemy(e.mesh, 0, dt, 'leap', progress);
      if (progress >= 1) {
        e.mesh.rotation.x = 0;
        p.set(x, targetY, z);
        e.local = { ...action.local };
        e.body.vel.set(0, 0, 0);
        e.body.grounded = true;
        e.body.groundSet = boat.set;
        e.state = 'boarded';
        this._removeHook(e);
        this._removeRaft(e);
      }
      return;
    }
    if (e.state === 'swim') { this._updateSwim(e, dt); return; }
    if (e.state !== 'boarded') return;

    const [playerX, playerZ] = boat.toLocal(pp.x, pp.z);
    const dx = playerX - e.local.x, dz = playerZ - e.local.z, distance = Math.hypot(dx, dz);
    let moved = 0;
    const mres = G.melee && !e.def.ranged ? G.melee.enemyTick(e, dt, Math.hypot(pp.x - p.x, pp.z - p.z)) : null; // aviso/golpe/guarda
    if (!mres && G.melee) G.melee.applyKnock(e, dt); // atiradores não passam pelo corpo a corpo: o empurrão é aplicado aqui
    if (e.knock) [e.local.x, e.local.z] = boat.toLocal(p.x, p.z);
    // no convés também revezam: quem não está engajado espera mais afastado
    const stopAt = e.def.ranged ? Math.min(3.4, Math.max(2.2, boat.set.radius * 0.8)) : e.engaged === false ? Math.min(3.6, Math.max(2.4, boat.set.radius * 0.9)) : e.def.range * 0.7;
    if (e.def.ranged && e.def.burst !== 0 && !T.dead && !T.downed) { // pistoleiro a bordo: atira de onde está
      if (e.cd <= 0 && distance < e.def.range) { e.cd = e.def.cd * (0.85 + Math.random() * 0.4); e.burstLeft = e.def.burst ?? 1; e.burstT = 0.35; }
      e.los = this.hasLos(e); e.aim = e.los ? (e.aim || 0) + dt : 0; this._burst(e, T, distance, dt);
    }
    const preX = e.local.x, preZ = e.local.z; // onde ele estava antes de andar neste quadro
    if (!T.dead && !T.downed && distance > stopAt && !(mres && mres.hold)) {
      moved = Math.min(distance - stopAt, (e.engaged === false ? 0.45 : 1) * e.def.speed * dt);
      e.local.x += dx / distance * moved;
      e.local.z += dz / distance * moved;
    }
    if (!(mres && mres.hold)) { // no convés também não se empilham
      for (const o of this.list) {
        if (o === e || !o.pirate || o.state !== 'boarded' || !o.local) continue;
        const ox = e.local.x - o.local.x, oz = e.local.z - o.local.z, d = Math.hypot(ox, oz);
        if (d > 0.001 && d < 1.2) { e.local.x += ox / d * (1.2 - d) * 3 * dt; e.local.z += oz / d * (1.2 - d) * 3 * dt; }
      }
    }
    // Borda do convés: andando sozinhos, os piratas não saem da jangada — o passo que o levaria para
    // fora do piso simplesmente não acontece (como uma parede). NUNCA reposiciona: antes ele era
    // colocado de volta numa posição guardada (ou puxado para um raio fixo) e "teleportava" para o
    // meio da jangada quando relava na água ou a jangada balançava. Um empurrão (golpe, chute) pode
    // jogá-lo no mar: aí ele nada de volta e escala a borda.
    if (!this.isDry(boat.x, boat.z) && !e.knock && (e.local.x !== preX || e.local.z !== preZ) &&
        !this._deckUnder(e.local.x, e.local.z, e.local.y, 0) && this._deckUnder(preX, preZ, e.local.y, 0)) {
      e.local.x = preX; e.local.z = preZ;
    }
    const [x, z] = boat.toWorld(e.local.x, e.local.z);
    const previousY = p.y;
    p.set(x, boat.set.y + e.local.y, z);
    b.vel.y = Math.max(b.vel.y - CFG.gravity * dt, -20);
    p.y += b.vel.y * dt;
    G.colliders.resolve(b, previousY);
    [e.local.x, e.local.z] = boat.toLocal(p.x, p.z);
    e.local.y = p.y - boat.set.y;
    if (p.y < boat.set.y - 0.5) {
      if (this.isDry(p.x, p.z)) { this.toLand(e, p.x, p.z, true); return; } // caiu no fundo seco: anda a pé
      this._startSwim(e);
      return;
    }
    const pdx = pp.x - p.x, pdz = pp.z - p.z, playerDistance = Math.hypot(pdx, pdz);
    e.yaw = lerpAngle(e.yaw, Math.atan2(pdx, pdz), Math.min(1, 8 * dt));
    void playerDistance;
    e.mesh.position.copy(p);
    e.mesh.rotation.y = e.yaw;
    animateEnemy(e.mesh, dt > 0 ? moved / dt : 0, dt, mres ? mres.pose : 'walk', mres ? mres.progress || 0 : 0);
    e.netPose = mres ? mres.pose : 'walk'; e.netProg = mres ? mres.progress || 0 : 0; e.netSpd = dt > 0 ? moved / dt : 0;
    this._animateHit(e, dt);
    if (e.swing > 0) e.swing = Math.max(0, e.swing - dt);
  }

  // ---------- piratas nadando ----------
  // Caiu (ou foi jogado) no mar: nada até a jangada e escala a borda. Se a jangada for embora
  // rápido demais, ele fica para trás e afunda.
  _startSwim(e) {
    const G = this.G, p = e.body.pos, b = e.body;
    e.state = 'swim'; e.local = null; e.knock = null; e.swimT = 0;
    b.vel.set(0, 0, 0); b.grounded = false; b.groundSet = null;
    p.y = waveHeight(p.x, p.z, clock()) - 0.95 * (e.def.scale || 1);
    e.mesh.rotation.set(0, e.yaw, 0);
    sfx.splash(p, true);
    if (G.vfx) G.vfx.dust({ x: p.x, y: p.y + 0.9, z: p.z }, 6, 0xdff4ff, 3);
    if (e.flyT > 0 && G.melee) { // arremessado para fora da jangada
      G.melee.say(p, 'AO MAR!', '#7fd8ff', true);
      if (e.flyBy === 'L') { G.melee.gainFury(10); G.melee.addStyle('sea'); }
      this.damage(e, 8, e.flyBy || 'L');
    }
    e.flyT = 0;
  }
  _updateSwim(e, dt) {
    const G = this.G, boat = G.boat, p = e.body.pos;
    e.swimT = (e.swimT || 0) + dt;
    if (this.isDry(p.x, p.z)) { this.toLand(e, p.x, p.z); return; }
    const dx = boat.x - p.x, dz = boat.z - p.z, cd = Math.hypot(dx, dz) || 1;
    if (cd > 70 || e.swimT > 90) { this.killSilently(e, `${e.def.nome} ficou para trás e afundou.`); return; }
    const landing = this._findPirateLanding(p, boat);
    if (landing && landing.distance < 1.4 && e.swimT > 0.6) { this._startPirateGrapple(e, landing, true); return; } // escala a borda
    e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), Math.min(1, 5 * dt));
    const sp = Math.max(2.3, e.def.speed * 0.72);
    if (e.knock) { p.x += e.knock.x * dt; p.z += e.knock.z * dt; const k = Math.exp(-5 * dt); e.knock.x *= k; e.knock.z *= k; if (Math.abs(e.knock.x) + Math.abs(e.knock.z) < 0.05) e.knock = null; }
    else { p.x += Math.sin(e.yaw) * sp * dt; p.z += Math.cos(e.yaw) * sp * dt; }
    p.y = waveHeight(p.x, p.z, clock()) - 0.95 * (e.def.scale || 1) + Math.sin(e.swimT * 5) * 0.04;
    e.mesh.position.copy(p);
    e.mesh.rotation.set(0, e.yaw, 0);
    animateEnemy(e.mesh, sp, dt, 'swim', 0);
    e.netPose = 'swim'; e.netProg = 0; e.netSpd = sp;
    if (G.vfx && Math.random() < dt * 6) G.vfx.dust({ x: p.x + Math.sin(e.yaw) * 0.6, y: p.y + 0.95, z: p.z + Math.cos(e.yaw) * 0.6 }, 1, 0xe8f6ff, 1.5); // marola das braçadas
    this._animateHit(e, dt);
  }

  // Tem piso da jangada embaixo deste ponto (coordenadas locais do barco; ly = altura dos pés)?
  _deckUnder(lx, lz, ly, margin = 0.25) {
    for (const c of this.G.boat.set.items) {
      let x = lx - c.x, z = lz - c.z;
      if (c.yaw) [x, z] = rot(x, z, -c.yaw);
      if (c.type === 'cyl') { if (Math.hypot(x, z) > c.hx) continue; }
      else if (Math.abs(x) > c.hx - margin || Math.abs(z) > c.hz - margin) continue;
      const top = c.y + c.hy;
      if (top <= ly + 1.0 && top >= ly - 2.0) return true;
    }
    return false;
  }

  // Linha de visão do olho do inimigo até o peito do jogador (paredes, troncos, terreno bloqueiam)
  hasLos(e, h = 1.35) {
    const p = e.body.pos, pp = (e.tgt || this.localT).pos || this.G.player.body.pos;
    return !this.G.colliders.segmentBlocked(p.x, p.y + h * e.def.scale, p.z, pp.x, pp.y + 1.15, pp.z);
  }

  // Próximo ponto do caminho até (tx, tz): sai pelos cômodos onde está (do menor para o maior) e
  // entra pelos cômodos do alvo (do maior para o menor), sempre pela porta/portão.
  route(e, tx, tz) {
    const isl = e.isl, p = e.body.pos;
    if (!isl || !isl.rooms || !isl.rooms.length) return [tx, tz];
    const W = (pt) => [pt[0] + isl.x, pt[1] + isl.z];
    const rooms = isl.rooms.map((rm) => ({ rm, w: { ...rm, x: rm.x + isl.x, z: rm.z + isl.z }, size: rm.hw * rm.hd }));
    const exits = rooms.filter((o) => inRoom(o.w, p.x, p.z) && !inRoom(o.w, tx, tz)).sort((a, b) => a.size - b.size);
    const entries = rooms.filter((o) => !inRoom(o.w, p.x, p.z) && inRoom(o.w, tx, tz)).sort((a, b) => b.size - a.size);
    const go = exits[0] ? { o: exits[0], out: true } : entries[0] ? { o: entries[0], out: false } : null;
    if (!go) return [tx, tz];
    const [inner, outer] = go.o.rm.door.map(W), near = go.out ? inner : outer, far = go.out ? outer : inner;
    return Math.hypot(p.x - near[0], p.z - near[1]) < 1.0 ? far : near;
  }

  // inimigo viu o jogador: ele e os companheiros perto (mesma ilha) entram em combate
  alert(e) {
    const react = (o) => { if (o.def.ranged) o.cd = Math.max(o.cd, between(COMBAT_DIRECTOR.reaction)); };
    e.state = 'chase'; react(e);
    for (const o of this.list) {
      if (o === e || o.isl !== e.isl || o.state === 'dead' || o.state === 'chase' || o.state === 'attack' || o.def.mortar) continue;
      if (Math.abs(o.body.pos.y - e.body.pos.y) > 4.5) continue; // o alerta não atravessa andares
      if (Math.hypot(o.body.pos.x - e.body.pos.x, o.body.pos.z - e.body.pos.z) < 14) { o.state = 'chase'; o.timer = 0; react(o); }
    }
  }

  // Escolhe quem fica perto do jogador. Prioridade: quem está no meio de um golpe, depois o mais
  // perto (com folga para quem já estava engajado). Quem passou muito tempo na frente dá a vez.
  direct(dt) {
    const D = COMBAT_DIRECTOR, pools = new Map(); // um "diretor" por jogador alvo
    for (const e of this.list) {
      if (e.creature || e.replica) continue;
      const melee = !e.def.ranged && !e.def.mortar && e.state !== 'dead';
      const fighting = e.pirate ? e.state === 'boarded' : e.state === 'chase' || e.state === 'attack';
      const T = e.tgt || this.localT, pp = T.pos || this.G.player.body.pos;
      const d = Math.hypot(pp.x - e.body.pos.x, pp.z - e.body.pos.z);
      if (!melee || !fighting || d > 14) { e.engaged = undefined; e.engageT = 0; continue; }
      const busy = e.m && (e.m.token || e.m.state === 'windup' || e.m.state === 'strike' || e.m.state === 'guard' || e.m.state === 'engarde');
      if (e.restT > 0) e.restT -= dt;
      e.engageScore = busy ? -100 : d - (e.engaged ? 1.5 : 0) + (e.engaged && e.engageT > D.rotateAfter ? 6 : 0) + (e.restT > 0 ? 6 : 0);
      if (!pools.has(T.key)) pools.set(T.key, []);
      pools.get(T.key).push(e); e.poolT = T;
    }
    for (const pool of pools.values()) this._directPool(pool, dt, pool[0].poolT);
    // rajadas dos atiradores em andamento
    this.bursting = this.list.filter((e) => e.burstLeft > 0 && e.state !== 'dead').length;
  }
  _directPool(pool, dt, T) {
    const D = COMBAT_DIRECTOR;
    pool.sort((a, b) => a.engageScore - b.engageScore);
    const rotate = pool.length > D.engaged; // só faz rodízio se tem gente esperando
    pool.forEach((e, i) => {
      const on = i < D.engaged;
      if (on && e.engaged) e.engageT = rotate ? (e.engageT || 0) + dt : 0;
      else e.engageT = 0;
      if (!on && e.engaged) { e.restT = 4 + Math.random() * 2; e.cd = Math.max(e.cd, 0.8); } // deu a vez: respira antes de voltar
      e.engaged = on;
      if (!e.waitOff) e.waitOff = Math.random() * 1.4; // anel de espera com distâncias variadas
    });
    this._slots(pool, dt, T);
  }
  // Cada inimigo ganha um ângulo próprio em volta do jogador: os engajados nos flancos, os que esperam
  // espalhados num arco atrás deles (ninguém disputa o mesmo lugar). De vez em quando os dois da
  // frente atacam juntos.
  _slots(pool, dt, T) {
    const D = COMBAT_DIRECTOR, pp = T && T.pos;
    if (!pp || !pool.length) return;
    const ang = (e) => Math.atan2(e.body.pos.x - pp.x, e.body.pos.z - pp.z);
    let sx = 0, sz = 0;
    for (const e of pool) { sx += e.body.pos.x - pp.x; sz += e.body.pos.z - pp.z; }
    const base = Math.atan2(sx, sz), rel = (a) => Math.atan2(Math.sin(a - base), Math.cos(a - base));
    const eng = pool.filter((e) => e.engaged).sort((a, b) => rel(ang(a)) - rel(ang(b)));
    const wait = pool.filter((e) => !e.engaged).sort((a, b) => rel(ang(a)) - rel(ang(b)));
    if (eng.length === 1) eng[0].slotAng = base;
    else eng.forEach((e, i) => { e.slotAng = base + (i === 0 ? -D.flank : D.flank); });
    const n = wait.length, arc = Math.min(Math.PI * 1.6, 0.8 * Math.max(1, n));
    wait.forEach((e, i) => { e.slotAng = base + (n > 1 ? (i / (n - 1) - 0.5) * arc : 0); });
    // ataque em conjunto (só faz sentido com dois engajados)
    const M = this.G.melee, now = performance.now(), key = T.key || 'L';
    if (M && eng.length >= 2) {
      M.gang = M.gang || {};
      const g = M.gang[key] || 0;
      if (now > g + D.gangCooldown * 1000 && Math.random() < D.gangChance * dt) M.gang[key] = now + D.gangDur * 1000;
    }
  }
  // Andar até o próprio lugar em volta do jogador (ângulo slotAng, distância want), encarando ele
  _toSlot(e, pdx, pdz, dist, want, sp) {
    const cur = Math.atan2(-pdx, -pdz), da = Math.atan2(Math.sin(e.slotAng - cur), Math.cos(e.slotAng - cur));
    const tang = clamp(da * 2.2, -1, 1) * sp, radial = clamp((dist - want) * 1.4, -e.def.speed * 0.6, e.def.speed * 0.8);
    return [Math.cos(cur) * tang + pdx * radial, -Math.sin(cur) * tang + pdz * radial];
  }
  // Empurrão de separação: ninguém fica dentro do outro
  _separate(e, out) {
    const D = COMBAT_DIRECTOR, p = e.body.pos;
    for (const o of this.list) {
      if (o === e || o.creature || o.state === 'dead' || o.pirate !== e.pirate) continue;
      const dx = p.x - o.body.pos.x, dz = p.z - o.body.pos.z, d = Math.hypot(dx, dz), R = D.separation * Math.max(e.def.scale, o.def.scale);
      if (d > 0.001 && d < R && Math.abs(p.y - o.body.pos.y) < 1.5) { const k = (R - d) / R * 3.2; out[0] += dx / d * k; out[1] += dz / d * k; }
    }
    return out;
  }

  think(e, dist, pdx, pdz) {
    const T = e.tgt || this.localT, def = e.def;
    // outro andar (prédios, Leviatã, torre-espiral): não percebe nem persegue quem está acima/abaixo —
    // só os postos no alto (torres) continuam atirando para baixo
    const sameLevel = e.post || !T.pos || Math.abs(T.pos.y - e.body.pos.y) < 4.5;
    const alive = !T.dead && !T.downed && sameLevel; // caído (ou fora do andar): inimigos perdem o interesse
    e.los = dist < SIGHT + 10 && sameLevel ? this.hasLos(e) : false;
    if (!e.los) e.aim = 0; // perdeu você de vista: a pontaria recomeça
    switch (e.state) {
      case 'idle': case 'patrol': case 'search': {
        // só percebe quem ENXERGA: dentro do cone à frente e sem parede no meio (ou muito perto)
        const facing = Math.sin(e.yaw) * pdx + Math.cos(e.yaw) * pdz;
        const sight = def.ranged ? SIGHT + 8 : SIGHT;
        if (alive && ((dist < sight && e.los && facing > FOV_COS) || dist < HEAR)) { this.alert(e); break; }
        if (e.state === 'patrol') { if (!e.goal || Math.hypot(e.goal[0] - e.body.pos.x, e.goal[1] - e.body.pos.z) < 1) { e.state = 'idle'; e.timer = 2 + Math.random() * 3; } }
        else if (e.timer <= 0 && !e.post) {
          if (e.zone) { const zn = e.zone, [gx, gz] = rot((Math.random() * 2 - 1) * zn.hw, (Math.random() * 2 - 1) * zn.hd, zn.yaw); e.goal = [zn.x + gx, zn.z + gz]; }
          else { const a = Math.random() * 6.28, d = Math.random() * (e.isl.R - 2); e.goal = [e.isl.x + Math.cos(a) * d, e.isl.z + Math.sin(a) * d]; }
          e.state = 'patrol';
        } else if (e.post && e.timer <= 0) { e.timer = 2 + Math.random() * 3; e.lookYaw = Math.random() * 6.28; } // vigia olhando em volta
        break;
      }
      case 'chase': case 'attack': case 'retreat':
        if (!alive || dist > LOSE) { e.state = 'search'; e.timer = 3; e.goal = null; break; }
        if (e.post) { e.state = e.los && dist < def.range ? 'attack' : 'chase'; e.goal = null; break; } // no alto da torre: não desce
        if (def.ranged && !def.close && dist < (def.keep || 6) && e.los) { e.state = 'retreat'; e.goal = [e.body.pos.x - pdx * 6, e.body.pos.z - pdz * 6]; }
        else if (dist < def.range && e.los) e.state = 'attack';
        else { e.state = 'chase'; e.goal = this.route(e, T.pos.x, T.pos.z); }
        break;
    }
  }

  update(dt) {
    const G = this.G, auth = this.auth;
    this.P = this.players();
    if (auth) this.updatePirateWaves(dt);
    this.tick += dt;
    const thinkNow = this.tick > 0.2;
    if (thinkNow) { this.direct(this.tick); this.tick = 0; }
    this.burstGapT = (this.burstGapT || 0) - dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i], b = e.body, p = b.pos;
      if (e.creature) { if (e.ai && e.ai.update) e.ai.update(e, dt); this._animateHit(e, dt); continue; } // criatura morta também anima (afundando)
      if (e.replica && auth && !G.enemyNet.adopt(e)) continue; // virou host: assume os inimigos (ou descarta)
      if (e.replica) { G.enemyNet.animate(e, dt); continue; }
      if (e.pirate) {
        if (auth && e.state === 'approach' && this.isDry(p.x, p.z)) { this.toLand(e); continue; } // balsa encalhou: vai a pé
        this.updatePirate(e, dt);
        continue;
      }
      if (e.walker && auth && e.state !== 'dead' && this._walkerTick(e)) continue;
      const T = this.pickTarget(e), pp = T.pos; e.tgt = T;
      let pdx = pp.x - p.x, pdz = pp.z - p.z;
      const dist = Math.hypot(pdx, pdz) || 1;
      if (dist > ACTIVE) { e.netPose = 'walk'; e.netSpd = 0; continue; } // longe: dormindo
      pdx /= dist; pdz /= dist;
      if (e.state === 'dead') { this._animateDeath(e, dt); continue; }
      if (e.def.mortar) { this._updateMortar(e, dt, dist, pdx, pdz); continue; }
      e.timer -= dt; e.cd -= dt;
      if (thinkNow) this.think(e, dist, pdx, pdz);

      let mx = 0, mz = 0;
      if ((e.state === 'chase' || e.state === 'patrol' || e.state === 'retreat') && e.goal) {
        const gx = e.goal[0] - p.x, gz = e.goal[1] - p.z, gl = Math.hypot(gx, gz);
        if (gl > 0.3) { const sp = e.state === 'patrol' ? e.def.speed * 0.4 : e.def.speed; mx = (gx / gl) * sp; mz = (gz / gl) * sp; }
        // Preso atrás de uma parede? Contorna de lado por um instante (sem pathfinding ainda).
        if (thinkNow && e.state === 'chase') {
          e.stuck = Math.hypot(p.x - (e.lx ?? p.x), p.z - (e.lz ?? p.z)) < 0.15 ? (e.stuck || 0) + 1 : 0;
          e.lx = p.x; e.lz = p.z;
          if (e.stuck >= 3) { e.stuck = 0; e.sideT = 1.3; e.sideDir = Math.random() < 0.5 ? 1 : -1; }
        }
        if (e.sideT > 0) { e.sideT -= dt; const t2 = mx; mx = -mz * e.sideDir; mz = t2 * e.sideDir; }
      }
      // corpo a corpo: aviso -> golpe -> recuperação, guarda, atordoamento (sistema Melee)
      let mres = null;
      if (!e.def.ranged && dist < 7 && G.melee && Math.abs(pp.y - p.y) < 4.5) mres = G.melee.enemyTick(e, dt, dist); // só no mesmo andar
      else if (G.melee && (e.knock || e.flyT > 0)) G.melee.applyKnock(e, dt); // atirador chutado/arremessado
      if (e.state === 'chase' && e.goal && e.los === false && thinkNow) e.goal = this.route(e, pp.x, pp.z);
      if (e.skillHold > 0) e.skillHold -= dt; else e.skillPose = null;
      if ((mres && mres.hold) || e.post || e.skillHold > 0) { mx = 0; mz = 0; } // usando habilidade: parado
      else if (e.engaged === false && dist < COMBAT_DIRECTOR.waitRadius + 4 && e.los !== false) {
        // esperando a vez: fica afastado, rodeando devagar e encarando o jogador
        const want = COMBAT_DIRECTOR.waitRadius + (e.waitOff || 0);
        if (e.slotAng != null) [mx, mz] = this._toSlot(e, pdx, pdz, dist, want, e.def.speed * 0.45);
        else {
          e.strafeDir = e.strafeDir || (Math.random() < 0.5 ? 1 : -1);
          const sp = e.def.speed * 0.3, radial = clamp((dist - want) * 1.2, -e.def.speed * 0.6, e.def.speed * 0.8);
          mx = -pdz * e.strafeDir * sp + pdx * radial; mz = pdx * e.strafeDir * sp + pdz * radial;
        }
      }
      else if (!e.def.ranged && dist < (e.def.ring || 2) + 1.6 && e.los !== false && (e.state === 'chase' || e.state === 'attack')) {
        // perto, esperando a vez do golpe: vai para o próprio flanco (um de cada lado) e rodeia devagar
        if (e.slotAng != null) [mx, mz] = this._toSlot(e, pdx, pdz, dist, e.def.ring || 2.0, e.def.speed * 0.5);
        else {
          e.strafeDir = e.strafeDir || (Math.random() < 0.5 ? 1 : -1);
          if (thinkNow && Math.random() < 0.08) e.strafeDir *= -1;
          const sp = e.def.speed * 0.42, radial = (dist - (e.def.ring || 2.0)) * 1.6;
          mx = -pdz * e.strafeDir * sp + pdx * radial; mz = pdx * e.strafeDir * sp + pdz * radial;
        }
      }
      if (!e.post && !(mres && mres.hold)) { const sep = this._separate(e, [0, 0]); mx += sep[0]; mz += sep[1]; } // sem empilhar
      if (e.def.dodge) this._dodgeAim(e, T, dist);
      if (e.dashV) { mx += e.dashV.x; mz += e.dashV.z; if ((e.dashV.t -= dt) <= 0) e.dashV = null; } // passo lateral da esquiva
      if (e.state === 'attack' && e.cd <= 0 && e.def.ranged && e.los && e.def.spinUp) { // minigun: gira (aviso) e depois a rajada
        e.cd = 99; e.burstLeft = e.def.burst; e.burstT = e.def.spinUp; e.spinning = e.def.spinUp; // a espera só conta depois da rajada
      } else if (e.state === 'attack' && e.cd <= 0 && e.def.ranged && e.los && e.def.burst !== 0) {
        // revezamento: no máximo N rajadas juntas e um respiro entre o começo de cada uma
        if ((this.bursting || 0) >= COMBAT_DIRECTOR.bursts || this.burstGapT > 0) e.cd = 0.25 + Math.random() * 0.45;
        else {
          e.cd = e.def.cd * (0.85 + Math.random() * 0.4); e.burstLeft = e.def.burst ?? 1; e.burstT = 0.12;
          this.bursting = (this.bursting || 0) + 1; this.burstGapT = COMBAT_DIRECTOR.burstGap;
        }
      }
      if (e.spinning > 0) { // canos girando: "!!" crescendo + chiado (saia da frente / procure cobertura)
        e.spinning -= dt;
        if (G.melee) G.melee.setTell(e, e.spinning > 0 ? { heavy: true } : null, 1 - Math.max(0, e.spinning) / e.def.spinUp);
        if (Math.random() < dt * 14) sfx.click(p, 0.6 + (1 - e.spinning / e.def.spinUp));
      }
      if (e.los) e.aim = (e.aim || 0) + dt; // mirando: a pontaria vai melhorando
      this._burst(e, T, dist, dt);
      // Movimento + colisão (o mesmo resolvedor do jogador). Não saem da ilha.
      const prevY = p.y;
      b.vel.y = Math.max(b.vel.y - CFG.gravity * dt, -20);
      p.x += mx * dt; p.z += mz * dt; p.y += b.vel.y * dt;
      const icx = e.isl.cx ?? e.isl.x, icz = e.isl.cz ?? e.isl.z; // estruturas do mar: presos na sala/pontão
      const ix = p.x - icx, iz = p.z - icz, il = Math.hypot(ix, iz), maxR = e.isl.R - 0.6;
      if (il > maxR) { p.x = icx + (ix / il) * maxR; p.z = icz + (iz / il) * maxR; }
      if (e.zone) { // guarda de sala: persegue, mas não sai do próprio cômodo
        const zn = e.zone; let [zx, zz] = rot(p.x - zn.x, p.z - zn.z, -zn.yaw);
        if (Math.abs(zx) > zn.hw || Math.abs(zz) > zn.hd) {
          zx = clamp(zx, -zn.hw, zn.hw); zz = clamp(zz, -zn.hd, zn.hd);
          const [wx, wz] = rot(zx, zz, zn.yaw); p.x = zn.x + wx; p.z = zn.z + wz;
        }
      }
      G.colliders.resolve(b, prevY);
      if (p.y < (e.isl.minY ?? -3)) { p.y = (e.isl.minY != null ? e.isl.set.y + 1 : 1.5); b.vel.y = 0; }

      const facePlayer = e.state === 'chase' || e.state === 'attack' || e.state === 'retreat';
      if (facePlayer) e.yaw = lerpAngle(e.yaw, Math.atan2(pdx, pdz), Math.min(1, 8 * dt));
      else if (e.post && e.lookYaw != null) e.yaw = lerpAngle(e.yaw, e.lookYaw, Math.min(1, 1.5 * dt));
      else if (mx || mz) e.yaw = lerpAngle(e.yaw, Math.atan2(mx, mz), Math.min(1, 8 * dt));
      e.mesh.position.copy(p);
      e.mesh.rotation.y = e.yaw;
      const pose = e.skillPose || (mres ? mres.pose : e.swing > 0 ? 'attack' : e.def.ranged && facePlayer ? 'aim' : 'walk');
      const swingProgress = mres ? mres.progress || 0 : e.swing > 0 ? 1 - e.swing / 0.25 : 0;
      animateEnemy(e.mesh, Math.hypot(mx, mz), dt, pose, swingProgress);
      if (e.def.spinUp) this.spinGun(e, dt, e.spinning > 0 || e.burstLeft > 0);
      e.netPose = pose; e.netProg = swingProgress; e.netSpd = Math.hypot(mx, mz);
      this._animateHit(e, dt);
      if (e.swing > 0) e.swing = Math.max(0, e.swing - dt);
    }
  }
}
