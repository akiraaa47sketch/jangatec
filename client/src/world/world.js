// Mundo procedural por seed, gerado em chunks ao redor do barco: detritos flutuantes e
// ilhas com ruínas, caixotes e inimigos. A mesma seed gera sempre o mesmo mundo.
// NOVO: detritos são objetos físicos que podem ser pegados, carregados e soldados no barco.
import * as THREE from '../three.js';
import { mulberry32, hash2, rot } from '../core/util.js';
import { CFG } from '../config.js';
import { LOOT_CONFIG, generateCrateLoot, wreckFor, seabedCratesFor, seabedFindsFor, seaSiteFor, chunkHasIsland, WORLD_LOOT_PARAMS } from '../systems/loot.js';
import { seabedHeight, makeSeabedChunk, makeFarSeabed, patchVortexDip } from './seabed.js';
import { bakeStatic } from '../core/bake.js';
import { viewReach } from '../core/lod.js';
import { buildCamp } from './camp.js';
import { buildScrapCamp } from './scrap.js';
import { buildSeaTower, buildLeaningBuilding, buildJunkTower, buildScrapShack } from './seasites.js';
import { makePieceMesh, PIECES } from '../boat/pieces.js';
import { makeHookTurretMesh } from './navalmodels.js';
import { makePalm, makeRock, makeBush, makeGrassTufts } from './models.js';
import { buildHeliWreck, wreckSpot } from './helicopter.js';
import { ZONES, zoneOf } from '../systems/zones.js';
import { IslandHill, makeHillMesh } from './islandterrain.js';
import { ZONE_PAL, pickIslandType } from './islandtypes.js';
import { woodTexture, woodBump, sandTexture, sandBump, grassTexture, thatchTexture, logWallTexture, metalTexture, clothTexture as clothTex, repeated, scaleBoxUVs } from './textures.js';

const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
const WOOD = [0x9b7242, 0x86623a, 0xb08a55, 0x6f5231];
// Areia em gradiente: molhada/escura perto da água, seca/clara no alto (chave = dr do patamar).
// desvio das ilhas: profundidade mínima sob a quilha, faixa de desvio suave (m), forças
export const ISLAND_AVOID = { fullLevel: 0.9, depth: 1.25, soft: 10, push: 3.2, slide: 0.9 };
const SAND = { 7.5: 0x9a8d68, 6: 0xab9c72, 4.5: 0xbcab7c, 3: 0xcdb986, 2.2: 0xb3a275, 1.5: 0xd8c48e, 1.1: 0xcdb986, 0.5: 0xe0cc96, 0.4: 0xd8c48e, 0: 0xdcc891 };
// UVs em escala de mundo: texturas mantêm o mesmo tamanho em qualquer caixa.
// Caixas do mesmo tamanho reaproveitam a geometria (as ilhas repetem muitas paredes/tábuas iguais).
const _boxGeo = new Map();
const box = (w, h, l, mat) => {
  const k = `${w.toFixed(3)},${h.toFixed(3)},${l.toFixed(3)}`;
  let g = _boxGeo.get(k);
  if (!g) { g = scaleBoxUVs(new THREE.BoxGeometry(w, h, l), w, h, l); _boxGeo.set(k, g); }
  const m = new THREE.Mesh(g, mat); m.userData.sharedGeo = true; return m;
};
// Libera da memória de vídeo as geometrias de algo que saiu do alcance (ilha, naufrágio, estrutura).
// Antes só tirava da cena: numa viagem longa a memória de vídeo ia enchendo.
function disposeGeometries(root) {
  if (!root) return;
  root.traverse((o) => { if ((o.isMesh || o.isLine || o.isPoints) && o.geometry && !o.userData.sharedGeo) o.geometry.dispose(); });
}
let SHARED = null; // materiais texturizados compartilhados pelas ilhas
function shared() {
  if (SHARED) return SHARED;
  SHARED = {
    plaster: M(0xc9b89a, { map: sandTexture(), bumpMap: sandBump(), bumpScale: 1.2 }),
    logs: M(0x8a6a44, { map: repeated(logWallTexture(), 0.4, 0.45), bumpMap: repeated(logWallTexture(), 0.4, 0.45), bumpScale: 2 }),
    thatch: M(0xc4a874, { map: repeated(thatchTexture(), 0.8), bumpMap: repeated(thatchTexture(), 0.8), bumpScale: 2.5 }),
    crate: M(0xb08a55, { map: repeated(woodTexture(), 1.2), bumpMap: repeated(woodBump(), 1.2), bumpScale: 1.5 }),
    crateLid: M(0xc49a60, { map: repeated(woodTexture(), 1.2), bumpMap: repeated(woodBump(), 1.2), bumpScale: 1.5 }),
    iron: M(0x4a4a52, { map: metalTexture(), metalness: 0.6, roughness: 0.55 }),
  };
  return SHARED;
}
const STARTER_BUILD_CLEAR_RADIUS = 9.75;
const STARTER_FLOOR_LOCAL_Z = -9;

function inStarterBuildClearance(x, z, padding = 0) {
  const halfX = PIECES.piso.size[0] / 2 + padding;
  const halfZ = PIECES.piso.size[2] / 2 + padding;
  return Math.hypot(x, z) < STARTER_BUILD_CLEAR_RADIUS + padding ||
    (Math.abs(x) < halfX && Math.abs(z - STARTER_FLOOR_LOCAL_Z) < halfZ);
}

