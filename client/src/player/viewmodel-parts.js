// Peças visuais da 1ª pessoa: mãos articuladas, braços com IK de dois ossos e os modelos
// detalhados de cada arma. Tudo aqui vive na cena do viewmodel (só o jogador local vê).
//
// Convenção dos modelos de arma: origem perto da empunhadura, cano apontando para -Z,
// +Y para cima, +X para a direita do atirador.
import * as THREE from '../three.js';
import { woodTexture, woodBump, metalTexture, repeated } from '../world/textures.js';
import { gunModel } from './gunmodels.js';

const std = (color, roughness = 0.9, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
// madeira com veios e relevo; metal com leve desgaste
const woodMat = (color) => std(color, 0.82, 0, { map: repeated(woodTexture(), 4), bumpMap: repeated(woodBump(), 4), bumpScale: 0.6 });
const metalMat = (color, roughness, metalness) => std(color, roughness, metalness, { map: repeated(metalTexture(), 3) });

export const MAT = {
  skin: std(0xb97251, 0.86),
  glove: new THREE.MeshPhysicalMaterial({ color: 0xd3202b, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.35 }),
  tube: new THREE.MeshStandardMaterial({ color: 0x2b2220, roughness: 0.6 }),
  gloveSeam: new THREE.MeshStandardMaterial({ color: 0x821319, roughness: 0.7 }),
  rdGlass: new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: 0.02, metalness: 0.5, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }),
  rdCoat: new THREE.ShaderMaterial({ // tom azul/âmbar só nas bordas do vidro (como lente com tratamento)
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { vec2 q = abs(vUv - 0.5) * 2.0; float e = smoothstep(0.72, 1.0, max(q.x, q.y)); gl_FragColor = vec4(mix(vec3(0.35, 0.75, 1.0), vec3(1.0, 0.7, 0.3), vUv.y), e * 0.22); }',
  }),
  rdDot: new THREE.MeshBasicMaterial({ color: 0xff2414, toneMapped: false, depthTest: false, depthWrite: false, transparent: true }),
  rdGlow: new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false }),
  rdHalo: new THREE.MeshBasicMaterial({ color: 0xff4a2a, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false }),
  skinDark: std(0x9c5b3e, 0.9),
  nail: std(0xd8b79c, 0.7),
  strap: std(0x583a28, 0.92),
  wrap: std(0xd0b99a, 0.97),
  cloth: std(0x8a7a5a, 0.98),
  wood: woodMat(0x8a6236),
  woodDark: woodMat(0x5a3d26),
  woodLight: woodMat(0xb08a55),
  steel: std(0xc4c8c6, 0.32, 0.75),
  iron: metalMat(0x8a9093, 0.5, 0.55),
  black: std(0x24282c, 0.42, 0.45),
  blued: std(0x353d47, 0.35, 0.6),
  rust: metalMat(0x8a5a3a, 0.9, 0.2),
  tape: std(0x9a9a98, 0.75, 0.05),
  red2: std(0xc0392b, 0.6),
  brass: std(0xb58d4a, 0.5, 0.5),
  leather: std(0x3d2716, 0.82, 0),
  red: std(0xb03a2e, 0.8),
  white: std(0xe8e4da, 0.9),
  glass: new THREE.MeshStandardMaterial({ color: 0x6fa0b5, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.55 }),
};

// ---------- helpers de geometria ----------
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};
// Cilindro com eixo em Z. rFront = raio da ponta -Z, rBack = raio da ponta +Z.
const cylZ = (rFront, rBack, len, mat, x = 0, y = 0, z = 0, seg = 8) => {
  const g = new THREE.CylinderGeometry(rBack, rFront, len, Math.max(seg, 16));
  g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  return m;
};
const cylY = (r, len, mat, x = 0, y = 0, z = 0, seg = 8) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, Math.max(seg, 12)), mat);
  m.position.set(x, y, z);
  return m;
};
// Silhueta lateral extrudada. pontos = [[frente, cima], ...]; espessura em X.
function profile(points, depth, mat, x = 0, y = 0, z = 0) {
  const shape = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));
  const bev = Math.min(0.003, depth * 0.18); // cantos chanfrados: pegam luz e parecem peças de verdade
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, steps: 1 });
  geo.translate(0, 0, bev);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i), sy = pos.getY(i), sz = pos.getZ(i);
    pos.setXYZ(i, sz - depth / 2, sy, -sx); // u -> -Z, extrusão -> X (rotação própria)
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const add = (parent, ...children) => { for (const c of children) parent.add(c); return parent; };

// ---------- mão ----------
const FINGERS = [
  { x: -0.032, len: [0.040, 0.028, 0.022], r: 0.0105 }, // indicador (lado do polegar = -X)
  { x: -0.011, len: [0.044, 0.030, 0.022], r: 0.0108 },
  { x: 0.011, len: [0.040, 0.028, 0.020], r: 0.0104 },
  { x: 0.032, len: [0.032, 0.022, 0.018], r: 0.0098 },
];
const capsuleZ = (r, len, mat) => {
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 2), 2, 6);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, -len / 2);
  return new THREE.Mesh(g, mat);
};

// Mão enluvada da pílula: formato humano, mas gordinha e arredondada (luva de desenho animado),
// na cor das luvas escolhidas. Mesma articulação da mão antiga: origem no punho, dedos para -Z,
// palma para -Y, polegar em -X (mão direita); setPose(c, t) dobra dedos e polegar.
const GLOVE_FINGERS = [
  { x: -0.03, len: [0.036, 0.026, 0.022], r: 0.0148 },
  { x: -0.0095, len: [0.04, 0.028, 0.022], r: 0.0152 },
  { x: 0.011, len: [0.037, 0.026, 0.02], r: 0.0148 },
  { x: 0.031, len: [0.03, 0.021, 0.018], r: 0.0138 },
];
const roundZ = (r, len, mat) => {
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 2), 6, 14);
  g.rotateX(Math.PI / 2); g.translate(0, 0, -len / 2);
  return new THREE.Mesh(g, mat);
};
export function buildHand(mirror = false) {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  if (mirror) inner.scale.x = -1;
  root.add(inner);
  // palma = esfera achatada (dorso redondo), base dos dedos e o punho da luva
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), MAT.glove);
  palm.scale.set(1.0, 0.52, 1.0); palm.position.set(0, 0.002, -0.05);
  const knuckles = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.06, 6, 14), MAT.glove);
  knuckles.rotation.z = Math.PI / 2; knuckles.position.set(0, 0.0, -0.088);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.046, 0.042, 22), MAT.glove);
  cuff.rotation.x = Math.PI / 2; cuff.position.z = 0.004;
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 8, 24), MAT.glove); roll.position.z = 0.026;
  for (const x of [-0.016, 0, 0.016]) { // costuras no dorso
    const seam = new THREE.Mesh(new THREE.CapsuleGeometry(0.0022, 0.03, 2, 6), MAT.gloveSeam);
    seam.rotation.x = Math.PI / 2; seam.position.set(x, 0.026, -0.05); inner.add(seam);
  }
  add(inner, palm, knuckles, cuff, roll);
  const fingers = GLOVE_FINGERS.map((f) => {
    const base = new THREE.Group(); base.position.set(f.x, -0.002, -0.09);
    base.add(roundZ(f.r, f.len[0], MAT.glove));
    const j2 = new THREE.Group(); j2.position.z = -f.len[0]; base.add(j2);
    j2.add(roundZ(f.r * 0.97, f.len[1], MAT.glove));
    const j3 = new THREE.Group(); j3.position.z = -f.len[1]; j2.add(j3);
    j3.add(roundZ(f.r * 0.95, f.len[2], MAT.glove));
    inner.add(base);
    return { base, j2, j3 };
  });
  const tBase = new THREE.Group(); tBase.position.set(-0.042, -0.006, -0.035);
  tBase.add(roundZ(0.0165, 0.042, MAT.glove));
  const tJ = new THREE.Group(); tJ.position.z = -0.042; tBase.add(tJ);
  tJ.add(roundZ(0.0155, 0.032, MAT.glove));
  inner.add(tBase);
  const setPose = (c, t) => {
    for (let i = 0; i < 4; i++) {
      const k = c[i], f = fingers[i];
      f.base.rotation.x = -k * 1.2; f.j2.rotation.x = -k * 1.4; f.j3.rotation.x = -k * 0.9;
    }
    tBase.rotation.set(t[1], t[0], 0); tJ.rotation.x = -t[2];
  };
  setPose([0.3, 0.3, 0.3, 0.3], [0.5, -0.2, 0.3]);
  return { root, setPose };
}

// Cor da luva (vem da personalização da pílula).
// luva "realista" (formato da mão 3D): mesma cor, couro com relevo do modelo
MAT.gloveReal = new THREE.MeshPhysicalMaterial({ color: 0xd3202b, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.4, sheenRoughness: 0.6 });
export function setGloveColor(hex) {
  MAT.glove.color.setHex(hex);
  MAT.gloveReal.color.setHex(hex);
  MAT.gloveSeam.color.setHex(hex).multiplyScalar(0.62); // costura um tom mais escuro
}

// ---------- braço com IK de dois ossos ----------
const ARM = { upper: 0.36, fore: 0.33 };
const _d = new THREE.Vector3(), _dir = new THREE.Vector3(), _pp = new THREE.Vector3();
const _e = new THREE.Vector3();

