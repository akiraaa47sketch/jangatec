// Viewmodel em 1ª pessoa: braços, mãos e arma do JOGADOR LOCAL.
//
// - Vive numa cena e câmera próprias, desenhadas por cima do mundo (depth limpo), então a
//   arma nunca atravessa paredes e o FOV de mira não deforma os braços.
// - Nada daqui é enviado pela rede nem entra em G.scene: os outros jogadores só enxergam o
//   modelo de 3ª pessoa. As animações de mão existem apenas para quem joga em 1ª pessoa.
// - Tudo é procedural (molas + keyframes), sem depender de clipes de animação.
import { PILL_COLORS, sanitizePill } from './pill.js';
import * as THREE from '../three.js';
import { cam as camSet } from '../core/camsettings.js';
import { clamp, lerp } from '../core/util.js';
import { CFG } from '../config.js';
import { SHELL, REV } from '../systems/combat.js';
import {
  MAT, buildHand, buildArm, buildWeapon, buildBandage, buildMedkit, buildShell, buildCartridgeCase, setGloveColor, buildFlintlock,
  buildRevolverRound, buildSpeedloader, ROUND,
} from './viewmodel-parts.js';
import { SwingTrail } from '../core/trail.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ramp = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));
const lerpArr = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const eulerQ = (r, order = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], order));
// Espelha uma rotação em X (usada para derivar a pose da mão esquerda a partir da direita).
const mirrorEuler = (r) => [r[0], -r[1], -r[2]];

class Spring {
  constructor(k = 150, c = 14) { this.k = k; this.c = c; this.x = 0; this.v = 0; }
  kick(v) { this.v += v; }
  step(dt) {
    const n = Math.ceil(dt / 0.008);
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * this.x - this.c * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

// Nado de peito (mão direita; a esquerda é espelhada): deslize com as mãos juntas à frente →
// abre para os lados com as palmas para fora → puxa para baixo/trás → recolhe sob o queixo →
// estica de novo. [tempo, [x, y, z, rx, ry, rz]] no espaço do viewmodel.
const SWIM_STROKE = [
  [0, [0.07, -0.13, -0.56, 0.05, 0, 0.15]],
  [0.18, [0.09, -0.13, -0.57, 0.05, 0, 0.3]],     // deslize (segura um pouco)
  [0.4, [0.34, -0.17, -0.47, 0.0, 0, 1.1]],       // abre, palma para fora
  [0.6, [0.25, -0.34, -0.27, -1.1, 0, 0.6]],      // puxa: palma para trás, dedos para baixo
  [0.78, [0.07, -0.25, -0.3, 0.25, 0, -1.25]],    // recolhe sob o queixo, palmas juntas
  [0.9, [0.06, -0.17, -0.47, 0.1, 0, -0.5]],      // estica para a frente
  [1, [0.07, -0.13, -0.56, 0.05, 0, 0.15]],
];
// dedos: esticados no deslize, um pouco fechados na puxada
const sampleCurl = (u) => (u > 0.4 && u < 0.78 ? 0.08 + 0.12 * Math.sin((u - 0.4) / 0.38 * Math.PI) : 0.05);

// 3º elemento opcional da chave = curva do trecho que CHEGA nela: 'snap' = arranca rápido e freia
// no fim (o corte: a lâmina chega com velocidade no ponto de impacto), 'in' = vai acelerando (armar).
const EASE = { snap: (u) => 1 - (1 - u) ** 3, in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u) };
// ---------- golpes de arma branca como ARCOS ----------
// A mão gira em volta do ombro (azimute/elevação/alcance) e a lâmina sai do braço com a dobra do pulso;
// o fio fica virado para onde o golpe vai. Assim a ponta da lâmina varre a tela numa curva, como um
// braço de verdade (interpolar posições em linha reta deixava o golpe duro).
// Chave: [t, az, el, r, bAz, bEl, roll, curva] — az + = direita, el + = cima (rad), r = alcance da mão (m),
// bAz/bEl = dobra do pulso (lâmina mais para o lado/para cima que o braço), roll = fio: 0 para baixo,
// +π/2 para a esquerda, −π/2 para a direita, π para cima. Antes da 1ª chave a arma sai da pose de
// empunhadura; depois da última, volta para ela.
const ARC_PIVOT = new THREE.Vector3(0.12, -0.25, 0.0);
const H = Math.PI / 2;
const ARCS = {
  // corte da direita para a esquerda: a lâmina vem armada atrás do ombro direito, cruza a tela deitada e
  // termina apontando para a esquerda, embaixo
  slashA: [[0.26, 0.85, 0.42, 0.42, 0.85, 0.4, 1.2, 'out'], [0.4, 0.48, 0.3, 0.46, 0.1, 0.1, 1.4, 'in'], [0.5, 0.05, 0.18, 0.48, -0.7, -0.05, 1.55, 'snap'],
    [0.64, -0.5, 0.06, 0.46, -0.85, -0.12, 1.65, 'out'], [0.76, -0.55, 0.04, 0.45, -0.88, -0.13, 1.65]],
  // revés: da esquerda para a direita, subindo
  slashB: [[0.26, -0.8, 0.1, 0.42, -0.85, 0.05, -1.4, 'out'], [0.4, -0.45, 0.18, 0.46, -0.1, 0.1, -1.5, 'in'], [0.5, -0.1, 0.25, 0.48, 0.95, 0.12, -1.55, 'snap'],
    [0.64, 0.45, 0.38, 0.45, 1.1, 0.22, -1.6, 'out'], [0.76, 0.5, 0.4, 0.44, 1.12, 0.23, -1.6]],
  // corte forte na diagonal: arma no alto à direita, desce cruzando até embaixo à esquerda
  slashC: [[0.28, 0.6, 0.8, 0.44, 0.45, 0.6, 0.6, 'out'], [0.42, 0.32, 0.52, 0.47, 0.0, 0.2, 0.75, 'in'], [0.52, -0.05, 0.16, 0.5, -0.7, -0.2, 0.85, 'snap'],
    [0.68, -0.45, -0.05, 0.47, -0.95, -0.4, 0.95, 'out'], [0.8, -0.5, -0.07, 0.46, -0.97, -0.41, 0.95]],
  // de cima para baixo (cano, martelo, tábua)
  overhead: [[0.28, 0.18, 0.82, 0.46, 0, 0.75, 0, 'out'], [0.42, 0.12, 0.55, 0.49, 0, 0.3, 0, 'in'], [0.52, 0.05, 0.2, 0.52, 0, -0.35, 0, 'snap'],
    [0.68, 0.02, -0.02, 0.5, 0, -0.75, 0, 'out'], [0.8, 0.02, -0.04, 0.49, 0, -0.77, 0]],
  // estocada: recolhe ao lado do peito e dispara a ponta reto para a frente
  stab: [[0.26, 0.42, 0.28, 0.4, -0.75, -0.05, H, 'out'], [0.46, 0.16, 0.16, 0.68, -0.5, 0.04, H, 'snap'], [0.66, 0.16, 0.15, 0.66, -0.5, 0.04, H], [0.8, 0.2, 0.16, 0.58, -0.55, 0.0, H, 'in']],
  // faca: corte curto e rápido
  slashShort: [[0.24, -0.55, 0.15, 0.44, -0.6, 0.05, -1.45, 'out'], [0.48, 0.3, 0.26, 0.52, 0.4, 0.12, -1.55, 'snap'], [0.66, 0.5, 0.32, 0.48, 0.6, 0.15, -1.6, 'out']],
  // investida: sai da pose carregada e estica tudo para a frente, segura e volta
  lunge: [[0.0, 0.42, 0.35, 0.44, -0.75, -0.1, H], [0.14, 0.16, 0.16, 0.72, -0.48, 0.05, H, 'snap'], [0.62, 0.16, 0.15, 0.7, -0.48, 0.05, H], [0.8, 0.2, 0.16, 0.6, -0.55, 0.0, H, 'in']],
};
// poses paradas: defesa (lâmina deitada na frente do rosto, fio para a frente) e investida carregada
const ARC_BLOCK = [0.0, 0.45, 0.42, -1.45, -0.35, -H];
const ARC_CHARGE = [0.42, 0.35, 0.44, -0.75, -0.1, H];
const ARC_CHARGE_HAMMER = [0.18, 0.82, 0.46, 0, 0.75, 0];
const _ap = new THREE.Vector3(), _aq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _am = new THREE.Matrix4();
const _ax = new THREE.Vector3(), _ay = new THREE.Vector3(), _azv = new THREE.Vector3(), _adir = new THREE.Vector3(), _aup = new THREE.Vector3();
const _aeul = new THREE.Euler(0, 0, 0, 'YXZ'), _ak = [0, 0, 0, 0, 0, 0];
const sph = (a, e, out) => out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
// pose da arma (posição da empunhadura + rotação) para os parâmetros k = [az, el, r, bAz, bEl, roll]
function arcPose(k, outP, outQ) {
  sph(k[0], k[1], outP).multiplyScalar(k[2]).add(ARC_PIVOT);
  sph(k[0] + k[3], k[1] + k[4], _adir);
  _azv.copy(_adir).negate();                                   // a lâmina aponta para -Z da arma
  _aup.set(0, 1, 0); if (Math.abs(_aup.dot(_azv)) > 0.97) _aup.set(0, 0, -1);
  _ay.copy(_aup).addScaledVector(_azv, -_aup.dot(_azv)).normalize();
  _ax.crossVectors(_ay, _azv);
  const c = Math.cos(k[5]), s = Math.sin(k[5]);
  const yx = _ay.x * c + _ax.x * s, yy = _ay.y * c + _ax.y * s, yz = _ay.z * c + _ax.z * s; // gira o fio em volta da lâmina
  _ay.set(yx, yy, yz); _ax.crossVectors(_ay, _azv);
  _am.makeBasis(_ax, _ay, _azv); outQ.setFromRotationMatrix(_am);
}
// parâmetros do arco no instante u (0..1) e o peso dele sobre a pose de empunhadura
function sampleArc(keys, u, out) {
  const first = keys[0], last = keys[keys.length - 1];
  if (u <= first[0]) { for (let i = 0; i < 6; i++) out[i] = first[i + 1]; return first[0] > 0 ? smooth(u / first[0]) : 1; }
  if (u >= last[0]) { for (let i = 0; i < 6; i++) out[i] = last[i + 1]; return last[0] < 1 ? 1 - smooth((u - last[0]) / (1 - last[0])) : 1; }
  for (let j = 1; j < keys.length; j++) {
    if (u > keys[j][0]) continue;
    const a = keys[j - 1], b = keys[j], t = clamp((u - a[0]) / (b[0] - a[0]), 0, 1), e = b[7] ? EASE[b[7]](t) : smooth(t);
    for (let i = 0; i < 6; i++) out[i] = lerp(a[i + 1], b[i + 1], e);
    break;
  }
  return 1;
}
// mistura (posição + rotação) da pose atual em direção a uma pose de arco, com peso w
function blendArc(P, Q, k, w) {
  if (w <= 0.0005) return;
  arcPose(k, _ap, _aq);
  P.lerp(_ap, w); Q.slerp(_aq, w);
}
function sampleKeys(keys, p) {
  p = clamp(p, 0, 1);
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b, ease] = keys[i];
      const u = clamp((p - t0) / (t1 - t0), 0, 1);
      return lerpArr(a, b, ease ? EASE[ease](u) : smooth(u));
    }
  }
  return keys[keys.length - 1][1];
}