// Tipos de detrito físico: nome, dimensões para colisão, modelo visual e loot legado.
// sinks: pesado demais para boiar — fica no fundo do mar (aparece quando o mar seca).
// size: [w, h, l] — usado para colisor quando soldado.
// pieceType: o tipo de peça mais próximo (para fallback de colisão).
// Peças de construção reais (tamanho final, sem a escala 1,4 dos destroços antigos): paredes de
// madeira, de plástico (finas e frágeis) e de ferro (afundam — aparecem na seca), chão, rampa,
// escada de mão, vigas, guarda-corpo e flutuadores. hp = resistência a balas de canhão.
const _pm = new Map();
const plankMat = (c) => _pm.get(c) || _pm.set(c, M(c, { map: repeated(woodTexture(), 0.7, 0.7), bumpMap: repeated(woodBump(), 0.7, 0.7), bumpScale: 1.3 })).get(c);
let _iron = null;
const ironMat = () => _iron || (_iron = M(0x7d858b, { map: metalTexture(), metalness: 0.65, roughness: 0.45 }));
function plankWall(w, h, d, color, r) { // tábuas verticais com duas travessas atrás
  const g = new THREE.Group(), n = Math.max(2, Math.round(w / 0.25)), pw = w / n;
  for (let i = 0; i < n; i++) { const b = box(pw - 0.012, h - (r() < 0.25 ? 0.04 : 0), d * 0.7, plankMat(WOOD[(i + ((r() * 4) | 0)) % 4] ?? color)); b.position.x = -w / 2 + pw * (i + 0.5); g.add(b); }
  for (const y of [-h * 0.3, h * 0.3]) { const t = box(w, 0.12, d * 0.3, plankMat(WOOD[3])); t.position.set(0, y, -d * 0.35); g.add(t); }
  return g;
}
function plankFloor(w, l, r) {
  const g = new THREE.Group(), n = Math.max(2, Math.round(w / 0.25)), pw = w / n;
  for (let i = 0; i < n; i++) { const b = box(pw - 0.012, 0.08, l, plankMat(WOOD[(i + ((r() * 4) | 0)) % 4])); b.position.set(-w / 2 + pw * (i + 0.5), 0.035, 0); g.add(b); }
  for (const z of [-l * 0.38, 0, l * 0.38]) { const t = box(w, 0.07, 0.14, plankMat(WOOD[3])); t.position.set(0, -0.04, z); g.add(t); }
  return g;
}
export const DEBRIS = [
  { nome: 'Parede de madeira', w: 8, real: true, pieceType: 'parede', size: [2, 2, 0.14], make: (r) => plankWall(2, 2, 0.14, WOOD[0], r) },
  { nome: 'Meia parede de madeira', w: 4, real: true, pieceType: 'parede', size: [2, 1, 0.14], make: (r) => plankWall(2, 1, 0.14, WOOD[1], r) },
  { nome: 'Parede de plástico', w: 4, real: true, pieceType: 'parede_plastico', size: [1, 2, 0.06], make: (r) => {
    const g = new THREE.Group(), c = [0x3c8fd6, 0xe8e6df, 0x3ca35a, 0xe2a23a][(r() * 4) | 0];
    const panel = box(1, 2, 0.04, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 0.4, transparent: true, opacity: 0.92 })); g.add(panel);
    for (let i = -3; i <= 3; i++) { const rib = box(0.04, 2, 0.06, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.4 })); rib.position.x = i * 0.14; g.add(rib); } // nervuras
    return g; } },
  { nome: 'Parede de ferro', w: 2, real: true, sinks: true, pieceType: 'parede_ferro', size: [2, 2, 0.08], make: () => {
    const g = new THREE.Group(); g.add(box(2, 2, 0.06, ironMat()));
    for (const [x, y, w, h] of [[0, 0.97, 2, 0.06], [0, -0.97, 2, 0.06], [-0.97, 0, 0.06, 2], [0.97, 0, 0.06, 2], [0, 0, 2, 0.06]]) { const f = box(w, h, 0.08, ironMat()); f.position.set(x, y, 0); g.add(f); }
    for (const x of [-0.85, 0.85]) for (const y of [-0.85, 0, 0.85]) { const rv = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), M(0x55595c, { metalness: 0.8 })); rv.position.set(x, y, 0.045); g.add(rv); }
    return g; } },
  { nome: 'Chão de madeira', w: 6, real: true, pieceType: 'piso', size: [2, 0.15, 2], make: (r) => plankFloor(2, 2, r) },
  { nome: 'Chão grande de madeira', w: 2, real: true, pieceType: 'piso', size: [3, 0.15, 3], make: (r) => plankFloor(3, 3, r) },
  // a mesma plataforma grande da ilha inicial (6 × 6 m, encaixa nos espaços do convés): rara no mar
  { nome: 'Plataforma de madeira', w: 5, real: true, pieceType: 'piso', size: PIECES.piso.size, make: () => makePieceMesh('piso') },
  { nome: 'Chão de metal', w: 2, real: true, sinks: true, pieceType: 'chapa', size: [2, 0.08, 2], make: () => {
    const geo = new THREE.BoxGeometry(2, 0.06, 2); const m = new THREE.Mesh(scaleBoxUVs(geo, 2, 0.06, 2), ironMat());
    const g = new THREE.Group(); g.add(m); for (let i = -4; i <= 4; i++) { const ridge = box(0.04, 0.02, 1.9, ironMat()); ridge.position.set(i * 0.22, 0.04, 0); g.add(ridge); } return g; } },
  { nome: 'Rampa de madeira', w: 3, real: true, pieceType: 'rampa', col: 'ramp', size: [1.6, 1, 2.4], make: () => {
    const g = new THREE.Group(), ang = Math.atan2(1, 2.4), len = Math.hypot(1, 2.4);
    const deck = new THREE.Group(); deck.rotation.x = -ang; g.add(deck); // sobe para +Z
    for (let i = 0; i < 6; i++) { const b = box(1.6, 0.06, len / 6 - 0.02, plankMat(WOOD[i % 4])); b.position.z = -len / 2 + (i + 0.5) * len / 6; deck.add(b); }
    for (const x of [-0.72, 0.72]) { const side = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-1.2, -0.5), new THREE.Vector2(1.2, -0.5), new THREE.Vector2(1.2, 0.5)]), { depth: 0.1, bevelEnabled: false }), plankMat(WOOD[3])); side.rotation.y = -Math.PI / 2; side.position.x = x + 0.05; g.add(side); }
    return g; } },
  { nome: 'Escada de mão', w: 3, real: true, pieceType: 'escada', ladder: true, size: [0.7, 2.6, 0.12], make: () => {
    const g = new THREE.Group(), m = plankMat(WOOD[2]);
    for (const x of [-0.3, 0.3]) { const rail = box(0.08, 2.6, 0.08, m); rail.position.x = x; g.add(rail); }
    for (let i = 0; i < 8; i++) { const s = box(0.56, 0.06, 0.06, plankMat(WOOD[3])); s.position.y = -1.1 + i * 0.32; g.add(s); }
    return g; } },
  { nome: 'Viga', w: 2, real: true, pieceType: 'suporte', size: [0.24, 2.4, 0.24], make: () => box(0.24, 2.4, 0.24, plankMat(WOOD[3])) },
  { nome: 'Guarda-corpo', w: 2, real: true, pieceType: 'parede', size: [2.0, 0.9, 0.1], make: () => { const g = new THREE.Group(), m = plankMat(WOOD[2]); for (const x of [-0.95, 0, 0.95]) { const p = box(0.08, 0.9, 0.08, m); p.position.x = x; g.add(p); } for (const y of [0.4, 0]) { const rl = box(2.0, 0.06, 0.06, m); rl.position.y = y; g.add(rl); } return g; } },
  // flutuadores: ajudam a jangada a boiar (embaixo do convés)
  { nome: 'Barril', w: 2, real: true, pieceType: 'bloco', size: [1.3, 1.3, 1.3], make: () => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 14), plankMat(0x7a4f2a)); m.rotation.z = Math.PI / 2; g.add(m); for (const x of [-0.45, 0.45]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.555, 0.03, 4, 18), M(0x4b4f55, { metalness: 0.7 })); hoop.rotation.y = Math.PI / 2; hoop.position.x = x; g.add(hoop); } return g; } },
  { nome: 'Boia', w: 1, real: true, pieceType: 'bloco', size: [1.1, 1.1, 1.1], make: () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), M(0xf07a1e, { roughness: 0.6 })); g.add(b); const band = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 6, 20), M(0xf3efe6)); band.rotation.x = Math.PI / 2; g.add(band); return g; } },
  // pranchões longos: 6 × 2 m e 5 × 3 m (bons para alongar a jangada ou fazer pontes)
  { nome: 'Prancha de madeira 6×2', w: 4, real: true, pieceType: 'piso', size: [2, 0.15, 6], make: (r) => plankFloor(2, 6, r) },
  { nome: 'Madeira 5×3', w: 3, real: true, pieceType: 'piso', size: [3, 0.15, 5], make: (r) => plankFloor(3, 5, r) },
  { nome: 'Palete', w: 2, real: true, pieceType: 'piso', size: [1.6, 0.2, 1.3], make: (r) => { const g = new THREE.Group(), m = plankMat(WOOD[(r() * 4) | 0]); for (let i = -2; i <= 2; i++) { const s = box(1.6, 0.04, 0.2, m); s.position.set(0, 0.08, i * 0.27); g.add(s); } for (const x of [-0.7, 0, 0.7]) { const run = box(0.14, 0.13, 1.3, plankMat(WOOD[3])); run.position.set(x, -0.03, 0); g.add(run); } return g; } },
];
// Paredes bem maiores (largura × 1,45, altura × 1,35); vigas, guarda-corpo e escada +8%.
// Colisão e modelo crescem juntos (escala no modelo + size).
const WALL_TYPES = ['parede', 'parede_plastico', 'parede_ferro'];
for (const d of DEBRIS) {
  if (![...WALL_TYPES, 'suporte', 'escada'].includes(d.pieceType)) continue;
  const wall = WALL_TYPES.includes(d.pieceType) && d.nome !== 'Guarda-corpo';
  const k = wall ? [1.45, 1.35, 1.15] : [1.08, 1.08, 1.08], make = d.make;
  d.size = d.size.map((v, i) => v * k[i]);
  d.make = (r) => { const g = new THREE.Group(), m = make(r); m.scale.set(k[0], k[1], k[2]); g.add(m); return g; };
}
const DEBRIS_W = DEBRIS.reduce((s, d) => s + d.w, 0);
// Props que vêm do loot (não aparecem soltos no mar): carregue e solde na jangada como qualquer peça.
// noBake: o modelo tem partes que se mexem (a torreta gira e levanta o lançador).
export const PROPS = {
  torreta: { nome: 'Torreta-arpão', real: true, noBake: true, pieceType: 'gancho', size: [0.8, 1.1, 1.0], make: () => makeHookTurretMesh() },
  // canhões também são props: nunca vão para a mochila — carregue até a jangada e solde
  canhao: { nome: 'Canhão improvisado', real: true, noBake: true, pieceType: 'canhao', size: PIECES.canhao.size, make: () => makePieceMesh('canhao') },
  canhao_ferro: { nome: 'Canhão de ferro', real: true, noBake: true, pieceType: 'canhao_ferro', size: PIECES.canhao_ferro.size, make: () => makePieceMesh('canhao_ferro') },
};
// achados do fundo do mar: o mesmo prop, mas já nasce deitado na areia (afunda)
const FIND_PROPS = { canhao: { ...PROPS.canhao, sinks: true }, canhao_ferro: { ...PROPS.canhao_ferro, sinks: true }, gancho: { ...PROPS.torreta, sinks: true } };
export const ISLAND_CANNON_CHANCE = 0.2;
const LID_OPEN = 1.85; // ângulo da tampa aberta (rad): tomba bem para trás
let _glowTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,190,1)'); r.addColorStop(0.35, 'rgba(255,200,90,0.55)'); r.addColorStop(1, 'rgba(255,170,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (_glowTex = new THREE.CanvasTexture(c));
}
const FIND_PROP_KIND = { canhao: 'canhao', canhao_ferro: 'canhao_ferro', gancho: 'torreta' };

export class World {
  constructor(G, seed) {
    this.G = G; this.seed = seed;
    this.chunks = new Map();
    this.collected = new Set(); // ids de detritos coletados / caixotes abertos / inimigos mortos
    this.debris = []; this.islands = []; this.crates = []; this.wrecks = []; this.finds = [];
    this.farSeabed = makeFarSeabed(); G.scene.add(this.farSeabed);
    this.crateStates = new Map();
    // Objetos físicos e posições de peças colocadas, inclusive em chunks já descarregados.
    this.physObjects = [];
    this.placedStates = new Map();
    this.remoteCarries = new Map();
    this.weldedStates = new Map();
    this.hills = []; // morros das ilhas carregadas (entram no chão do fundo do mar)
  }

  updateFloodLevel(level) {
    // Baús dos naufrágios só abrem fora d'água.
    for (const w of this.wrecks) for (const c of w.crates) c.submerged = level > c.y + 0.3;
    for (const c of this.crates) if (c.sea) c.submerged = level > c.y + 0.3;
    for (const f of this.finds) { f.submerged = level > f.y + 0.3; f.ring.visible = !f.submerged; }
    for (const island of this.islands) {
      // O patamar continua visível um tempo debaixo d'água (a água rasa é translúcida). Antes ele
      // sumia no instante em que a água passava do topo: o chão inteiro da ilha desaparecia de uma
      // vez e parecia que a enchente tinha "teleportado" para o nível máximo.
      for (const layer of island.landLayers) layer.mesh.visible = level < layer.top + 1.6;
      const tier = island.allItems.filter((item) => item.floodTop == null || item.floodTop > level);
      const changed = island.floodTier !== tier.length;
      island.flooded = level >= island.maxGround;
      if (!changed) continue;
      this.G.physics.removeStaticSet(island.set);
      island.set.items = tier;
      island.floodTier = tier.length;
      this.G.physics.addStaticSet(island.set);
    }
  }
  // chão do fundo: o terreno do mar + os morros das ilhas (na seca dá para subir a pé até o topo)
  seabedHeight(x, z) {
    let h = seabedHeight(this.seed, x, z);
    for (const hl of this.hills) {
      if (Math.abs(x - hl.x) > hl.maxR || Math.abs(z - hl.z) > hl.maxR) continue;
      const v = hl.height(x, z); if (v > h) h = v;
    }
    return h;
  }
  difficulty(x, z) { return Math.min(4, Math.floor(Math.hypot(x, z) / WORLD_LOOT_PARAMS.diffStep)); }

  // Compila os materiais do que acabou de ser criado em segundo plano e só mostra quando estiver
  // pronto (os trechos carregam longe, na neblina). Antes os shaders novos eram compilados no primeiro
  // desenho, travando o quadro.
  _compileHidden(objs) {
    const G = this.G, r = G.renderer;
    if (!r || !r.compileAsync) return;
    for (const o of objs) {
      if (!o || !o.visible) continue;
      o.visible = false; o.userData.compiling = true;
      let shown = false; const show = () => { if (!shown) { shown = true; o.visible = true; o.userData.compiling = false; } };
      try { r.compileAsync(o, G.camera, G.scene).then(show, show); } catch { show(); }
      setTimeout(show, 1500); // garantia: nunca fica escondido
    }
  }

  ensureStarterIsland() {
    const key = '0,1';
    if (!this.chunks.has(key)) this.chunks.set(key, this.makeChunk(0, 1));
    return this.chunks.get(key).island;
  }

