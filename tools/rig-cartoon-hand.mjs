// Rig automático das luvas de desenho (Tripo): mesh estático de 2 braços-mangueira com luva →
// 1 mão DIREITA com esqueleto (punho + dedos × 3 juntas + polegar × 2) e pesos de pele, na mesma
// convenção da mão 3D (tools/rig-hand.mjs): origem no punho, dedos para -Z, palma para -Y,
// polegar em -X. Corta o braço logo acima do punho da luva (o braço do jogo é o tubo procedural).
//
// Diferente do rig-hand (mãos abertas), aqui os dedos vêm DOBRADOS: cada dedo é achado pela distância
// geodésica a partir do pulso (as pontas são os máximos; um dedo "nasce" onde se separa da palma).
// A dobra que o dedo já tem vira a dobra de repouso (extras.bend), que o jogo desfaz em setPose.
//
// uso: node rig-cartoon-hand.mjs entrada.glb saida.glb [triângulos=14000]
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';

await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const src = await io.read(process.argv[2]);
await src.transform(dequantize());
const prim0 = src.getRoot().listMeshes()[0].listPrimitives()[0];
const P0 = prim0.getAttribute('POSITION').getArray(), I0 = prim0.getIndices().getArray();
const TARGET = +(process.argv[4] || 14000);
const V3 = (a, i) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
const amin = (a) => a.reduce((m, v) => (v < m ? v : m), Infinity), amax = (a) => a.reduce((m, v) => (v > m ? v : m), -Infinity);

// ---------- solda + componentes (um por braço) ----------
const nv0 = P0.length / 3, weldId = new Int32Array(nv0), key = new Map();
let wpos = [];
for (let i = 0; i < nv0; i++) {
  const k = `${P0[i * 3].toFixed(5)},${P0[i * 3 + 1].toFixed(5)},${P0[i * 3 + 2].toFixed(5)}`;
  if (!key.has(k)) { key.set(k, wpos.length / 3); wpos.push(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]); }
  weldId[i] = key.get(k);
}
wpos = new Float32Array(wpos);
const nw = wpos.length / 3, par = new Int32Array(nw).map((_, i) => i);
const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
const tri = new Uint32Array(I0.length);
for (let t = 0; t < I0.length; t++) tri[t] = weldId[I0[t]];
for (let t = 0; t < tri.length; t += 3) { const a = find(tri[t]); par[find(tri[t + 1])] = a; par[find(tri[t + 2])] = a; }
const compTris = new Map();
for (let t = 0; t < tri.length; t += 3) { const r = find(tri[t]); if (!compTris.has(r)) compTris.set(r, []); compTris.get(r).push(t); }
const comps = [...compTris.values()].sort((a, b) => b.length - a.length).slice(0, 2);
console.log('braços', comps.map((c) => c.length).join(' + '), 'triângulos');

// ---------- eixo do braço, punho da luva (cuff) e pulso ----------
function armInfo(tris) {
  const ids = [...new Set(tris.flatMap((t) => [tri[t], tri[t + 1], tri[t + 2]]))];
  const c = new THREE.Vector3(); for (const i of ids) c.add(V3(wpos, i)); c.divideScalar(ids.length);
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of ids) { const d = V3(wpos, i).sub(c).toArray(); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b]; }
  let e = new THREE.Vector3(0.3, 0.6, 0.7).normalize();
  for (let k = 0; k < 200; k++) e = new THREE.Vector3(C[0][0] * e.x + C[0][1] * e.y + C[0][2] * e.z, C[1][0] * e.x + C[1][1] * e.y + C[1][2] * e.z, C[2][0] * e.x + C[2][1] * e.y + C[2][2] * e.z).normalize();
  const s = ids.map((i) => V3(wpos, i).sub(c).dot(e)), lo = amin(s), hi = amax(s);
  const B = 120, bins = Array.from({ length: B }, () => []);
  ids.forEach((i, k) => bins[Math.min(B - 1, Math.floor((s[k] - lo) / (hi - lo) * B))].push(i));
  const prof = bins.map((b) => {
    if (!b.length) return { r: 0, c: null };
    const cc = new THREE.Vector3(); for (const i of b) cc.add(V3(wpos, i)); cc.divideScalar(b.length);
    let r = 0; for (const i of b) { const d = V3(wpos, i).sub(cc); d.addScaledVector(e, -d.dot(e)); r = Math.max(r, d.length()); }
    return { r, c: cc };
  });
  // a mão fica na ponta mais larga; vira o perfil para ir do OMBRO (0) até a MÃO (B-1)
  const endR = (a, b) => amax(prof.slice(a, b).map((p) => p.r));
  if (endR(0, B * 0.2) > endR(B * 0.8, B)) { prof.reverse(); e.negate(); }
  const rs = prof.slice(Math.floor(B * 0.25), Math.floor(B * 0.5)).map((p) => p.r).sort((a, b) => a - b);
  const tubeR = rs[rs.length >> 1];
  let cuffTop = -1; for (let b = Math.floor(B * 0.3); b < B; b++) if (prof[b].r > tubeR * 1.2) { cuffTop = b; break; }
  const cuffR = [1, 2, 3].map((k) => prof[cuffTop + k].r).sort((a, b) => a - b)[1];
  let handTop = -1; for (let b = cuffTop + 2; b < B; b++) if (prof[b].r > cuffR * 1.1) { handTop = b; break; }
  const binLen = (hi - lo) / B;
  // eixo local do punho: do meio do cuff para o tubo logo acima
  const cuffC = prof[Math.round((cuffTop + handTop) / 2)].c, tubeC = prof[Math.max(0, cuffTop - 6)].c;
  const up = tubeC.clone().sub(cuffC).normalize();                   // do pulso para o ombro
  console.log(`tubo r=${tubeR.toFixed(3)} cuff r=${cuffR.toFixed(3)} cuff ${cuffTop}→${handTop} (bin ${binLen.toFixed(4)})`);
  return { ids, up, cuffC, tubeR, cuffR, wristC: prof[handTop].c.clone(), cuffTopC: prof[cuffTop].c.clone(), binLen };
}

