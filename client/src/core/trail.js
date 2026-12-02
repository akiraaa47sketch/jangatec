// Rastro da lâmina (swoosh): uma fita que segue a ponta e o meio da arma durante o golpe e some
// em ~0,15 s. A força do rastro acompanha a velocidade da ponta — no começo do golpe quase não
// aparece, no corte rápido fica cheio, e no hit-stop ele congela junto com o mundo.
// Serve para a 1ª pessoa (cena do viewmodel) e para a 3ª (cena do mundo).
import * as THREE from '../three.js';

const N = 18; // amostras (pares base/ponta) guardadas
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _inv = new THREE.Matrix4(), _p = new THREE.Vector3();

export class SwingTrail {
  constructor(scene, { life = 0.15, refSpeed = 9, strength = 0.6, baseFrac = 0.35 } = {}) {
    this.life = life; this.refSpeed = refSpeed; this.baseFrac = baseFrac;
    this.samples = [];      // { a: Vector3, b: Vector3, age, k }
    this.color = new THREE.Color(0xffffff);
    this.ref = null; this.base = new THREE.Vector3(); this.tip = new THREE.Vector3(); this.has = false;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 2 * 3); this.alpha = new Float32Array(N * 2); this.edge = new Float32Array(N * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setAttribute('aEdge', new THREE.BufferAttribute(this.edge, 1));
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: this.color }, uStr: { value: strength } },
      vertexShader: `attribute float aAlpha; attribute float aEdge; varying float vA; varying float vE;
        void main() { vA = aAlpha; vE = aEdge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      // mais forte perto da ponta (vE = 1) e esmaecendo para o meio da arma
      fragmentShader: `uniform vec3 uColor; uniform float uStr; varying float vA; varying float vE;
        void main() { float a = vA * vE * vE * uStr; gl_FragColor = vec4(uColor, a); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.userData.noShadow = true; this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  // Descobre a ponta da arma: o vértice mais distante da empunhadura (origem de `ref`).
  // A base do rastro fica a ~35% do caminho (o rastro cobre só a parte que "corta").
  setWeapon(ref, model) {
    this.ref = ref; this.has = false; this.samples.length = 0;
    if (!ref || !model) return;
    ref.updateMatrixWorld(true);
    _inv.copy(ref.matrixWorld).invert();
    let best = -1;
    model.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.visible === false) return;
      const pa = o.geometry.attributes.position, step = Math.max(1, Math.floor(pa.count / 400));
      for (let i = 0; i < pa.count; i += step) {
        _p.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld).applyMatrix4(_inv);
        const d = _p.lengthSq();
        if (d > best) { best = d; this.tip.copy(_p); }
      }
    });
    if (best <= 0.0004) return; // arma minúscula / sem malha
    this.base.copy(this.tip).multiplyScalar(this.baseFrac);
    this.has = true;
  }

  // active = golpe em andamento; color = cor do rastro deste golpe
  update(dt, active, color) {
    if (color != null) this.color.set(color);
    for (const s of this.samples) s.age += dt;
    while (this.samples.length && this.samples[0].age > this.life) this.samples.shift();
    if (active && this.has && this.ref && this.ref.parent) {
      this.ref.updateMatrixWorld(true);
      _a.copy(this.base).applyMatrix4(this.ref.matrixWorld);
      _b.copy(this.tip).applyMatrix4(this.ref.matrixWorld);
      // posição no espaço do pai da fita (a cena), para funcionar com a cena do viewmodel também
      const last = this.samples[this.samples.length - 1];
      const speed = last && dt > 0 ? last.b.distanceTo(_b) / dt : 0;
      const k = Math.min(1, Math.max(0, (speed - this.refSpeed * 0.25) / this.refSpeed));
      this.samples.push({ a: _a.clone(), b: _b.clone(), age: 0, k: last ? Math.max(k, last.k * 0.6) : 0 });
      while (this.samples.length > N) this.samples.shift();
    }
    const n = this.samples.length;
    this.mesh.visible = n >= 2;
    if (n < 2) return;
    for (let i = 0; i < N; i++) {
      const s = this.samples[Math.min(i, n - 1)], j = i * 2;
      this.pos[j * 3] = s.a.x; this.pos[j * 3 + 1] = s.a.y; this.pos[j * 3 + 2] = s.a.z;
      this.pos[j * 3 + 3] = s.b.x; this.pos[j * 3 + 4] = s.b.y; this.pos[j * 3 + 5] = s.b.z;
      const fade = i < n ? Math.max(0, 1 - s.age / this.life) * s.k * (i / (n - 1)) : 0;
      this.alpha[j] = this.alpha[j + 1] = fade;
      this.edge[j] = 0; this.edge[j + 1] = 1;
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true; g.attributes.aEdge.needsUpdate = true;
  }

  clear() { this.samples.length = 0; this.mesh.visible = false; }
}