const WRIST_MAX = 0.8; // ~45°: dobra máxima do pulso antes de o cotovelo acompanhar
const HOSE_WRIST = 0.5; // ~30°: dobra máxima do pulso no braço de mangueira (o resto vai para o cotovelo)
const _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
// Braço LISO: um tubo só (sem emenda nem bolinha no cotovelo) que se dobra numa curva arredondada.
// A linha central sai do ombro, faz uma curva suave no cotovelo e vai até o pulso; a espessura afina
// do ombro para o pulso com um leve volume no antebraço. Os vértices são refeitos a cada quadro (é
// pouca coisa: ~650 vértices por braço) com referencial "transportado" ao longo da curva (sem torcer).
const ARM_RAD = 18, ARM_LEN = 40, ELBOW_R = 0.075;
function armRadius(u, uE) { // u: 0 ombro → 1 pulso; uE: onde fica o cotovelo
  if (u < uE) { const k = u / uE; return 0.0235 - 0.004 * k + 0.0012 * Math.sin(k * Math.PI); } // braço: afina até o cotovelo
  const k = (u - uE) / (1 - uE);
  return 0.0195 + 0.0022 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k) - 0.0035 * k; // antebraço: volume perto do cotovelo, afina no pulso
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _bn = new THREE.Vector3(), _pt = new THREE.Vector3();
export function buildArm() {
  const root = new THREE.Group();
  const nV = (ARM_LEN + 1) * (ARM_RAD + 1);
  const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), idx = [];
  for (let i = 0; i < ARM_LEN; i++) for (let j = 0; j < ARM_RAD; j++) {
    const a = i * (ARM_RAD + 1) + j, b = a + ARM_RAD + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, MAT.tube);
  mesh.frustumCulled = false;
  root.add(mesh);
  const C = Array.from({ length: ARM_LEN + 1 }, () => new THREE.Vector3());
  let hose = 0; // > 0: braço de mangueira (desenho animado), raio constante do ombro ao pulso

  // linha central: reta ombro→A, curva (Bézier quadrática A–cotovelo–B), reta B→pulso
  function centerline(S, E, W) {
    const l1 = S.distanceTo(E), l2 = E.distanceTo(W);
    const r = Math.min(ELBOW_R, l1 * 0.45, l2 * 0.45);
    _a.subVectors(S, E).normalize().multiplyScalar(r).add(E); // A: um pouco antes do cotovelo
    _b.subVectors(W, E).normalize().multiplyScalar(r).add(E); // B: um pouco depois
    const s1 = l1 - r, s2 = l2 - r, sb = r * 1.6, tot = s1 + sb + s2;
    for (let i = 0; i <= ARM_LEN; i++) {
      const d = (i / ARM_LEN) * tot;
      if (d <= s1) C[i].lerpVectors(S, _a, s1 > 0 ? d / s1 : 1);
      else if (d <= s1 + sb) {
        const k = (d - s1) / sb, m = 1 - k;
        C[i].copy(_a).multiplyScalar(m * m).addScaledVector(E, 2 * m * k).addScaledVector(_b, k * k);
      } else C[i].lerpVectors(_b, W, s2 > 0 ? (d - s1 - sb) / s2 : 1);
    }
    return (s1 + sb * 0.5) / tot; // posição (0..1) do cotovelo ao longo do braço
  }
  function deform(S, E, W, pole) { skin(centerline(S, E, W), pole); }
  // Mangueira (braço de desenho): curva cúbica do ombro até DENTRO da luva, chegando na direção do
  // antebraço da mão (back) — a luva sempre continua a linha do braço, sem "pulso quebrado"; o
  // cotovelo do IK só diz para que lado o braço faz a barriga.
  // Antes a mangueira saía da luva na direção da mão e fazia a curva logo depois do punho: quando a
  // mão apontava para longe do ombro (guarda do martelo, escopeta, mão de apoio) aparecia um "pulso
  // quebrado". Agora: um ANTEBRAÇO RETO sai do punho, no máximo HOSE_WRIST fora da linha da mão
  // (o resto da dobra vai para o cotovelo), e a curva arredondada fica no cotovelo, longe da luva.
  function hoseLine(S, E, W, back, pole) {
    // direção do antebraço: a da mão, girada para o ombro só o que passar do limite do pulso
    _d.subVectors(S, W).normalize();
    _n.copy(back);
    const ang = back.angleTo(_d);
    if (ang > HOSE_WRIST) {
      _q2.setFromUnitVectors(back, _d);
      _n.applyQuaternion(_q3.identity().slerp(_q2, (ang - HOSE_WRIST) / ang));
    }
    const dist = S.distanceTo(W);
    const fl = Math.min(0.2, dist * 0.5); // comprimento do antebraço reto
    _e.copy(W).addScaledVector(_n, fl);   // cotovelo
    // braço: cúbica ombro → cotovelo, chegando alinhada com o antebraço (cotovelo redondo) e com
    // uma leve barriga para o lado do cotovelo do IK (pole)
    const ue = _e.distanceTo(S);
    _a.copy(S).lerp(_e, 0.35).addScaledVector(pole, 0.03);
    _b.copy(_e).addScaledVector(_n, Math.min(0.09, ue * 0.45));
    _t.copy(W).addScaledVector(back, -0.03); // ponta escondida dentro da luva
    // distribui os anéis pelo comprimento (curva do braço + antebraço reto + pedacinho na luva)
    const lA = ue * 1.15, lF = fl, lG = 0.03, tot = lA + lF + lG;
    for (let i = 0; i <= ARM_LEN; i++) {
      const d = (i / ARM_LEN) * tot;
      if (d <= lA) {
        const u = d / lA, m = 1 - u;
        C[i].copy(S).multiplyScalar(m * m * m).addScaledVector(_a, 3 * m * m * u).addScaledVector(_b, 3 * m * u * u).addScaledVector(_e, u * u * u);
      } else if (d <= lA + lF) C[i].lerpVectors(_e, W, (d - lA) / lF);
      else C[i].lerpVectors(W, _t, (d - lA - lF) / lG);
    }
  }
  function skin(uE, pole) {
    // referencial inicial: normal apontando para o lado do cotovelo (pole), depois transportado
    _t.subVectors(C[1], C[0]).normalize();
    _n.copy(pole).addScaledVector(_t, -pole.dot(_t));
    if (_n.lengthSq() < 1e-6) _n.set(0, 1, 0).addScaledVector(_t, -_t.y);
    _n.normalize();
    let k = 0;
    for (let i = 0; i <= ARM_LEN; i++) {
      const prev = C[Math.max(0, i - 1)], next = C[Math.min(ARM_LEN, i + 1)];
      _pt.subVectors(next, prev).normalize();
      _n.addScaledVector(_pt, -_n.dot(_pt)).normalize(); // transporte paralelo (sem torção)
      _bn.crossVectors(_pt, _n);
      const rad = hose ? hose * (1.06 - 0.06 * i / ARM_LEN) : armRadius(i / ARM_LEN, uE), c = C[i];
      for (let j = 0; j <= ARM_RAD; j++) {
        const ang = (j / ARM_RAD) * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
        const nx = _n.x * cs + _bn.x * sn, ny = _n.y * cs + _bn.y * sn, nz = _n.z * cs + _bn.z * sn;
        nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
        pos[k] = c.x + nx * rad; pos[k + 1] = c.y + ny * rad; pos[k + 2] = c.z + nz * rad;
        k += 3;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
  }

  // S = ombro, W = punho (ambos no espaço do viewmodel), pole = para onde o cotovelo aponta.
  // back (opcional) = direção "para trás" da mão (do pulso para o antebraço). O pulso de verdade
  // dobra no máximo ~45°: se o cotovelo do IK deixasse um ângulo maior (pulso "quebrado"), ele gira
  // até o antebraço seguir a linha da mão; o braço de cima absorve a diferença (fica quase fora da tela).
  function solve(S, W, pole, back = null) {
    _dir.subVectors(W, S);
    const dist = _dir.length();
    _dir.multiplyScalar(1 / Math.max(dist, 1e-4));
    const a = ARM.upper, b = ARM.fore;
    const L = THREE.MathUtils.clamp(dist, Math.abs(a - b) + 0.01, a + b - 0.004);
    const x = (a * a - b * b + L * L) / (2 * L);
    const h = Math.sqrt(Math.max(a * a - x * x, 0));
    _pp.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
    if (_pp.lengthSq() < 1e-6) _pp.set(0, -1, 0);
    _pp.normalize();
    _e.copy(S).addScaledVector(_dir, x).addScaledVector(_pp, h);
    if (hose && back) { hoseLine(S, _e, W, back, _pp); skin(0.5, _pp); return; }
    if (back) {
      _d.subVectors(_e, W).normalize();
      const ang = _d.angleTo(back);
      if (ang > WRIST_MAX) {
        _q2.setFromUnitVectors(_d, back);
        const k = (ang - WRIST_MAX) / ang;
        _d.applyQuaternion(_q3.identity().slerp(_q2, k));
        _e.copy(W).addScaledVector(_d, b);
      }
    }
    // o tubo entra um pouquinho na luva (não aparece fresta no pulso)
    _d.subVectors(W, _e).normalize();
    _bn.copy(W).addScaledVector(_d, 0.02);
    deform(S, _e, _bn, _pp);
  }
  return { root, solve, setHose(r) { hose = r || 0; } };
}

// Pistola de PEDERNEIRA (mão esquerda no corpo a corpo): cano longo de ferro, fuste e coronha de madeira
// curvada com bico de latão e o fecho de pederneira do lado. Mesma convenção das armas: cano para -Z.
// grip = pegada da mão ESQUERDA (espelhada da pistola da direita).
export function buildFlintlock() {
  const g = new THREE.Group();
  add(g,
    cylZ(0.0105, 0.0125, 0.27, MAT.iron, 0, 0, -0.125, 12),   // cano
    cylZ(0.015, 0.015, 0.014, MAT.brass, 0, 0, -0.258, 12),   // boca de latão
    cylZ(0.0145, 0.0145, 0.012, MAT.brass, 0, 0, -0.13, 12),  // abraçadeira
    box(0.026, 0.024, 0.2, MAT.woodDark, 0, -0.016, -0.085),   // fuste sob o cano
    box(0.006, 0.022, 0.055, MAT.iron, 0.015, 0.002, 0.025),   // fecho
  );
  const grip = box(0.028, 0.105, 0.036, MAT.woodDark, 0, -0.068, 0.07); grip.rotation.x = -0.42; g.add(grip); // coronha inclinada para trás
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), MAT.brass); cap.position.set(0, -0.116, 0.093); cap.scale.set(1, 0.8, 1.2); g.add(cap);
  const cock = box(0.006, 0.03, 0.01, MAT.iron, 0.016, 0.022, 0.045); cock.rotation.x = -0.5; g.add(cock); // cão
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0028, 6, 14, Math.PI * 1.2), MAT.brass);
  guard.rotation.set(0, Math.PI / 2, Math.PI * 0.9); guard.position.set(0, -0.032, 0.035); g.add(guard);
  const flash = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  flash.rotation.x = -Math.PI / 2; flash.position.z = -0.35; flash.visible = false; g.add(flash);
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return { group: g, flash, grip: { p: [0, -0.075, 0.075], r: [0, 0, 1.55], c: 0.9, idx: 0.35, th: [-0.35, -0.2, 0.2] } };
}

