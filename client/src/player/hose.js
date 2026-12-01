// Braço de mangueira (desenho animado) para a 3ª pessoa: um tubo refeito a cada quadro numa curva
// cúbica do ombro até DENTRO da luva, chegando alinhado com o antebraço da mão — não existe pulso
// "quebrado": a luva sempre continua a linha do braço. (A 1ª pessoa usa o mesmo princípio em
// viewmodel-parts.js → buildArm/hoseLine.)
import * as THREE from '../three.js';

const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3();

export function makeHose(radius, mat, rings = 22, sides = 10) {
  const nV = (rings + 1) * (sides + 1), pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), idx = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.castShadow = true;
  const C = Array.from({ length: rings + 1 }, () => new THREE.Vector3());
  // P0 = ombro, P1/P2 = alças da curva, P3 = ponta (dentro da luva). up = referência para não torcer.
  function update(P0, P1, P2, P3, up) {
    for (let i = 0; i <= rings; i++) {
      const u = i / rings, m = 1 - u;
      C[i].copy(P0).multiplyScalar(m * m * m).addScaledVector(P1, 3 * m * m * u).addScaledVector(P2, 3 * m * u * u).addScaledVector(P3, u * u * u);
    }
    _t.subVectors(C[1], C[0]).normalize();
    _n.copy(up).addScaledVector(_t, -up.dot(_t));
    if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0).addScaledVector(_t, -_t.x);
    _n.normalize();
    let k = 0;
    for (let i = 0; i <= rings; i++) {
      _t.subVectors(C[Math.min(rings, i + 1)], C[Math.max(0, i - 1)]).normalize();
      _n.addScaledVector(_t, -_n.dot(_t)).normalize(); // transporte paralelo
      _b.crossVectors(_t, _n);
      const r = radius * (1.06 - 0.12 * i / rings), c = C[i];
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
        const nx = _n.x * cs + _b.x * sn, ny = _n.y * cs + _b.y * sn, nz = _n.z * cs + _b.z * sn;
        nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
        pos[k] = c.x + nx * r; pos[k + 1] = c.y + ny * r; pos[k + 2] = c.z + nz * r;
        k += 3;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    geo.computeBoundingSphere();
  }
  return { mesh, update };
}