  update(dt, t) {
    const G = this.G, S = CFG.chunk, R = G.loadRadius || CFG.loadRadius; // distância de visão (opções gráficas)
    for (const crate of this.crates) {
      // mola amortecida: a tampa abre com um tranco e quica um pouco
      // (antes: openV começava indefinido → NaN na 1ª conta → a tampa virava um borrão gigante na tela)
      const v0 = Number.isFinite(crate.openV) ? crate.openV : 0, t0 = Number.isFinite(crate.openT) ? crate.openT : (crate.opened ? 1 : 0);
      crate.openV = v0 + (((crate.opened ? 1 : 0) - t0) * 110 - v0 * 11) * dt;
      crate.openT = t0 + crate.openV * dt;
      crate.lid.rotation.x = -LID_OPEN * Math.max(-0.02, crate.openT);
      if (crate.glow) { // brilho dourado saindo de dentro do baú recém-aberto
        const gl = crate.glow, u = (gl.userData.t += dt) / 1.5;
        if (u >= 1) { crate.mesh.remove(gl); gl.material.dispose(); crate.glow = null; }
        else { gl.material.opacity = Math.sin(Math.min(1, u * 4) * Math.PI / 2) * (1 - u) * 0.95; gl.scale.setScalar(0.9 + u * 0.9); gl.position.y = 0.45 + u * 0.35; }
      }
    }
    // Fogueiras dos acampamentos tremulam.
    for (const isl of this.islands) if (isl.fire) {
      const f = isl.fire;
      f.children.forEach((flame, i) => {
        const s = 0.85 + Math.sin(t * (9 + i * 3.1) + i) * 0.12 + Math.sin(t * 23 + i * 5) * 0.06;
        flame.scale.set(1 - (s - 1) * 0.5, s, 1 - (s - 1) * 0.5);
        flame.rotation.y = t * (1.5 + i);
      });
    }
    // Destroços do helicóptero: fogo e fumaça (só perto, para não gastar à toa).
    for (const isl of this.islands) if (isl.wreck) {
      const cam = G.camera.position;
      if (Math.hypot(cam.x - isl.x, cam.z - isl.z) < 220) isl.wreck.update(dt, G.startup ? G.startup.waterLevel : 0);
    }
    // Vento: a copa das palmeiras balança de leve (defasada por palmeira).
    for (const isl of this.islands) for (const p of isl.palms || []) {
      const u = p.userData;
      u.crown.rotation.z = Math.sin(t * 0.9 + u.phase) * 0.035 + Math.sin(t * 2.3 + u.phase * 1.7) * 0.012;
      u.crown.rotation.x = Math.cos(t * 0.8 + u.phase) * 0.03;
    }
    // Carrega em volta da jangada E do jogador (no fundo seco dá para se afastar a pé).
    const pp = G.player ? G.player.body.pos : G.boat;
    const centers = [[Math.round(G.boat.x / S), Math.round(G.boat.z / S)], [Math.round(pp.x / S), Math.round(pp.z / S)]];
    // navegando: carrega também um trecho À FRENTE da jangada (o que vem pela proa aparece antes)
    if (G.boat.speed > 0.4) {
      const fx = Math.sin(G.boat.yaw), fz = Math.cos(G.boat.yaw), ahead = S * 1.6;
      centers.push([Math.round((G.boat.x + fx * ahead) / S), Math.round((G.boat.z + fz * ahead) / S)]);
    }
    // o host também carrega em volta dos aliados: é ele quem simula os inimigos das ilhas deles
    if (G.net && G.net.online && G.net.isHost) for (const r of G.net.remotes.values()) {
      if (!r.mesh || !r.mesh.parent) continue;
      r.mesh.getWorldPosition(this._rw || (this._rw = new THREE.Vector3()));
      centers.push([Math.round(this._rw.x / S), Math.round(this._rw.z / S)]);
    }
    // no máximo 1 chunk novo por quadro (o mais perto primeiro): sem engasgos ao navegar
    let best = null, bd = Infinity;
    for (const [ccx, ccz] of centers) for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const key = `${ccx + i},${ccz + j}`;
      if (this.chunks.has(key)) continue;
      const d = i * i + j * j;
      if (d < bd) { bd = d; best = [key, ccx + i, ccz + j]; }
    }
    if (best) {
      const ch = this.makeChunk(best[1], best[2]);
      this.chunks.set(best[0], ch);
      this._compileHidden([ch.seabed, ch.island && ch.island.group, ch.wreck && ch.wreck.group, ch.site && ch.site.group]);
    }
    this.farSeabed.position.set(pp.x, this.farSeabed.position.y, pp.z);
    this.farSeabed.visible = (G.startup ? G.startup.waterLevel : 1) < -3; // só faz falta com o mar seco
    this._cullView();
    for (const [key, ch] of this.chunks) {
      const carryingDebris = ch.debris.some((obj) => obj.carriedBy);
      const far = centers.every(([ccx, ccz]) => Math.abs(ch.cx - ccx) > R + 1 || Math.abs(ch.cz - ccz) > R + 1);
      if (!carryingDebris && far) {
        this.dropChunk(ch);
        this.chunks.delete(key);
      }
    }
  }

  // Desenha menos nas laterais e mais à frente (core/lod.js → viewReach). Só mexe na visibilidade
  // do grupo inteiro de cada coisa do chunk; peças soltas (destroços) escondem só as malhas filhas,
  // porque o "visible" da raiz delas é usado pela construção (pegar/carregar).
  _cullView() {
    const G = this.G, S = CFG.chunk;
    // fundo do mar: a água funda é quase opaca (6% de transparência), então de longe ele só aparece
    // com o mar seco; destroços soltos são pequenos e somem antes da neblina
    const dry = (G.startup ? G.startup.waterLevel : 0) < -3, bedCap = dry ? Infinity : 110 * (G.viewScale || 1);
    const debrisCap = 120 * (G.viewScale || 1);
    const set = (o, x, z, r, cap) => {
      if (!o || o.userData.compiling) return;
      const v = viewReach(G, x, z, r, cap);
      if (o.visible !== v) o.visible = v;
    };
    for (const ch of this.chunks.values()) {
      if (ch.seabed) set(ch.seabed, ch.cx * S, ch.cz * S, S * 0.71, bedCap);
      if (ch.island) set(ch.island.group, ch.island.x, ch.island.z, (ch.island.R || 20) + 12);
      if (ch.site) set(ch.site.group, ch.site.x, ch.site.z, 30);
      if (ch.wreck) set(ch.wreck.group, ch.wreck.x, ch.wreck.z, 20);
      for (const d of ch.debris) {
        if (!d.mesh || d.mesh.isMesh) continue;
        const v = d.placed || d.welded || d.carriedBy ? true : viewReach(G, d.mesh.position.x, d.mesh.position.z, 4, debrisCap); // na jangada/na mão: sempre
        if (d._cullV === v) continue;
        d._cullV = v;
        if (!v) d._cullHid = d.mesh.children.filter((c) => c.visible); // lembra o que estava à mostra (contorno etc. fica como estava)
        for (const c of d._cullHid || []) c.visible = v;
        if (v) d._cullHid = null;
      }
    }
  }

  // Prop do loot (ex.: torreta-arpão) na frente do jogador. Quem pegou cria e avisa a sala (mesmo id).
  spawnProp(kind, x, y, z, id = null, broadcast = true) {
    const G = this.G, def = PROPS[kind]; if (!def) return null;
    id = id || `prop-${G.net.online ? G.net.id : 's'}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`;
    if (this.physObjects.some((o) => o.id === id)) return null;
    const holder = this.propChunk || (this.propChunk = { debris: [] }); // não some com os chunks
    const r = mulberry32(hash2(this.seed, Math.round(x * 10), Math.round(z * 10)));
    this.spawnDebris(holder, id, def, x, z, r, y);
    const obj = this.physObjects.find((o) => o.id === id);
    if (obj) obj.prop = kind;
    if (broadcast && G.net.online) G.net.send({ t: 'prop', id, k: kind, p: [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 10) / 10] });
    return obj;
  }

  makeChunk(cx, cz) {
    const G = this.G, S = CFG.chunk, r = mulberry32(hash2(this.seed, cx, cz));
    const ch = { cx, cz, debris: [], island: null };
    const ox = cx * S, oz = cz * S;
    if (cx !== 0 || cz !== 0) {
      const islandRoll = r();
      const starterIsland = cx === 0 && cz === 1;
      if (starterIsland || islandRoll < CFG.islandChance) {
        ch.island = this.makeIsland(
          `i${cx},${cz}`, ox + (r() - 0.5) * 30, oz + (r() - 0.5) * 30, r, starterIsland
        );
        if (starterIsland) this.addStarterDeckParts(ch);
        else this.makeIslandCannon(ch, cx, cz);
      }
    }
    const n = 1 + ((r() * 3) | 0); // mar escasso: 1–3 destroços por chunk (era 4–7)
    ch.seabed = makeSeabedChunk(this.seed, cx, cz);
    { const terrain = ch.seabed.children[0]; bakeStatic(ch.seabed, { keep: (o) => o === terrain }); }
    ch.seabed.traverse((o) => { if (o.isMesh) patchVortexDip(o.material); }); // fundo afunda sob o redemoinho
    G.scene.add(ch.seabed);
    const wreck = wreckFor(this.seed, cx, cz);
    if (wreck) ch.wreck = this.makeWreck(ch, wreck);
    const site = seaSiteFor(this.seed, cx, cz);
    if (site) ch.site = this.makeSeaSite(ch, site);
    ch.seaCrates = this.makeSeaCrates(cx, cz);
    this._findChunk = ch; ch.finds = this.makeSeabedFinds(cx, cz); this._findChunk = null;
    for (let i = 0; i < n; i++) {
      // Sempre consome o RNG na mesma ordem para manter o determinismo.
      const x = ox + (r() - 0.5) * S, z = oz + (r() - 0.5) * S;
      let pick = r() * DEBRIS_W, def = DEBRIS[0];
      for (const d of DEBRIS) { pick -= d.w; if (pick <= 0) { def = d; break; } }
      const lr = mulberry32(hash2(this.seed, cx * 131 + i, cz * 17 + 7));
      const id = `d${cx},${cz},${i}`;
      if (ch.island && Math.hypot(x - ch.island.x, z - ch.island.z) < ch.island.R + 9) continue;
      if (ch.site && Math.hypot(x - ch.site.x, z - ch.site.z) < 16) continue;
      if (this.islands.some((isl) => isl.R > 30 && Math.hypot(x - isl.x, z - isl.z) < isl.R + 9)) continue; // complexo militar invade os vizinhos
      this.spawnDebris(ch, id, def, x, z, lr);
    }
    return ch;
  }

  // Detrito físico (pode ser pego, carregado e soldado). y = altura inicial (0 = flutuando).
  spawnDebris(ch, id, def, x, z, lr, y = 0) {
    const G = this.G;
    {
      if (this.collected.has(id)) return;
      const existing = this.physObjects.find((item) => item.id === id);
      if (existing) { ch.debris.push(existing); return; }
      const welded = this.weldedStates.get(id);
      if (welded && G.boat.pieces.has(welded.id)) return;
      const mesh = def.make(lr);
      if (!mesh.isMesh && !def.noBake) bakeStatic(mesh); // peça feita de várias caixinhas vira 1 malha por material
      if (!def.real) mesh.scale.setScalar(1.4);
      if (def.sinks && !y) y = this.seabedHeight(x, z) + 0.3; // afundados já começam no fundo
      mesh.position.set(x, y, z); mesh.rotation.y = lr() * 6.28;
      G.scene.add(mesh);
      const tilt = (lr() - 0.5) * 0.25;
      const loot = def.loot ? def.loot(lr) : {};
      // Objeto físico: pode ser pegado, carregado e soldado
      const obj = { id, def, mesh, x, z, tilt, loot, welded: false, carriedBy: null, placed: false, placedOnWater: false };
      ch.debris.push(obj); this.debris.push(obj); this.physObjects.push(obj);
      G.physics.addFloatingObject(obj);
      if (welded) {
        G.build.applyRemoteWeld({ physId: id, piece: welded });
        return;
      }
      const placed = this.placedStates.get(id);
      if (placed) this.applyPlacedState(id, placed);
      const carrier = this.remoteCarries.get(id);
      if (carrier) {
        obj.carriedBy = carrier; obj.mesh.visible = false;
        G.physics.suspendObject(obj);
      }
    }
  }

  applyPlacedState(id, state) {
    if (!state || !Array.isArray(state.p) || state.p.length !== 3 ||
        !Array.isArray(state.q) || state.q.length !== 4 ||
        !state.p.concat(state.q).every(Number.isFinite)) return;
    this.placedStates.set(id, state);
    this.remoteCarries.delete(id);
    this.weldedStates.delete(id);
    const obj = this.physObjects.find((item) => item.id === id);
    if (!obj) return;
    obj.mesh.position.fromArray(state.p);
    obj.mesh.quaternion.fromArray(state.q);
    obj.mesh.visible = true;
    obj.carriedBy = null;
    obj.placed = state.placed !== false;
    obj.placedOnWater = !!state.water;
    obj.x = state.p[0];
    obj.z = state.p[2];
    const piece = obj.buildPiece || {};
    Object.assign(piece, {
      id, type: obj.def.pieceType, mesh: obj.mesh,
      physSize: obj.physicsSize || obj.def.size,
      physOffset: obj.physicsOffset || [0, 0, 0],
    });
    obj.buildPiece = piece;
    obj.mesh.traverse((child) => { if (child.isMesh) child.buildPiece = piece; });
    this.G.physics.placeObject(obj, state.p, state.q);
  }

  // Outro jogador arrastando uma peça: guarda o alvo; updateRemoteDrags move a malha até ele.
  applyDrag(m) {
    if (typeof m.id !== 'string' || !Array.isArray(m.p) || !Array.isArray(m.q) || ![...m.p, ...m.q].every(Number.isFinite)) return;
    const obj = this.physObjects.find((item) => item.id === m.id);
    if (!obj || obj.welded) return;
    if (!obj.carriedBy || obj.carriedBy === this.G.net.id) { // chegou antes do 'carry' (ou perdemos ele)
      if (this.G.build.held === obj) return;
      obj.carriedBy = m.from || 'remote'; this.remoteCarries.set(obj.id, obj.carriedBy); this.G.physics.suspendObject(obj);
    }
    obj.mesh.visible = true;
    if (!obj.dragTarget) { obj.mesh.position.fromArray(m.p); obj.mesh.quaternion.fromArray(m.q); }
    obj.dragTarget = { p: new THREE.Vector3().fromArray(m.p), q: new THREE.Quaternion().fromArray(m.q).normalize(), t: performance.now() };
  }
  updateRemoteDrags(dt) {
    const k = 1 - Math.exp(-14 * dt);
    for (const id of this.remoteCarries.keys()) {
      const obj = this.physObjects.find((item) => item.id === id);
      if (!obj || !obj.dragTarget) continue;
      if (obj.mesh.parent !== this.G.scene) { obj.mesh.parent && obj.mesh.parent.remove(obj.mesh); this.G.scene.add(obj.mesh); }
      obj.mesh.position.lerp(obj.dragTarget.p, k); obj.mesh.quaternion.slerp(obj.dragTarget.q, k);
      obj.x = obj.mesh.position.x; obj.z = obj.mesh.position.z;
    }
  }

  applyCarryState(id, by, state) {
    const obj = this.physObjects.find((item) => item.id === id);
    if (by) {
      this.placedStates.delete(id);
      this.remoteCarries.set(id, by);
      if (obj) {
        obj.carriedBy = by; obj.mesh.visible = true; // continua visível: a posição chega pelas mensagens 'drag'
        this.G.physics.suspendObject(obj);
      }
      return;
    }
    this.remoteCarries.delete(id);
    if (obj) obj.dragTarget = null;
    if (state) this.applyPlacedState(id, state);
    else {
      this.placedStates.delete(id);
      if (obj) {
        obj.carriedBy = null; obj.placed = false; obj.mesh.visible = true;
        this.G.physics.resumeObject(obj);
      }
    }
  }

  // Caixote de loot preso a um grupo (ilha/estrutura): (lx, ly, lz) no grupo, (ox, oy, oz) = origem do grupo.
  _crate(group, cid, lx, ly, lz, ox, oy, oz, diff, yaw) {
    if (this.collected.has(cid)) return null;
    const m = new THREE.Group();
    const S = shared();
    const base = box(0.8, 0.46, 0.8, S.crate);
    // cantoneiras de ferro
    for (const [ex, ez] of [[-0.39, -0.39], [0.39, -0.39], [-0.39, 0.39], [0.39, 0.39]]) {
      const edge = box(0.06, 0.48, 0.06, S.iron); edge.position.set(ex, 0.23, ez); m.add(edge);
    }
    base.position.y = 0.23;
    const lid = new THREE.Group();
    lid.position.set(0, 0.46, -0.36);
    const top = box(0.84, 0.14, 0.84, S.crateLid);
    top.position.set(0, 0.07, 0.36);
    lid.add(top);
    const strap = box(0.12, 0.12, 0.86, S.iron);
    strap.position.set(0, 0.08, 0.36);
    lid.add(strap);
    m.add(base, lid);
    m.scale.setScalar(1.4);
    m.position.set(lx, ly, lz);
    m.rotation.y = yaw;
    group.add(m);
    const saved = this.crateStates.get(cid);
    const c = {
      id: cid, mesh: m, lid, x: ox + lx, z: oz + lz, y: oy + ly, diff,
      starter: cid === LOOT_CONFIG.starterCache.id,
      opened: !!(saved && saved.opened), openT: saved && saved.opened ? 1 : 0,
    };
    lid.rotation.x = -LID_OPEN * c.openT;
    this.crates.push(c);
    return c;
  }

  // Estrutura no meio do mar (torre de sucata / prédio inclinado): entra na lista de ilhas para a IA,
  // o cerco e as escadas, mas sem areia, sem maré e com bloqueio próprio para a jangada.
  makeSeaSite(ch, st) {
    const G = this.G, id = `${st.kind === 'predio' ? 'p' : 'q'}${st.cx},${st.cz}`;
    const ctx = { x: st.x, z: st.z, yaw: st.yaw, r: st.rng, id, destroyed: this.collected, seabed: (x, z) => this.seabedHeight(x, z) };
    const b = st.kind === 'predio' ? buildLeaningBuilding(ctx) : st.kind === 'tralha' ? buildJunkTower(ctx) : st.kind === 'barraco' ? buildScrapShack(ctx) : buildSeaTower(ctx);
    const { group, set, solids } = b;
    const isl = {
      id, x: st.x, z: st.z, R: b.R, diff: st.diff, group, set, solids, crates: [], enemies: [], palms: [],
      seaSite: st.kind, siteType: st.kind === 'predio' ? 'predio' : st.kind === 'torre' ? 'seatower' : st.kind, zone: zoneOf(st.diff).id, siteCenter: b.center || [0, 0],
      cx: b.center ? st.x + b.center[0] : st.x, cz: b.center ? st.z + b.center[1] : st.z,
      rooms: b.rooms, towers: b.towers, spawnSpots: b.spawnSpots, ladders: b.ladders, landLayers: [], allItems: set.items.slice(),
      maxGround: Infinity, floodTier: null, minY: set.y - 2.5, block: b.block,
    };
    b.crateSpots.forEach(([lx, lz], i) => {
      const c = this._crate(group, `${id.replace('q', 'p')}c${i}`, lx, 0.55, lz, st.x, set.y, st.z, st.diff, st.rng() * 3);
      if (c) isl.crates.push(c);
    });
    if (st.kind === 'predio' || st.kind === 'barraco') b.debrisSpots.forEach(([x, z], i) => { // peças para a jangada largadas na sala
      let pick = st.rng() * DEBRIS_W, def = DEBRIS[0];
      for (const d of DEBRIS) { pick -= d.w; if (pick <= 0) { def = d; break; } }
      if (i < 1 || st.rng() < 0.7) this.spawnDebris(ch, `${id}d${i}`, def, x, z, mulberry32(hash2(this.seed ^ 0x1d, st.cx * 53 + i, st.cz)), b.floorY + 0.35);
    });
    {
      const solidSet = new Set(solids), crateSet = new Set(isl.crates.map((c) => c.mesh));
      bakeStatic(group, { keep: (o) => solidSet.has(o) || o.userData.noBake || crateSet.has(o) });
    }
    G.scene.add(group);
    group.updateMatrixWorld(true);
    G.colliders.addSet(set);
    G.physics.addStaticSet(set);
    G.solids.push(...solids);
    this.islands.push(isl);
    if (isl.towers.length && G.siege) G.siege.addTowers(isl);
    G.enemies.spawnForIsland(isl);
    return isl;
  }

  // Encosta da ilha: pedras grandes (ilhas rochosas) e a tralha da praia de cada modelo (troncos,
  // botes virados, barris, ouriços tcheco, placas, cristais…). Só decoração (sem colisão).
  _beachDecor(group, hill, itype, dec, gy) {
    const BM = this._beachMats || (this._beachMats = {
      log: M(0x8a6f50), dark: M(0x4a3a2a), iron: M(0x34363a, { metalness: 0.6, roughness: 0.5 }), steel: M(0x6a6f73, { metalness: 0.6, roughness: 0.45 }),
      rubber: M(0x1c1c1e), yellow: M(0xe8b828), boat: M(0x9b5a3a), drum: M(0x9a3b2a, { metalness: 0.4, roughness: 0.6 }),
      shard: new THREE.MeshStandardMaterial({ color: 0x9cff7a, emissive: 0x5cff3a, emissiveIntensity: 1.8, roughness: 0.3 }),
    });
    // ponto na encosta: s = distância a partir da beira do platô (m)
    const at = (a, s) => { const d = hill.plateau(a) + s, lx = Math.cos(a) * d, lz = Math.sin(a) * d; return [lx, hill.height(hill.x + lx, hill.z + lz) - gy, lz]; };
    const put = (mesh, a, s, dy = 0, tilt = 0.25) => { const [lx, ly, lz] = at(a, s); mesh.position.set(lx, ly + dy, lz); mesh.rotation.order = 'YXZ'; mesh.rotation.y = dec() * 6.28; mesh.rotation.x += (dec() - 0.5) * tilt; group.add(mesh); return mesh; };
    for (let i = 0, n = itype.boulders || 0; i < n; i++) { // pedras grandes cravadas na encosta
      const rock = makeRock(dec, 0.9 + dec() * 1.3); put(rock, dec() * 6.28, hill.W * (0.12 + dec() * 0.45), -0.2, 0.5);
    }
    const W = hill.W, n = 3 + ((dec() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const a = dec() * 6.28, s = W * (0.06 + dec() * 0.26);
      switch (itype.beach) {
        case 'drift': { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.6 + dec() * 2, 7), dec() < 0.5 ? BM.log : BM.dark); l.rotation.z = Math.PI / 2; put(l, a, s, 0.1, 0.1); break; }
        case 'boats': { if (i > 1) break; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.6, 12, 1, true, 0, Math.PI), BM.boat); b.material.side = THREE.DoubleSide; b.rotation.z = Math.PI / 2; put(b, a, s, 0.02, 0.1); break; }
        case 'barrels': { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 12), dec() < 0.5 ? BM.drum : BM.dark); b.rotation.z = Math.PI / 2; put(b, a, s, 0.28, 0.1); break; }
        case 'rocks': { put(makeRock(dec, 0.4 + dec() * 0.6), a, s, 0, 0.4); break; }
        case 'balls': { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), BM.iron); b.position.set((dec() - 0.5) * 0.8, 0.13, (dec() - 0.5) * 0.8); g.add(b); }
          if (i === 0) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.9, 10), BM.iron); c.rotation.z = Math.PI / 2 - 0.1; c.position.y = 0.2; g.add(c); } put(g, a, s, 0, 0.1); break; }
        case 'junk': { const t = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.13, 8, 14), BM.rubber); t.rotation.x = Math.PI / 2 - 0.2; put(t, a, s, 0.12, 0.2);
          const sh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.8), BM.drum); put(sh, a + 0.15, s + 1, 0.05, 0.4); break; }
        case 'hedgehog': { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), BM.steel); b.rotation.set(k === 0 ? 0.95 : 0, 0, k === 1 ? 0.95 : k === 2 ? -0.95 : 0); if (k === 2) b.rotation.y = Math.PI / 2; g.add(b); }
          put(g, a, W * (0.25 + dec() * 0.3), 0.45, 0.2); break; }
        case 'signs': { if (i > 2) break; const g = new THREE.Group(); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), BM.steel); p.position.y = 0.7; g.add(p);
          const t = new THREE.Mesh(new THREE.CircleGeometry(0.38, 3), BM.yellow); t.material.side = THREE.DoubleSide; t.rotation.z = Math.PI / 2; t.position.y = 1.55; g.add(t); put(g, a, s, 0, 0.1); break; }
        case 'shards': { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 + dec() * 0.3), BM.shard); c.scale.y = 1.8; put(c, a, s, 0.25, 0.6); break; }
        default: break;
      }
    }
  }

  makeIsland(id, x, z, r, starterIsland = false) {
    const G = this.G, R0 = starterIsland ? 15 + r() * 3 : 9 + r() * 6, diff = this.difficulty(x, z);
    const islandElevation = starterIsland ? 0 : 2.7;
    const siteRoll = r();
    // ZONAS (systems/zones.js) e MODELOS DE ILHA (world/islandtypes.js): 10 por zona, cada um com
    // formato, cores, vegetação, tralhas da praia e acampamento próprios
    const zone = starterIsland ? ZONES.pirata : zoneOf(diff);
    // o complexo militar ocupa ~40 m de raio: só em chunk sem ilha nos vizinhos
    const cm = /^i(-?\d+),(-?\d+)$/.exec(id), lonely = !!cm && [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => (!i && !j) || !chunkHasIsland(this.seed, +cm[1] + i, +cm[2] + j)));
    const itype = starterIsland ? null : pickIslandType(zone.id, diff, siteRoll, lonely);
    const siteType = itype ? itype.site : null;
    // forma/visual com RNG próprio (não muda a ordem do `r` da ilha)
    const vr = mulberry32(hash2(this.seed ^ 0x51a7c3, Math.round(x * 3), Math.round(z * 3)));
    const span = (a, f = 1) => (a ? a[0] + (a[1] - a[0]) * vr() : 0) * f;
    const CAMP_R = { hut: 5, tendas: 5.6, vigia: 6, fort: 7.9, bunker: 6, scrap: 8.6, militar: 44, lab: 8.2,
      farol: 6.6, naufragio: 6.8, taverna: 6.6, vila: 7.4, tesouro: 6.4, canhoneira: 6.2,
      radar: 6.8, heliponto: 7.4, quartel: 7.0, deposito: 7.6, trincheira: 6.8, artilharia: 7.2, comunicacoes: 6.6,
      ovni: 8.2, domo: 6.8, criogenia: 6.4, antenas: 6.6, reator: 7.0, quarentena: 6.8, monolito: 7.0 };
    const campR = CAMP_R[siteType] || 5;
    const R = starterIsland ? R0 : Math.max(span(itype.R), campR + 2.2);
    const group = new THREE.Group(); group.position.set(x, islandElevation, z);
    const solids = [];
    const addSolid = (m) => { group.add(m); solids.push(m); };
    const landLayers = [];
    // MORRO: platô plano (construções) + encosta suave até o fundo do mar, com contorno irregular
    const pal = { ...ZONE_PAL[zone.id], ...((itype && itype.pal) || {}) };
    const hill = new IslandHill(starterIsland
      ? { x, z, R, top: 0.55, bed: -2.4, W: 9.5, prof: [[0, 0.55], [0.5, 0.02], [1.5, -0.32], [3, -0.67], [4.5, -1.02], [6, -1.37], [7.5, -1.72], [9.5, -2.4]], e: 0, la: 0.04, lk: 3, lp: vr() * 6.28, wa: 0, wp: 0 }
      : { x, z, R, top: islandElevation + 0.55, bed: -7.4, W: span(itype.W), e: span(itype.e), ea: vr() * 6.28, la: span(itype.la), lk: itype.lk || 2 + ((vr() * 3) | 0), lp: vr() * 6.28, wa: 0.04 + vr() * 0.05, wp: vr() * 6.28,
          mA: siteType === 'militar' ? 0.6 : (itype.rocky || 0) > 0.4 ? 1.2 + vr() * 1.0 : 0.45 + vr() * 0.65, mk: 2 + ((vr() * 4) | 0), mp: vr() * 6.28 });
    const set = { x, z, yaw: 0, y: islandElevation, radius: starterIsland ? R + 8 : hill.maxR, items: [] };
    {
      const mesh = makeHillMesh(hill, pal, { grassK: (itype && itype.grassK) || (starterIsland ? 0.62 : { pirata: 0.8, militar: 0.74, z51: 0.7 }[zone.id]), rocky: (itype && itype.rocky) || 0, gy: islandElevation, seed: vr() * 10 });
      addSolid(mesh); // tiro acerta o chão da ilha
    }
    if (starterIsland) {
      // Ilha inicial: os patamares continuam como COLISÃO (a inundação do começo cobre aos poucos),
      // mas o visual é o morro liso
      for (const [dr, top] of [[7.5, -1.55], [6, -1.2], [4.5, -0.85], [3, -0.5], [1.5, -0.15], [0.5, 0.2], [0, 0.55]]) {
        const radius = R + dr;
        set.items.push({ type: 'cyl', x: 0, y: top - 0.175, z: 0, hx: radius, hy: 0.175, hz: radius, floodTop: islandElevation + top });
        landLayers.push({ mesh: { visible: true }, top: islandElevation + top, dr });
      }
    } else {
      // núcleo do platô: bloqueia tiro/visão através da ilha (o chão em si é o morro, no fundo do mar)
      set.items.push({ type: 'cyl', x: 0, y: (0.53 - 4) / 2, z: 0, hx: R, hy: (0.53 + 4) / 2, hz: R });
      this.hills.push(hill);
      // caixotes do fundo de chunks vizinhos que ficaram embaixo da encosta sobem para a superfície dela
      for (const c of this.crates) if (c.sea && Math.abs(c.x - x) < hill.maxR && Math.abs(c.z - z) < hill.maxR) {
        const hy = hill.height(c.x, c.z); if (hy > c.y) { c.y = hy; c.mesh.position.y = hy; }
      }
    }
    const TOP = 0.55;
    const addBox = (lx, lz, w, h, l, yaw, mat) => {
      const m = box(w, h, l, mat); m.position.set(lx, TOP + h / 2, lz); m.rotation.y = yaw; addSolid(m);
      set.items.push({ type: 'box', x: lx, y: TOP + h / 2, z: lz, hx: w / 2, hy: h / 2, hz: l / 2, yaw });
    };
    // Ruínas de casas montadas com módulos de parede (algumas faltando).
    const starterCratePositions = starterIsland
      // 5 caixas espalhadas em volta (a cada ~60°), fora do helicóptero (-45°) e da plataforma (-90°)
      ? [[180, 0.74], [0, 0.76], [120, 0.7], [60, 0.72], [-140, 0.7]].map(([a, d]) => [Math.cos(a * Math.PI / 180) * R * d, Math.sin(a * Math.PI / 180) * R * d])
      : [];
    // acampamento (cabana ou forte) perto do meio; ruínas ficam longe dele
    const campA = r() * 6.28, campD = r() * Math.max(0, R - campR - 1.4);
    const campC = [Math.cos(campA) * campD, Math.sin(campA) * campD];
    const nearCamp = (lx, lz, pad = 0) => !starterIsland && Math.hypot(lx - campC[0], lz - campC[1]) < campR + pad;
    const houses = r() < (itype && itype.ruins != null ? itype.ruins : 0.6) ? 1 : 0, wallMat = shared().plaster, crates = [];
    const houseCenters = [];
    for (let hI = 0; hI < houses; hI++) {
      let hx, hz;
      if (starterIsland) continue; // ilha inicial limpa: só areia, palmeiras e caixas
      if (starterIsland) {
        let found = false;
        for (let attempt = 0; attempt < 24; attempt++) {
          const a = r() * 6.28, dist = R * (0.78 + r() * 0.12);
          const candidateX = Math.cos(a) * dist, candidateZ = Math.sin(a) * dist;
          if (inStarterBuildClearance(candidateX, candidateZ, 3.2)) continue;
          if (starterCratePositions.some(([cx, cz]) => Math.hypot(candidateX - cx, candidateZ - cz) < 4.5)) continue;
          if (houseCenters.some(([cx, cz]) => Math.hypot(candidateX - cx, candidateZ - cz) < 7)) continue;
          hx = candidateX; hz = candidateZ; found = true; break;
        }
        if (!found) continue;
      } else {
        let found = false;
        for (let attempt = 0; attempt < 10 && !found; attempt++) {
          const a = r() * 6.28, dist = r() * (R - 4);
          hx = Math.cos(a) * dist; hz = Math.sin(a) * dist;
          found = !nearCamp(hx, hz, 3);
        }
        if (!found) continue;
      }
      const yaw = r() * 6.28;
      houseCenters.push([hx, hz]);
      const wall = (lx, lz, w, h, extraYaw) => {
        const [px, pz] = rot(lx, lz, yaw);
        const wallX = hx + px, wallZ = hz + pz;
        if (starterIsland && inStarterBuildClearance(wallX, wallZ, Math.hypot(w / 2, 0.125) + 0.25)) return;
        addBox(wallX, wallZ, w, h, 0.25, yaw + extraYaw, wallMat);
      };
      if (r() > 0.25) wall(0, -2, 4, 2.4, 0);
      if (r() > 0.25) wall(-2, 0, 4, 1.2 + r() * 1.2, Math.PI / 2);
      if (r() > 0.25) wall(2, 0, 4, 2.4, Math.PI / 2);
      wall(-1.4, 2, 1.2, 2.4, 0); wall(1.4, 2, 1.2, 1.4 + r(), 0); // vão da porta no meio
      crates.push([hx, hz]);
    }
    if (r() < 0.6) { const a = r() * 6.28, cx = Math.cos(a) * (R - 2.5), cz = Math.sin(a) * (R - 2.5); if (!nearCamp(cx, cz, 0.6)) crates.push([cx, cz]); }
    if (starterIsland) {
      crates.splice(0, crates.length, ...starterCratePositions);
    }
    // destroços do helicóptero da abertura (ilha inicial): nada nasce em cima deles
    const wreckAt = starterIsland ? wreckSpot(R) : null;
    const nearWreck = (lx, lz, pad) => !!wreckAt && Math.hypot(lx - wreckAt.x, lz - wreckAt.z) < 5.2 + pad;
    // Palmeiras.
    const areaK = starterIsland ? 1 : Math.min(2.2, Math.max(0.8, (R / 11) ** 1.6)); // ilhas maiores = mais vegetação
    const palms = Math.round((2 + ((r() * 3) | 0)) * (itype && itype.palms != null ? itype.palms : zone.palms) * areaK); // Zona 51: sem palmeiras; militar: poucas
    const palmList = []; // palmeiras que balançam com o vento (ver update)
    const palmCenters = [];
    for (let i = 0; i < palms; i++) {
      let px, pz;
      if (starterIsland) {
        let found = false;
        for (let attempt = 0; attempt < 24; attempt++) {
          const a = r() * 6.28, d = R * (0.68 + r() * 0.24);
          const candidateX = Math.cos(a) * d, candidateZ = Math.sin(a) * d;
          if (inStarterBuildClearance(candidateX, candidateZ, 1.8)) continue;
          if (starterCratePositions.some(([cx, cz]) => Math.hypot(candidateX - cx, candidateZ - cz) < 3.8)) continue;
          if (houseCenters.some(([cx, cz]) => Math.hypot(candidateX - cx, candidateZ - cz) < 4.5)) continue;
          if (palmCenters.some(([cx, cz]) => Math.hypot(candidateX - cx, candidateZ - cz) < 4.5)) continue;
          if (nearWreck(candidateX, candidateZ, 0.5)) continue;
          px = candidateX; pz = candidateZ; found = true; break;
        }
        if (!found) continue;
      } else {
        const a = r() * 6.28, d = R * (0.5 + r() * 0.4);
        px = Math.cos(a) * d; pz = Math.sin(a) * d;
        if (nearCamp(px, pz, 0.5)) continue;
      }
      palmCenters.push([px, pz]);
      const h = 3.5 + r() * 2;
      // Visual próprio (RNG derivado): não altera o layout gerado pelo `r` da ilha.
      const palm = makePalm(h, mulberry32(hash2(this.seed, Math.round(px * 37 + x), Math.round(pz * 41 + z))));
      palm.position.set(px, TOP, pz); palm.rotation.y = 0; group.add(palm);
      solids.push(palm.userData.trunk); palmList.push(palm);
      set.items.push({ type: 'cyl', x: px, y: TOP + h / 2, z: pz, hx: 0.2, hy: h / 2, hz: 0.2 });
    }
    // Decoração visual (sem colisão): rochas, arbustos e tufos de grama.
    {
      const dec = mulberry32(hash2(this.seed, Math.round(x * 7), Math.round(z * 13)));
      const free = (lx, lz, pad) =>
        !(starterIsland && inStarterBuildClearance(lx, lz, pad)) &&
        !palmCenters.some(([cx, cz]) => Math.hypot(lx - cx, lz - cz) < 1.3) &&
        !starterCratePositions.some(([cx, cz]) => Math.hypot(lx - cx, lz - cz) < 1.6) &&
        !houseCenters.some(([cx, cz]) => Math.hypot(lx - cx, lz - cz) < 3.6) && !nearCamp(lx, lz, pad) && !nearWreck(lx, lz, pad);
      for (let i = 0, n = 6 + ((dec() * 5) | 0); i < n; i++) {
        const a = dec() * 6.283, d = R * (0.76 + dec() * 0.22), lx = Math.cos(a) * d, lz = Math.sin(a) * d, sz = 0.28 + dec() * 0.5;
        if (!free(lx, lz, 0.6)) continue;
        const rock = makeRock(dec, sz); rock.position.set(lx, Math.max(TOP, hill.height(x + lx, z + lz) - islandElevation) + 0.02, lz); group.add(rock);
      }
      for (let i = 0, n = Math.round((3 + ((dec() * 4) | 0)) * (itype && itype.bushes != null ? itype.bushes : zone.bushes) * areaK); i < n; i++) {
        const a = dec() * 6.283, d = R * (0.3 + dec() * 0.4), lx = Math.cos(a) * d, lz = Math.sin(a) * d, rad = 0.35 + dec() * 0.3;
        if (!free(lx, lz, 1.2)) continue;
        const bush = makeBush(dec, rad); bush.position.set(lx, TOP + 0.05, lz); bush.rotation.y = dec() * 6.28; group.add(bush);
      }
      const tufts = [];
      for (let i = 0, n = Math.round(R * R * 0.8 * (itype && itype.tufts != null ? itype.tufts : zone.tufts) * (itype && itype.palms === 0 && itype.tufts == null ? 0 : 1)); i < n; i++) {
        const a = dec() * 6.283, d = Math.sqrt(dec()) * R * 0.68, lx = Math.cos(a) * d, lz = Math.sin(a) * d;
        if (free(lx, lz, 0.5)) tufts.push([lx, TOP + 0.06, lz]);
      }
      if (tufts.length) group.add(makeGrassTufts(dec, tufts));
      if (itype) this._beachDecor(group, hill, itype, dec, islandElevation);
    }
    let siteCenter = [0, 0], rooms = [], towers = [], spawnSpots = [], ladders = [], bossSpot = null, towerFrame = null;
    let fireRef = null;
    if (!starterIsland) {
      const campCtx = { group, set, addSolid, solidOnly: (m) => solids.push(m), TOP, cx: campC[0], cz: campC[1], yaw: r() * 6.28, r, shared: shared(), id, destroyed: this.collected };
      const camp = siteType === 'scrap' ? buildScrapCamp(campCtx) : buildCamp(siteType, campCtx);
      siteCenter = camp.yard; rooms = camp.rooms; towers = camp.towers || []; bossSpot = camp.bossSpot || null; towerFrame = camp.towerFrame || null;
      spawnSpots = (camp.spawns || []).map((p) => (Array.isArray(p) ? { x: p[0], z: p[1], y: 0, high: false } : p));
      ladders = (camp.ladders || []).map((l) => ({ ...l, x: l.x + x, z: l.z + z, y0: islandElevation + TOP, top: islandElevation + TOP + l.top }));
      for (const spot of camp.crateSpots) crates.push(spot);
      // Fogueira: pedras em anel, lenha cruzada e chamas em camadas (animadas em update).
      const campfire = new THREE.Group();
      campfire.position.set(camp.fire[0], TOP, camp.fire[1]);
      const stoneMat = M(0x6f6a62, { flatShading: true });
      for (let i = 0; i < 8; i++) {
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), stoneMat);
        st.position.set(Math.cos(i / 8 * 6.28) * 0.42, 0.06, Math.sin(i / 8 * 6.28) * 0.42);
        st.rotation.set(i, i * 2, 0); campfire.add(st);
      }
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 6), M(0x3e2a18));
        log.rotation.set(Math.PI / 2 - 0.25, i * 2.1, 0); log.position.y = 0.1; campfire.add(log);
      }
      const flames = new THREE.Group();
      [[0xff4d1a, 0.26, 0.62, 0.9], [0xff8a2a, 0.19, 0.5, 0.85], [0xffd36a, 0.11, 0.36, 0.95]].forEach(([c, rr, hh, op]) => {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(rr, hh, 7, 1, true),
          new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));
        fl.geometry.translate(0, hh / 2, 0); fl.position.y = 0.08; flames.add(fl);
      });
      campfire.add(flames);
      group.add(campfire);
      fireRef = flames;
    }
    let wreck = null;
    if (starterIsland) {
      wreck = buildHeliWreck(R, TOP);
      group.add(wreck.group);
      set.items.push(...wreck.items);
      wreck.group.traverse((o) => { if (o.isMesh && !o.material.transparent && !o.isSprite) solids.push(o); });
    }
    const isl = {
      id, x, z, R, diff, group, set, solids, crates: [], enemies: [], palms: palmList, wreck,
      starter: starterIsland, zone: zone.id, siteType, siteCenter, rooms, towers, spawnSpots, ladders, bossSpot, towerFrame, landLayers, allItems: set.items.slice(),
      maxGround: islandElevation + 0.61, floodTier: null,
      fire: fireRef, hill: starterIsland ? null : hill, model: itype ? itype.id : 'inicial', modelName: itype ? itype.nome : 'Ilha inicial',
      // orla (espuma/água rasa) e distância que navios mantêm
      shoreR: Math.min(...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => hill.radiusAt(k * Math.PI / 6, 0.9))), // contorno irregular: usa o lado mais curto (a espuma do resto fica sob a areia)
      avoidR: Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => hill.radiusAt(k * Math.PI / 4, -1.5))) + 6,
    };
    crates.forEach(([cx2, cz2], i) => {
      const c = this._crate(group, `${id}c${i}`, cx2, TOP, cz2, x, islandElevation, z, diff, r() * 3);
      if (c) isl.crates.push(c);
    });
    { // junta as malhas paradas da ilha (menos draw calls); fica de fora o que anima ou colide
      const solidSet = new Set(solids), palmSet = new Set(palmList), crateSet = new Set(isl.crates.map((c) => c.mesh));
      bakeStatic(group, { keep: (o) => solidSet.has(o) || o.userData.noBake || palmSet.has(o) || crateSet.has(o) || o === fireRef || (fireRef && o === fireRef.parent && o !== group) });
    }
    G.scene.add(group);
    group.updateMatrixWorld(true);
    G.colliders.addSet(set);
    G.physics.addStaticSet(set);
    G.solids.push(...solids);
    this.islands.push(isl);
    if (towers.length && G.siege) G.siege.addTowers(isl);
    if (!starterIsland) G.enemies.spawnForIsland(isl, r);
    return isl;
  }

  addStarterDeckParts(ch) {
    const G = this.G, island = ch.island;
    const def = { nome: 'Plataforma de madeira', size: PIECES.piso.size, pieceType: 'piso' };
    const positions = [[0, STARTER_FLOOR_LOCAL_Z]];
    positions.forEach(([x, z], index) => {
      const id = `starter-floor-${index}`;
      if (this.collected.has(id)) return;
      const existing = this.physObjects.find((item) => item.id === id);
      if (existing) { ch.debris.push(existing); return; }
      const mesh = makePieceMesh('piso');
      mesh.position.set(island.x + x, 0.65, island.z + z);
      G.scene.add(mesh);
      const obj = {
        id, def, mesh, x: island.x + x, z: island.z + z, tilt: 0,
        loot: {}, welded: false, carriedBy: null, placed: false, placedOnWater: false,
        starterPart: true,
      };
      ch.debris.push(obj);
      this.debris.push(obj);
      this.physObjects.push(obj);
      G.physics.addFloatingObject(obj);
      const welded = this.weldedStates.get(id);
      if (welded) G.build.applyRemoteWeld({ physId: id, piece: welded });
      else {
        const placed = this.placedStates.get(id);
        if (placed) this.applyPlacedState(id, placed);
      }
    });
  }

  // Caixotes de suprimento soltos no fundo do mar (abrem só com o mar seco): curativo, munição, comida.
  makeSeaCrates(cx, cz) {
    const G = this.G, S = shared(), out = [];
    seabedCratesFor(this.seed, cx, cz).forEach((sc, n) => {
      const id = `s${cx},${cz}c${n}`;
      if (this.collected.has(id)) return;
      const gy = this.seabedHeight(sc.x, sc.z);
      const m = new THREE.Group();
      const base = box(0.8, 0.46, 0.6, S.crate); base.position.y = 0.23; m.add(base);
      for (const x of [-0.38, 0.38]) { const band = box(0.05, 0.48, 0.62, S.iron); band.position.set(x, 0.23, 0); m.add(band); }
      const cross = new THREE.Group(); // cruz vermelha de suprimentos
      for (const [w, h] of [[0.22, 0.07], [0.07, 0.22]]) { const b = box(w, h, 0.01, M(0xd3202b)); b.position.set(0, 0.25, 0.305); cross.add(b); }
      m.add(cross);
      const lid = new THREE.Group(); lid.position.set(0, 0.46, -0.3);
      const top = box(0.84, 0.1, 0.64, S.crateLid); top.position.set(0, 0.05, 0.3); lid.add(top); m.add(lid);
      m.scale.setScalar(1.3); m.position.set(sc.x, gy, sc.z); m.rotation.set(0.06, sc.yaw, -0.05); // meio enterrado e torto
      m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      G.scene.add(m);
      const saved = this.crateStates.get(id);
      const c = { id, mesh: m, lid, x: sc.x, z: sc.z, y: gy, diff: this.difficulty(sc.x, sc.z), starter: false, sea: true,
        opened: !!(saved && saved.opened), openT: saved && saved.opened ? 1 : 0, submerged: !G.startup || G.startup.waterLevel > gy + 0.3 };
      lid.rotation.x = -LID_OPEN * c.openT;
      out.push(c); this.crates.push(c);
    });
    return out;
  }

  // Naufrágio no fundo do mar: casco tombado e meio enterrado, com 1–2 baús dentro
  // (ids b<cx>,<cz>c<n>, validados pelo servidor) e destroços para montar a jangada em volta.
  makeWreck(ch, w) {
    const G = this.G, r = w.rng, S = shared();
    const gy = this.seabedHeight(w.x, w.z);
    const group = new THREE.Group(); group.position.set(w.x, gy, w.z); group.rotation.y = w.yaw;
    const set = { x: w.x, z: w.z, yaw: w.yaw, y: gy, radius: 9, items: [] };
    const hullMat = M(0x5e4630, { map: woodTexture(), bumpMap: woodBump(), bumpScale: 1.6 });
    const darkMat = M(0x3b2c1f, { map: woodTexture() });
    const L = 9, W = 3.2, Hh = 2.2, tilt = 0.32;
    const hull = new THREE.Group(); hull.rotation.z = tilt; hull.position.y = -0.35; group.add(hull);
    // Costado esquerdo (mais alto, por causa da inclinação) e direito quebrado, popa inteira.
    for (const side of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const len = side > 0 && k > 2 ? L * (0.45 + r() * 0.2) : L * (0.92 - k * 0.04);
        const plank = box(0.12, 0.42, len, hullMat);
        plank.position.set(side * (W / 2 - k * 0.12 * (1 - k * 0.1)), 0.25 + k * 0.42, (L - len) / 2 * (side > 0 ? 1 : 0));
        plank.rotation.z = -side * (0.18 + k * 0.05);
        hull.add(plank);
      }
    }
    const keel = box(W * 0.6, 0.18, L * 0.95, darkMat); keel.position.y = 0.05; hull.add(keel);
    const stern = box(W, Hh, 0.18, hullMat); stern.position.set(0, Hh / 2, -L / 2); hull.add(stern);
    for (let i = 0; i < 6; i++) { // cavernas (costelas) aparecendo
      const rib = new THREE.Mesh(new THREE.TorusGeometry(W / 2, 0.08, 6, 14, Math.PI), darkMat);
      rib.rotation.set(0, 0, Math.PI); rib.position.set(0, Hh * 0.9, -L / 2 + 1 + i * 1.4); rib.scale.y = 1.2; hull.add(rib);
    }
    const deck = box(W * 0.8, 0.1, L * 0.35, hullMat); deck.position.set(0, Hh * 0.75, L / 2 - L * 0.2); // convés só na proa: baús à vista na popa deck.rotation.x = 0.05; hull.add(deck);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6, 10), darkMat);
    mast.position.set(-1.6, 1.6, 0.8); mast.rotation.set(0.2, 0, 1.25); group.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2, 6, 4), M(0xcfc3a5, { side: THREE.DoubleSide, map: clothTex() }));
    sail.position.set(-3.6, 0.35, 1.2); sail.rotation.set(-Math.PI / 2 + 0.15, 0, 0.6); group.add(sail);
    // Colisão: paredes do casco (entra-se pela proa quebrada) e a popa.
    const wallY = 1.0;
    set.items.push({ type: 'box', x: -W / 2 + 0.1, y: wallY, z: 0, hx: 0.25, hy: 1.1, hz: L * 0.46, yaw: 0 });
    set.items.push({ type: 'box', x: W / 2 - 0.1, y: wallY * 0.6, z: -L * 0.2, hx: 0.25, hy: 0.7, hz: L * 0.25, yaw: 0 });
    set.items.push({ type: 'box', x: 0, y: wallY, z: -L / 2, hx: W / 2, hy: 1.1, hz: 0.2, yaw: 0 });
    // Baús dentro do casco.
    const crates = [];
    for (let n = 0; n < w.crates; n++) {
      const id = `b${w.cx},${w.cz}c${n}`;
      const lx = (n ? 0.5 : -0.4), lz = -L / 2 + 1.4 + n * 2.6;
      if (this.collected.has(id)) continue;
      const chest = new THREE.Group();
      const base = box(0.9, 0.5, 0.6, S.crate); base.position.y = 0.25; chest.add(base);
      for (const x of [-0.42, 0.42]) { const band = box(0.06, 0.52, 0.62, S.iron); band.position.set(x, 0.25, 0); chest.add(band); }
      const lid = new THREE.Group(); lid.position.set(0, 0.5, -0.3);
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16, 1, false, 0, Math.PI), S.crateLid);
      dome.rotation.z = Math.PI / 2; dome.position.set(0, 0, 0.3); lid.add(dome);
      const lock = box(0.1, 0.14, 0.05, M(0xd8b04a, { metalness: 0.8, roughness: 0.3 })); lock.position.set(0, 0, 0.6); lid.add(lock);
      chest.add(lid);
      chest.position.set(lx, 0, lz); chest.rotation.set(0, (r() - 0.5) * 0.6, 0.05);
      group.add(chest);
      const [wx, wz] = rot(lx, lz, w.yaw);
      const saved = this.crateStates.get(id);
      const c = {
        id, mesh: chest, lid, x: w.x + wx, z: w.z + wz, y: gy, diff: this.difficulty(w.x, w.z), starter: false,
        opened: !!(saved && saved.opened), openT: saved && saved.opened ? 1 : 0, submerged: false,
      };
      lid.rotation.x = -LID_OPEN * c.openT;
      crates.push(c); this.crates.push(c);
    }
    group.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = true; } });
    { const chests = new Set(crates.map((c) => c.mesh)); bakeStatic(group, { keep: (o) => chests.has(o) }); }
    G.scene.add(group);
    G.colliders.addSet(set);
    G.physics.addStaticSet(set);
    // Destroços para construir espalhados em volta (ficam no chão na seca, flutuam na cheia).
    for (let i = 0; i < w.debris; i++) {
      const a = r() * Math.PI * 2, d = 5 + r() * 9;
      const x = w.x + Math.cos(a) * d, z = w.z + Math.sin(a) * d;
      let pick = r() * DEBRIS_W, def = DEBRIS[0];
      for (const dd of DEBRIS) { pick -= dd.w; if (pick <= 0) { def = dd; break; } }
      this.spawnDebris(ch, `w${w.cx},${w.cz},${i}`, def, x, z, mulberry32(hash2(this.seed ^ 0x77, w.cx * 31 + i, w.cz)), this.seabedHeight(x, z) + 0.4);
    }
    const wreck = { x: w.x, z: w.z, group, set, crates };
    this.wrecks.push(wreck);
    return wreck;
  }

  dropChunk(ch) {
    const G = this.G;
    if (ch.seabed) {
      G.scene.remove(ch.seabed);
      ch.seabed.traverse((o) => { if (o.isMesh && !o.userData.sharedGeo) o.geometry.dispose(); });
      ch.seabed.children[0].material.dispose();
    }
    for (const c of ch.seaCrates || []) { G.scene.remove(c.mesh); const i = this.crates.indexOf(c); if (i >= 0) this.crates.splice(i, 1); }
    for (const f of ch.finds || []) { G.scene.remove(f.mesh); const i = this.finds.indexOf(f); if (i >= 0) this.finds.splice(i, 1); }
    if (ch.wreck) {
      const w = ch.wreck;
      G.physics.removeStaticSet(w.set); G.colliders.removeSet(w.set); G.scene.remove(w.group); disposeGeometries(w.group);
      for (const c of w.crates) { const i = this.crates.indexOf(c); if (i >= 0) this.crates.splice(i, 1); }
      this.wrecks.splice(this.wrecks.indexOf(w), 1);
    }
    for (const d of ch.debris) {
      if (d.placed) continue;
      G.physics.removeObject(d);
      if (!d.welded && !d.carriedBy) G.scene.remove(d.mesh);
      const i = this.debris.indexOf(d); if (i >= 0) this.debris.splice(i, 1);
      const j = this.physObjects.indexOf(d); if (j >= 0) this.physObjects.splice(j, 1);
    }
    if (ch.site) this._dropIsland(ch.site);
    if (ch.island) this._dropIsland(ch.island);
  }
  _dropIsland(isl) {
    const G = this.G;
    G.physics.removeStaticSet(isl.set);
    G.scene.remove(isl.group);
    disposeGeometries(isl.group);
    G.colliders.removeSet(isl.set);
    for (const m of isl.solids) { const i = G.solids.indexOf(m); if (i >= 0) G.solids.splice(i, 1); }
    for (const c of isl.crates) { const i = this.crates.indexOf(c); if (i >= 0) this.crates.splice(i, 1); }
    this.islands.splice(this.islands.indexOf(isl), 1);
    if (isl.hill) { const i = this.hills.indexOf(isl.hill); if (i >= 0) this.hills.splice(i, 1); }
    G.enemies.removeIsland(isl);
    if (G.siege) G.siege.removeIsland(isl);
  }

  // CANHÃO NA ILHA: 20% das ilhas (menos a inicial) têm UM canhão improvisado jogado perto do
  // acampamento — prop físico como os do fundo do mar (pegue com E, carregue e solde na jangada).
  // RNG próprio: não mexe no resto da geração.
  makeIslandCannon(ch, cx, cz) {
    const isl = ch.island, r = mulberry32(hash2(this.seed ^ 0x6a09e667, cx, cz));
    if (r() >= ISLAND_CANNON_CHANCE) return;
    const a = r() * 6.28, d = 2.6 + r() * 1.5, [sx, sz] = isl.siteCenter || [0, 0];
    const x = isl.x + sx + Math.cos(a) * d, z = isl.z + sz + Math.sin(a) * d, id = `g${cx},${cz}`;
    this.spawnDebris(ch, id, PROPS.canhao, x, z, r, isl.maxGround + 0.9);
    const obj = this.physObjects.find((o) => o.id === id);
    if (obj) obj.prop = 'canhao';
  }

  // Canhões e torreta-arpão jogados no fundo do mar: props físicos de verdade, deitados na areia.
  // Na seca, pegue com E, carregue até a jangada e solde (não vão para a mochila).
  makeSeabedFinds(cx, cz) {
    seabedFindsFor(this.seed, cx, cz).forEach((f, n) => {
      const id = `f${cx},${cz}k${n}`, def = FIND_PROPS[f.kind];
      if (!def) return;
      const ch = this._findChunk;
      const lr = mulberry32(hash2(this.seed, cx * 977 + n, cz * 31 + 5));
      this.spawnDebris(ch, id, def, f.x, f.z, lr);
      const obj = this.physObjects.find((o) => o.id === id);
      if (obj) obj.prop = FIND_PROP_KIND[f.kind];
    });
    return [];
  }

  markCollected(id) {
    this.collected.add(id);
    { const k = this.finds.findIndex((f) => f.id === id); if (k >= 0) { const f = this.finds[k]; this.G.scene.remove(f.mesh); this.finds.splice(k, 1); } }
    // Detritos físicos NÃO são removidos ao "coletar" — devem ser carregados manualmente.
    // Apenas caixotes são removidos ao abrir.
    let i = this.crates.findIndex((c) => c.id === id);
    if (i >= 0) {
      const c = this.crates[i]; c.mesh.parent.remove(c.mesh); this.crates.splice(i, 1);
      for (const isl of this.islands) { const j = isl.crates.indexOf(c); if (j >= 0) isl.crates.splice(j, 1); }
    }
  }

  applyCrateState(id, loot) {
    const inventory = { ...loot };
    const state = { id, opened: true, loot: inventory };
    this.crateStates.set(id, state);
    const crate = this.crates.find((item) => item.id === id);
    if (crate) crate.opened = true;
    if (!Object.values(inventory).some((amount) => amount > 0)) this.markCollected(id);
  }

  animateCrateOpen(id) {
    const crate = this.crates.find((item) => item.id === id);
    if (!crate) return;
    if (!crate.opened && !crate.glow && crate.mesh) { // primeira abertura: a tampa estoura e sai luz de dentro
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      gl.userData.t = 0; gl.userData.noShadow = true; gl.position.set(0, 0.45, 0); crate.mesh.add(gl); crate.glow = gl;
      crate.openV = 2.5; // tranco inicial (a mola faz o resto, com repique)
    }
    crate.opened = true;
  }

  openCrate(id, playerCount = 1) {
    let state = this.crateStates.get(id);
    if (!state) {
      const crate = this.crates.find((item) => item.id === id);
      if (!crate) return null;
      state = {
        id, opened: true,
        loot: generateCrateLoot(this.seed, id, crate.diff, playerCount),
      };
      this.crateStates.set(id, state);
    }
    this.animateCrateOpen(id);
    return state;
  }

  // O barco encalha na parte rasa em vez de atravessar a ilha.
  pushBoat(boat, dt = 1 / 60) {
    const level = this.G.startup.waterLevel, boatR = Math.min(boat.set.radius, 7) * 0.75;
    for (const isl of this.islands) {
      if (isl.block) { // estrutura do mar: retângulo orientado (encosta, não atravessa)
        const k = isl.block, [lx, lz] = rot(boat.x - k.x, boat.z - k.z, -k.yaw), ex = k.hx + boatR, ez = k.hz + boatR;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
          const [nx, nz] = px < pz ? [Math.sign(lx) * px, 0] : [0, Math.sign(lz) * pz], [wx, wz] = rot(nx, nz, k.yaw);
          boat.x += wx; boat.z += wz; boat.speed *= 0.9;
        }
        continue;
      }
      if (isl.flooded) continue;
      const dx = boat.x - isl.x, dz = boat.z - isl.z, d = Math.hypot(dx, dz) || 1;
      if (isl.hill) { // morro: a jangada desvia AOS POUCOS antes de chegar no raso (não atola nem enrosca)
        const h = isl.hill;
        if (d > h.maxR + boatR + ISLAND_AVOID.soft) continue;
        // linha onde o fundo fica raso demais para a quilha (com a maré cheia, mesmo na seca: assim a
        // jangada nunca fica parada em cima da encosta quando a água volta)
        const a = Math.atan2(dz, dx), safe = h.radiusAt(a, Math.max(level, ISLAND_AVOID.fullLevel) - ISLAND_AVOID.depth) + boatR;
        const nx = dx / d, nz = dz / d;
        if (d < safe + ISLAND_AVOID.soft) {
          const k = Math.min(1, 1 - (d - safe) / ISLAND_AVOID.soft), hx = Math.sin(boat.yaw), hz = Math.cos(boat.yaw);
          const inward = -(hx * nx + hz * nz); // > 0: a proa aponta para a ilha
          const tx = -nz, tz = nx, side = Math.sign(hx * tx + hz * tz) || 1, sp = Math.abs(boat.speed) + 0.6;
          // empurrão suave para fora + escorregar para o lado em que a proa já aponta
          const heading = Math.max(0, inward) * Math.min(1, Math.abs(boat.speed) / 2); // parada perto da praia não é empurrada
          const out = k * k * ISLAND_AVOID.push * heading * dt, slide = Math.max(0, inward) * k * sp * ISLAND_AVOID.slide * dt;
          boat.x += nx * out + tx * side * slide; boat.z += nz * out + tz * side * slide;
          if (inward > 0 && !boat.stranded) boat.speed *= 1 - Math.min(0.5, k * inward * 0.6 * dt);
        }
        const d2 = Math.hypot(boat.x - isl.x, boat.z - isl.z);
        if (d2 < safe) { boat.x = isl.x + nx * safe; boat.z = isl.z + nz * safe; }
        continue;
      }
      // Faixas ainda fora d'água definem até onde a jangada chega (maré cheia = chega mais perto).
      let reach = 0;
      for (const [i, layer] of isl.landLayers.entries()) if (layer.top > level && layer.dr != null) reach = Math.max(reach, layer.dr);
      const min = isl.R + Math.min(2.5, reach * 0.45 + 0.5) + boatR;
      if (d < min) {
        // contorna a ilha em vez de travar de frente: escorrega para o lado em que a proa já aponta
        const tx = -dz / d, tz = dx / d, side = Math.sign(Math.sin(boat.yaw) * tx + Math.cos(boat.yaw) * tz) || 1;
        boat.x = isl.x + (dx / d) * min + tx * side * 0.05; boat.z = isl.z + (dz / d) * min + tz * side * 0.05; boat.speed *= 0.97;
      }
    }
  }

  nearestIsland(x, z) {
    let best = null, bd = Infinity;
    for (const isl of this.islands) { const d = Math.hypot(isl.x - x, isl.z - z); if (d < bd) { bd = d; best = isl; } }
    return best ? { isl: best, dist: bd } : null;
  }
}