// ---------- armas ----------
// Mão de apoio das armas longas: palma para cima por BAIXO do guarda-mão, antebraço descendo para
// trás em direção ao ombro (antes ia reto para a esquerda e o braço fazia um arco enorme na tela).
// = mão de lado girada 50° em volta do cano e 25° na diagonal (dedos cruzando o guarda-mão).
const GRIP_L_UNDER = [1.23, -0.6219, -2.1176];
function muzzleFlash() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const star = new THREE.Shape();
  const n = 8;
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? 0.018 : 0.07;
    const a = (i / (n * 2)) * Math.PI * 2;
    i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ShapeGeometry(star);
  const a = new THREE.Mesh(geo, mat);
  const b = new THREE.Mesh(geo, mat);
  b.rotation.y = Math.PI / 2;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 6, 1, true), mat);
  cone.rotation.x = -Math.PI / 2; cone.position.z = -0.07;
  add(g, a, b, cone);
  g.visible = false;
  return g;
}

const SPECS = {};

// Gatilho + guarda-mato (todas as armas de fogo).
function trigger(g, z = 0.0, y = -0.04) {
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 16, Math.PI), MAT.black);
  guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, y + 0.004, z);
  const tr = box(0.006, 0.022, 0.006, MAT.steel, 0, y + 0.004, z + 0.004); tr.rotation.x = 0.35;
  add(g, guard, tr);
}
// Mira red dot estilo "mini reflex" de FPS moderno: janela larga e baixa com moldura fina,
// vidro quase transparente (leve tom azulado nas bordas) e um ponto nítido com brilho suave que
// é desenhado sempre por cima — na mira o ponto fica no centro da tela e a cena aparece limpa.
// Retorna a altura do ponto (sightY).
const RD = { w: 0.046, h: 0.036, wall: 0.0032, depth: 0.03, riser: 0.017 };
function roundRect(shape, w, h, r) {
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r); shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h); shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}
function redDot(g, y0, z) {
  const { w, h, wall, depth, riser } = RD, cy = y0 + riser + h / 2 + wall;
  add(g, box(0.024, 0.008, 0.05, MAT.black, 0, y0 + 0.004, z + 0.004));                  // trava no trilho
  add(g, box(w * 0.7, riser, depth * 0.9, MAT.black, 0, y0 + riser / 2 + 0.004, z));     // riser (sobe a mira acima do corpo)
  add(g, box(0.007, 0.007, 0.016, MAT.black, w / 2 + 0.002, y0 + riser * 0.6, z + 0.01)); // alavanca da trava
  const outer = roundRect(new THREE.Shape(), w + wall * 2, h + wall * 2, 0.009);
  outer.holes.push(roundRect(new THREE.Path(), w, h, 0.007));
  const hoodGeo = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 6 });
  hoodGeo.translate(0, 0, -depth / 2);
  const hood = new THREE.Mesh(hoodGeo, MAT.black); hood.position.set(0, cy, z); add(g, hood);
  add(g, box(0.008, 0.006, 0.012, MAT.black, w * 0.32, cy + h / 2 + wall + 0.002, z + 0.006)); // botões de brilho
  add(g, box(0.008, 0.006, 0.012, MAT.black, -w * 0.32, cy + h / 2 + wall + 0.002, z + 0.006));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), MAT.rdGlass); glass.position.set(0, cy, z - depth / 2 + 0.002); add(g, glass);
  const coat = new THREE.Mesh(new THREE.PlaneGeometry(w, h), MAT.rdCoat); coat.position.set(0, cy, z - depth / 2 + 0.0025); add(g, coat);
  // ponto + brilho, sempre visíveis (sem teste de profundidade)
  for (const [r, mat] of [[0.0036, MAT.rdHalo], [0.0016, MAT.rdGlow], [0.00068, MAT.rdDot]]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), mat);
    m.position.set(0, cy, z - depth / 2 + 0.003); m.renderOrder = 20; add(g, m);
  }
  return cy;
}
// Fita adesiva enrolada (anéis levemente tortos).
function tape(g, z, r, n = 3, along = 0.022) {
  for (let i = 0; i < n; i++) {
    const t = cylZ(r, r, along, MAT.tape, 0, 0, z - i * along * 0.9, 16);
    t.rotation.z = (i % 2 ? 0.08 : -0.06); add(g, t);
  }
}

// ----- corpo a corpo -----
SPECS.tabua_prego = () => {
  const g = new THREE.Group();
  add(g, box(0.09, 0.026, 0.5, MAT.woodLight, 0, 0, -0.3));
  add(g, box(0.07, 0.02, 0.1, MAT.wood, 0.012, 0.004, -0.56)); // ponta lascada
  const neck = profile([[0, 0.045], [0.06, 0.02], [0.06, -0.02], [0, -0.045]], 0.026, MAT.woodLight, 0, 0, -0.05); neck.rotation.z = Math.PI / 2; add(g, neck); // tábua afinando
  add(g, box(0.036, 0.026, 0.15, MAT.woodLight, 0, 0, 0.035));  // cabo talhado (cabe na mão)
  add(g, box(0.04, 0.03, 0.12, MAT.wrap, 0, 0, 0.04));          // pano na empunhadura
  add(g, box(0.042, 0.032, 0.012, MAT.cloth, 0, 0, -0.02));
  for (const [x, z, bend] of [[-0.022, -0.4, 0], [0.02, -0.42, 0.3], [-0.01, -0.5, -0.25], [0.024, -0.52, 0.1], [0.0, -0.33, -0.15]]) {
    const nail = cylY(0.005, 0.075, MAT.iron, x, 0.04, z, 6); nail.rotation.z = bend; add(g, nail);
    add(g, cylY(0.011, 0.005, MAT.iron, x, 0.016, z, 8));
  }
  for (const [x, z, r] of [[-0.03, -0.6, 0.3], [0.025, -0.59, -0.2]]) { // lascas na ponta quebrada
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.06, 4), MAT.woodLight);
    sh.rotation.set(-Math.PI / 2, 0, r); sh.position.set(x, 0.0, z); add(g, sh);
  }
  add(g, box(0.092, 0.03, 0.03, MAT.tape, 0, 0, -0.12)); // remendo de fita
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashA', 'slashB', 'overhead'],
    hold: { p: [0.17, -0.14, -0.5], r: [0.9788, 0.5196, 0.5617] },
    gripR: { p: [0, 0, 0.045], r: [-0.7854, 0, -1.5708], c: 0.95 },
  };
};

SPECS.cano = () => {
  const g = new THREE.Group();
  add(g, cylZ(0.024, 0.024, 0.56, MAT.iron, 0, 0, -0.3, 9));
  add(g, cylZ(0.024, 0.016, 0.04, MAT.iron, 0, 0, -0.0, 9));     // redução para o cano fino do cabo
  add(g, cylZ(0.016, 0.016, 0.14, MAT.iron, 0, 0, 0.08, 9));
  add(g, cylZ(0.04, 0.04, 0.028, MAT.rust, 0, 0, -0.56, 9));
  add(g, cylZ(0.03, 0.03, 0.02, MAT.rust, 0, 0, -0.3, 9));
  tape(g, 0.13, 0.019, 6, 0.022);
  add(g, cylZ(0.021, 0.021, 0.012, MAT.strap, 0, 0, 0.012, 9));
  const tee = cylY(0.032, 0.11, MAT.rust, 0, 0, -0.6); add(g, tee);       // conexão em T na ponta
  for (const yy of [-0.055, 0.055]) add(g, cylY(0.036, 0.016, MAT.iron, 0, yy, -0.6));
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashA', 'slashB', 'overhead'],
    hold: { p: [0.17, -0.14, -0.5], r: [0.9788, 0.5196, 0.5617] },
    gripR: { p: [0, 0, 0.07], r: [-0.7854, 0, -1.5708], c: 0.95 },
  };
};

SPECS.faca_manteiga = () => {
  const g = new THREE.Group();
  // lâmina larga e arredondada, bem de "faca de manteiga"
  add(g, profile([[0, 0.014], [0.14, 0.016], [0.185, 0.011], [0.205, 0], [0.185, -0.012], [0.0, -0.015]], 0.004, MAT.steel, 0, 0, -0.01));
  add(g, cylZ(0.013, 0.016, 0.115, MAT.steel, 0, 0, 0.05, 8));
  add(g, box(0.03, 0.024, 0.02, MAT.steel, 0, 0, -0.006));
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashShort', 'stab', 'slashShort'],
    hold: { p: [0.17, -0.14, -0.5], r: [0.9788, 0.5196, 0.5617] },
    gripR: { p: [0, 0, 0.05], r: [-0.7854, 0, -1.5708], c: 0.9 },
  };
};

SPECS.bastao = () => {
  const g = new THREE.Group();
  add(g, cylZ(0.042, 0.024, 0.66, MAT.wood, 0, 0, -0.26, 16)); // taco: grosso na ponta
  add(g, new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 10), MAT.wood).translateZ(-0.59));
  tape(g, 0.12, 0.028, 6, 0.026);
  for (const [z, a] of [[-0.45, 0.6], [-0.38, 2.4]]) { const sc = box(0.002, 0.03, 0.05, MAT.woodDark, Math.cos(a) * 0.035, Math.sin(a) * 0.035, z); sc.rotation.z = a; add(g, sc); }
  add(g, cylZ(0.034, 0.034, 0.012, MAT.black, 0, 0, 0.13, 9));
  add(g, cylZ(0.029, 0.029, 0.02, MAT.woodDark, 0, 0, -0.57, 9));
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashA', 'slashB', 'overhead'],
    hold: { p: [0.17, -0.14, -0.5], r: [0.9788, 0.5196, 0.5617] },
    gripR: { p: [0, 0, 0.04], r: [-0.7854, 0, -1.5708], c: 0.78 },
  };
};