// ---------- pega um braço, corta acima do cuff e simplifica ----------
function cutAndSimplify(tris, A) {
  const keep = [], cutD = A.cuffTopC.clone().sub(A.wristC).dot(A.up) + 0.012; // 1,2 cm de tubo acima do cuff
  for (const t of tris) {
    let ok = true;
    for (let k = 0; k < 3; k++) if (V3(wpos, tri[t + k]).sub(A.wristC).dot(A.up) > cutD) ok = false;
    if (ok) keep.push(tri[t], tri[t + 1], tri[t + 2]);
  }
  const used = [...new Set(keep)], remap = new Map(used.map((v, k) => [v, k]));
  const pos = new Float32Array(used.length * 3); used.forEach((v, k) => pos.set([wpos[v * 3], wpos[v * 3 + 1], wpos[v * 3 + 2]], k * 3));
  const idx = new Uint32Array(keep.map((v) => remap.get(v)));
  const [sidx] = MeshoptSimplifier.simplify(idx, pos, 3, TARGET * 3, 0.002, ['LockBorder']);
  const u2 = [...new Set(sidx)], r2 = new Map(u2.map((v, k) => [v, k]));
  const p2 = new Float32Array(u2.length * 3); u2.forEach((v, k) => p2.set([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], k * 3));
  return { pos: p2, idx: new Uint32Array([...sidx].map((v) => r2.get(v))) };
}