// fase da recarga cartucho a cartucho: 'in' (levanta), 'shell' (i-ésimo cartucho), 'out' (fecha/bombeia)
function shellPhase(pl) {
  const t = pl.t;
  if (t < pl.intro) return { k: 'in', f: t / pl.intro, pump: pl.pump };
  const s = (t - pl.intro) / pl.per;
  if (s < pl.n) return { k: 'shell', i: Math.floor(s), f: s - Math.floor(s), last: Math.floor(s) === pl.n - 1, pump: pl.pump };
  return { k: 'out', f: Math.min(1, (t - pl.intro - pl.n * pl.per) / pl.outro), pump: pl.pump };
}
const BELT = V(-0.13, -0.52, -0.2);
const _m4 = new THREE.Matrix4(), _back = new THREE.Vector3(), _eul = new THREE.Euler(), _bp = new THREE.Vector3();
// Escopeta: o cartucho fica deitado na palma, alinhado com os dedos (mão 3D: dedos -Z, palma -Y).
const SHELL_IN_HAND = V(0.004, -0.03, -0.118); // na ponta dos dedos: metade do cartucho fica à mostra
// Caminho do cartucho até o tubo, no espaço da ARMA (x direita, y topo, z para trás); a janela de
// carregar fica embaixo da culatra. A mão vai por baixo, de palma para cima, e empurra para a frente.
const SHELL_PATH = { below: [0, -0.115, -0.05], port: [0, -0.052, -0.095], inside: [0, -0.03, -0.15] };
const Q_PORT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0, Math.PI)); // palma para cima, dedos para a frente            // "cinto": fora da tela, embaixo à esquerda
// Revólver: bala e speedloader presos pela ponta dos dedos (mão 3D: dedos -Z, palma -Y), apontando
// para onde a PALMA olha. Na carga a palma fica virada para a boca das câmaras e os dedos para o lado
// da armação: o punho e o braço ficam de lado, sem tampar o tambor.
const ROUND_IN_HAND = V(-0.012, -0.024, -0.122);
const LOADER_IN_HAND = V(0.0, -0.03, -0.125);
const Q_LOAD = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, -Math.PI / 2, 0)); // palma → frente da arma, dedos → direita da arma
const Q_PUSH = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, -Math.PI / 2, 0)); // palma empurrando para trás (vareta do extrator)
const PALM = V(0, -0.028, -0.055);                                                       // centro da palma (espaço da mão)
const Q_ITEM = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));    // item (eixo -Z) → direção da palma (-Y)
const Q_CRADLE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, Math.PI)); // palma para cima, dedos abraçando o tambor
// Linha do tempo da recarga do revólver (ver REV em combat.js). Devolve os pesos de cada movimento:
// open = braço aberto, push = extrator empurrado, tilt = cano para cima (estojos caem), load = cano
// para baixo (boca das câmaras para a câmera), flick = tranco ao fechar, roll = arma deitada;
// keys = [tempo 0..1, pose da mão esquerda, câmara] (poses em reloadHand).
function revTimeline(pl) {
  const T = pl.total, t = clamp(pl.t, 0, T), o = { mode: pl.kind, prevLive: pl.prevLive, n: pl.n };
  if (pl.kind === 'speed') {
    const u = t / T;
    o.roll = smooth(ramp(u, 0, 0.1)) - smooth(ramp(u, 0.86, 1));
    o.open = smooth(ramp(u, 0.06, 0.15)) - smooth(ramp(u, 0.8, 0.87));
    o.push = smooth(ramp(u, 0.2, 0.24)) - smooth(ramp(u, 0.3, 0.36));
    o.ejected = u >= 0.235;
    o.tilt = smooth(ramp(u, 0.14, 0.21)) - smooth(ramp(u, 0.3, 0.4));
    o.load = smooth(ramp(u, 0.36, 0.48)) - smooth(ramp(u, 0.76, 0.86));
    o.flick = Math.sin(Math.PI * ramp(u, 0.8, 0.9));
    o.loaded = u >= REV.speedAt;
    o.loaderHeld = u > 0.42 && u < 0.74;
    o.dropped = u >= 0.74;
    o.twist = Math.sin(Math.PI * ramp(u, 0.63, 0.69));
    o.keys = [[0, 'grip'], [0.1, 'cradle'], [0.15, 'cradle'], [0.2, 'rod'], [0.3, 'rod'], [0.42, 'belt'], [0.55, 'lBehind'], [0.62, 'lIn'], [0.68, 'lIn'], [0.74, 'lAway'], [0.8, 'cradle'], [0.86, 'cradle'], [0.97, 'grip']];
    return o;
  }
  // bala a bala: abre, tira só os estojos vazios, uma ida ao cinto por bala, fecha
  const I = pl.intro, O = I + pl.n * pl.per, ui = t / I, uo = t > O ? (t - O) / pl.outro : 0;
  o.roll = smooth(ramp(t, 0, 0.22)) - smooth(ramp(t, T - 0.25, T));
  o.open = smooth(ramp(ui, 0.12, 0.35)) - smooth(ramp(uo, 0.1, 0.42));
  o.push = smooth(ramp(ui, 0.46, 0.54)) - smooth(ramp(ui, 0.6, 0.72));
  o.ejected = ui >= 0.54;
  o.tilt = smooth(ramp(ui, 0.36, 0.48)) - smooth(ramp(ui, 0.62, 0.82));
  o.load = smooth(ramp(ui, 0.7, 1)) - smooth(ramp(uo, 0, 0.4));
  o.flick = Math.sin(Math.PI * ramp(uo, 0.2, 0.5));
  const k = [[0, 'grip'], [0.3 * I, 'cradle'], [0.36 * I, 'cradle'], [0.46 * I, 'rod'], [0.68 * I, 'rod'], [I, 'belt']];
  o.roundHeld = false;
  for (let i = 0; i < pl.n; i++) {
    const t0 = I + i * pl.per, last = i === pl.n - 1, ch = pl.prevLive + i;
    k.push([t0 + 0.34 * pl.per, 'rBehind', ch], [t0 + 0.5 * pl.per, 'rIn', ch], [t0 + 0.56 * pl.per, 'rIn', ch], [t0 + pl.per, last ? 'cradle' : 'belt']);
    if (t > t0 + 0.08 * pl.per && t < t0 + 0.5 * pl.per) o.roundHeld = true; // a bala some da mão quando entra (combat a conta no meio do ciclo)
  }
  k.push([O + 0.45 * pl.outro, 'cradle'], [T, 'grip']);
  o.keys = k.map(([tt, n, c]) => [tt / T, n, c]);
  return o;
}
// ombros baixos e para fora: o braço (mangueira) entra pela borda de baixo da tela em vez de passar
// colado na câmera (de perto ele parecia gigante)
// engatilhar o revólver: duração (cabe entre dois tiros: rate 0,38 s), ângulo do cão caído, polegar no cão
const COCK = { dur: 0.34, fall: -0.42 };
const TH_COCK = [0.55, -0.95, 0.65];
const SHOULDER = { R: V(0.25, -0.44, 0.1), L: V(-0.25, -0.44, 0.1) };
const POLE = { R: V(0.75, -0.8, 0.35), L: V(-0.75, -0.8, 0.35) };
const REST_R = { p: V(0.23, -0.35, -0.36), r: [0.55, -0.15, -0.35], c: [0.55, 0.55, 0.55, 0.55], t: [0.2, -0.2, 0.3] };