SPECS.facao = () => {
  const g = new THREE.Group();
  add(g, profile([[0, 0.03], [0.30, 0.032], [0.42, 0.042], [0.5, 0.03], [0.51, 0.008], [0.44, -0.028], [0.2, -0.03], [0, -0.028]], 0.008, MAT.steel, 0, 0, -0.03));
  add(g, box(0.0105, 0.007, 0.34, MAT.iron, 0, 0.012, -0.22)); // canal
  add(g, cylZ(0.017, 0.02, 0.125, MAT.black, 0, -0.002, 0.06, 7));
  add(g, box(0.026, 0.036, 0.02, MAT.black, 0, 0, 0.13));
  add(g, box(0.034, 0.012, 0.016, MAT.brass, 0, 0.012, -0.034));
  for (const z of [0.03, 0.08]) add(g, box(0.026, 0.008, 0.008, MAT.brass, 0, 0.0, z));
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashA', 'slashB', 'slashC'],
    hold: { p: [0.17, -0.14, -0.5], r: [0.9788, 0.5196, 0.5617] },
    gripR: { p: [0, 0, 0.035], r: [-0.7854, 0, -1.5708], c: 0.95 },
  };
};

// Sabre pirata (cutelo): lâmina curva, guarda em concha de latão protegendo a mão e punho de couro.
SPECS.sabre = () => {
  const g = new THREE.Group(), L = 0.6, N = 14, pts = [];
  const curve = (u) => 0.075 * (u / L) ** 2;              // a lâmina sobe em direção à ponta
  for (let i = 0; i <= N; i++) { const u = (i / N) * L * 0.93; pts.push([u, 0.016 + curve(u)]); }               // dorso
  pts.push([L, curve(L) + 0.004]);                                                                               // ponta
  for (let i = N; i >= 0; i--) { const u = (i / N) * L * 0.9, w = 0.02 + 0.012 * Math.sin((u / L) * Math.PI * 0.9); pts.push([u, 0.016 + curve(u) - w - 0.012]); } // fio
  add(g, profile(pts, 0.0065, MAT.steel, 0, -0.012, -0.03));
  add(g, profile(pts.slice(0, N + 1).concat([[L * 0.93, 0.006 + curve(L * 0.93)], [0, 0.006]]), 0.0085, MAT.iron, 0, -0.012, -0.03)); // canal no dorso
  // guarda em concha: disco de latão + arco que vai até o pomo protegendo os dedos
  const disc = cylZ(0.04, 0.04, 0.008, MAT.brass, 0, -0.008, -0.026, 18); disc.scale.set(0.55, 1, 1); add(g, disc);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.0055, 8, 22, Math.PI), MAT.brass);
  bow.rotation.set(0, Math.PI / 2, 0); bow.position.set(0, -0.012, 0.05); bow.scale.set(1, -0.62, 1); add(g, bow); // arco do lado do fio, na frente dos dedos
  add(g, cylZ(0.016, 0.018, 0.115, MAT.leather, 0, 0, 0.035, 10)); // punho
  for (let i = 0; i < 5; i++) add(g, new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0022, 6, 14), MAT.brass)).children.at(-1).position.set(0, 0, -0.012 + i * 0.024); // fio enrolado
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), MAT.brass); pommel.position.set(0, -0.002, 0.1); add(g, pommel);
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashA', 'slashB', 'slashC'],
    hold: { p: [0.17, -0.14, -0.5], r: [0.9788, 0.5196, 0.5617] },
    gripR: { p: [0, 0, 0.035], r: [-0.7854, 0, -1.5708], c: 0.95 },
  };
};

// ----- armas de fogo -----
// ----- tambor de revólver -----
// Tambor modelado de verdade: 6 câmaras furadas, estrias entre elas, estrela extratora atrás,
// vareta do extrator na frente e o braço (guindaste) que o faz sair para a ESQUERDA da arma.
// Hierarquia (eixo do tambor = Z da arma, como o cano):
//   crane (pivô do braço; rotation.z abre) → spin (centro do tambor; rotation.z gira as câmaras)
//     → corpo + star (estrela; position.z empurra para trás) → cartuchos de cada câmara + vareta
// Câmara k fica no ângulo 90° + k·60° (k = 0 em cima, embaixo do cão quando spin.rotation.z = 0).
const RMAT = {
  steel: metalMat(0x4a5058, 0.36, 0.78),
  star: std(0x7d8389, 0.3, 0.85),
  brass: std(0xc89a4e, 0.32, 0.85),
  brassSpent: std(0x8a6732, 0.55, 0.7),
  primer: std(0xd2b98a, 0.3, 0.8),
  lead: std(0x7a7d80, 0.45, 0.45),
  loader: std(0x1d1f22, 0.45, 0.4),
};
export const ROUND = { r: 0.0057, rim: 0.0068, rimT: 0.0013, len: 0.031, nose: 0.011 };
// Cartucho .38: origem na face de trás do aro, corpo indo para -Z. Deflagrado = estojo vazio e escuro.
export function buildRevolverRound(spent = false) {
  const g = new THREE.Group(), { r, rim, rimT, len, nose } = ROUND, brass = spent ? RMAT.brassSpent : RMAT.brass;
  add(g, cylZ(rim, rim, rimT, brass, 0, 0, -rimT / 2, 18));                 // aro
  add(g, cylZ(r, r, len - rimT, brass, 0, 0, -rimT - (len - rimT) / 2, 18)); // estojo
  const pr = cylZ(0.0021, 0.0021, 0.0006, spent ? RMAT.brassSpent : RMAT.primer, 0, 0, 0.0002, 12); add(g, pr); // espoleta
  if (spent) { // boca aberta (estojo vazio) e marca do percussor
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(r * 0.82, 16), RMAT.loader); mouth.rotation.y = Math.PI; mouth.position.z = -len - 0.0002; add(g, mouth);
    const dent = new THREE.Mesh(new THREE.CircleGeometry(0.0008, 8), RMAT.loader); dent.position.z = 0.0006; add(g, dent);
  } else { // ponta de chumbo arredondada
    const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.96, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), RMAT.lead);
    tip.rotation.x = -Math.PI / 2; tip.scale.set(1, nose / r, 1); tip.position.z = -len; add(g, tip);
  }
  return g;
}
const CYL = { ring: 0.0205, hole: 0.0063 };
const chamberAngle = (k) => Math.PI / 2 + k * Math.PI / 3;
// Speedloader: disco preto com os 6 cartuchos presos pelo aro e o botão de girar atrás.
// Origem no plano dos aros (= face de trás do tambor quando encaixado), cartuchos para -Z.
export function buildSpeedloader() {
  const g = new THREE.Group(), rounds = [];
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0285, 0.0275, 0.011, 24), RMAT.loader);
  body.rotation.x = Math.PI / 2; body.position.z = 0.0058; g.add(body);
  for (let k = 0; k < 6; k++) { // aros encaixados nos recortes do disco
    const a = chamberAngle(k), rd = buildRevolverRound(false);
    rd.position.set(Math.cos(a) * CYL.ring, Math.sin(a) * CYL.ring, 0); g.add(rd); rounds.push(rd);
  }
  add(g, cylZ(0.0085, 0.0085, 0.012, RMAT.star, 0, 0, 0.017, 14)); // botão
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(g, box(0.0016, 0.0016, 0.011, RMAT.loader, Math.cos(a) * 0.0086, Math.sin(a) * 0.0086, 0.017)); } // serrilha
  return { group: g, rounds };
}
// center = centro do tambor (espaço da arma); pivot = deslocamento do eixo do braço em relação ao centro.
function buildCylinder(parent, { center, R, L, pivot = [0.004, -0.038], open = 1.45 }) {
  const crane = new THREE.Group(), spin = new THREE.Group(), star = new THREE.Group();
  crane.position.set(center[0] + pivot[0], center[1] + pivot[1], center[2]);
  spin.position.set(-pivot[0], -pivot[1], 0);
  crane.add(spin); spin.add(star); parent.add(crane);
  // contorno externo com 6 estrias côncavas entre as câmaras
  const N = 192, fr = 0.0056, fd = R + 0.0016, shape = new THREE.Shape();
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2;
    let r = R;
    for (let k = 0; k < 6; k++) {
      let da = a - (chamberAngle(k) + Math.PI / 6); da = Math.atan2(Math.sin(da), Math.cos(da));
      const s = fd * Math.sin(da), disc = fr * fr - s * s;
      if (disc > 0 && Math.cos(da) > 0) r = Math.min(r, fd * Math.cos(da) - Math.sqrt(disc));
    }
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  for (let k = 0; k < 6; k++) { const a = chamberAngle(k), h = new THREE.Path(); h.absarc(Math.cos(a) * CYL.ring, Math.sin(a) * CYL.ring, CYL.hole, 0, Math.PI * 2, true); shape.holes.push(h); }
  const ch = new THREE.Path(); ch.absarc(0, 0, 0.0042, 0, Math.PI * 2, true); shape.holes.push(ch);
  const bev = 0.0012, geo = new THREE.ExtrudeGeometry(shape, { depth: L - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 20 });
  geo.translate(0, 0, -L / 2 + bev);
  spin.add(new THREE.Mesh(geo, RMAT.steel));
  // anel do batente (traço que o cão risca) + fundo escuro das câmaras (não dá para ver através)
  const groove = new THREE.Mesh(new THREE.TorusGeometry(R - 0.0004, 0.0007, 6, 48), RMAT.loader); groove.position.z = L * 0.18; spin.add(groove);
  for (let k = 0; k < 6; k++) {
    const a = chamberAngle(k), cap = new THREE.Mesh(new THREE.CircleGeometry(CYL.hole, 16), RMAT.loader);
    cap.position.set(Math.cos(a) * CYL.ring, Math.sin(a) * CYL.ring, -L / 2 + 0.006); cap.rotation.y = Math.PI; spin.add(cap);
    const cap2 = cap.clone(); cap2.rotation.y = 0; cap2.position.z = -L / 2 + 0.0062; spin.add(cap2);
  }
  // estrela extratora (fica rente à face de trás; o extrator empurra ela e os estojos para trás)
  const ss = new THREE.Shape(); ss.absarc(0, 0, CYL.ring + 0.0015, 0, Math.PI * 2, false);
  for (let k = 0; k < 6; k++) { const a = chamberAngle(k), h = new THREE.Path(); h.absarc(Math.cos(a) * CYL.ring, Math.sin(a) * CYL.ring, ROUND.r + 0.0003, 0, Math.PI * 2, true); ss.holes.push(h); }
  const sg = new THREE.ExtrudeGeometry(ss, { depth: 0.0018, bevelEnabled: false, curveSegments: 16 }); sg.translate(0, 0, L / 2 - 0.0014);
  star.add(new THREE.Mesh(sg, RMAT.star));
  add(star, cylZ(0.0042, 0.0042, L + 0.004, RMAT.star, 0, 0, 0, 12));                 // eixo do extrator
  const rodLen = 0.05;
  add(star, cylZ(0.0031, 0.0031, rodLen, RMAT.steel, 0, 0, -L / 2 - rodLen / 2, 12)); // vareta
  add(star, cylZ(0.0046, 0.0046, 0.009, RMAT.star, 0, 0, -L / 2 - rodLen + 0.004, 14)); // cabeça serrilhada
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(star, box(0.0012, 0.0012, 0.008, RMAT.loader, Math.cos(a) * 0.0046, Math.sin(a) * 0.0046, -L / 2 - rodLen + 0.004)); }
  // braço do guindaste: do eixo do tambor até o pivô, à frente da face dianteira
  const armLen = Math.hypot(pivot[0], pivot[1]), arm = box(0.009, armLen + 0.008, 0.005, RMAT.steel, -pivot[0] / 2, -pivot[1] / 2, -L / 2 - 0.0035);
  arm.rotation.z = Math.atan2(pivot[0], -pivot[1]); crane.add(arm);
  add(crane, cylZ(0.0058, 0.0058, 0.008, RMAT.steel, -pivot[0], -pivot[1], -L / 2 - 0.004, 16)); // bucha em volta da vareta
  add(crane, cylZ(0.0042, 0.0042, L * 0.9, RMAT.steel, 0, 0, 0, 12));                 // pino do pivô
  // cartuchos: um vivo e um deflagrado por câmara (só um aparece, conforme o estado)
  const chambers = [];
  for (let k = 0; k < 6; k++) {
    const a = chamberAngle(k), live = buildRevolverRound(false), spent = buildRevolverRound(true);
    for (const m of [live, spent]) { m.position.set(Math.cos(a) * CYL.ring, Math.sin(a) * CYL.ring, L / 2 + ROUND.rimT); star.add(m); }
    spent.visible = false;
    chambers.push({ live, spent, angle: a });
  }
  return { crane, spin, star, chambers, open, L, R };
}