// ---------- distância geodésica do pulso + dedos (árvore de junções da distância) ----------
function fingers(pos, idx, A) {
  const n = pos.length / 3, adj = Array.from({ length: n }, () => new Map());
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + (k + 1) % 3], d = V3(pos, a).distanceTo(V3(pos, b));
    adj[a].set(b, d); adj[b].set(a, d);
  }
  const h = (i) => V3(pos, i).sub(A.wristC).dot(A.up);                // > 0: lado do braço
  const dist = new Float64Array(n).fill(Infinity), heap = [];
  const push = (i, d) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  for (let i = 0; i < n; i++) if (h(i) >= 0) { dist[i] = 0; push(i, 0); }  // tudo do pulso para cima é "0"
  while (heap.length) { const [d, i] = pop(); if (d > dist[i]) continue; for (const [j, w] of adj[i]) if (d + w < dist[j]) { dist[j] = d + w; push(j, d + w); } }
  // árvore de junções: vértices em ordem decrescente de distância; cada componente "nasce" numa ponta
  const order = [...Array(n).keys()].sort((a, b) => dist[b] - dist[a]);
  const cp = new Int32Array(n).fill(-1), birth = new Map(), deaths = [];
  const f2 = (a) => { while (cp[a] !== a) { cp[a] = cp[cp[a]]; a = cp[a]; } return a; };
  for (const i of order) {
    cp[i] = i; birth.set(i, { d: dist[i], tip: i });
    for (const j of adj[i].keys()) {
      if (cp[j] < 0) continue;
      const a = f2(i), b = f2(j); if (a === b) continue;
      const [old, young] = birth.get(a).d >= birth.get(b).d ? [a, b] : [b, a];
      deaths.push({ tip: birth.get(young).tip, birth: birth.get(young).d, death: dist[i] });
      cp[young] = old;
    }
  }
  const maxD = dist[order[0]];
  if (process.env.DBG) console.log('top', deaths.sort((a, b) => (b.birth - b.death) - (a.birth - a.death)).slice(0, 8).map((x) => `${x.birth.toFixed(3)}/${x.death.toFixed(3)}`).join(' '));
  const pers = deaths.filter((x) => x.birth - x.death > maxD * 0.12).sort((a, b) => (b.birth - b.death) - (a.birth - a.death));
  // a ponta mais longe de todas nunca "morre": a base dela = a mais alta das bases das outras
  const fl = [{ tip: order[0], birth: maxD, death: amax(pers.map((x) => x.death)) }, ...pers].slice(0, 5);
  console.log('dedos achados', fl.length, fl.map((x) => `${x.birth.toFixed(3)}/${x.death.toFixed(3)}`).join(' '));
  // região de cada dedo: o que liga na ponta passando só por distância > base
  const owner = new Int32Array(n).fill(-1);
  fl.forEach((f, k) => {
    const st = [f.tip]; owner[f.tip] = k;
    while (st.length) { const i = st.pop(); for (const j of adj[i].keys()) if (owner[j] < 0 && dist[j] > f.death) { owner[j] = k; st.push(j); } }
  });
  // dedos de desenho ficam colados uns nos outros quase até a ponta: a separação acima é só o fim
  // deles. Estende cada dedo (menos o polegar) até a linha dos nós, crescendo pela superfície a
  // partir do que já é de cada um (a divisa entre dois dedos colados fica no meio).
  const thumbK = fl.reduce((b, f, k) => (f.death < fl[b].death ? k : b), 0);
  const kD = Math.max(fl[thumbK].death, maxD * 0.56);
  const owner0 = owner.slice(); // antes de estender (para achar onde cada dedo se solta)
  const q = []; for (let i = 0; i < n; i++) if (owner[i] >= 0 && owner[i] !== thumbK) q.push(i);
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    for (const j of adj[i].keys()) if (owner[j] < 0 && dist[j] > kD) { owner[j] = owner[i]; q.push(j); }
  }
  fl.forEach((f, k) => { f.sepD = f.death; if (k !== thumbK) f.death = Math.min(f.death, kD); });
  // cadeia de cada dedo: centroides de faixas de distância da base até a ponta
  const chains = fl.map((f, k) => {
    const sel = []; for (let i = 0; i < n; i++) if (owner[i] === k) sel.push(i);
    const pts = [0, 0.45, 0.75, 1].map((u) => {
      const d = f.death + (f.birth - f.death) * u, w = (f.birth - f.death) * 0.08 + 0.002;
      const near = sel.filter((i) => Math.abs(dist[i] - d) < w);
      if (u === 1 || !near.length) return V3(pos, f.tip);
      const c = new THREE.Vector3(); for (const i of near) c.add(V3(pos, i)); return c.divideScalar(near.length);
    });
    // onde o dedo se solta dos vizinhos (antes de estender): bom para ordem e para o lado da palma
    const sn = sel.filter((i) => owner0[i] === k && Math.abs(dist[i] - f.sepD) < 0.01 + (f.birth - f.sepD) * 0.05);
    const sep = new THREE.Vector3(); for (const i of sn) sep.add(V3(pos, i)); if (sn.length) sep.divideScalar(sn.length); else sep.copy(pts[1]);
    return { ...f, pts, sel, sep };
  });
  return { dist, owner, chains, adj };
}