export class ViewModel {
  constructor(G, { sun, hemisphere }) {
    this.G = G;
    this.mainSun = sun;
    this.mainHemi = hemisphere;
    this.debug = {};

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.02, 10);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x3a6a8a, 1.1);
    this.sun = new THREE.DirectionalLight(0xfff1d0, 1.5);
    this.flashLight = new THREE.PointLight(0xffb866, 0, 2.2, 2);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.flashLight);

    // raiz do que o jogador vê; some inteira quando não está em 1ª pessoa
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.weaponRoot = new THREE.Group();
    this.weaponRoot.rotation.order = 'YXZ';
    this.group.add(this.weaponRoot);

    this.hands = [buildHand(false), buildHand(true)]; // 0 = direita, 1 = esquerda
    if (G.player) this.setGloveColor(G.player.appearance.pill);
    this.arms = [buildArm(), buildArm()];
    for (let i = 0; i < 2; i++) this.group.add(this.hands[i].root, this.arms[i].root);

    // itens que aparecem na mão esquerda (carregador / cartucho / bandagem / kit / speedloader)
    this.heldMag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.1, 0.05), MAT.iron);
    this.heldMag.position.set(0, -0.045, -0.04);
    this.heldShell = buildShell(0xb03a2e); this.heldShell.position.copy(SHELL_IN_HAND); // na palma, ponta para os dedos
    this.heldBandage = buildBandage(); this.heldBandage.position.set(0, 0.04, -0.05);
    this.heldKit = buildMedkit(); this.heldKit.position.set(0, 0.07, -0.06);
    this.heldRound = buildRevolverRound(false); this.heldRound.position.copy(ROUND_IN_HAND); this.heldRound.quaternion.copy(Q_ITEM);
    this.heldSpeed = buildSpeedloader(); this.heldLoader = this.heldSpeed.group; this.heldLoader.position.copy(LOADER_IN_HAND);
    this.heldItems = [this.heldMag, this.heldShell, this.heldBandage, this.heldKit, this.heldLoader, this.heldRound];
    this.cylIdx = 0; this.cylAng = 0; // revólver: câmara embaixo do cão (gira 1/6 a cada tiro)
    this.cylSt = ['L', 'L', 'L', 'L', 'L', 'L']; // o que tem em cada câmara: 'L' bala, 's' estojo vazio, '.' nada
    for (const item of this.heldItems) { item.visible = false; this.hands[1].root.add(item); }

    // pistola de pederneira da mão esquerda (corpo a corpo): só aparece no tiro
    this.flint = buildFlintlock();
    this.flintRoot = new THREE.Group(); this.flintRoot.rotation.order = 'YXZ'; this.flintRoot.visible = false;
    this.flintRoot.add(this.flint.group); this.group.add(this.flintRoot);

    this.cases = []; // cartuchos ejetados
    this.shownId = undefined;
    this.spec = null;
    this.specs = new Map();

    // estado de animação
    this.lowerEquip = 1;
    this.bobPhase = 0; this.bobAmp = 0; this.sprint = 0; this.adsT = 0;
    this.sway = { x: 0, y: 0 };
    this.springs = {
      kickZ: new Spring(170, 15), kickY: new Spring(170, 15), kickRx: new Spring(150, 13),
      kickRy: new Spring(150, 13), kickRz: new Spring(150, 13), land: new Spring(120, 11),
      slide: new Spring(420, 28), shake: new Spring(110, 9), shakeR: new Spring(110, 9), hit: new Spring(140, 12),
      punchYaw: new Spring(130, 11), punchPitch: new Spring(130, 11), // tranco direcional da câmera no impacto
    };
    this.flashT = 0;
    this.swingT = 0; this.swingDur = 0; this.swingStyle = 'slashA'; this.combo = 0;
    this.cycle = null;        // { t, dur, kind }
    this.w = { carry: 0, swim: 0, mantle: 0, heal: 0, reach: 0, reload: 0 };
    this.swimPhase = 0; this.mantleU = 0;
    this.heal = null;         // { item, t, dur }
    this.reachT = -1;
    this.prevGrounded = true; this.prevVy = 0;
    this.camOff = { y: 0, pitch: 0, roll: 0, yaw: 0 };
    this.fov = 75; this.fovTarget = 75; this.scoped = false; this.active = false;
    this.time = 0;

    // moldura de luneta (só o rifle de precisão)
    this.scopeEl = document.createElement('div');
    this.scopeEl.id = 'scopeOverlay';
    this.scopeEl.hidden = true;
    document.body.appendChild(this.scopeEl);
    this.crosshair = document.getElementById('crosshair');
    this.trail = new SwingTrail(this.scene, { refSpeed: 3.5, life: 0.1, strength: 0.42, baseFrac: 0.6 }); // rastro da lâmina
    this.trailColor = 0xffffff;
  }

  // ---------- ganchos chamados pelos outros sistemas ----------
  strikeFraction() { return 0.42; }

  onSwing(w, style = null, dur = null) {
    const styles = (this.spec && this.spec.swing) || ['slashA', 'slashB'];
    this.swingStyle = style || styles[this.combo++ % styles.length];
    if (this.swingStyle === 'heavy' || this.swingStyle === 'lunge') this.chargeW = 0; // a pose carregada passa a ser o 1º quadro do golpe
    this.swingDur = dur || clamp(w.rate * 0.88, 0.3, 0.55);
    this.swingT = 0;
    return this.swingDur;
  }
  // chute em 1ª pessoa: a bota sobe de baixo da tela, acerta e volta (as mãos abrem para o lado)
  onKick(dur = 0.42) {
    if (!this.boot) {
      const b = new THREE.Group(), leather = new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.75 });
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.4, 14), leather); shin.position.y = 0.2;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.07, 14), leather); cuff.position.y = 0.38;
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.14, 4, 10), leather); foot.rotation.x = Math.PI / 2; foot.position.set(0, 0.0, -0.08);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.28), new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.9 })); sole.position.set(0, -0.06, -0.08);
      b.add(shin, cuff, foot, sole); b.visible = false;
      this.boot = b; this.group.add(b);
    }
    this.kickT = 0; this.kickDur = dur;
    this.springs.kickRx.kick(-1.2);
  }
  // tiro da pederneira: tranco seco da câmera e da mão esquerda
  onPistol() { const s = this.springs; s.shake.kick(-1.2); s.shakeR.kick((Math.random() - 0.5) * 1.2); s.punchPitch.kick(0.8); }
  onClash() { this.springs.kickZ.kick(3.5); this.springs.kickRx.kick(4); this.springs.shakeR.kick((Math.random() - 0.5) * 3); }
  // Acerto: a arma "trava" no alvo e a câmera dá um tranco NA DIREÇÃO do corte (corte para a esquerda
  // puxa a visão para a esquerda, de cima para baixo puxa para baixo). power: 1 leve … 2.5 pesado/riposta
  onMeleeHit(power = 1) {
    const s = this.springs, st = this.swingStyle, k = clamp(power, 0.6, 3);
    s.hit.kick(-1.1 * k);
    s.shake.kick(-0.5 * k + Math.random() * 0.1);
    const dir = st === 'slashA' || st === 'slashC' ? 1 : st === 'slashB' || st === 'slashShort' ? -1 : 0;
    const down = st === 'overhead' || st === 'slashC' ? 1 : st === 'stab' || st === 'lunge' ? 0.4 : 0.15;
    s.punchYaw.kick(dir * 0.55 * k);
    s.punchPitch.kick(down * 0.6 * k);
    s.shakeR.kick(dir ? dir * 0.7 * k : (Math.random() - 0.5) * 0.9 * k);
  }
  onFire(w) {
    const s = this.springs, rec = w.recoil || 0.01;
    const zk = 0.012 + rec * 0.9, rk = 0.03 + rec * 3.5;
    s.kickZ.kick(zk * 14);
    s.kickY.kick(-zk * 4 * 14 * (Math.random() * 0.5 + 0.5) * 0.25);
    s.kickRx.kick(rk * 14);
    s.kickRy.kick((Math.random() - 0.5) * rk * 5);
    s.kickRz.kick((Math.random() - 0.5) * rk * 7);
    s.slide.kick(2.4);
    s.shake.kick(rec * 6);
    this.flashT = 0.055;
    const spec = this.spec;
    if (spec && spec.flashMesh) {
      spec.flashMesh.scale.setScalar((spec.flash || 1) * (0.8 + Math.random() * 0.5));
      spec.flashMesh.rotation.z = Math.random() * Math.PI * 2;
    }
    if (!spec) return;
    if (spec.parts && spec.parts.cyl) { this.cylSt[((this.cylIdx % 6) + 6) % 6] = 's'; this.cylIdx++; this.cock = { t: 0 }; } // cão cai; o polegar engatilha de novo
    if (spec.reload === 'shotgun') this.cycle = { t: -0.22, dur: 0.5, kind: 'pump', ejected: false };
    else if (spec.boltAction) this.cycle = { t: -0.3, dur: 0.55, kind: 'bolt', ejected: false };
    else if (spec.eject) this.spawnCase(spec);
    if (spec.type === 'pistol' || spec.type === 'long') this.reachT = -1;
  }
  // golpe bloqueado: a arma é empurrada contra você (tranco + tremor)
  onBlockHit(heavy) {
    const s = this.springs, k = heavy ? 1.8 : 1;
    s.kickZ.kick(6 * k); s.kickY.kick(-1.5 * k); s.kickRx.kick(-2.2 * k);
    s.kickRz.kick((Math.random() - 0.5) * 3 * k); s.shake.kick(1.6 * k);
  }
  onDry() { this.springs.kickZ.kick(0.5); this.springs.kickRx.kick(1.2); }
  onUse(item) {
    this.heal = { item, t: 0, dur: item === 'kit' ? 1.5 : 1.15 };
  }
  onInteract() { this.reachT = 0; }
  onHurt(n) {
    const k = clamp(n / 20, 0.3, 2);
    this.springs.shake.kick(-1.4 * k);
    this.springs.shakeR.kick((Math.random() - 0.5) * 2 * k);
    this.springs.kickZ.kick(0.5 * k);
    this.springs.kickRx.kick(1.4 * k);
  }

  // Ponto da boca do cano no MUNDO, projetado de forma que o rastro de tiro nasça onde a
  // boca da arma aparece na tela (o FOV do viewmodel é diferente do FOV do mundo).
  muzzleWorld(out) {
    const spec = this.spec, cam = this.G.camera;
    if (!spec || !spec.muzzle) return out.copy(cam.position);
    this.weaponRoot.updateMatrixWorld(true);
    const m = spec.muzzle.clone().applyMatrix4(this.weaponRoot.matrixWorld);
    m.project(this.camera);
    cam.updateMatrixWorld(true);
    const a = new THREE.Vector3(m.x, m.y, 0).unproject(cam);
    const dir = a.sub(cam.position).normalize();
    return out.copy(cam.position).addScaledVector(dir, 0.9);
  }

  // ---------- utilidades internas ----------
  specFor(id) {
    if (!id) return null;
    if (!this.specs.has(id)) this.specs.set(id, buildWeapon(id));
    return this.specs.get(id);
  }
  showWeapon(id) {
    if (this.spec) this.weaponRoot.remove(this.spec.group);
    this.shownId = id;
    this.spec = this.specFor(id);
    if (this.spec) {
      this.weaponRoot.add(this.spec.group);
      const p = this.spec.parts || {};
      if (p.mag) { p.mag.visible = !this.spec.magHidden; p.mag.position.set(0, 0, 0); p.mag.rotation.set(0, 0, 0); }
      if (p.pump) p.pump.position.z = 0;
      if (p.slide) p.slide.position.z = 0;
      if (p.cyl) { p.cyl.crane.rotation.z = 0; p.cyl.star.position.z = 0; p.cyl.spin.rotation.z = this.cylAng = -this.cylIdx * Math.PI / 3; this.cock = null; }
    }
    this.cycle = null; this.swingDur = 0;
    this.trail.setWeapon(this.weaponRoot, this.spec && this.spec.type === 'melee' ? this.spec.group : null);
    for (const s of Object.values(this.springs)) { s.x = 0; s.v = 0; }
    this.springs.kickRx.kick(-1.2); // pequeno "tranco" ao sacar
  }
  spawnCase(spec, shell = false) {
    const mesh = shell ? buildShell(0xb03a2e) : buildCartridgeCase();
    this.weaponRoot.updateMatrixWorld(true);
    const pos = spec.eject.clone().applyMatrix4(this.weaponRoot.matrixWorld);
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.cases.push({
      mesh, life: 0.9,
      vel: V(0.9 + Math.random() * 0.5, 0.7 + Math.random() * 0.4, 0.5 + Math.random() * 0.4),
      spin: V(Math.random() * 14, Math.random() * 14, Math.random() * 14),
    });
  }

  // Pose de uma mão presa à arma: posição no espaço do viewmodel + rotação + dedos.
  // grip.p é um ponto NO EIXO do cabo; a origem da mão (punho) fica deslocada pela geometria
  // dos dedos: palma ~3 cm acima do eixo e punho ~7 cm atrás do ponto de curvatura.
  gripHand(grip, extra, hand = 0) {
    const q = grip.q ? grip.q.clone() : eulerQ(grip.r, grip.order || 'XYZ');
    const wq = this.weaponRoot.quaternion;
    // cada modelo de mão tem o seu ponto de pegada (a mão 3D mede o buraco do punho fechado)
    const h = this.hands[hand], ho = h && h.gripOff ? (hand === 1 ? [-h.gripOff[0], h.gripOff[1], h.gripOff[2]] : h.gripOff) : null;
    const p = V(...(grip.off || ho || [0, 0.03, 0.07])).applyQuaternion(q).add(V(...grip.p));
    if (grip.nudge) p.add(V(...grip.nudge)); // ajuste fino do cabo dentro da mão (espaço da arma)
    if (extra) p.add(extra);
    p.applyMatrix4(this.weaponRoot.matrixWorld);
    return { p, q: wq.clone().multiply(q) };
  }
  // ponta da coronha (espaço da arma): o ponto mais para trás do modelo, na altura do meio dela
  buttPoint(spec) {
    if (!spec._butt) {
      const g = spec.group; g.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), box = new THREE.Box3(), tmp = new THREE.Box3();
      g.traverse((o) => { if (o.isMesh && o.visible && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(_m4.multiplyMatrices(inv, o.matrixWorld)); box.union(tmp); } });
      spec._butt = box.isEmpty() ? V(0, -0.02, 0.3) : V(0, (box.min.y + box.max.y) * 0.5 - 0.02, box.max.z - 0.04);
    }
    return spec._butt;
  }
  weaponPoint(arr, extra) {
    const p = V(...arr);
    if (extra) p.add(extra);
    return p.applyMatrix4(this.weaponRoot.matrixWorld);
  }

  // ---------- atualização por quadro ----------
  update(dt, t) {
    const G = this.G, pl = G.player, cb = G.combat, inp = G.input, b = pl.body;
    this.active = !!(pl.firstPerson && G.started);
    this.group.visible = this.active && !pl.dead && !pl.downed;
    if (!this.active) { this.scopeEl.hidden = true; this.fovTarget = 68; this.trail.clear(); return; }
    this.time += dt;
    const S = this.springs;

    // luz e câmera do viewmodel acompanham o mundo (tempestade, pôr do sol…)
    this.hemi.color.copy(this.mainHemi.color); this.hemi.groundColor.copy(this.mainHemi.groundColor);
    this.hemi.intensity = this.mainHemi.intensity;
    this.sun.color.copy(this.mainSun.color); this.sun.intensity = this.mainSun.intensity * 0.9;
    const dirW = this.mainSun.position.clone().sub(this.mainSun.target.position).normalize();
    G.camera.updateMatrixWorld(true);
    this.sun.position.copy(dirW.applyQuaternion(G.camera.quaternion.clone().invert())).multiplyScalar(5);
    this.camera.aspect = G.camera.aspect;
    this.camera.updateProjectionMatrix();

    // ---- estado do jogador ----
    const speed = Math.hypot(b.vel.x, b.vel.z);
    this.speedNow = speed;
    const grounded = b.grounded && !pl.swimming;
    const w = cb.weapon;
    const shownIsCurrent = this.shownId === cb.weaponId;
    const spec = this.spec;
    const aimingNow = !!cb.aiming && !!spec && spec.type !== 'melee' && shownIsCurrent;
    const sprintTarget = (pl.sprinting && speed > CFG.walk + 0.6 && grounded && !aimingNow && !pl.mantle) ? 1 : 0;

    // ---- sacar / guardar ----
    if (this.shownId !== cb.weaponId) {
      if (this.lowerEquip > 0.96) { this.showWeapon(cb.weaponId); }
    }
    const lowerTarget = this.shownId !== cb.weaponId ? 1 : 0;
    this.lowerEquip = approach(this.lowerEquip, lowerTarget, dt * (lowerTarget ? 8.5 : 5));

    // ---- pesos dos "overrides" de mão ----
    const wt = this.w, wrate = dt * 7;
    wt.carry = approach(wt.carry, (this.debug.carry != null ? this.debug.carry : G.build.active) ? 1 : 0, wrate);
    wt.swim = approach(wt.swim, (this.debug.swim != null ? this.debug.swim : pl.swimming && !pl.mantle) ? 1 : 0, wrate);
    wt.mantle = approach(wt.mantle, (this.debug.mantleU != null || pl.mantle) ? 1 : 0, dt * 10);
    if (pl.mantle) this.mantleU = clamp(pl.mantle.t, 0, 1);
    if (this.debug.mantleU != null) this.mantleU = this.debug.mantleU;
    if (this.heal) {
      this.heal.t += dt;
      if (this.heal.t >= this.heal.dur) this.heal = null;
    }
    wt.heal = approach(wt.heal, this.heal ? 1 : 0, dt * (this.heal ? 6 : 5));
    if (this.reachT >= 0) { this.reachT += dt / 0.5; if (this.reachT >= 1) this.reachT = -1; }
    wt.reach = this.reachT >= 0 ? Math.sin(Math.PI * this.reachT) : approach(wt.reach, 0, dt * 6);

    this.tickCock(dt);
    // ---- recarga ----
    let reloadP = -1;
    if (this.debug.reloadP != null) reloadP = this.debug.reloadP;
    else if (w && w.reload && cb.reloading > 0 && shownIsCurrent) reloadP = cb.reloadFrac();
    // escopeta: fase da recarga cartucho a cartucho (para o debug, um plano de 3 cartuchos com bomba)
    let plan = cb.reloading > 0 && shownIsCurrent ? cb.reloadPlan : null;
    if (this.debug.reloadP != null && spec && spec.reload === 'shotgun') { plan = { n: 3, intro: SHELL.intro, per: SHELL.per, outro: SHELL.pump, pump: true }; plan.total = plan.intro + 3 * plan.per + plan.outro; plan.t = this.debug.reloadP * plan.total; }
    // revólver no debug: debug.revMode = 'speed' (padrão) | 'single' (debug.revN balas)
    if (this.debug.reloadP != null && spec && spec.reload === 'revolver') plan = this.debugRevPlan(this.debug.reloadP);
    this.shot = plan && spec && spec.reload === 'shotgun' ? shellPhase(plan) : null;
    this.rev = plan && plan.kind && spec && spec.reload === 'revolver' ? revTimeline(plan) : null;
    this.revMags = this.debug.reloadP != null && this.revPlanDbg ? this.revPlanDbg.mags : shownIsCurrent && spec ? cb.mags[spec.id] : 6;
    wt.reload = approach(wt.reload, reloadP >= 0 ? 1 : 0, dt * 8);

    // ---- mira ----
    let adsTarget = aimingNow ? 1 : 0;
    if (this.debug.ads != null) adsTarget = this.debug.ads;
    this.adsT = approach(this.adsT, adsTarget, dt * 9);
    const adsEff = this.adsT * (1 - wt.reload) * (1 - Math.max(wt.swim, wt.mantle, wt.heal, wt.carry));
    this.sprint = approach(this.sprint, this.debug.sprint != null ? this.debug.sprint : sprintTarget * (1 - wt.reload), dt * 6);

    // ---- bob de caminhada / respiração / balanço do mouse ----
    const bobTarget = grounded && !pl.mantle ? clamp(speed / CFG.run, 0, 1) : 0;
    this.bobAmp += (bobTarget - this.bobAmp) * Math.min(1, 9 * dt);
    this.bobPhase += speed * dt * (this.sprint > 0.5 ? 1.55 : 1.9) * (grounded ? 1 : 0.2);
    const bp = this.bobPhase;
    const swayTx = clamp(-inp.mouse.dx * 0.0011, -0.045, 0.045);
    const swayTy = clamp(inp.mouse.dy * 0.0011, -0.03, 0.03);
    const sk = 1 - Math.exp(-12 * dt);
    this.sway.x += (swayTx - this.sway.x) * sk;
    this.sway.y += (swayTy - this.sway.y) * sk;

    // ---- pulo / aterrissagem ----
    if (!this.prevGrounded && b.grounded && this.prevVy < -3) S.land.kick(clamp(this.prevVy * 0.07, -1.6, 0));
    if (this.prevGrounded && !b.grounded && b.vel.y > 2) S.land.kick(0.35);
    this.prevGrounded = b.grounded; this.prevVy = b.vel.y;

    // ---- molas ----
    const kickZ = S.kickZ.step(dt), kickY = S.kickY.step(dt), kRx = S.kickRx.step(dt);
    const kRy = S.kickRy.step(dt), kRz = S.kickRz.step(dt), land = S.land.step(dt);
    const slide = S.slide.step(dt), shake = S.shake.step(dt), shakeR = S.shakeR.step(dt), hit = S.hit.step(dt);
    const pYaw = S.punchYaw.step(dt), pPitch = S.punchPitch.step(dt);

    // ================= pose da arma =================
    let P, R;
    const hold = spec ? spec.hold : { p: [0.22, -0.3, -0.4], r: [0.2, 0, 0] };
    if (spec && spec.type !== 'melee') {
      P = lerpArr(hold.p, [0, -spec.sightY, -spec.adsDist], adsEff);
      R = lerpArr(hold.r, [0, 0, 0], adsEff);
    } else { P = hold.p.slice(); R = hold.r.slice(); }
    const calm = 1 - adsEff * 0.85;
    const walk = this.bobAmp * calm * (1 - wt.swim);
    P[0] += Math.sin(bp) * 0.011 * walk + this.sway.x * (1 - adsEff * 0.7);
    P[1] += -Math.abs(Math.cos(bp)) * 0.014 * walk + Math.sin(this.time * 1.7) * 0.0022 * calm + this.sway.y * (1 - adsEff * 0.7);
    R[2] += Math.sin(bp) * 0.025 * walk;
    R[1] += this.sway.x * 1.5 * (1 - adsEff * 0.7);
    R[0] += Math.sin(this.time * 1.7) * 0.003 * calm - this.sway.y * 0.8 * (1 - adsEff * 0.7);

    // sprint: arma abaixada e inclinada
    const sp = this.sprint;
    const melee = !spec || spec.type === 'melee';
    P[0] += -0.05 * sp; P[1] += -0.1 * sp; P[2] += 0.03 * sp;
    R[0] += (melee ? -0.35 : -0.75) * sp; R[1] += (melee ? 0.3 : 0.7) * sp; R[2] += -0.12 * sp;
    P[1] += Math.sin(bp * 2) * 0.01 * sp * this.bobAmp;

    // engatilhar o revólver: a arma cede um pouco para o lado enquanto o polegar puxa o cão
    if (this.cockThumb) { const k = this.cockThumb; R[2] += 0.11 * k; R[1] -= 0.04 * k; R[0] += 0.05 * k; P[1] += 0.006 * k; P[0] -= 0.006 * k; }
    // molas: recuo / tranco / aterrissagem
    P[2] += kickZ + hit * 0.05; P[1] += kickY + land * 0.05 - hit * 0.02;
    R[0] += kRx + hit * 0.25; R[1] += kRy; R[2] += kRz;

    // sacar/guardar e overrides que abaixam a arma
    this.moveW = approach(this.moveW || 0, pl.landRoll ? 1 : pl.sliding ? 0.35 : 0, dt * 10); // rolamento/deslize: arma recolhida
    const lower = Math.max(this.lowerEquip, wt.swim, wt.mantle * 0.9, wt.heal, wt.carry, wt.reach * 0.35, this.moveW * 0.7);
    P[1] -= lower * 0.34; P[2] += lower * 0.06; R[0] -= lower * 0.9; R[1] += lower * 0.25;

    // ---- recarga: deslocamentos da arma + posição da mão esquerda ----
    let reload = null;
    if (spec && reloadP >= 0) reload = this.reloadPose(spec, reloadP);
    if (reload) {
      const P0 = P.slice(), R0 = R.slice();
      for (let i = 0; i < 6; i++) { const k = reload.off[i] * wt.reload; if (i < 3) P[i] += k; else R[i - 3] += k; }
      // arma longa: gira em volta da PONTA DA CORONHA (presa no ombro, perto do cotovelo), não do
      // punho — senão a coronha inteira vem para o meio da tela
      if (reload.butt) {
        const b = this.buttPoint(spec);
        const at = (PP, RR) => b.clone().applyEuler(_eul.set(RR[0], RR[1], RR[2])).add(_bp.set(PP[0], PP[1], PP[2]));
        const fix = at(P0, R0).sub(at(P, R));
        P[0] += fix.x; P[1] += fix.y; P[2] += fix.z;
        if (reload.lift) for (let i = 0; i < 3; i++) P[i] += reload.lift[i] * wt.reload; // e sobe um pouco (o ombro acompanha)
      }
    }

    // ---- golpe corpo a corpo ----
    let swingP = -1;
    if (this.debug.swingP != null) { swingP = this.debug.swingP; this.swingStyle = this.debug.swingStyle || this.swingStyle; }
    else if (this.swingDur > 0) {
      this.swingT += dt;
      swingP = this.swingT / this.swingDur;
      if (swingP >= 1) { this.swingDur = 0; swingP = -1; }
    }
    let swingOff = null;
    const meleeSpec = !!spec && spec.type === 'melee';

    // chute: bota de baixo para a frente; a arma abre para o lado durante o chute
    if (this.kickDur > 0 && this.boot) {
      this.kickT += dt;
      const u = this.kickT / this.kickDur, out = u < 0.4 ? smooth(u / 0.4) : 1 - smooth((u - 0.55) / 0.45);
      const k = clamp(out, 0, 1);
      this.boot.visible = u < 1;
      this.boot.position.set(0.06, -0.95 + 0.5 * k, -0.15 - 0.45 * k);
      this.boot.rotation.set(-1.25 * k - 0.2, 0, 0.1);
      P[0] += 0.08 * k; P[1] -= 0.06 * k; R[2] -= 0.3 * k;
      if (u >= 1) { this.kickDur = 0; this.boot.visible = false; }
    }
    // corpo a corpo: peso da defesa e da investida carregada (as poses são arcos; ver ARCS)
    const mel = this.G.melee;
    this.blockW = approach(this.blockW || 0, mel && mel.blocking ? 1 : 0, dt * 12);
    this.chargeW = approach(this.chargeW || 0, mel && mel.charging ? Math.min(1, mel.holdT / 0.65) : 0, dt * 8);
    // pistola de pederneira: a espada abre para a direita enquanto a mão esquerda sobe e atira
    const pa = this.G.melee && this.G.melee.pistolAnim, pistolOn = !!(pa && spec && spec.type === 'melee');
    let pUp = 0, pRec = 0;
    if (pistolOn) {
      const u = pa.t / pa.dur, rz = (pa.raise || 0.16) / pa.dur;
      pUp = u < rz ? smooth(u / rz) : u < 0.62 ? 1 : 1 - smooth((u - 0.62) / 0.38);
      pRec = u > rz ? Math.exp(-(u - rz) * 16) : 0;
      P[0] += 0.05 * pUp; P[1] -= 0.04 * pUp; R[2] -= 0.35 * pUp; R[1] -= 0.15 * pUp;
    }
    if (meleeSpec) {
      // arma branca: parte da empunhadura (com balanço, molas e sacar) e mistura as poses em arco por cima
      const MP = this._mp || (this._mp = new THREE.Vector3()), MQ = this._mq || (this._mq = new THREE.Quaternion());
      MP.set(P[0], P[1], P[2]); MQ.setFromEuler(_aeul.set(R[0], R[1], R[2], 'YXZ'));
      const hx = MP.x, hy = MP.y, hz = MP.z;
      if (this.blockW > 0) { // defesa: lâmina atravessada na frente do rosto, respirando de leve
        for (let i = 0; i < 6; i++) _ak[i] = ARC_BLOCK[i];
        _ak[1] += Math.sin(this.time * 2.4) * 0.012;
        const bh = mel && mel.blockHit; if (bh) { const u = Math.sin(Math.PI * clamp(bh.t / bh.dur, 0, 1)) * (bh.heavy ? 1.6 : 1); _ak[2] -= 0.08 * u; _ak[1] += 0.05 * u; } // tranco do golpe na lâmina
        blendArc(MP, MQ, _ak, smooth(this.blockW));
      }
      if (this.chargeW > 0) { // investida carregada: lâmina recolhida ao lado do peito, tremendo de força
        const base = spec.id === 'martelo' ? ARC_CHARGE_HAMMER : ARC_CHARGE, full = mel && mel.charging && mel.holdT >= 0.65;
        for (let i = 0; i < 6; i++) _ak[i] = base[i];
        const amp = full ? 0.012 : 0.004;
        _ak[0] += (Math.random() - 0.5) * amp; _ak[1] += (Math.random() - 0.5) * amp; _ak[2] -= 0.04 * this.chargeW;
        blendArc(MP, MQ, _ak, smooth(this.chargeW));
      }
      this.arcNow = null;
      if (swingP >= 0) {
        const w = sampleArc(ARCS[this.swingStyle] || ARCS.slashA, swingP, _ak);
        blendArc(MP, MQ, _ak, w);
        this.arcNow = { k: _ak.slice(), w };
        swingOff = [MP.x - hx, MP.y - hy, MP.z - hz, 0, 0, 0];
      }
      // molas (tranco do acerto, recuo, aterrissagem) continuam valendo por cima das poses em arco
      const wv = Math.max(smooth(this.blockW), smooth(this.chargeW), this.arcNow ? this.arcNow.w : 0);
      if (wv > 0) {
        MP.z += (kickZ + hit * 0.05) * wv; MP.y += (kickY + land * 0.05 - hit * 0.02) * wv;
        MQ.multiply(_hq.setFromEuler(_aeul.set((kRx + hit * 0.25) * wv, kRy * wv, kRz * wv, 'YXZ')));
      }
      this.weaponRoot.position.copy(MP); this.weaponRoot.quaternion.copy(MQ);
    } else {
      this.weaponRoot.position.set(P[0], P[1], P[2]);
      this.weaponRoot.rotation.set(R[0], R[1], R[2]);
    }

    // peças móveis (ferrolho, bomba, tambor, carregador)
    const parts = spec ? spec.parts || {} : {};
    if (parts.slide) parts.slide.position.z = clamp(slide, 0, 1) * 0.035;
    if (parts.spin) { // minigun: canos giram com o gatilho
      const sp = (this.G.combat.spin || 0) * 32;
      this.spinV = (this.spinV || 0) + (sp - (this.spinV || 0)) * Math.min(1, dt * 4);
      parts.spin.rotation.z += this.spinV * dt;
    }
    this.updateCycle(dt, spec, parts);
    if (reload) this.applyReloadParts(spec, parts, reloadP, wt.reload);
    if (parts.cyl) this.updateCylinder(dt, parts.cyl, parts.hammer);
    this.weaponRoot.updateMatrixWorld(true);
    if (parts.cyl) this.revDrops(parts.cyl);
    // rastro só na parte rápida do golpe (do fim da preparação até o fim do acompanhamento)
    this.trail.update(dt, swingP > 0.3 && swingP < 0.7 && meleeSpec && this.swingStyle !== 'lunge' && this.weaponRoot.visible !== false, this.trailColor);

    // brilho do disparo
    this.flashT = Math.max(0, this.flashT - dt);
    if (spec && spec.flashMesh) spec.flashMesh.visible = this.flashT > 0;
    if (spec && spec.muzzle && this.flashT > 0) {
      this.flashLight.position.copy(spec.muzzle).applyMatrix4(this.weaponRoot.matrixWorld);
      this.flashLight.intensity = 3.2 * (this.flashT / 0.055);
    } else this.flashLight.intensity = 0;

    // ================= mãos =================
    const hands = [
      { p: null, q: null, c: [0.5, 0.5, 0.5, 0.5], t: [0.4, -0.2, 0.3] },
      { p: null, q: null, c: [0.4, 0.4, 0.4, 0.4], t: [0.4, -0.2, 0.3] },
    ];
    const restBob = Math.sin(bp) * 0.01 * walk;
    // mão direita
    if (spec && spec.gripR) {
      const g = this.gripHand(spec.gripR);
      hands[0].p = g.p; hands[0].q = g.q;
      const gr = spec.gripR;
      const trigger = this.flashT > 0 ? 0.65 : (gr.idx != null ? gr.idx : gr.c);
      hands[0].c = [trigger, gr.c, gr.c, gr.c];
      if (gr.th) hands[0].t = gr.th.slice();
      if (this.cockThumb) hands[0].t = lerpArr(hands[0].t, TH_COCK, this.cockThumb); // polegar sobe até o cão
      if (gr.jm && this.hands[0].real) hands[0].jm = gr.jm; // dobra por junta (só a mão 3D)
    } else {
      const r = REST_R;
      hands[0].p = r.p.clone().add(V(restBob, -Math.abs(Math.cos(bp)) * 0.012 * walk, 0));
      hands[0].q = eulerQ(r.r); hands[0].c = r.c.slice(); hands[0].t = r.t.slice();
    }
    // mão esquerda
    if (spec && spec.gripL) {
      let extra = null;
      if (parts.pump) extra = V(0, 0, parts.pump.position.z);
      const g = this.gripHand(spec.gripL, extra, 1);
      hands[1].p = g.p; hands[1].q = g.q;
      const gl = spec.gripL;
      hands[1].c = [gl.c, gl.c, gl.c, gl.c];
      if (gl.th) hands[1].t = gl.th.slice();
      if (reload) {
        const rp = this.reloadHand(spec, reloadP);
        if (rp) {
          const k = wt.reload;
          hands[1].p = hands[1].p.lerp(rp.p, k);
          hands[1].q = hands[1].q.slerp(rp.q, k);
          hands[1].c = lerpArr(hands[1].c, rp.c, k);
        }
      }
    } else {
      // mão livre: relaxada, balançando com o corpo e acompanhando o golpe
      const sw = swingOff ? swingOff : [0, 0, 0, 0, 0, 0];
      const lp = V(-0.23 + this.sway.x * 0.6 - restBob - sw[0] * 0.55, -0.36 - Math.abs(Math.cos(bp + 1)) * 0.012 * walk + this.sway.y * 0.5 - sw[1] * 0.35, -0.36 - sw[2] * 0.3 + kickZ * 0.5);
      lp.y -= lower * 0.18; lp.y += sp * -0.05;
      hands[1].p = lp;
      hands[1].q = eulerQ(mirrorEuler(REST_R.r)).multiply(eulerQ([0, sw[4] * 0.3, sw[5] * -0.4]));
      hands[1].c = [0.5, 0.5, 0.5, 0.5];
    }
    // pederneira: a mão esquerda sai da pose livre e segura a pistola (que sobe, dispara e desce)
    if (pistolOn) {
      const fp = lerpArr([-0.2, -0.42, -0.24], [-0.11, -0.115, -0.44], pUp), fr = lerpArr([-1.1, 0.2, 0.4], [0.03, -0.05, 0], pUp);
      this.flintRoot.position.set(fp[0], fp[1] + pRec * 0.025, fp[2] + pRec * 0.06);
      this.flintRoot.rotation.set(fr[0] + pRec * 0.5, fr[1], fr[2]);
      this.flintRoot.visible = pUp > 0.02; this.flintRoot.updateMatrixWorld(true);
      const gr = this.flint.grip, q = eulerQ(gr.r), h = this.hands[1], ho = h.gripOff ? [-h.gripOff[0], h.gripOff[1], h.gripOff[2]] : [0, 0.03, 0.07];
      const hp = V(...ho).applyQuaternion(q).add(V(...gr.p)).applyMatrix4(this.flintRoot.matrixWorld), hq = this.flintRoot.quaternion.clone().multiply(q);
      const kk = clamp(pUp * 3, 0, 1);
      hands[1].p = (hands[1].p ? hands[1].p.clone() : hp.clone()).lerp(hp, kk);
      hands[1].q = (hands[1].q ? hands[1].q.clone() : hq.clone()).slerp(hq, kk);
      if (kk > 0.5) { hands[1].c = [gr.idx, gr.c, gr.c, gr.c]; hands[1].t = gr.th.slice(); }
      this.flint.flash.visible = pa.t > (pa.raise || 0.16) && pa.t < (pa.raise || 0.16) + 0.06;
      if (this.flint.flash.visible) { this.flint.flash.scale.setScalar(0.8 + Math.random() * 0.5); this.flint.flash.rotation.y = Math.random() * 6.28; }
    } else this.flintRoot.visible = false;
    // mão livre no corpo a corpo durante a recarga não existe; guardado por reload só p/ armas de fogo.

    // ---- overrides ----
    this.applyOverrides(hands, dt, t, spec);

    // aplicar mãos e braços
    for (let i = 0; i < 2; i++) {
      const h = hands[i], hand = this.hands[i];
      hand.root.position.copy(h.p);
      hand.root.quaternion.copy(h.q);
      const busy = Math.max(this.w.carry, this.w.swim, this.w.mantle, this.w.heal) > 0.5;
      hand.setPose(h.c, h.t, busy ? null : h.jm);
      this.arms[i].solve(i === 0 ? SHOULDER.R : SHOULDER.L, h.p, i === 0 ? POLE.R : POLE.L, i === 1 || this.hands[i].armR ? _back.set(0, 0, 1).applyQuaternion(h.q) : null); // antebraço da mão (+Z): a mangueira chega alinhada; braço antigo: pulso esquerdo até ~45°
    }

    // ---- visibilidade da arma ----
    const hideWeapon = lower > 0.97 || wt.carry > 0.5 || wt.swim > 0.5 || wt.heal > 0.5;
    this.weaponRoot.visible = !!spec && !hideWeapon;

    // ---- itens na mão esquerda ----
    this.updateHeldItems(spec, reloadP, wt);

    // ---- cartuchos ejetados ----
    for (let i = this.cases.length - 1; i >= 0; i--) {
      const c = this.cases[i];
      c.life -= dt;
      c.vel.y -= 4.5 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt; c.mesh.rotation.y += c.spin.y * dt; c.mesh.rotation.z += c.spin.z * dt;
      if (c.life <= 0) { this.group.remove(c.mesh); this.cases.splice(i, 1); }
    }

    // ---- câmera: bob, tranco, FOV ----
    const gs = this.G.gfx ? this.G.gfx.settings : null, bobK = gs && !gs.bob ? 0 : 1, shk = gs ? gs.shake : 1;
    this.camOff.y = (-Math.abs(Math.cos(bp)) * 0.025 * this.bobAmp * (1 - adsEff * 0.8) + land * 0.06) * bobK;
    this.camOff.roll = Math.sin(bp) * 0.006 * this.bobAmp * (1 - adsEff * 0.8) * bobK + shakeR * 0.03 * shk;
    this.camOff.pitch = shake * 0.02 * shk + land * 0.02 * bobK + pPitch * 0.035 * shk;
    this.camOff.yaw = pYaw * 0.03 * shk;
    // a câmera acompanha o golpe (inclina/mergulha junto com a lâmina)
    if (swingP >= 0 && meleeSpec && this.arcNow) { // a visão acompanha a lâmina de leve e inclina junto com o corte
      const k = this.arcNow.k, w = this.arcNow.w, daz = this._prevAz != null ? (k[0] - this._prevAz) / Math.max(dt, 1e-3) : 0;
      this._prevAz = k[0];
      this.camOff.yaw += -0.03 * k[0] * w * shk;
      this.camOff.pitch += 0.02 * k[1] * w * shk;
      this.camOff.roll += clamp(-daz * 0.004, -0.04, 0.04) * w * shk;
    } else this._prevAz = null;
    if (this.swimCam) { this.camOff.y += this.swimCam.y; this.camOff.pitch += this.swimCam.pitch; this.camOff.roll += this.swimCam.roll; }
    const baseFov = camSet.fov1p + 5 * this.sprint;
    this.fovTarget = spec && spec.type !== 'melee' ? lerp(baseFov, spec.adsFov, adsEff) : baseFov;

    // luneta e mira
    const scoped = !!(spec && spec.scope && adsEff > 0.88);
    this.scoped = scoped;
    this.scopeEl.hidden = !scoped;
    if (scoped) this.weaponRoot.visible = false;
    if (scoped) for (const h of this.hands) h.root.visible = false;
    else for (const h of this.hands) h.root.visible = true;
    if (scoped) for (const a of this.arms) a.root.visible = false;
    else for (const a of this.arms) a.root.visible = true;
    // !!: com toggle(classe, undefined) o navegador INVERTE a classe a cada quadro (a retícula piscava)
    if (this.crosshair) this.crosshair.classList.toggle('ads', !!(adsEff > 0.6 || scoped));
  }

  updateCycle(dt, spec, parts) {
    const c = this.cycle;
    if (!c || !spec) { if (parts.pump) parts.pump.position.z = 0; return; }
    c.t += dt;
    if (c.t < 0) return;
    const u = clamp(c.t / c.dur, 0, 1);
    if (c.kind === 'pump' && parts.pump) {
      // para trás (0–0.45), expulsa o cartucho, e volta (0.5–1)
      const back = smooth(ramp(u, 0, 0.42)) - smooth(ramp(u, 0.55, 1));
      parts.pump.position.z = back * 0.1;
      if (u > 0.4 && !c.ejected) { c.ejected = true; this.spawnCase(spec, true); }
    } else if (c.kind === 'bolt' && parts.bolt) {
      const up = smooth(ramp(u, 0, 0.2)) - smooth(ramp(u, 0.8, 1));
      const back = smooth(ramp(u, 0.2, 0.5)) - smooth(ramp(u, 0.55, 0.8));
      parts.bolt.rotation.z = -up * 1.2;
      parts.bolt.position.z = back * 0.07;
      parts.bolt.position.y = up * 0.012;
      if (u > 0.5 && !c.ejected) { c.ejected = true; this.spawnCase(spec); }
    }
    if (u >= 1) {
      this.cycle = null;
      if (parts.pump) parts.pump.position.z = 0;
      if (parts.bolt) { parts.bolt.rotation.z = 0; parts.bolt.position.set(0, 0, 0); }
    }
  }

  // ---------- recarga ----------
  // Linha do tempo da recarga com carregador (fração 0..1). A pistola termina ENGATILHANDO: a mão
  // esquerda passa por cima do ferrolho, puxa para trás e solta (ele bate para a frente).
  magTimeline(spec) {
    if (spec.slideGrab) return { grab: [0.1, 0.22], drop: [0.22, 0.36], belt: [0.26, 0.4], below: [0.4, 0.5], ins: [0.5, 0.62], reach: [0.64, 0.72], pull: [0.72, 0.8], release: [0.8, 0.83], back: [0.84, 0.96], held: [0.38, 0.6] };
    return { grab: [0.14, 0.3], drop: [0.3, 0.46], belt: [0.34, 0.5], below: [0.5, 0.62], ins: [0.62, 0.76], back: [0.8, 0.92], held: [0.5, 0.77] };
  }
  // Deslocamento da arma durante a recarga (relativo à empunhadura).
  reloadPose(spec, p) {
    const roll = smooth(ramp(p, 0, 0.16)) - smooth(ramp(p, 0.86, 1));
    const off = [0, 0, 0, 0, 0, 0];
    if (spec.reload === 'mag') {
      off[0] = -0.07 * roll; off[1] = 0.03 * roll; off[2] = 0.03 * roll;
      off[3] = 0.28 * roll; off[4] = 0.25 * roll; off[5] = -0.55 * roll;
      // empurrão ao encaixar
      const T = this.magTimeline(spec);
      const ins = Math.sin(Math.PI * ramp(p, T.ins[0] + 0.04, T.ins[1]));
      off[1] += -0.012 * ins; off[3] += -0.05 * ins;
      if (T.pull) { // engatilhar: a arma vem um pouco para perto e o ferrolho batendo dá um tranco para cima
        const rk = smooth(ramp(p, T.reach[0], T.reach[1])) - smooth(ramp(p, T.back[0], T.back[1]));
        // a pistola vira com o topo para a ESQUERDA (na direção da mão que engatilha) e vem para o meio;
        // antes ficava inclinada para a direita e o braço esquerdo tinha que cruzar por cima dela
        off[0] -= 0.05 * rk; off[1] -= 0.03 * rk; off[2] -= 0.05 * rk; off[3] -= 0.2 * rk; off[4] -= 0.2 * rk; off[5] += 0.8 * rk;
        const slam = Math.sin(Math.PI * ramp(p, T.release[0], T.release[1] + 0.05));
        off[3] -= 0.07 * slam; off[1] += 0.006 * slam;
      }
    } else if (spec.reload === 'revolver' && this.rev) {
      // deita a arma (tambor abre para cima/esquerda), cano para cima ao ejetar, para baixo ao
      // carregar (boca das câmaras de frente para a câmera) e um tranco de pulso ao fechar
      const r = this.rev, k = r.roll;
      off[0] = -0.08 * k; off[1] = 0.035 * k; off[2] = 0.04 * k;
      off[3] = 0.22 * k; off[4] = 0.28 * k; off[5] = -0.8 * k;
      off[3] += 0.75 * r.tilt; off[1] += 0.04 * r.tilt; off[5] += 0.25 * r.tilt; off[3] += Math.sin(this.time * 55) * 0.03 * r.push;
      off[3] -= 0.85 * r.load; off[5] += 0.15 * r.load; off[2] -= 0.02 * r.load; off[0] += 0.01 * r.load; off[1] += 0.045 * r.load;
      off[5] += 0.5 * r.flick; off[4] -= 0.12 * r.flick; off[1] += 0.015 * r.flick;
      if (r.twist) off[5] += 0.04 * r.twist;
    } else if (spec.reload === 'revolver') {
      off[0] = -0.07 * roll; off[1] = 0.03 * roll; off[2] = 0.03 * roll;
      off[3] = 0.28 * roll; off[4] = 0.25 * roll; off[5] = -0.75 * roll;
      const dump = smooth(ramp(p, 0.26, 0.4)) - smooth(ramp(p, 0.5, 0.58));
      off[3] += 0.55 * dump; off[5] += Math.sin(p * 60) * 0.06 * dump;
    } else if (spec.reload === 'shotgun') {
      // deita a escopeta de lado (barriga para a esquerda): a janela de carregar fica de frente
      // para a câmera e para a mão esquerda; volta a ficar de pé antes de bombear
      const st = this.shot;
      const lay = st ? (st.k === 'in' ? smooth(st.f) : st.k === 'shell' ? 1 : 1 - smooth(ramp(st.f, 0, 0.45))) : roll;
      // (gira em volta da coronha: ver reload.butt) cano para a esquerda e um pouco para baixo
      // quase só DEITA (gira no eixo do cano) e sobe um pouco: a coronha continua no ombro, fora da tela
      off[3] = 0.03 * lay; off[4] = 0.04 * lay; off[5] = -1.0 * lay;
      this._lift = [-0.045 * lay, 0.03 * lay, -0.04 * lay];
      if (st && st.k === 'shell') { // empurrão do cartucho entrando (a arma cede um pouco)
        const push = Math.sin(Math.PI * ramp(st.f, 0.5, 0.68));
        off[2] -= 0.008 * push; off[3] -= 0.025 * push;
      }
    }
    return { off, butt: spec.reload === 'shotgun', lift: spec.reload === 'shotgun' ? this._lift : null };
  }
  // Onde a mão esquerda deve estar durante a recarga (espaço do viewmodel).
  reloadHand(spec, p) {
    const qOpen = eulerQ([0.2, 0.0, 1.0]);
    const open = [0.35, 0.35, 0.35, 0.35];
    const grab = [0.75, 0.75, 0.75, 0.75];
    const rest = (extra) => this.weaponPoint(spec.magPoint, extra);
    const belt = BELT.clone();
    const mk = (pos, q = qOpen, c = open) => ({ p: pos, q, c });
    const mixH = (a, b, u) => ({ p: a.p.clone().lerp(b.p, u), q: a.q.clone().slerp(b.q, u), c: lerpArr(a.c, b.c, u) });
    const grip = this.gripHand(spec.gripL, null, 1);
    const gripPose = { p: grip.p, q: grip.q, c: [spec.gripL.c, spec.gripL.c, spec.gripL.c, spec.gripL.c] };

    if (spec.reload === 'mag') {
      const T = this.magTimeline(spec);
      const well = mk(rest(V(0, -0.04, 0.03)), qOpen, grab);
      const below = mk(rest(V(0, -0.16, 0.03)), qOpen, grab);
      const up = mk(rest(V(0, -0.015, 0.03)), qOpen, grab);
      const beltPose = mk(belt, qOpen, open);
      const seg = (a, b, r) => mixH(a, b, smooth(ramp(p, r[0], r[1])));
      if (p < T.grab[0]) return gripPose;
      if (p < T.grab[1]) return seg(gripPose, well, T.grab);
      if (p < T.belt[0]) return well;
      if (p < T.belt[1]) return seg(well, beltPose, T.belt);
      if (p < T.below[1]) return seg(beltPose, below, T.below);
      if (p < T.ins[1]) return seg(below, up, T.ins);
      if (T.pull) { // ENGATILHAR: por cima do ferrolho → puxa para trás → solta → volta para a empunhadura
        // mão por cima do ferrolho: a pegada de apoio de arma longa (buraco do punho ao longo do cano),
        // virada de cabeça para baixo — palma em cima do ferrolho, dedos fechando dos lados
        // Eixos da mão 3D: pulso na origem, dedos para -Z, palma para -Y. Girada -80° no eixo vertical da
        // arma: palma em cima do ferrolho, dedos para a DIREITA e o pulso à esquerda — o antebraço vai
        // direto para o ombro esquerdo (antes a mão chegava pela direita e o braço cruzava a arma).
        const sg = spec.slideGrab, qOver = eulerQ([0, -1.4, 0.25]);
        const at = (d, c) => { const h = this.gripHand({ p: sg, q: qOver }, d, 1); return { p: h.p, q: h.q, c }; };
        const shut = [0.82, 0.88, 0.88, 0.85];
        const over = at(V(0, 0.05, 0.01), open);
        const grabS = at(V(0, 0, 0), shut);
        const pulled = at(V(0, 0, 0.045), shut);
        const letGo = at(V(-0.01, 0.05, 0.06), open);
        if (p < T.reach[0]) return up;
        if (p < T.reach[1]) { const u = smooth(ramp(p, T.reach[0], T.reach[1])); return u < 0.6 ? mixH(up, over, u / 0.6) : mixH(over, grabS, (u - 0.6) / 0.4); }
        if (p < T.pull[1]) return seg(grabS, pulled, T.pull);
        if (p < T.release[1]) return seg(pulled, letGo, T.release);
        if (p < T.back[0]) return letGo;
        return seg(letGo, gripPose, T.back);
      }
      if (p < T.back[0]) return up;
      return seg(up, gripPose, T.back);
    }
    if (spec.reload === 'revolver' && this.rev && spec.parts.cyl) return this.revHand(spec, gripPose, mixH);
    if (spec.reload === 'revolver') {
      const drum = mk(rest(V(0, -0.075, 0.0)), qOpen, grab);
      const beltPose = mk(belt, qOpen, open);
      if (p < 0.12) return gripPose;
      if (p < 0.26) return mixH(gripPose, drum, smooth(ramp(p, 0.12, 0.26)));
      if (p < 0.5) return drum;
      if (p < 0.62) return mixH(drum, beltPose, smooth(ramp(p, 0.5, 0.62)));
      if (p < 0.78) return mixH(beltPose, drum, smooth(ramp(p, 0.62, 0.78)));
      if (p < 0.86) return drum;
      return mixH(drum, gripPose, smooth(ramp(p, 0.86, 0.96)));
    }
    // shotgun: por cartucho → cinto, por baixo da janela, encaixa e empurra para dentro do tubo, volta
    // (o último vai direto à bomba). A mão segue o CARTUCHO: a posição da raiz sai do ponto em que o
    // cartucho tem que estar (espaço da arma).
    const beltPose = mk(belt, qOpen, open);
    const pz = spec.parts && spec.parts.pump ? spec.parts.pump.position.z : 0;
    const onPump = this.gripHand(spec.gripL, V(0, 0, pz), 1), pumpPose = { p: onPump.p, q: onPump.q, c: gripPose.c };
    const hq = this.weaponRoot.quaternion.clone().multiply(Q_PORT);
    const holdShell = [0.22, 0.28, 0.4, 0.45]; // pinça leve: polegar e dedos seguram o cartucho pela base
    const shellAt = (pt) => {
      const target = this.weaponPoint(pt);
      return { p: target.sub(SHELL_IN_HAND.clone().applyQuaternion(hq)), q: hq.clone(), c: holdShell };
    };
    const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    const st = this.shot;
    if (!st) return mixH(beltPose, pumpPose, smooth(ramp(p, 0.74, 0.85)));
    if (st.k === 'in') return mixH(gripPose, beltPose, smooth(st.f));
    if (st.k === 'shell') {
      const f = st.f, P = SHELL_PATH;
      if (f < 0.34) return mixH(beltPose, shellAt(P.below), smooth(ramp(f, 0, 0.34)));            // pega no cinto e traz
      if (f < 0.5) return shellAt(lerp3(P.below, P.port, smooth(ramp(f, 0.34, 0.5))));           // encosta na janela
      if (f < 0.66) { const k = smooth(ramp(f, 0.5, 0.66)); const h = shellAt(lerp3(P.port, P.inside, k)); h.c = [0.3, 0.35, 0.4, 0.4]; return h; } // polegar empurra para dentro
      const done = shellAt(P.inside); done.c = [0.3, 0.35, 0.4, 0.4];
      return mixH(done, st.last ? pumpPose : beltPose, smooth(ramp(f, 0.66, 1)));
    }
    return pumpPose; // fechando: mão na bomba (e bombeia junto se estava vazia)
  }
  applyReloadParts(spec, parts, p, weight) {
    if (spec.reload === 'mag' && parts.mag) {
      // carregador: cai, some, reaparece entrando
      const T = this.magTimeline(spec);
      const drop = smooth(ramp(p, T.drop[0], T.drop[1]));
      const ins = smooth(ramp(p, T.ins[0], T.ins[1] + 0.01));
      const m = parts.mag;
      if (p < T.ins[0]) { m.visible = p < T.drop[1] && weight > 0.01; m.position.set(0.0, -0.32 * drop, 0.05 * drop); m.rotation.set(0.9 * drop, 0, 0.5 * drop); }
      else { m.visible = !(spec.magHidden && p > T.ins[1] + 0.02); m.position.set(0, -0.14 * (1 - ins), 0); m.rotation.set(0, 0, 0); }
      if (parts.slide && T.pull) { // ferrolho acompanha a mão para trás e bate para a frente ao soltar
        const back = p < T.pull[0] ? 0 : p < T.pull[1] ? smooth(ramp(p, T.pull[0], T.pull[1])) : 1 - ramp(p, T.release[0], T.release[0] + 0.012);
        parts.slide.position.z = Math.max(parts.slide.position.z, back * 0.045 * weight);
      } else if (parts.slide && spec.id === 'pistola') {
        const sl = Math.sin(Math.PI * ramp(p, 0.8, 0.92));
        parts.slide.position.z = Math.max(parts.slide.position.z, sl * 0.04);
      }
      if (parts.bolt && spec.boltAction && p > 0.78 && p < 0.96 && !this.cycle) {
        const u = ramp(p, 0.78, 0.96);
        const up = smooth(ramp(u, 0, 0.25)) - smooth(ramp(u, 0.75, 1));
        const back = smooth(ramp(u, 0.25, 0.5)) - smooth(ramp(u, 0.5, 0.75));
        parts.bolt.rotation.z = -up * 1.2; parts.bolt.position.z = back * 0.07; parts.bolt.position.y = up * 0.012;
      }
    } else if (spec.reload === 'revolver' && parts.drum && !parts.cyl) {
      const open = smooth(ramp(p, 0.2, 0.3)) - smooth(ramp(p, 0.8, 0.9));
      parts.drum.rotation.z = open * Math.PI * 2 * 1.5 + (p > 0.3 && p < 0.5 ? (p - 0.3) * 40 : 0);
      parts.drum.position.x = -0.045 * open;
    } else if (spec.reload === 'shotgun' && parts.pump) {
      const st = this.shot, sl = st ? (st.k === 'out' && st.pump ? ramp(st.f, 0.45, 0.98) : 0) : ramp(p, 0.86, 0.98);
      const back = smooth(ramp(sl, 0, 0.45)) - smooth(ramp(sl, 0.5, 1));
      parts.pump.position.z = back * 0.1;
    }
  }

  // ---------- revólver ----------
  debugRevPlan(p) {
    const mode = this.debug.revMode || 'speed', n = this.debug.revN || 2;
    let pl = this.revPlanDbg;
    if (!pl || pl.kind !== mode || pl.n0 !== n) {
      pl = mode === 'single'
        ? { kind: 'single', n, n0: n, intro: REV.intro, per: REV.per, outro: REV.close, prevLive: 6 - n }
        : { kind: 'speed', n: 6, n0: n, total: REV.speed, prevLive: 2 };
      if (mode === 'single') pl.total = pl.intro + n * pl.per + pl.outro;
      this.revPlanDbg = pl;
      for (let k = 0; k < 6; k++) this.cylSt[k] = (((k - this.cylIdx) % 6) + 6) % 6 < pl.prevLive ? 'L' : 's';
    }
    pl.t = p * pl.total;
    pl.mags = mode === 'single' ? pl.prevLive + clamp(Math.floor((pl.t - pl.intro) / pl.per - 0.5) + 1, 0, n) : (p >= REV.speedAt ? 6 : 0);
    return pl;
  }
  // Tambor: gira até a câmara da vez, abre no braço, extrator empurra, e mostra em cada câmara
  // bala, estojo vazio ou nada (a câmara `idx` está embaixo do cão; as seguintes ainda vão disparar).
  // Depois de cada tiro: o cão já caiu; o polegar sobe, puxa o cão para trás (o tambor gira junto,
  // como num revólver de verdade) e volta para o cabo. debug.cockU congela a animação (0..1).
  tickCock(dt) {
    const c = this.cock;
    let u = this.debug.cockU != null ? this.debug.cockU : null;
    if (u == null && c) { c.t += dt; u = c.t / COCK.dur; if (u >= 1) { this.cock = null; u = null; } }
    if (u == null) { this.cockThumb = 0; this.cockPull = 1; return; }
    this.cockThumb = smooth(ramp(u, 0.1, 0.36)) - smooth(ramp(u, 0.82, 1));
    this.cockPull = smooth(ramp(u, 0.4, 0.78));                       // 0 = cão caído, 1 = engatilhado
  }
  updateCylinder(dt, cyl, hammer) {
    const r = this.rev, target = -(this.cylIdx - 1 + (this.cockPull ?? 1)) * Math.PI / 3;
    if (hammer) hammer.rotation.x = COCK.fall * (1 - (this.cockPull ?? 1));
    this.cylAng += (target - this.cylAng) * Math.min(1, dt * 28);
    cyl.spin.rotation.z = this.cylAng;
    cyl.crane.rotation.z = r ? r.open * cyl.open : 0;
    cyl.star.position.z = r ? r.push * 0.019 : 0;
    const mags = this.revMags != null ? this.revMags : 6, st = this.cylSt;
    const offOf = (k) => (((k - this.cylIdx) % 6) + 6) % 6;
    if (r) this._revLast = r;
    else if (this._revLast) { // recarga acabou: as balas ficam nas próximas câmaras; o que foi ejetado sumiu
      const ej = this._revLast.ejected;
      for (let k = 0; k < 6; k++) st[k] = offOf(k) < mags ? 'L' : ej ? '.' : st[k];
      this._revLast = null;
    }
    if (!r) { // pente mudou por fora (admin, troca de arma): as balas ficam nas próximas câmaras
      let n = 0; for (const x of st) if (x === 'L') n++;
      if (n !== mags) for (let k = 0; k < 6; k++) st[k] = offOf(k) < mags ? 'L' : st[k] === 'L' ? '.' : st[k];
    }
    for (let k = 0; k < 6; k++) {
      const c = cyl.chambers[k];
      const x = r && r.ejected ? (offOf(k) < mags ? 'L' : '.') : st[k];
      c.live.visible = x === 'L'; c.spent.visible = x === 's';
    }
  }
  // Quedas: estojos (e as balas boas, no speedloader) ao ejetar; o speedloader vazio ao soltar.
  revDrops(cyl) {
    const r = this.rev;
    if (r && r.ejected && !this._revEj) {
      const up = V(0, 0, 1).applyQuaternion(cyl.spin.getWorldQuaternion(new THREE.Quaternion()));
      for (let k = 0; k < 6; k++) {
        const x = this.cylSt[k], live = x === 'L';
        if (x === '.' || (r.mode === 'single' && live)) continue; // bala a bala: as boas ficam no tambor
        const src = live ? cyl.chambers[k].live : cyl.chambers[k].spent;
        const m = buildRevolverRound(!live);
        src.getWorldPosition(m.position); src.getWorldQuaternion(m.quaternion);
        this.group.add(m);
        this.cases.push({
          mesh: m, life: 1.1,
          vel: up.clone().multiplyScalar(0.25 + Math.random() * 0.3).add(V((Math.random() - 0.5) * 0.25, -0.15 - Math.random() * 0.2, (Math.random() - 0.5) * 0.2)),
          spin: V((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
        });
      }
    }
    if (r && r.dropped && !this._revDrop && this.heldLoader.parent) {
      const m = buildSpeedloader(); for (const rd of m.rounds) rd.visible = false;
      this.heldLoader.getWorldPosition(m.group.position); this.heldLoader.getWorldQuaternion(m.group.quaternion);
      this.group.add(m.group);
      this.cases.push({ mesh: m.group, life: 1.0, vel: V(-0.25, -0.2, 0.1), spin: V(4, 1, 6) });
    }
    this._revEj = !!(r && r.ejected); this._revDrop = !!(r && r.dropped);
  }
  // Mão esquerda na recarga do revólver: segue as poses da linha do tempo (revTimeline.keys).
  revHand(spec, gripPose, mixH) {
    const r = this.rev, cyl = spec.parts.cyl, wq = this.weaponRoot.quaternion;
    const axis = V(0, 0, 1).applyQuaternion(wq);                       // eixo do tambor (para trás)
    const h = this.hands[1], go = h && h.gripOff ? [-h.gripOff[0], h.gripOff[1], h.gripOff[2]] : [0, 0.03, 0.07];
    const wrapAt = (pt, q, c) => { const hq = wq.clone().multiply(q); return { p: V(...go).applyQuaternion(hq).add(pt), q: hq, c }; };
    const placeAt = (pt, inHand, q, c) => { const hq = wq.clone().multiply(q); return { p: pt.clone().sub(inHand.clone().applyQuaternion(hq)), q: hq, c }; };
    const holdAt = (pt, inHand, c) => placeAt(pt, inHand, Q_LOAD, c);
    const center = cyl.spin.getWorldPosition(V());
    const down = V(0, -1, 0).applyQuaternion(wq), right = V(1, 0, 0).applyQuaternion(wq);
    const chamberPt = (ch) => {
      const k = (((this.cylIdx + ch) % 6) + 6) % 6;
      return cyl.chambers[k].live.getWorldPosition(V());
    };
    const rimPlane = cyl.spin.localToWorld(V(0, 0, cyl.L / 2 + ROUND.rimT));
    const pinch = [0.42, 0.5, 0.62, 0.66], loaderGrip = [0.55, 0.6, 0.66, 0.7];
    const pose = (name, ch) => {
      switch (name) {
        case 'grip': return gripPose;
        case 'cradle': return wrapAt(center.clone().addScaledVector(down, 0.03).addScaledVector(right, 0.004), Q_CRADLE, [0.5, 0.55, 0.6, 0.6]);
        case 'rod': { const head = cyl.star.localToWorld(V(0, 0, -cyl.L / 2 - 0.05)); return placeAt(head, PALM, Q_PUSH, [0.35, 0.35, 0.4, 0.4]); }
        case 'belt': return { p: BELT.clone(), q: wq.clone().multiply(Q_LOAD), c: pinch };
        case 'rBehind': return holdAt(chamberPt(ch).addScaledVector(axis, 0.04), ROUND_IN_HAND, pinch);
        case 'rIn': return holdAt(chamberPt(ch), ROUND_IN_HAND, pinch);
        case 'lBehind': return holdAt(rimPlane.clone().addScaledVector(axis, 0.05), LOADER_IN_HAND, loaderGrip);
        case 'lIn': return holdAt(rimPlane, LOADER_IN_HAND, loaderGrip);
        case 'lAway': return holdAt(rimPlane.clone().addScaledVector(axis, 0.05).addScaledVector(right, -0.07), LOADER_IN_HAND, [0.4, 0.45, 0.5, 0.5]);
        default: return gripPose;
      }
    };
    // speedloader: gira junto com o tambor para as balas casarem com as câmaras
    const sq = cyl.spin.getWorldQuaternion(new THREE.Quaternion());
    this._loaderQ = wq.clone().multiply(Q_LOAD).invert().multiply(sq);
    const keys = r.keys, u = clamp(this.revU(), 0, 1);
    for (let i = 0; i < keys.length - 1; i++) {
      if (u < keys[i + 1][0]) {
        const a = pose(keys[i][1], keys[i][2]), b = pose(keys[i + 1][1], keys[i + 1][2]);
        const k = smooth(ramp(u, keys[i][0], keys[i + 1][0]));
        return mixH(a, b, k);
      }
    }
    return pose(keys[keys.length - 1][1], keys[keys.length - 1][2]);
  }
  revU() {
    const cb = this.G.combat, pl = this.debug.reloadP != null ? this.revPlanDbg : cb.reloadPlan;
    return pl ? pl.t / pl.total : 1;
  }

  updateHeldItems(spec, reloadP, wt) {
    for (const item of this.heldItems) item.visible = false;
    if (this.heal && wt.heal > 0.3) {
      (this.heal.item === 'kit' ? this.heldKit : this.heldBandage).visible = true;
    }
    if (!spec || reloadP < 0 || wt.reload < 0.1) return;
    const p = reloadP;
    if (spec.reload === 'mag') { const T = this.magTimeline(spec); if (p > T.held[0] && p < T.held[1]) this.heldMag.visible = true; }
    else if (spec.reload === 'revolver' && this.rev) {
      const r = this.rev;
      this.heldRound.visible = !!r.roundHeld;
      if (r.loaderHeld) {
        this.heldLoader.visible = true;
        this.heldSpeed.rounds.forEach((rd, k) => { rd.visible = !r.loaded && (((k - this.cylIdx) % 6) + 6) % 6 < r.n; }); // só as balas que tinha no bolso
        if (this._loaderQ) this.heldLoader.quaternion.copy(this._loaderQ);
      }
    }
    else if (spec.reload === 'shotgun' && this.shot && this.shot.k === 'shell') {
      this.heldShell.visible = this.shot.f > 0.06 && this.shot.f < 0.62; // cartucho na mão até sumir dentro do tubo
    }
  }

  // ---------- poses que substituem as mãos ----------
  applyOverrides(hands, dt, t, spec) {
    const wt = this.w;
    const mix = (h, p, q, c, k) => {
      if (k <= 0.001) return;
      h.p = h.p.clone().lerp(p, k); h.q = h.q.clone().slerp(q, k);
      if (c) h.c = lerpArr(h.c, c, k);
    };
    const bob = Math.sin(this.bobPhase) * 0.01 * this.bobAmp;

    // carregando uma peça (construção): duas mãos à frente
    if (wt.carry > 0.001) {
      const sway = this.sway.x * 0.5;
      mix(hands[0], V(0.2 + bob + sway, -0.13, -0.4), eulerQ([-0.15, 0.25, -0.5]), [0.65, 0.65, 0.65, 0.65], wt.carry);
      mix(hands[1], V(-0.2 + bob + sway, -0.13, -0.4), eulerQ(mirrorEuler([-0.15, 0.25, -0.5])), [0.65, 0.65, 0.65, 0.65], wt.carry);
    }
    // nadando: nado de peito andando, "pedalando a água" parado (mistura pela velocidade)
    if (wt.swim > 0.001) {
      const sp = clamp((this.speedNow || 0) / CFG.swim, 0, 1);
      this.swimMove = approach(this.swimMove || 0, sp > 0.25 ? 1 : 0, dt * 2.5);
      const m = this.swimMove;
      this.swimPhase = (this.swimPhase + dt * (0.45 + 0.4 * sp) * (m > 0.05 ? 1 : 0)) % 1;   // ciclos por segundo
      this.treadT = (this.treadT || 0) + dt;
      const u = this.swimPhase, tt = this.treadT;
      for (let i = 0; i < 2; i++) {
        const sd = i === 0 ? 1 : -1;
        // braçada (mão direita): [x, y, z, rx, ry, rz]; a esquerda é espelhada
        const st = sampleKeys(SWIM_STROKE, (u + i * 0.02) % 1);
        // pedalando: mãos baixas na frente, abanando de leve com as palmas para baixo
        const sc = Math.sin(tt * 2.4 + i * 0.6);
        const tr = [0.2 + 0.05 * sc, -0.26 + 0.015 * Math.cos(tt * 4.8), -0.46, -0.2, 0, 0.45 * sc];
        const f = lerpArr(tr, st, m);
        const rr = [f[3], f[4], f[5]];
        const curl = lerp(0.12, sampleCurl(u), m);
        mix(hands[i], V(sd * f[0], f[1], f[2]), eulerQ(i === 0 ? rr : mirrorEuler(rr)), [curl, curl, curl, curl], wt.swim);
      }
      // cabeça sobe na puxada e afunda um pouco no deslize; boia de leve quando parado
      const pull = Math.sin(clamp((u - 0.28) / 0.5, 0, 1) * Math.PI);
      this.swimCam = {
        y: lerp(0.018 * Math.sin(tt * 2.1), 0.07 * pull - 0.03, m) * wt.swim,
        pitch: lerp(0.01 * Math.sin(tt * 2.1 + 1), -0.05 * pull + 0.025, m) * wt.swim,
        roll: lerp(0.012 * Math.sin(tt * 1.3), 0.008 * Math.sin(u * Math.PI * 2), m) * wt.swim,
      };
    } else this.swimCam = null;
    // escalando / pulando uma borda
    if (wt.mantle > 0.001) {
      const u = this.mantleU;
      const reach = smooth(ramp(u, 0, 0.35)), push = smooth(ramp(u, 0.35, 0.95));
      for (let i = 0; i < 2; i++) {
        const sd = i === 0 ? 1 : -1;
        const off = i === 0 ? 0 : 0.06; // mãos levemente defasadas
        const y = lerp(-0.2, 0.0, reach) + (-0.5 - 0.0) * push + off * 0;
        const z = lerp(-0.4, -0.55, reach) + 0.28 * push;
        const rr = [lerp(0.2, 1.35, reach) - push * 0.9, sd * -0.12, sd * 0.1];
        mix(hands[i], V(sd * 0.2, y, z), eulerQ(i === 0 ? rr : mirrorEuler(rr)), [0.2, 0.25, 0.25, 0.25], wt.mantle);
      }
    }
    // usando bandagem / kit médico
    if (wt.heal > 0.001 && this.heal) {
      const ph = this.heal.t, k = wt.heal;
      const kit = this.heal.item === 'kit';
      const circle = ph * (kit ? 7 : 12);
      mix(hands[1], V(-0.085, -0.2 + Math.sin(ph * 5) * 0.004, -0.36), eulerQ([0.7, 0.4, 0.75]), [0.5, 0.5, 0.5, 0.5], k);
      const rp = kit
        ? V(0.05 + Math.sin(circle) * 0.012, -0.2 + Math.cos(circle * 0.5) * 0.02, -0.34)
        : V(0.06 + Math.sin(circle) * 0.045, -0.22 + Math.cos(circle) * 0.02, -0.36 - Math.cos(circle) * 0.015);
      mix(hands[0], rp, eulerQ([0.6, -0.5, -0.9]), [0.5, 0.55, 0.55, 0.55], k);
    }
    // alcançando (abrir caixa / mastro)
    if (wt.reach > 0.001) {
      const k = wt.reach;
      mix(hands[0], V(0.1, -0.1, -0.5), eulerQ([0.1, 0.1, -0.1]), [0.1, 0.1, 0.1, 0.1], k);
    }
  }

  // Luvas da 1ª pessoa com a cor escolhida para a pílula.
  // Troca as mãos de luva pelas mãos 3D realistas (quando o GLB termina de carregar).
  upgradeHands(build) {
    for (let i = 0; i < 2; i++) {
      const old = this.hands[i], nh = build(i === 1, MAT.gloveReal);
      if (!nh) return;
      for (const item of this.heldItems) if (item.parent === old.root) nh.root.add(item);
      nh.root.position.copy(old.root.position); nh.root.quaternion.copy(old.root.quaternion);
      this.group.remove(old.root); this.group.add(nh.root);
      this.hands[i] = nh;
      this.arms[i].setHose(nh.armR); // luva de desenho: braço vira mangueira fina do mesmo raio do modelo
    }
  }
  setGloveColor(pill) {
    setGloveColor(PILL_COLORS[sanitizePill(pill).gloves].hex);
  }

  // ---------- desenho ----------
  render(renderer) {
    if (!this.active || this.G.player.dead || (this.G.naval && this.G.naval.manning)) return;
    const r = renderer;
    r.autoClear = false;
    r.clearDepth();
    r.render(this.scene, this.camera);
    r.autoClear = true;
  }
}