const proceduralRevolver = () => {
  const g = new THREE.Group();
  const frame = profile([
    [0.06, 0.064], [-0.05, 0.064], [-0.075, 0.045], [-0.105, 0.0], [-0.125, -0.05], [-0.115, -0.14],
    [-0.055, -0.14], [-0.04, -0.06], [-0.02, -0.035], [0.012, -0.03], [0.02, -0.045], [0.0, -0.05],
    [0.04, -0.05], [0.06, -0.01],
  ], 0.026, MAT.blued);
  add(g, frame);
  // placas de madeira da empunhadura
  add(g, profile([[-0.07, -0.015], [-0.11, -0.04], [-0.12, -0.05], [-0.112, -0.135], [-0.058, -0.135], [-0.045, -0.07]], 0.036, MAT.wood));
  const cyl = buildCylinder(g, { center: [0, 0.03, -0.02], R: 0.033, L: 0.052, pivot: [0.004, -0.036] });
  trigger(g, 0.0, -0.045);
  add(g, cylZ(0.015, 0.015, 0.2, MAT.blued, 0, 0.046, -0.15, 8));
  add(g, box(0.014, 0.012, 0.2, MAT.black, 0, 0.066, -0.15));
  add(g, box(0.008, 0.014, 0.01, MAT.black, 0, 0.075, -0.235)); // massa de mira
  add(g, box(0.014, 0.014, 0.02, MAT.black, 0, 0.073, 0.052));  // alça
  const hammer = new THREE.Group(); hammer.position.set(0, 0.06, 0.065); g.add(hammer);
  const hb = box(0.012, 0.03, 0.02, MAT.iron, 0, 0.015, 0.005); hb.rotation.x = -0.5; hammer.add(hb);
  const rdY = redDot(g, 0.074, 0.005);
  const muzzle = new THREE.Vector3(0, 0.046, -0.255);
  return {
    group: g, type: 'pistol', reload: 'revolver', muzzle, sightY: rdY, adsDist: 0.27, adsFov: 64, flash: 1.1,
    hold: { p: [0.17, -0.11, -0.46], r: [0.08, 0.06, 0] },
    gripR: { p: [0, -0.08, 0.085], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.115, 0.085], r: [0, 0, 1.55], c: 0.85, th: [-0.2, 0.0, 0.2] },
    magPoint: [0, -0.02, -0.02],
    parts: { crane: cyl.crane, cyl, hammer },
  };
};

// Cão do revólver: no GLB ele faz parte da malha do corpo. Separa os triângulos da região do cão
// (caixa no espaço da arma) numa malha própria que gira num pino; o corpo fica com o resto. As
// geometrias novas reaproveitam os mesmos atributos (só o índice muda) e ficam em cache.
const HAMMER = { box: [-0.012, 0.012, -0.016, 0.015, 0.05, 0.09], pivot: [0, -0.022, 0.044] };
const hammerCache = new WeakMap();
function splitHammer(corpo) {
  const src = corpo.geometry;
  let c = hammerCache.get(src);
  if (!c) {
    corpo.updateMatrix();
    const pos = src.attributes.position, idx = src.index.array, v = new THREE.Vector3(), b = HAMMER.box;
    const inBox = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(corpo.matrix);
      inBox[i] = v.x > b[0] && v.x < b[1] && v.y > b[2] && v.y < b[3] && v.z > b[4] && v.z < b[5] ? 1 : 0;
    }
    const ham = [], rest = [];
    for (let t = 0; t < idx.length; t += 3) (inBox[idx[t]] && inBox[idx[t + 1]] && inBox[idx[t + 2]] ? ham : rest).push(idx[t], idx[t + 1], idx[t + 2]);
    const mk = (list) => { const g = new THREE.BufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(list); g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox; return g; };
    c = { ham: mk(ham), rest: mk(rest), n: ham.length / 3 };
    hammerCache.set(src, c);
  }
  if (!c.n) return null;
  corpo.geometry = c.rest;
  const pivot = new THREE.Group(); pivot.position.fromArray(HAMMER.pivot);
  const mesh = new THREE.Mesh(c.ham, corpo.material);
  mesh.position.copy(corpo.position).sub(pivot.position); mesh.quaternion.copy(corpo.quaternion); mesh.scale.copy(corpo.scale);
  pivot.add(mesh); corpo.parent.add(pivot);
  return pivot; // rotation.x: 0 = engatilhado (como no modelo), negativo = caído para a frente
}

// Revólver com o modelo 3D importado (Tripo, texturas PBR). O tambor é o modelado acima
// (buildCylinder): abre para a esquerda no braço, gira e ejeta os estojos.
SPECS.revolver = () => {
  const m = gunModel('revolver');
  if (!m) return proceduralRevolver();
  const g = new THREE.Group();
  g.add(m.group);
  // o tambor do GLB era um bloco deformado (câmaras rasas, enfeites saindo pelos lados): fica
  // escondido e no lugar entra o tambor modelado, encaixado na janela da armação
  if (m.parts.tambor) m.parts.tambor.visible = false;
  const cyl = buildCylinder(g, { center: [-0.0006, -0.016, 0.0106], R: 0.0335, L: 0.041 });
  const hammer = m.parts.corpo ? splitHammer(m.parts.corpo) : null;
  const rdY = redDot(g, 0.028, -0.005); // sobre a ponte do armação, logo à frente do cão
  const muzzle = new THREE.Vector3(0, 0.046, -0.215);
  return {
    group: g, type: 'pistol', reload: 'revolver', muzzle, sightY: rdY, adsDist: 0.27, adsFov: 64, flash: 1.1,
    hold: { p: [0.17, -0.11, -0.46], r: [0.08, 0.06, 0] },
    gripR: { p: [0, -0.08, 0.09], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.115, 0.09], r: [0, 0, 1.55], c: 0.85, th: [-0.2, 0.0, 0.2] },
    magPoint: [0, -0.02, 0.0],
    parts: { crane: cyl.crane, cyl, hammer },
  };
};