// ---------- monta a mão direita ----------
const A = comps.map(armInfo);
const pick = 0; // qualquer braço serve: se for o esquerdo, espelha
const arm = cutAndSimplify(comps[pick], A[pick]);
const { dist, owner, chains } = fingers(arm.pos, arm.idx, A[pick]);
const n = arm.pos.length / 3, W = A[pick].wristC.clone();
// polegar: o dedo que se separa mais perto do pulso (menor base)
const thumbK = chains.reduce((b, c, k) => (c.death < chains[b].death ? k : b), 0);
const fingerKs = chains.map((_, k) => k).filter((k) => k !== thumbK);
// ordem lateral: do mais perto do polegar ao mais longe (indicador → mindinho)
const tb = chains[thumbK].pts[0];
fingerKs.sort((a, b) => chains[a].sep.distanceTo(tb) - chains[b].sep.distanceTo(tb));
const sp = fingerKs.map((k) => chains[k].sep); // referencial da mão pelos pontos de separação (as bases estendidas ficam tortas)
const kmid = sp.length >= 4 ? sp[1].clone().add(sp[2]).multiplyScalar(0.5) : sp[Math.floor(sp.length / 2)].clone();
let Z = W.clone().sub(kmid).normalize();                                  // +Z: para o pulso
let X = sp[sp.length - 1].clone().sub(sp[0]); X.addScaledVector(Z, -X.dot(Z)).normalize(); // indicador em -X
let Y = new THREE.Vector3().crossVectors(Z, X);
// os dedos dobram para a palma (-Y); se dobram para +Y, é a mão esquerda → espelha
const curl = fingerKs.reduce((s, k) => s + chains[k].pts[3].clone().sub(chains[k].sep).dot(Y), 0);
const mirror = curl > 0;
if (mirror) { X.negate(); Y = new THREE.Vector3().crossVectors(Z, X); }
console.log('mão', mirror ? 'esquerda (espelhada)' : 'direita', 'dedos', fingerKs.length, '+ polegar');
const SCALE = 0.095 / W.distanceTo(kmid);
const tf = (v) => { const d = v.clone().sub(W); return new THREE.Vector3(d.dot(X) * SCALE, d.dot(Y) * SCALE, d.dot(Z) * SCALE); };
const pos = new Float32Array(n * 3);
for (let i = 0; i < n; i++) pos.set(tf(V3(arm.pos, i)).toArray(), i * 3);
const idx = arm.idx.slice();
if (mirror) for (let t = 0; t < idx.length; t += 3) { const a = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = a; } // espelhar inverte o sentido dos triângulos
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
const nor = g.attributes.normal.array;
const fch = fingerKs.map((k) => chains[k].pts.map(tf)), tch = chains[thumbK].pts.map(tf);
const thumbChain = [tch[0], tch[1].clone().lerp(tch[2], 0.5), tch[3]];
console.log('polegar x', thumbChain[0].x.toFixed(3), 'dedos x', fch.map((c) => c[0].x.toFixed(3)).join(' '), 'pontas y', fch.map((c) => c[3].y.toFixed(3)).join(' '));
const cuffR = A[pick].cuffR * SCALE, armR = A[pick].tubeR * SCALE;
console.log('escala', SCALE.toFixed(3), 'raio cuff', cuffR.toFixed(4), 'raio braço', armR.toFixed(4));

// ---------- ossos (mesmo formato do rig-hand) ----------
const bones = [{ name: 'punho', parent: -1, world: new THREE.Matrix4() }];
const frame = (a, b) => {
  const z = new THREE.Vector3().subVectors(a, b).normalize();
  let y = new THREE.Vector3(0, 1, 0); y.addScaledVector(z, -y.dot(z)); if (y.lengthSq() < 1e-6) y.set(0, 0, 1).addScaledVector(z, -z.z); y.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(a);
};
const segs = [null];
fch.forEach((c, f) => { for (let j = 0; j < 3; j++) { bones.push({ name: `d${f}_${j}`, parent: j === 0 ? 0 : bones.length - 1, world: frame(c[j], c[j + 1]) }); segs.push([c[j], c[j + 1]]); } });
const thumb0 = bones.length;
bones.push({ name: 'pol_0', parent: 0, world: frame(thumbChain[0], thumbChain[1]) }); segs.push([thumbChain[0], thumbChain[1]]);
bones.push({ name: 'pol_1', parent: bones.length - 1, world: frame(thumbChain[1], thumbChain[2]) }); segs.push([thumbChain[1], thumbChain[2]]);
// dobra de repouso: os dedos já vêm curvos (o "y" de cada osso segue o +Y da mão, então o eixo X é o da dobra)
const restBend = bones.map((b) => {
  if (!/^d\d_/.test(b.name)) return 0;
  const dir = new THREE.Vector3(0, 0, -1).transformDirection(b.world);
  const par = b.parent === 0 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 0, -1).transformDirection(bones[b.parent].world);
  const ax = new THREE.Vector3(1, 0, 0).transformDirection(b.world);
  return Math.atan2(new THREE.Vector3().crossVectors(par, dir).dot(ax), par.dot(dir));
});
console.log('dobras de repouso (graus):', restBend.map((a) => Math.round(a * 57.3)).join(' '));