const proceduralPistola = () => {
  const g = new THREE.Group();
  add(g, profile([
    [0.09, 0.02], [-0.09, 0.02], [-0.095, -0.012], [-0.075, -0.015], [-0.095, -0.135], [-0.035, -0.135],
    [-0.012, -0.045], [0.015, -0.035], [0.05, -0.036], [0.058, -0.012], [0.09, -0.012],
  ], 0.03, MAT.black));
  // ferrolho (slide) com serrilha, janela de ejeção e mira
  const slide = new THREE.Group();
  add(slide, box(0.032, 0.036, 0.2, MAT.blued, 0, 0.04, 0));
  for (let i = 0; i < 5; i++) add(slide, box(0.034, 0.03, 0.004, MAT.black, 0, 0.04, 0.09 - i * 0.012));
  add(slide, box(0.01, 0.01, 0.014, MAT.black, 0, 0.063, 0.087));   // alça
  add(slide, box(0.006, 0.012, 0.01, MAT.black, 0, 0.063, -0.092));  // massa
  add(slide, box(0.002, 0.016, 0.05, MAT.brass, 0.017, 0.044, -0.02)); // janela de ejeção
  const rdY = redDot(slide, 0.058, 0.03); // red dot preso no ferrolho (recua junto)
  g.add(slide);
  for (let i = 0; i < 4; i++) add(g, box(0.034, 0.006, 0.008, MAT.black, 0, -0.016, -0.045 - i * 0.012)); // trilho
  trigger(g, 0.02, -0.04);
  // carregador (desce pelo punho)
  const mag = new THREE.Group();
  add(mag, box(0.024, 0.1, 0.05, MAT.iron, 0, -0.085, -0.045));
  add(mag, box(0.028, 0.012, 0.056, MAT.black, 0, -0.14, -0.045));
  mag.rotation.x = -0.1;
  g.add(mag);
  const muzzle = new THREE.Vector3(0, 0.04, -0.105);
  return {
    group: g, type: 'pistol', reload: 'mag', muzzle, sightY: rdY, adsDist: 0.27, adsFov: 64, flash: 1.0,
    eject: new THREE.Vector3(0.02, 0.045, -0.02),
    hold: { p: [0.16, -0.1, -0.46], r: [0.08, 0.05, 0] },
    gripR: { p: [0, -0.065, 0.065], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.108, 0.065], r: [0, 0, 1.55], c: 0.85, th: [-0.2, 0.0, 0.2] },
    magPoint: [0, -0.1, -0.045],
    slideGrab: [0, 0.04, 0.075],
    parts: { slide, mag },
  };
};

// Pistola com o modelo 3D importado (Tripo, otimizado e pintado). Enquanto o GLB não carrega,
// usa a procedural. O ferrolho é uma malha separada (recua no tiro) e leva a red dot junto.
SPECS.pistola = () => {
  const m = gunModel('pistola');
  if (!m) return proceduralPistola();
  const g = new THREE.Group(), slide = new THREE.Group();
  g.add(m.group);
  // o nó do GLB vem com escala/deslocamento da quantização: o ferrolho vai dentro de um grupo
  // "limpo", que é o que recua no tiro e onde a red dot é presa
  const node = m.parts.ferrolho;
  if (node) { node.parent.add(slide); slide.add(node); }
  const rdY = redDot(slide, 0.056, 0.012);
  trigger(g, 0.02, -0.035);
  const mag = new THREE.Group(); // carregador: só aparece na recarga (parado, ficava saindo pelo punho)
  add(mag, box(0.022, 0.1, 0.04, MAT.iron, 0, -0.06, 0.05));
  add(mag, box(0.026, 0.012, 0.044, MAT.black, 0, -0.112, 0.05));
  g.add(mag);
  const muzzle = new THREE.Vector3(0, 0.03, -0.25);
  return {
    group: g, type: 'pistol', reload: 'mag', muzzle, sightY: rdY, adsDist: 0.27, adsFov: 64, flash: 1.1,
    eject: new THREE.Vector3(0.03, 0.04, 0.0),
    hold: { p: [0.15, -0.1, -0.44], r: [0.08, 0.05, 0] },
    gripR: { p: [0, -0.06, 0.075], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.1, 0.075], r: [0, 0, 1.55], c: 0.85, th: [-0.2, 0.0, 0.2] },
    magPoint: [0, -0.1, 0.05], magHidden: true,
    slideGrab: [0, 0.035, 0.1], // onde a mão esquerda pega o ferrolho para engatilhar
    parts: { slide, mag },
  };
};

const proceduralEscopeta = () => {
  const g = new THREE.Group();
  add(g, box(0.048, 0.08, 0.22, MAT.black, 0, 0.012, -0.03));                  // caixa da culatra
  add(g, box(0.052, 0.012, 0.1, MAT.iron, 0, 0.056, -0.04));
  add(g, cylZ(0.019, 0.019, 0.6, MAT.blued, 0, 0.04, -0.4, 9));                 // cano
  add(g, cylZ(0.016, 0.016, 0.46, MAT.black, 0, 0.0, -0.34, 8));                // tubo do carregador
  add(g, box(0.012, 0.01, 0.55, MAT.black, 0, 0.066, -0.37));                   // alça de mira (rib)
  add(g, box(0.008, 0.016, 0.008, MAT.brass, 0, 0.074, -0.68));                 // massa
  add(g, cylZ(0.022, 0.022, 0.012, MAT.black, 0, 0.0, -0.64, 8));
  const pump = new THREE.Group();
  add(pump, box(0.058, 0.05, 0.2, MAT.wood, 0, 0.0, -0.3));
  for (let i = 0; i < 6; i++) add(pump, box(0.06, 0.054, 0.006, MAT.woodDark, 0, 0.0, -0.22 - i * 0.03));
  g.add(pump);
  // coronha e punho separados: o punho é fino para os dedos fecharem em volta sem atravessar
  add(g, profile([[0.0, 0.05], [-0.1, 0.05], [-0.22, 0.042], [-0.26, -0.06], [-0.2, -0.06], [-0.14, -0.03], [0.02, -0.03]], 0.05, MAT.wood));
  add(g, profile([[-0.03, -0.02], [-0.13, -0.02], [-0.1, -0.12], [-0.05, -0.12]], 0.026, MAT.wood));
  for (let i = 0; i < 4; i++) { // cartuchos presos na coronha
    const sh = cylY(0.0095, 0.045, MAT.red2, 0.03, -0.015, 0.1 + i * 0.024); add(g, sh);
    add(g, cylY(0.0098, 0.012, MAT.brass, 0.03, -0.042, 0.1 + i * 0.024));
  }
  trigger(g, 0.0, -0.04);
  const rdY = redDot(g, 0.062, -0.05);
  const muzzle = new THREE.Vector3(0, 0.04, -0.7);
  return {
    group: g, type: 'long', reload: 'shotgun', muzzle, sightY: rdY, adsDist: 0.2, adsFov: 62, flash: 1.6,
    eject: new THREE.Vector3(0.026, 0.03, -0.02),
    hold: { p: [0.15, -0.12, -0.46], r: [0.03, 0.09, 0] },
    gripR: { p: [0, -0.075, 0.07], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.005, -0.3], r: GRIP_L_UNDER, c: 0.8, th: [0.3, -0.3, 0.2] },
    magPoint: [0.0, -0.045, -0.06],
    parts: { pump },
  };
};

// Escopeta com o modelo 3D importado (Tripo, texturas PBR). A bomba de madeira é uma malha separada
// que desliza no tubo ao bombear (parts.pump). Procedural enquanto o GLB não carrega.
SPECS.escopeta = () => {
  const m = gunModel('escopeta');
  if (!m) return proceduralEscopeta();
  const g = new THREE.Group(), pump = new THREE.Group();
  g.add(m.group);
  const node = m.parts.bomba;
  if (node) { node.parent.add(pump); pump.add(node); }
  const rdY = redDot(g, 0.064, -0.09);
  const muzzle = new THREE.Vector3(0, 0.04, -0.65);
  return {
    group: g, type: 'long', reload: 'shotgun', muzzle, sightY: rdY, adsDist: 0.2, adsFov: 62, flash: 1.6,
    eject: new THREE.Vector3(0.028, 0.045, -0.06),
    hold: { p: [0.135, -0.135, -0.3], r: [0.04, 0.07, 0] }, // coronha junto ao ombro (fora da tela), punho perto do corpo
    // coronha reta: a mão fecha em volta do pescoço inclinado (gira para acompanhar a inclinação)
    gripR: { p: [0, -0.014, 0.06], r: [-0.75, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, 0.016, -0.31], r: GRIP_L_UNDER, c: 0.85, th: [0.3, -0.3, 0.2] },
    magPoint: [0.0, -0.01, -0.12],
    parts: { pump },
  };
};

SPECS.rifle = () => {
  const g = new THREE.Group();
  add(g, box(0.05, 0.09, 0.3, MAT.black, 0, 0.015, -0.04));                     // receptor
  add(g, box(0.052, 0.014, 0.28, MAT.blued, 0, 0.066, -0.03));                  // tampa
  add(g, box(0.056, 0.062, 0.3, MAT.woodDark, 0, 0.005, -0.34));                // guarda-mão
  add(g, box(0.058, 0.014, 0.3, MAT.black, 0, 0.044, -0.34));
  add(g, cylZ(0.0115, 0.0115, 0.42, MAT.blued, 0, 0.034, -0.66, 8));             // cano
  add(g, box(0.02, 0.016, 0.04, MAT.black, 0, 0.034, -0.88));                   // quebra-chamas
  for (const z of [-0.87, -0.89]) add(g, box(0.026, 0.004, 0.004, MAT.iron, 0, 0.034, z));
  for (let i = 0; i < 5; i++) add(g, box(0.022, 0.006, 0.01, MAT.black, 0, 0.076, -0.12 - i * 0.03)); // trilho superior
  trigger(g, 0.0, -0.04);
  const rdY = redDot(g, 0.079, -0.17);
  add(g, box(0.008, 0.03, 0.008, MAT.black, 0, 0.066, -0.82));                  // massa
  add(g, box(0.02, 0.016, 0.014, MAT.black, 0, 0.082, 0.07));                   // alça
  add(g, profile([[0.0, 0.05], [-0.1, 0.05], [-0.22, 0.04], [-0.25, -0.05], [-0.2, -0.055], [-0.14, -0.03], [-0.08, -0.04]], 0.045, MAT.woodDark));
  add(g, profile([[-0.03, -0.01], [-0.085, -0.01], [-0.115, -0.125], [-0.06, -0.125]], 0.024, MAT.woodDark)); // punho (fino: a mão fecha em volta)
  const mag = new THREE.Group();
  const mb = box(0.034, 0.15, 0.06, MAT.iron, 0, -0.1, 0);
  mb.rotation.x = 0.18;
  add(mag, mb);
  mag.position.set(0, -0.015, -0.12);
  g.add(mag);
  const bolt = box(0.012, 0.016, 0.03, MAT.steel, 0.03, 0.038, -0.08); // manete do ferrolho
  g.add(bolt);
  const muzzle = new THREE.Vector3(0, 0.034, -0.9);
  return {
    group: g, type: 'long', reload: 'mag', muzzle, sightY: rdY, adsDist: 0.1, adsFov: 58, flash: 1.3,
    eject: new THREE.Vector3(0.03, 0.045, -0.06),
    hold: { p: [0.14, -0.14, -0.33], r: [0.04, 0.07, 0] }, // coronha junto ao ombro
    gripR: { p: [0, -0.07, 0.075], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    // mão de apoio no começo do guarda-mão (mais à frente o braço esticava até o meio da tela)
    gripL: { p: [0, -0.002, -0.23], r: GRIP_L_UNDER, c: 0.8, th: [0.3, -0.3, 0.2] },
    magPoint: [0, -0.1, -0.12],
    parts: { mag, bolt },
  };
};

// Rifle de precisão com o modelo 3D importado (Tripo, pintado por vértice); procedural enquanto carrega.
// Minigun: 6 canos que giram (parts.spin), motor atrás, caixa de munição com cinta de balas na
// esquerda, alça de carregar em cima, punho atrás e empunhadura de apoio embaixo. Atira do quadril.
SPECS.minigun = () => {
  const g = new THREE.Group();
  add(g, box(0.11, 0.12, 0.3, MAT.black, 0, 0.012, -0.08));                     // corpo
  add(g, box(0.112, 0.02, 0.26, MAT.blued, 0, 0.076, -0.08));                   // tampa
  add(g, cylZ(0.034, 0.034, 0.07, MAT.iron, 0, 0.02, 0.085, 16));                 // motor
  add(g, cylZ(0.036, 0.036, 0.01, MAT.black, 0, 0.02, 0.122, 16));
  for (let i = 0; i < 6; i++) add(g, box(0.003, 0.062, 0.05, MAT.black, 0, 0.02, 0.085).rotateZ(i * Math.PI / 3)); // aletas do motor
  // alça de carregar
  add(g, box(0.02, 0.02, 0.22, MAT.black, 0, 0.14, -0.1));
  add(g, box(0.018, 0.06, 0.018, MAT.black, 0, 0.105, 0.0), box(0.018, 0.06, 0.018, MAT.black, 0, 0.105, -0.2));
  // canos giratórios
  const spin = new THREE.Group(); spin.position.set(0, 0.02, -0.24); g.add(spin);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    spin.add(cylZ(0.011, 0.012, 0.56, MAT.blued, Math.cos(a) * 0.034, Math.sin(a) * 0.034, -0.28, 10));
  }
  for (const z of [-0.06, -0.3, -0.54]) spin.add(cylZ(0.05, 0.05, 0.018, MAT.black, 0, 0, z, 16)); // braçadeiras
  spin.add(cylZ(0.012, 0.012, 0.6, MAT.iron, 0, 0, -0.3, 10));                     // eixo
  // empunhadura de apoio embaixo dos canos
  add(g, box(0.045, 0.03, 0.14, MAT.black, 0, -0.045, -0.24));
  add(g, profile([[-0.21, -0.055], [-0.26, -0.055], [-0.27, -0.16], [-0.22, -0.16]], 0.036, MAT.black));
  // punho atrás
  add(g, profile([[0.01, -0.04], [-0.05, -0.04], [-0.08, -0.15], [-0.02, -0.15]], 0.036, MAT.black));
  trigger(g, 0.0, -0.05);
  // caixa de munição + cinta
  add(g, box(0.1, 0.12, 0.14, MAT.blued, -0.115, -0.03, -0.06));
  add(g, box(0.102, 0.012, 0.142, MAT.black, -0.115, 0.034, -0.06));
  for (let i = 0; i < 7; i++) {
    const b = cylY(0.0065, 0.034, MAT.brass, -0.065 + i * 0.006, 0.045 - i * 0.004, -0.09 + Math.sin(i * 0.6) * 0.01, 8);
    b.rotation.z = Math.PI / 2; add(g, b);
  }
  const muzzle = new THREE.Vector3(0, 0.02, -0.84);
  return {
    group: g, type: 'long', reload: 'mag', muzzle, sightY: 0.15, adsDist: 0.12, adsFov: 62, flash: 1.6,
    eject: new THREE.Vector3(0.06, 0.03, -0.08),
    hold: { p: [0.2, -0.19, -0.62], r: [0.02, 0.05, 0] },
    gripR: { p: [0, -0.08, 0.06], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.06, -0.24], r: GRIP_L_UNDER, c: 0.85, th: [0.3, -0.3, 0.2] },
    magPoint: [-0.115, -0.03, -0.06],
    parts: { spin },
  };
};

SPECS.rifle_precisao = () => {
  const m = gunModel('sniper');
  if (!m) return proceduralSniper();
  const g = new THREE.Group(); g.add(m.group);
  const info = (m.parts.corpo && m.parts.corpo.userData) || {};
  const mag = new THREE.Group(), bolt = new THREE.Group(); // peças da animação (o modelo é uma malha só)
  g.add(mag, bolt);
  const muzzle = new THREE.Vector3(...(info.muzzle || [0, 0.14, -0.89]));
  return {
    group: g, type: 'long', reload: 'mag', muzzle, sightY: info.sightY || 0.163, adsDist: 0.4, adsFov: 18, scope: true, flash: 1.5,
    eject: new THREE.Vector3(0.04, 0.12, 0.0),
    boltAction: true,
    hold: { p: [0.15, -0.18, -0.38], r: [0.04, 0.06, 0] }, // coronha junto ao ombro
    gripR: { p: [0, -0.07, 0.075], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.03, -0.34], r: GRIP_L_UNDER, c: 0.8, th: [0.3, -0.3, 0.2] },
    magPoint: [0, -0.05, -0.06],
    parts: { mag, bolt },
  };
};
const proceduralSniper = () => {
  const g = new THREE.Group();
  add(g, box(0.046, 0.075, 0.28, MAT.blued, 0, 0.012, -0.06));
  add(g, cylZ(0.0135, 0.0135, 0.78, MAT.black, 0, 0.034, -0.66, 9));
  add(g, cylZ(0.0195, 0.0195, 0.07, MAT.black, 0, 0.034, -1.02, 9));
  add(g, box(0.05, 0.05, 0.36, MAT.woodDark, 0, -0.006, -0.42));
  add(g, profile([[0.0, 0.05], [-0.1, 0.05], [-0.22, 0.04], [-0.25, -0.05], [-0.2, -0.055], [-0.14, -0.035], [-0.08, -0.04]], 0.046, MAT.woodDark));
  add(g, profile([[-0.03, -0.01], [-0.09, -0.01], [-0.12, -0.13], [-0.06, -0.125]], 0.034, MAT.woodDark));
  // luneta
  add(g, cylZ(0.021, 0.021, 0.3, MAT.black, 0, 0.098, -0.1, 12));
  add(g, cylZ(0.03, 0.025, 0.07, MAT.black, 0, 0.098, -0.27, 12));
  add(g, cylZ(0.026, 0.03, 0.06, MAT.black, 0, 0.098, 0.07, 12));
  add(g, cylZ(0.0285, 0.0285, 0.004, MAT.glass, 0, 0.098, -0.307, 12));
  add(g, box(0.02, 0.028, 0.012, MAT.black, 0, 0.06, -0.04));
  add(g, box(0.02, 0.028, 0.012, MAT.black, 0, 0.06, -0.2));
  const bolt = new THREE.Group();
  add(bolt, cylY(0.007, 0.05, MAT.steel, 0.045, 0.012, 0.03, 6).rotateZ(1.2));
  add(bolt, new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), MAT.black).translateX(0.075).translateY(-0.004).translateZ(0.03));
  g.add(bolt);
  for (const sd of [-1, 1]) { // bipé dobrado
    const leg = cylZ(0.005, 0.005, 0.2, MAT.black, sd * 0.02, -0.035, -0.5, 8); leg.rotation.y = sd * 0.05; add(g, leg);
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), MAT.black).translateX(sd * 0.02).translateY(-0.035).translateZ(-0.4));
  }
  trigger(g, 0.0, -0.04);
  const mag = new THREE.Group();
  add(mag, box(0.03, 0.05, 0.06, MAT.black, 0, -0.065, -0.06));
  g.add(mag);
  const muzzle = new THREE.Vector3(0, 0.034, -1.06);
  return {
    group: g, type: 'long', reload: 'mag', muzzle, sightY: 0.098, adsDist: 0.42, adsFov: 18, scope: true, flash: 1.5,
    eject: new THREE.Vector3(0.035, 0.04, -0.03),
    boltAction: true,
    hold: { p: [0.14, -0.14, -0.37], r: [0.04, 0.07, 0] }, // coronha junto ao ombro
    gripR: { p: [0, -0.07, 0.075], r: [0, 0, -1.55], c: 0.9, idx: 0.3, th: [-0.35, -0.2, 0.2] },
    gripL: { p: [0, -0.002, -0.42], r: GRIP_L_UNDER, c: 0.8, th: [0.3, -0.3, 0.2] },
    magPoint: [0, -0.08, -0.06],
    parts: { mag, bolt },
  };
};