// ---------- pesos: cada vértice do dedo segue o osso mais perto, com transição nas juntas ----------
const segDist = (p, [a, b]) => { const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return { d: p.distanceTo(a.clone().addScaledVector(ab, t)), t }; };
const joints = new Uint16Array(n * 4), weights = new Float32Array(n * 4);
const boneOfFinger = new Map(fingerKs.map((k, f) => [k, [1 + f * 3, 2 + f * 3, 3 + f * 3]])); boneOfFinger.set(thumbK, [thumb0, thumb0 + 1]);
const span = new Map(chains.map((c, k) => [k, c]));
for (let i = 0; i < n; i++) {
  const p = V3(pos, i);
  // vértice perto da base de um dedo (logo abaixo dela) também acompanha um pouco
  let k = owner[i];
  if (k < 0) { // palma: o dedo cuja base está a até 1,2 cm (geodésico) abaixo
    let best = -1, bd = Infinity;
    for (const [kk, c] of span) { const g2 = c.death - dist[i]; if (g2 >= 0 && g2 < 0.012 / SCALE && p.distanceTo(tf(c.pts[0])) < bd) { bd = p.distanceTo(tf(c.pts[0])); best = kk; } }
    if (best < 0) { joints[i * 4] = 0; weights[i * 4] = 1; continue; }
    const m = 1 - (chains[best].death - dist[i]) / (0.012 / SCALE); // 1 na base → 0 longe
    joints.set([boneOfFinger.get(best)[0], 0, 0, 0], i * 4); weights.set([0.5 * m, 1 - 0.5 * m, 0, 0], i * 4); continue;
  }
  const cands = boneOfFinger.get(k);
  const ds = cands.map((b) => ({ b, ...segDist(p, segs[b]) })).sort((a, b) => a.d - b.d);
  const best = ds[0], out = [], first = best.b === cands[0];
  if (first && best.t < 0.25) { const w = 0.5 + 2 * best.t; out.push([best.b, w], [0, 1 - w]); }
  else if (best.t < 0.2 && !first) { const w = 0.5 + 2.5 * best.t; out.push([best.b, w], [best.b - 1, 1 - w]); }
  else if (best.t > 0.8 && best.b !== cands[cands.length - 1]) { const w = 0.5 + 2.5 * (1 - best.t); out.push([best.b, w], [best.b + 1, 1 - w]); }
  else out.push([best.b, 1]);
  const tot = out.reduce((s, o) => s + o[1], 0);
  out.slice(0, 4).forEach(([b, w], j) => { joints[i * 4 + j] = b; weights[i * 4 + j] = w / tot; });
}

// ---------- grava GLB com pele ----------
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('mao');
const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
const mat = doc.createMaterial('luva').setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(0.6);
const p2 = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', pos)).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor)))
  .setAttribute('JOINTS_0', acc('VEC4', joints)).setAttribute('WEIGHTS_0', acc('VEC4', weights)).setIndices(acc('SCALAR', idx)).setMaterial(mat);
if (process.env.DBG) { // cor por dedo (depuração)
  const pal = [[1, 0.2, 0.2], [0.2, 1, 0.2], [0.2, 0.4, 1], [1, 1, 0.2], [1, 0.2, 1], [0.2, 1, 1]], col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(owner[i] < 0 ? [0.9, 0.9, 0.9] : pal[owner[i]], i * 3);
  p2.setAttribute('COLOR_0', acc('VEC3', col));
}
const mesh = doc.createMesh('mao').addPrimitive(p2);
const nodes = bones.map((b) => doc.createNode(b.name));
const local = bones.map((b) => (b.parent < 0 ? b.world.clone() : new THREE.Matrix4().copy(bones[b.parent].world).invert().multiply(b.world)));
bones.forEach((b, i) => {
  const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); local[i].decompose(t, q, s);
  nodes[i].setTranslation(t.toArray()).setRotation(q.toArray()).setExtras({ bend: restBend[i] });
  if (b.parent >= 0) nodes[b.parent].addChild(nodes[i]);
});
const ibm = new Float32Array(bones.length * 16); bones.forEach((b, i) => ibm.set(new THREE.Matrix4().copy(b.world).invert().toArray(), i * 16));
const skin = doc.createSkin('mao').setSkeleton(nodes[0]).setInverseBindMatrices(acc('MAT4', ibm));
for (const nd of nodes) skin.addJoint(nd);
scene.addChild(nodes[0]).addChild(doc.createNode('pele').setMesh(mesh).setSkin(skin).setExtras({ cuffR, armR, cartoon: true }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(process.argv[3], doc);
console.log('verts', n, 'tris', idx.length / 3, 'ossos', bones.length);