// ----- ferramentas -----
// Martelo com o modelo 3D importado (Tripo, PBR); o procedural fica enquanto o GLB carrega.
SPECS.martelo = () => {
  const m = gunModel('martelo');
  if (!m) return proceduralMartelo();
  const g = new THREE.Group(); g.add(m.group);
  // martelo se segura com o cabo quase perpendicular ao antebraço (inclinação de 20°, pulso reto)
  // e mais perto da cabeça; dedos com dobra por junta para contornar o cabo sem atravessá-lo
  return {
    group: g, type: 'melee', muzzle: null, swing: ['overhead', 'overhead', 'overhead'],
    hold: { p: [0.2, -0.215, -0.49], r: [1.2516, 1.2985, 1.2645] },
    gripR: { p: [0, 0, -0.06], r: [-1.2217, 0, -1.5708], c: 0.95, jm: [0.45, 1.1, 0.3], th: [0.2, -0.6, 0], nudge: [0.003, 0.006, 0] },
  };
};
const proceduralMartelo = () => {
  // cabeça girada 180° no cabo: a face de bater fica do lado dos nós dos dedos (para onde o golpe vai)
  const g = new THREE.Group(), h = new THREE.Group(); h.rotation.z = Math.PI; g.add(h);
  add(h, cylZ(0.016, 0.02, 0.36, MAT.woodLight, 0, 0, -0.12, 12));   // cabo
  tape(h, 0.05, 0.021, 3, 0.022);                                       // empunhadura
  add(h, box(0.042, 0.05, 0.046, MAT.iron, 0, 0, -0.32));              // cabeça
  add(h, cylY(0.024, 0.05, MAT.steel, 0, 0.045, -0.32, 14));           // face de bater
  add(h, cylY(0.027, 0.008, MAT.steel, 0, 0.072, -0.32, 14));
  for (const x of [-0.009, 0.009]) {                                    // unha (tira prego)
    const c = box(0.011, 0.075, 0.02, MAT.iron, x, -0.055, -0.312); c.rotation.x = 0.45; add(h, c);
  }
  add(h, box(0.003, 0.03, 0.02, MAT.black, 0, -0.07, -0.3));           // fenda da unha
  return {
    group: g, type: 'melee', muzzle: null, swing: ['overhead', 'overhead', 'overhead'],
    hold: { p: [0.17, -0.14, -0.5], r: [0.9788, 0.5196, 0.5617] },
    gripR: { p: [0, 0, 0.04], r: [-0.7854, 0, -1.5708], c: 0.95 },
  };
};

SPECS.banjo = () => {
  const g = new THREE.Group(), b = new THREE.Group();
  add(b, cylZ(0.13, 0.13, 0.05, MAT.woodDark, 0, 0, 0, 28));           // aro
  add(b, cylZ(0.137, 0.137, 0.02, MAT.wood, 0, 0, -0.034, 28));        // ressonador
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.122, 32), MAT.white); head.position.z = 0.026; add(b, head);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.006, 6, 32), MAT.brass); ring.position.z = 0.027; add(b, ring);
  for (let i = 0; i < 16; i++) {                                         // ganchos de tensão
    const a = (i / 16) * Math.PI * 2;
    add(b, box(0.008, 0.008, 0.05, MAT.steel, Math.cos(a) * 0.134, Math.sin(a) * 0.134, 0.004));
  }
  add(b, box(0.5, 0.026, 0.022, MAT.wood, -0.37, 0, 0.02));            // braço
  add(b, box(0.5, 0.024, 0.005, MAT.woodDark, -0.37, 0, 0.033));       // escala
  for (let i = 1; i < 12; i++) add(b, box(0.002, 0.026, 0.002, MAT.steel, -0.13 - i * 0.04 + i * i * 0.0006, 0, 0.037)); // trastes
  add(b, box(0.1, 0.045, 0.016, MAT.woodDark, -0.67, 0.004, 0.02));    // mão (cabeça) do banjo
  for (const [x, y] of [[-0.64, 0.028], [-0.69, 0.028], [-0.64, -0.022], [-0.69, -0.022], [-0.36, -0.02]]) add(b, cylY(0.006, 0.022, MAT.steel, x, y, 0.02, 8)); // tarraxas
  for (let i = 0; i < 5; i++) {                                         // 5 cordas
    const len = i === 4 ? 0.48 : 0.76, x0 = 0.1, cx = x0 - len / 2;
    add(b, box(len, 0.0012, 0.0012, MAT.steel, cx, -0.01 + i * 0.005, 0.04));
  }
  add(b, box(0.008, 0.03, 0.01, MAT.woodLight, 0.04, 0.0, 0.034));     // cavalete
  add(b, box(0.05, 0.02, 0.006, MAT.brass, 0.11, 0, 0.03));            // estandarte
  // a pele (+Z do modelo) fica virada para FRENTE, longe de quem toca: gira 180° no eixo do braço
  const flip = new THREE.Group(); flip.rotation.x = Math.PI;
  for (const c of [...b.children]) flip.add(c);
  b.add(flip);
  b.rotation.z = -0.7; b.scale.setScalar(0.8);                         // braço subindo para a esquerda
  add(g, b);
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashShort', 'slashShort'],
    hold: { p: [0.1, -0.21, -0.5], r: [0.2, 0.4, 0.05] }, // quase de lado: pele para frente, como quem olha o próprio banjo
    gripR: { p: [0.07, -0.07, -0.05], r: [0.4, 1.2, -1.1], c: 0.55 },
    gripL: { p: [-0.22, 0.19, -0.03], r: [0, -1.4, 2.6], c: 0.7, th: [0.3, -0.3, 0.2] },
  };
};

SPECS.gancho = () => {
  const g = new THREE.Group();
  add(g, cylZ(0.011, 0.012, 0.28, MAT.iron, 0, 0, -0.12, 10));          // haste
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 14), MAT.iron); eye.position.z = 0.035; eye.rotation.y = Math.PI / 2; add(g, eye);
  for (let i = 0; i < 3; i++) {                                         // três garras curvas
    const arm = new THREE.Group(); arm.rotation.z = (i / 3) * Math.PI * 2; arm.position.z = -0.25;
    // garra curva: sai da ponta da haste, abre para fora e volta para trás (+Z)
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0.01), new THREE.Vector3(0, 0.03, -0.025), new THREE.Vector3(0, 0.068, -0.01), new THREE.Vector3(0, 0.082, 0.035)]);
    arm.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0075, 6), MAT.steel));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0095, 0.028, 6), MAT.steel);
    tip.position.set(0, 0.08, 0.052); tip.rotation.x = Math.PI / 2 + 0.25; arm.add(tip);
    g.add(arm);
  }
  add(g, cylZ(0.016, 0.016, 0.02, MAT.iron, 0, 0, -0.26, 10));
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 18), MAT.wrap); coil.position.set(0.03, -0.03, 0.06); coil.rotation.y = 0.4; add(g, coil);
  return {
    group: g, type: 'melee', muzzle: null, swing: ['slashShort', 'slashShort'],
    hold: { p: [0.2, -0.12, -0.38], r: [0.5, 0.25, -0.1] },
    gripR: { p: [0, 0, 0.0], r: [0, 1.55, -0.55], c: 0.95 },
  };
};

// Cria o modelo + metadados de uma arma. Retorna null para ids desconhecidos.
export function buildWeapon(id) {
  const make = SPECS[id];
  if (!make) return null;
  const spec = make();
  const flash = muzzleFlash();
  if (spec.muzzle) {
    flash.position.copy(spec.muzzle);
    spec.group.add(flash);
  }
  spec.flashMesh = flash;
  spec.id = id;
  return spec;
}

// ---------- itens de cura ----------
export function buildBandage() {
  const g = new THREE.Group();
  const roll = cylY(0.03, 0.05, MAT.wrap, 0, 0, 0, 10);
  roll.rotation.z = Math.PI / 2;
  g.add(roll);
  const stripe = cylY(0.0305, 0.012, MAT.red, 0, 0, 0, 10);
  stripe.rotation.z = Math.PI / 2;
  g.add(stripe);
  const tail = box(0.05, 0.002, 0.04, MAT.wrap, 0.0, -0.03, 0.025);
  tail.rotation.x = 0.4;
  g.add(tail);
  return g;
}
export function buildMedkit() {
  const g = new THREE.Group();
  g.add(box(0.16, 0.1, 0.06, MAT.white));
  g.add(box(0.168, 0.012, 0.064, MAT.red, 0, 0.0, 0));
  g.add(box(0.04, 0.012, 0.062, MAT.red, 0, 0.0, 0).translateY(0.02));
  const plus1 = box(0.05, 0.016, 0.004, MAT.red, 0, 0.0, 0.031);
  const plus2 = box(0.016, 0.05, 0.004, MAT.red, 0, 0.0, 0.031);
  g.add(plus1, plus2);
  g.add(box(0.05, 0.012, 0.05, MAT.iron, 0, 0.056, 0));
  return g;
}
// Cartucho de escopeta calibre 12 (~7 cm × 1,9 cm): tubo plástico com frisos, ponta fechada em
// estrela (-Z, entra primeiro no tubo), base de latão com aro e espoleta (+Z). Materiais em cache.
const SHELL_MATS = new Map();
function shellMats(color) {
  if (!SHELL_MATS.has(color)) {
    const c = new THREE.Color(color);
    SHELL_MATS.set(color, {
      hull: std(color, 0.55, 0, { emissive: c.clone().multiplyScalar(0.06) }),
      crimp: std(c.clone().multiplyScalar(0.62).getHex(), 0.7),
      rib: std(c.clone().multiplyScalar(0.8).getHex(), 0.6),
      head: std(0xc9a25a, 0.32, 0.85), primer: std(0x9a9da2, 0.3, 0.9),
    });
  }
  return SHELL_MATS.get(color);
}
export function buildShell(color = 0xb03a2e) {
  const g = new THREE.Group(), m = shellMats(color), R = 0.0093;
  g.add(cylZ(R, R, 0.05, m.hull, 0, 0, -0.008, 16));                       // tubo plástico
  for (const z of [-0.026, -0.016, -0.006, 0.004]) g.add(cylZ(R + 0.0004, R + 0.0004, 0.0018, m.rib, 0, 0, z, 16)); // frisos
  g.add(cylZ(R * 0.72, R, 0.005, m.crimp, 0, 0, -0.0355, 16));             // ponta dobrada
  const star = new THREE.Mesh(new THREE.CircleGeometry(R * 0.72, 6), m.crimp); // fechamento em estrela (6 dobras)
  star.rotation.y = Math.PI; star.position.z = -0.0381; g.add(star);
  g.add(cylZ(R + 0.0003, R + 0.0003, 0.016, m.head, 0, 0, 0.025, 16));     // base de latão
  g.add(cylZ(R + 0.0014, R + 0.0014, 0.0024, m.head, 0, 0, 0.0342, 16));   // aro
  g.add(cylZ(0.0027, 0.0027, 0.0012, m.primer, 0, 0, 0.036, 12));          // espoleta
  return g;
}
export function buildCartridgeCase() {
  return cylZ(0.0045, 0.0045, 0.02, MAT.brass, 0, 0, 0, 6);
}
