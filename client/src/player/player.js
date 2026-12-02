// Personagem: andar/correr/pular, nado, parkour e câmera (1ª e 3ª pessoa) com colisão.
// Movimento com embalo: no chão acelera e freia rápido; no ar mantém a velocidade e o controle só
// ajusta a direção. Pulo com "coyote time" (ainda dá para pular logo depois de sair da borda) e pulo
// guardado (apertar um pouco antes de tocar o chão também vale).
// Parkour: pular contra uma borda (ou chegar nela no ar indo para a frente) agarra e sobe; correndo
// contra um obstáculo baixo, passa por cima sozinho. Correndo + agachar = DESLIZE (pule no fim para
// manter o embalo). Agachar perto do chão numa queda alta = ROLAMENTO: amortece o dano da queda.
import * as THREE from '../three.js';
import { fitWeaponToHand } from './pillhands.js';
import { rot, clamp, lerp, lerpAngle } from '../core/util.js';
import { CFG } from '../config.js';
import { waveHeight, cameraWaterY } from '../world/ocean.js';
import { makeHumanoid, animateHumanoid } from './model.js';
import { makePill, animatePill, disposePill, PILL_DEFAULT, PILL_SCALE } from './pill.js';
import { sfx } from '../core/sfx.js';
import { cam as camSet } from '../core/camsettings.js';
import { setPillVest } from './vest.js';

// tipo de empunhadura das armas de fogo em 3ª pessoa
const GUN_TYPE = { minigun: 'long', revolver: 'pistol', pistola: 'pistol', escopeta: 'long', rifle: 'long', rifle_precisao: 'long' };

// Ajustes do movimento (m/s, m/s², s)
const MOVE = {
  accel: 40, brake: 32,          // chão: acelerar / frear (sem tecla)
  airAccel: 11, airDrag: 0.35,   // ar: quanto o controle muda a velocidade; arrasto sem tecla
  lockK: 0.15,                   // empurrão (golpe, chute, pancada): o controle fica fraco por um instante
  coyote: 0.12, buffer: 0.15,    // pular logo depois de sair da borda / pulo apertado antes de tocar o chão
  slide: { min: 6.0, boost: 1.6, max: 9.6, friction: 6.5, dur: 0.95, cd: 0.45, steer: 2.2, stop: 2.8 },
  roll: { window: 0.4, min: -8.5, safe: -20, dur: 0.55, speed: 5.5 }, // agachar até 0,4 s antes de tocar o chão
  hardLand: -10.5, lag: 0.22,    // queda pesada sem rolar: passo travado por um instante
  ledge: { reach: 1.95, cap: 2.5, min: 0.55 }, // no ar: mãos alcançam 1,95 m acima dos pés; até 2,5 m acima de onde pulou
  vault: { max: 1.05, min: 0.5 }, // correndo: passa sozinho por cima de obstáculos de 0,5 a 1,05 m
};
const _v = new THREE.Vector3(), _d = new THREE.Vector3();
const smoothstep = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
// aproxima a velocidade horizontal de (tx, tz) andando no máximo `step` (m/s) neste quadro
function moveToward(v, tx, tz, step) {
  const ex = tx - v.x, ez = tz - v.z, l = Math.hypot(ex, ez);
  if (l <= step || l < 1e-6) { v.x = tx; v.z = tz; return; }
  v.x += ex / l * step; v.z += ez / l * step;
}

export class Player {
  constructor(G) {
    this.G = G;
    this.body = {
      pos: new THREE.Vector3(0, 1.5, -1), vel: new THREE.Vector3(), radius: 0.35, height: 1.7,
      grounded: false, groundSet: null, carrier: null, landVel: 0,
    };
    this.yaw = 0; this.camYaw = Math.PI; this.camPitch = 0.3; this.camDist = 5.2;
    this.camTarget = new THREE.Vector3(0, 2, 0);
    this.swimming = false; this.mantle = null; this.dead = false; this.aboard = false;
    this.downed = false; // multiplayer: caído, se arrastando até ser reanimado
    // 1ª pessoa por padrão; [F] alterna. O corpo some só para o próprio jogador.
    this.firstPerson = true; this.fovSens = 1; this.eyeHeight = 1.38;
    this.zoom = 5.2;          // distância da câmera em 3ª pessoa ([I] aproxima, [O] afasta)
    this.aimHold = 0;         // depois de um tiro "do quadril", segura a pose de mira um instante
    this.kick = 0;            // recuo visual dos braços em 3ª pessoa
    this.flashT = 0; this.throwT = -1;
    this.crouching = false; this.crouchK = 0; this.crouchV = 0; // agachar ([Ctrl] segurado): mola 0 = em pé … 1 = agachado
    this.coyote = 0; this.jumpBuf = 0; this.ctrlLock = 0; this.landLag = 0; this.takeoffY = 0; this.crouchAt = -1e9;
    this.sprinting = false; this.sliding = null; this.slideCd = 0; this.landRoll = null;
    this.mesh = makeHumanoid(0xb49b7b, 0xb97251);
    this.proceduralRig = this.mesh.userData.parts.rig;
    this.pillVisual = null;
    this.appearance = { character: 'pilula', pill: { ...PILL_DEFAULT } }; // a pílula é o personagem do jogo
    this.mesh.rotation.order = 'YXZ';
    // Arma em 3ª pessoa: o MESMO modelo detalhado da 1ª pessoa (viewmodel-parts), trocado em combat.equip.
    this.weaponMesh = new THREE.Group();
    this.weaponMesh.visible = false;
    G.scene.add(this.mesh);
    this.ray = new THREE.Raycaster();
    this.applyAppearance();
  }

  setFirstPerson(on) {
    this.firstPerson = !!on;
    this.camTarget.set(this.body.pos.x, this.body.pos.y + 1.6, this.body.pos.z);
    if (this.firstPerson) this.camDist = 0;
    else this.camPitch = clamp(this.camPitch, -0.45, 1.3);
    if (this.G.hud) this.G.hud.msg(this.firstPerson ? 'Câmera em primeira pessoa' : 'Câmera em terceira pessoa');
  }

  // colete balístico aparece no corpo (e os aliados veem pela rede)
  setVest(on) { if (this.pillVisual) setPillVest(this.pillVisual.children[0], on); }

  setAppearance(appearance) {
    this.appearance = { ...this.appearance, ...appearance };
    this.applyAppearance();
  }

  applyAppearance() {
    if (this.pillVisual) {
      if (this.weaponMesh.parent) this.weaponMesh.parent.remove(this.weaponMesh);
      this.mesh.remove(this.pillVisual);
      disposePill(this.pillVisual.children[0]);
      this.pillVisual = null;
    }
    const pill = makePill(this.appearance.pill);
    this.pillVisual = new THREE.Group();
    this.pillVisual.add(pill);
    this.pillVisual.scale.setScalar(PILL_SCALE);
    this.mesh.add(this.pillVisual);
    this.proceduralRig.visible = false;
    pill.userData.parts.hand.add(this.weaponMesh);
    // banjo em 3ª pessoa fica no peito (pendurado na alça), não na mão como uma arma
    if (!this.chestMount) this.chestMount = new THREE.Group();
    pill.userData.parts.body.add(this.chestMount);
    this.chestMount.position.set(0.05, -0.45, 0.62);
    this.chestMount.rotation.set(0.15, Math.PI, 0);
    this.chestMount.scale.setScalar(1.15 / PILL_SCALE);
    pill.userData.onHands = () => this.fitWeapon3P(); // as mãos 3D chegaram depois: reencaixa a arma
    if (this.G.survival && this.G.survival.armor > 0) setPillVest(pill, true); // colete continua vestido
    this.fitWeapon3P();
    if (this.G.viewmodel) this.G.viewmodel.setGloveColor(this.appearance.pill);
  }

  // Arma em 3ª pessoa: com a mão 3D, usa a mesma pegada da 1ª pessoa; sem ela, o encaixe antigo na luva.
  fitWeapon3P() {
    const pill = this.pillVisual && this.pillVisual.children[0];
    if (!pill) return;
    const parts = pill.userData.parts;
    if (this.weaponMesh.parent !== parts.hand) parts.hand.add(this.weaponMesh);
    if (fitWeaponToHand(pill, this.weaponMesh, this.weaponSpec)) return;
    this.weaponMesh.position.set(0, 0, 0);
    this.weaponMesh.rotation.set(-Math.PI / 2, 0, Math.PI); // cano (-Z) segue o braço; topo para cima ao mirar
    this.weaponMesh.scale.setScalar(1.5 / PILL_SCALE); // arma "de desenho": um pouco maior
  }

  // Escada de mão soldada na jangada perto de p (encostado nela, de frente)? → { top, fx, fz } (mundo)
  ladderAt(p) {
    // escadas das torres de vigia das ilhas
    for (const isl of this.G.world ? this.G.world.islands : []) {
      if (!isl.ladders || !isl.ladders.length || Math.hypot(p.x - isl.x, p.z - isl.z) > isl.R + 10) continue;
      for (const L of isl.ladders) {
        const [lx, lz] = rot(p.x - L.x, p.z - L.z, -L.yaw);
        if (Math.abs(lx) > 0.4 || Math.abs(lz) > 0.6 || p.y < L.y0 - 0.3 || p.y > L.top + 0.1) continue;
        const [dx, dz] = rot(0, -L.dir, L.yaw); // para dentro da torre
        return { top: L.top, fx: dx, fz: dz };
      }
    }
    const boat = this.G.boat; if (!boat) return null;
    const [bx, bz] = boat.toLocal(p.x, p.z), by = p.y - boat.set.y;
    for (const piece of boat.pieces.values()) {
      const def = piece.physObj && piece.physObj.def; if (!def || !def.ladder || !piece.col) continue;
      const c = piece.col, [lx, lz] = rot(bx - c.x, bz - c.z, -(c.yaw || 0));
      if (Math.abs(lx) > c.hx + 0.15 || Math.abs(lz) > c.hz + 0.55) continue;
      if (by < c.y - c.hy - 0.3 || by > c.y + c.hy + 0.1) continue;
      // direção "para dentro" da escada (do lado em que o jogador está para o outro lado), no mundo
      const s = lz > 0 ? -1 : 1, [dx, dz] = rot(0, s, (c.yaw || 0) + boat.yaw);
      return { top: boat.set.y + c.y + c.hy, fx: dx, fz: dz };
    }
    return null;
  }

  // Recuo da arma na câmera: sobe na hora e devolve ~65% em seguida (o resto fica: controle no mouse).
  addRecoil(up, side) {
    this.camPitch -= up; this.camYaw -= side;
    const r = this.recoil || (this.recoil = { p: 0, y: 0, wait: 0 });
    r.p += up * 0.65; r.y += side * 0.5; r.wait = 0.07;
  }
  _recoverRecoil(dt) {
    const r = this.recoil; if (!r) return;
    if (r.wait > 0) { r.wait -= dt; return; }
    const k = Math.min(1, 9 * dt), dp = r.p * k, dy = r.y * k;
    this.camPitch += dp; this.camYaw += dy; r.p -= dp; r.y -= dy;
  }

  // Tiro em 3ª pessoa: tranco nos braços, clarão na boca do cano e pose de mira por um instante.
  onShot() { this.aimHold = 0.8; this.kick = 1; this.flashT = 0.06; }
  // ganchos de animação em 3ª pessoa
  onUse(item) { this.useAnim = { item, t: 0, dur: item === 'kit' ? 1.5 : 1.15 }; }
  onThrow() { this.throwT = 0; }
  onStrum() { this.strumK = 1; }
  onHurt(n) { this.hurtT = Math.min(1, 0.4 + n / 30); this.hurtSide = Math.random() < 0.5 ? 1 : -1; }

  forward() { return [-Math.sin(this.camYaw), -Math.cos(this.camYaw)]; }
  // Empurrão vindo de fora (passo do golpe, chute, pancada): soma na velocidade e o controle fica
  // fraco por `lock` s (senão a aceleração "comeria" o empurrão na hora).
  shove(vx, vz, lock = 0.15) {
    const b = this.body;
    b.vel.x += vx; b.vel.z += vz;
    this.ctrlLock = Math.max(this.ctrlLock || 0, lock);
  }

  update(dt, t) {
    const G = this.G, inp = G.input, b = this.body, p = b.pos;
    const rotatingBuild = G.build && G.build.rotating;
    this._recoverRecoil(dt);
    // Câmera: mouse + setas.
    if (!rotatingBuild || (G.build.cameraDragging && inp.mouse.right)) {
      // Em 1ª pessoa a sensibilidade acompanha o zoom da mira (luneta não "foge" do alvo).
      const aimK = G.combat && G.combat.aiming ? camSet.sensAim : 1;
      const sens = (this.firstPerson ? this.fovSens * camSet.sens1p : camSet.sens3p) * aimK;
      this.camYaw -= (inp.mouse.dx * 0.0025 + ((inp.held('camRight') ? 1 : 0) - (inp.held('camLeft') ? 1 : 0)) * 1.8 * dt) * sens;
      const pitchMin = this.firstPerson ? -1.5 : -0.45, pitchMax = this.firstPerson ? 1.5 : 1.3;
      this.camPitch = clamp(this.camPitch + (inp.mouse.dy * 0.0025 + ((inp.held('camDown') ? 1 : 0) - (inp.held('camUp') ? 1 : 0)) * 1.2 * dt) * sens, pitchMin, pitchMax);
    }

    if (this.dead) { this.syncMesh(0, dt); return; }
    if ((G.interact && G.interact.lootOpen) || (G.gfxMenu && G.gfxMenu.open) || (G.keysMenu && G.keysMenu.open) || (G.admin && G.admin.open) || (G.tools && G.tools.menuOpen)) {
      b.vel.x = b.vel.z = 0; this.sliding = null; this.sprinting = false;
      this.syncMesh(0, dt);
      return;
    }
    if (this.mantle) { this.updateMantle(dt); this.syncMesh(0, dt); return; }
    if (G.naval && G.naval.manning) { G.naval.holdPlayer(b); this.syncMesh(0, dt); return; } // no canhão
    if (G.naval && G.naval.zip) { G.naval.holdZip(b, dt); this.syncMesh(0, dt); return; } // atravessando pela corda do gancho (abordagem)

    const aiming = G.combat.aiming, M = G.melee;
    const fwd = (inp.held('forward') ? 1 : 0) - (inp.held('back') ? 1 : 0);
    const side = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0);
    const [fx, fz] = this.forward();
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    let dx = fx * fwd + rx * side, dz = fz * fwd + rz * side;
    const len = Math.hypot(dx, dz), moving = len > 0;
    if (moving) { dx /= len; dz /= len; }
    // temporizadores do pulo, do deslize e dos empurrões
    this.coyote = b.grounded ? MOVE.coyote : Math.max(0, this.coyote - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (inp.act('jump')) this.jumpBuf = MOVE.buffer;
    if (inp.act('crouch')) this.crouchAt = performance.now();
    this.ctrlLock = Math.max(0, this.ctrlLock - dt);
    this.landLag = Math.max(0, this.landLag - dt);
    this.slideCd = Math.max(0, this.slideCd - dt);
    if (b.grounded) this.takeoffY = p.y;
    const hs = Math.hypot(b.vel.x, b.vel.z);
    // correr: [Shift] andando para a frente (não vale mirando, agachado, defendendo ou carregando golpe)
    this.sprinting = inp.held('sprint') && fwd > 0 && !this.swimming && !this.downed && !G.build.active && !aiming && !this.crouching && !this.sliding && !(M && (M.blocking || M.charging));
    // DESLIZE: correndo rápido + agachar
    if (inp.act('crouch') && !this.sliding && !this.landRoll && this.slideCd <= 0 && b.grounded && !this.swimming && !this.downed && hs >= MOVE.slide.min && !(M && M.dodge)) this.startSlide(hs);
    this._updateCrouch(dt);
    let speed = this.swimming ? CFG.swim : this.crouching ? CFG.walk * 0.5 : this.sprinting ? CFG.run : CFG.walk;
    if (this.downed) speed = this.swimming ? CFG.swim * 0.6 : 0.9; // caído: só se arrasta
    if (aiming) speed = Math.min(speed, 3);
    speed *= this.speedMul || 1; // defendendo/carregando golpe anda devagar
    if (this.G.survival.buffs.agua_viva > 0) speed *= 0.5; // queimadura de água-viva: lento
    if (this.landLag > 0) speed *= 0.45; // queda pesada sem rolar
    // furacão: andar CONTRA o empurrão = se firmar (anda devagar e não escorrega)
    this.bracing = 0;
    if (this.drift && moving && this.aboard) {
      const dl = Math.hypot(this.drift.x, this.drift.z) || 1, against = -(dx * this.drift.x + dz * this.drift.z) / dl;
      // se firmando: o passo só vence o vento por pouco (quase parado, avança devagarinho)
      if (against > 0.3) { this.bracing = against * 0.5; speed = Math.min(speed, (dl * (1 - this.bracing) + 0.1) / against); }
    }
    // velocidade horizontal: deslize, rolamento, nado, chão (acelera/freia) ou ar (mantém o embalo)
    if (this.sliding) this.updateSlide(dt, dx, dz, moving);
    else if (this.landRoll) this.updateRoll(dt);
    else if (this.swimming) {
      const k = Math.min(1, 6 * dt);
      b.vel.x += (dx * speed - b.vel.x) * k; b.vel.z += (dz * speed - b.vel.z) * k;
    } else if (b.grounded) {
      moveToward(b.vel, dx * speed, dz * speed, (moving ? MOVE.accel : MOVE.brake) * (this.ctrlLock > 0 ? MOVE.lockK : 1) * dt);
    } else if (moving) {
      const cur = Math.hypot(b.vel.x, b.vel.z);
      moveToward(b.vel, dx * speed, dz * speed, MOVE.airAccel * (this.ctrlLock > 0 ? MOVE.lockK : 1) * dt);
      const now = Math.hypot(b.vel.x, b.vel.z), cap = Math.max(cur, speed);
      if (now > cap) { b.vel.x *= cap / now; b.vel.z *= cap / now; }
    } else { const k = Math.exp(-MOVE.airDrag * dt); b.vel.x *= k; b.vel.z *= k; }
    if (this.dash) { // esquiva: arranque curto que perde velocidade (não é um teleporte)
      const u = Math.min(1, this.dash.t / (this.dash.dur || 0.34)), k = 0.25 + 0.75 * Math.pow(1 - u, 1.5);
      b.vel.x = this.dash.vx * k; b.vel.z = this.dash.vz * k;
    }
    if (this.yank) { b.vel.x = this.yank.vx; b.vel.z = this.yank.vz; if (this.swimming) b.pos.y += 3.5 * dt; } // puxado pelo gancho
    if (this.firstPerson) this.yaw = Math.atan2(fx, fz);
    else if (aiming || this.aimHold > 0 || (this.faceCam && !this.swimming)) this.yaw = lerpAngle(this.yaw, Math.atan2(fx, fz), Math.min(1, 16 * dt)); // [L] trava o corpo na câmera
    else if ((this.sliding || this.landRoll) && hs > 0.5) this.yaw = lerpAngle(this.yaw, Math.atan2(b.vel.x, b.vel.z), Math.min(1, 14 * dt));
    else if (moving) this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), Math.min(1, 12 * dt));

    // pulo (coyote time + pulo guardado) e parkour
    if (this.jumpBuf > 0 && !this.downed && !this.onLadder) this.tryJump(dx, dz, moving);
    // no ar indo contra uma borda: agarra e sobe
    if (!this.mantle && !b.grounded && !this.swimming && !this.onLadder && !this.downed && !this.dash && b.vel.y < 4 && (fwd > 0 || (moving && hs > 1))) {
      const dir = moving ? [dx, dz] : [Math.sin(this.yaw), Math.cos(this.yaw)];
      this.tryMantle(dir[0], dir[1], 'air');
    }
    // correndo contra um obstáculo baixo: passa por cima sozinho (vault)
    if (!this.mantle && this.sprinting && b.grounded && hs > CFG.walk && fwd > 0) this.tryMantle(dx, dz, 'vault');
    if (this.mantle) { this.syncMesh(0, dt); return; }

    const prevY = p.y;
    const wh = waveHeight(p.x, p.z, t);
    // escada de mão soldada na jangada: frente sobe, trás desce, solta = fica parado agarrado
    // escadas: de ilha/jangada só fora d'água; a escada de corda do navio pirata dá para pegar nadando
    const lad = this.downed || this.mantle ? null : (!this.swimming && this.ladderAt(p)) || (G.naval && G.naval.ladderAt(p)) || null;
    this.onLadder = !!lad; this.ladderShip = lad && lad.ship || null;
    if (lad) {
      this.sliding = null; this.landRoll = null;
      const climb = (inp.held('forward') ? 1 : 0) - (inp.held('back') ? 1 : 0);
      b.vel.y = climb * 2.8; p.y += b.vel.y * dt;
      if (p.y > lad.top - 0.05 && climb > 0) { // chegou ao topo: passa por cima da escada
        p.y = lad.top + 0.05; b.vel.x += lad.fx * 2.5; b.vel.z += lad.fz * 2.5;
      }
      if (this.jumpBuf > 0) { this.jumpBuf = 0; b.vel.y = 3; b.vel.x -= lad.fx * 3; b.vel.z -= lad.fz * 3; } // pula para trás
    } else if (this.swimming) { b.vel.y = 0; p.y += (wh - 1.15 - p.y) * Math.min(1, 6 * dt); }
    else { b.vel.y = Math.max(b.vel.y - CFG.gravity * dt, -20); p.y += b.vel.y * dt; }
    p.x += b.vel.x * dt; p.z += b.vel.z * dt;
    if (this.drift && !this.mantle) { const f = 1 - (this.bracing || 0); p.x += this.drift.x * dt * f; p.z += this.drift.z * dt * f; } // vento/giro do furacão
    G.colliders.resolve(b, prevY);

    if (this.swimming && !this.wasSwimming) { if (G.gfx) G.gfx.wetLens(0.5); sfx.splash(p, b.landVel < -6 || this.wasFalling); } // mergulho
    this.wasFalling = b.vel.y < -6;
    // passos (madeira na jangada, areia nas ilhas) e braçadas na água
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if ((b.grounded || this.swimming) && sp > 1 && !this.dead && !this.sliding && !this.landRoll) {
      this.stepAcc = (this.stepAcc || 0) + sp * dt;
      const stride = this.swimming ? 2.2 : sp > CFG.walk + 0.5 ? 1.9 : 1.45;
      if (this.stepAcc > stride) {
        this.stepAcc = 0;
        const surf = this.swimming ? 'water' : b.groundSet === G.boat.set ? 'wood' : b.groundSet && b.groundSet.scrap ? 'metal' : 'sand';
        sfx.step(surf, sp > CFG.walk + 0.5);
      }
    }
    if (this.sliding && G.vfx && b.grounded && Math.random() < dt * 14) G.vfx.dust(p, 1, b.groundSet === G.boat.set ? 0xb8a58a : 0xcbbf9e, 1.4); // poeira do deslize
    if (!this.swimming && this.wasSwimming && G.gfx) G.gfx.wetLens(1);  // saiu da água: lente molhada
    this.wasSwimming = this.swimming;
    this.wasGroundedPrev = this.wasGrounded; this.wasGrounded = b.grounded;
    if (b.grounded) {
      this.swimming = false;
      b.carrier = b.groundSet;
      if (!this.wasGroundedPrev) this.onLand(b.landVel);
    } else if (!this.swimming && p.y < wh - 1.0) {
      this.swimming = true; b.carrier = null; b.vel.y = 0; this.sliding = null; this.landRoll = null;
    } else if (b.carrier) {
      // No ar: continua sendo carregado enquanto estiver sobre o barco.
      const c = b.carrier;
      if (Math.hypot(p.x - c.x, p.z - c.z) > c.radius + 2.5) b.carrier = null;
    }
    this.syncMesh(Math.hypot(b.vel.x, b.vel.z), dt);
  }

  // Tocou o chão: poeira, "amassada", rolamento (agachou pouco antes) ou dano/tranco da queda.
  onLand(lv) {
    const G = this.G, b = this.body, p = b.pos, R = MOVE.roll;
    if (lv < -7 && G.vfx) G.vfx.dust(p, Math.min(18, Math.round(-lv)), 0xcbbf9e, 2 + (-lv) * 0.12); // poeira da aterrissagem
    if (lv < -4) { this.squash = Math.min(1, (-lv - 3) / 10); sfx.land(Math.min(1, (-lv - 4) / 10)); } // amassa ao cair
    if (lv >= R.min || this.downed || this.swimming) return;
    if (performance.now() - this.crouchAt < R.window * 1000 || G.input.held('crouch')) { // ROLAMENTO: transforma a queda em embalo
      const hs = Math.hypot(b.vel.x, b.vel.z), dx = hs > 0.5 ? b.vel.x / hs : Math.sin(this.yaw), dz = hs > 0.5 ? b.vel.z / hs : Math.cos(this.yaw);
      const v = Math.max(R.speed, hs);
      this.landRoll = { t: 0, dur: R.dur, vx: dx * v, vz: dz * v };
      this.sliding = null; this.squash = 0;
      if (lv < R.safe) G.survival.damage((-lv - 13) * 2.5, 'Queda'); // de muito alto ainda machuca (metade)
      return;
    }
    if (lv < -13) G.survival.damage((-lv - 13) * 5, 'Queda');
    if (lv < MOVE.hardLand) this.landLag = MOVE.lag;
  }
  updateRoll(dt) {
    const r = this.landRoll, b = this.body;
    r.t += dt;
    const u = Math.min(1, r.t / r.dur), k = 1 - 0.5 * u;
    b.vel.x = r.vx * k; b.vel.z = r.vz * k;
    if (u >= 1) this.landRoll = null;
  }

  // Pulo: primeiro tenta agarrar uma borda à frente; senão pula (no chão ou logo depois de sair dele).
  // Apertado no ar, fica guardado e sai assim que tocar o chão.
  tryJump(dx, dz, moving) {
    const b = this.body;
    if (this.crouching && !this.sliding) { if (!this._canStand()) return; this.crouching = false; b.height = 1.7; } // pular levanta
    const dir = moving ? [dx, dz] : [Math.sin(this.yaw), Math.cos(this.yaw)];
    const ground = b.grounded || this.coyote > 0;
    if (this.tryMantle(dir[0], dir[1], this.swimming ? 'swim' : ground ? 'jump' : 'air')) { this.jumpBuf = 0; return; }
    if (this.swimming || !ground || this.landRoll) return;
    if (this.sliding) this.endSlide(); // pulo do deslize: mantém o embalo
    b.vel.y = CFG.jumpSpeed; b.grounded = false;
    this.coyote = 0; this.jumpBuf = 0;
  }

  // DESLIZE: arranque por cima da corrida que vai perdendo força; dá para virar um pouco e pular no fim
  startSlide(hs) {
    const b = this.body, S = MOVE.slide, v = Math.min(S.max, hs + S.boost), k = v / (hs || 1);
    b.vel.x *= k; b.vel.z *= k;
    this.sliding = { t: 0, air: 0 };
    this.crouching = true; b.height = 1.15;
    sfx.step('sand', true);
    if (this.G.viewmodel && this.firstPerson) this.G.viewmodel.springs.land.kick(-0.6);
  }
  updateSlide(dt, dx, dz, moving) {
    const b = this.body, S = MOVE.slide, s = this.sliding;
    s.t += dt;
    const sp = Math.hypot(b.vel.x, b.vel.z), nsp = Math.max(0, sp - S.friction * dt);
    if (moving && sp > 0.1) { // vira devagar para onde você aponta
      const cur = Math.atan2(b.vel.x, b.vel.z), want = Math.atan2(dx, dz);
      const a = cur + clamp(Math.atan2(Math.sin(want - cur), Math.cos(want - cur)), -S.steer * dt, S.steer * dt);
      b.vel.x = Math.sin(a) * nsp; b.vel.z = Math.cos(a) * nsp;
    } else if (sp > 0) { b.vel.x *= nsp / sp; b.vel.z *= nsp / sp; }
    s.air = b.grounded ? 0 : s.air + dt;
    if (s.t > S.dur || nsp < S.stop || s.air > 0.25 || this.swimming) this.endSlide();
  }
  endSlide() { this.sliding = null; this.slideCd = MOVE.slide.cd; }

  // Agachar: segura a tecla. Só levanta se houver espaço em cima (não atravessa teto/mesa).
  _canStand() {
    const p = this.body.pos;
    return !this.G.colliders.segmentBlocked(p.x, p.y + 1.15, p.z, p.x, p.y + 1.72, p.z, 0.02);
  }
  _updateCrouch(dt) {
    const G = this.G, b = this.body;
    const can = !this.swimming && !this.downed && !this.mantle && !this.onLadder && !this.dead && !(G.melee && G.melee.dodge);
    const want = can && (!!this.sliding || (G.input.held('crouch') && !(G.tools && G.tools.menuOpen)));
    if (want) this.crouching = true;
    else if (this.crouching && (!can || this._canStand())) this.crouching = false;
    b.height = this.crouching ? 1.15 : 1.7;
    // mola levemente sub-amortecida: desce/sobe com um pequeno quique (é a animação de agachar/levantar)
    const target = this.crouching ? 1 : 0, kS = 170, dS = 19;
    this.crouchV += ((target - this.crouchK) * kS - this.crouchV * dS) * dt;
    this.crouchK = clamp(this.crouchK + this.crouchV * dt, -0.08, 1.12);
  }

  // Procura uma superfície à frente para subir. Modos: 'jump' (apertou pular no chão: até 2,4 m acima
  // dos pés), 'swim' (sair da água), 'air' (no ar indo para a frente: borda entre 0,55 e 1,95 m acima
  // dos pés e no máximo 2,5 m acima de onde pulou) e 'vault' (correndo: obstáculo baixo, passa por cima
  // sem perder o embalo).
  tryMantle(dx, dz, mode = 'jump') {
    const b = this.body, p = b.pos, Lg = MOVE.ledge;
    if (!dx && !dz) return false;
    const reach = mode === 'swim' ? 2.7 : mode === 'jump' ? 2.4 : mode === 'vault' ? MOVE.vault.max : Lg.reach;
    const minH = mode === 'air' ? Lg.min : mode === 'vault' ? MOVE.vault.min : CFG.step + 0.05;
    const cap = mode === 'air' ? this.takeoffY + Lg.cap : Infinity;
    const dists = mode === 'vault' ? [b.radius + 0.25, b.radius + 0.55] : [b.radius + 0.15, b.radius + 0.45, b.radius + 0.8];
    for (const d of dists) {
      const qx = p.x + dx * d, qz = p.z + dz * d;
      const h = this.G.colliders.probe(qx, qz, Math.min(p.y + reach, cap));
      if (!h || h.top < p.y + minH) continue;
      const s = h.set;
      const [flx, flz] = rot(p.x - s.x, p.z - s.z, -s.yaw);
      const [tlx, tlz] = rot(qx - s.x, qz - s.z, -s.yaw);
      const height = h.top - p.y;
      const vault = height <= 0.75 || mode === 'vault';
      const run = vault && mode !== 'swim' ? Math.max(Math.hypot(b.vel.x, b.vel.z), mode === 'vault' ? CFG.walk : 0) : 0;
      this.mantle = {
        set: s, fx: flx, fz: flz, fy: p.y - s.y, tx: tlx, tz: tlz, ty: h.top - s.y,
        height, vault, t: 0, exit: run, ex: dx, ez: dz,
        dur: vault
          ? 0.32 + clamp((height - 0.35) / 0.4, 0, 1) * 0.08
          : 0.5 + clamp((height - 0.75) / 1.65, 0, 1) * 0.16,
      };
      this.sliding = null; this.landRoll = null; this.jumpBuf = 0;
      return true;
    }
    return false;
  }
  updateMantle(dt) {
    const m = this.mantle, b = this.body, s = m.set;
    m.t += dt / m.dur;
    const u = Math.min(1, m.t);
    const travel = smoothstep((u - 0.12) / 0.88);
    const heightFactor = clamp((m.height - 0.35) / 1.9, 0, 1);
    const riseDuration = m.vault ? 0.48 + heightFactor * 0.08 : 0.58 + heightFactor * 0.2;
    const rise = smoothstep((u - 0.08) / riseDuration);
    const [wx, wz] = rot(lerp(m.fx, m.tx, travel), lerp(m.fz, m.tz, travel), s.yaw);
    const arc = Math.sin(Math.PI * u) * (0.08 + heightFactor * 0.06);
    b.pos.set(s.x + wx, s.y + lerp(m.fy, m.ty, rise) + arc, s.z + wz);
    b.vel.set(0, 0, 0);
    if (u >= 1) {
      this.mantle = null; b.grounded = true; b.groundSet = b.carrier = s; this.swimming = false;
      this.takeoffY = b.pos.y;
      if (m.exit > 0) { b.vel.x = m.ex * m.exit; b.vel.z = m.ez * m.exit; } // vault: continua correndo
    }
  }

  // Posiciona o modelo. A bordo ele vira filho do barco: acompanha balanço e inclinação.
  syncMesh(speed, dt) {
    const G = this.G, b = this.body, boat = G.boat, set = boat.set;
    const onBoat = !this.swimming && (b.carrier === set || (this.mantle && this.mantle.set === set));
    this.aboard = onBoat;
    if (onBoat) {
      if (this.mesh.parent !== boat.group) boat.group.add(this.mesh);
      const [lx, lz] = boat.toLocal(b.pos.x, b.pos.z);
      this.mesh.position.set(lx, b.pos.y - set.y, lz);
      this.mesh.rotation.y = this.yaw - boat.yaw;
    } else {
      if (this.mesh.parent !== G.scene) G.scene.add(this.mesh);
      this.mesh.position.copy(b.pos);
      this.mesh.rotation.y = this.yaw;
    }
    this.mesh.rotation.x = this.dead ? -Math.PI / 2 : 0;
    this.mesh.visible = !(this.firstPerson && G.started) || !!(G.naval && G.naval.manning); // só o dono não vê o próprio corpo
    if (this.chestMount) this.chestMount.visible = G.combat.weaponId === 'banjo' && !G.combat.buildMode;
    let pose = this.swimming ? 'swim' : G.combat.aiming ? 'aim' : 'walk';
    let progress = 0;
    if (this.mantle) {
      pose = this.mantle.vault ? 'vault' : 'climb';
      progress = this.mantle.t;
    } else if (this.onLadder) { // subindo a escada: alterna os braços (puxa / estica)
      this.ladderPh = (this.ladderPh || 0) + Math.abs(b.vel.y) * dt * 1.6;
      pose = 'climb'; progress = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(this.ladderPh * Math.PI));
    } else if (this.sliding) { // deslizando: deitado para trás, pernas à frente
      pose = 'slide'; progress = Math.min(1, this.sliding.t / 0.12);
    } else if (this.landRoll) { // rolamento da aterrissagem
      pose = 'roll'; progress = this.landRoll.t / this.landRoll.dur;
    } else if (G.combat.swing > 0) {
      pose = 'attack';
      progress = 1 - G.combat.swing / G.combat.swingDuration;
    } else if (!b.grounded && !this.swimming) {
      pose = 'jump';
    }
    animateHumanoid(this.mesh, this.swimming ? speed + 1.5 : speed, dt, pose, progress,
      this.mantle ? this.mantle.height : 0);
    if (this.pillVisual) {
      this.proceduralRig.visible = false;
      // arma de fogo: mira (ou acabou de atirar) = braços apontando para onde a câmera olha
      const w = G.combat.weapon, gun = w && (w.ammo || w.noReload), m = G.melee;
      if (m) { // corpo a corpo: esquiva, guarda, carga do pesado e pancada pesada
        if (this.downed && !this.swimming) pose = 'crawl';
        else if (m.dodge) { pose = m.dodge.anim; progress = m.dodge.t / m.dodge.dur; this.pillVisual.children[0].userData.rollDir = m.dodge.dir; }
        else if (this.landRoll) this.pillVisual.children[0].userData.rollDir = 1;
        else if (m.parryAnim) { pose = 'parry'; progress = m.parryAnim.t / m.parryAnim.dur; }
        else if (m.pistolAnim) { pose = 'pistolL'; progress = m.pistolAnim.t / m.pistolAnim.dur; } // pederneira (mesmo defendendo)
        else if (m.stunT > 0 || m.flinchT > 0.12) pose = 'stagger';
        else if (m.blocking) { pose = 'guard'; progress = m.blockHit ? 1 - m.blockHit.t / m.blockHit.dur : 0; } // progress = tranco ao bloquear
        else if (m.charging) { pose = 'charge'; progress = Math.min(1, m.holdT / 0.7); }
        else if (m.swingPose) { pose = m.swingPose.pose; progress = m.swingPose.t / m.swingPose.dur; }
      }
      if (gun && this.aimHold > 0 && pose === 'walk') pose = 'aim';
      const c = G.combat, tools = G.tools, idle = pose === 'walk' || pose === 'aim';
      // recarga, item, gancho, banjo: ações que tomam conta dos braços quando o corpo está livre
      if (idle && gun && c.reloading > 0) { pose = 'reload'; progress = c.reloadFrac(); }
      else if (idle && this.useAnim) { pose = 'use'; progress = this.useAnim.t / this.useAnim.dur; }
      else if (idle && this.throwT >= 0) { pose = 'throw'; progress = this.throwT / 0.5; }
      else if (pose === 'walk' && w && w.tool === 'banjo' && tools && tools.playT > 0) pose = 'strum';
      this.aimHold = Math.max(0, this.aimHold - dt);
      this.kick = Math.max(0, this.kick - dt * 7);
      if (this.useAnim) { this.useAnim.t += dt; if (this.useAnim.t >= this.useAnim.dur) this.useAnim = null; }
      if (this.throwT >= 0) { this.throwT += dt; if (this.throwT > 0.5) this.throwT = -1; }
      this.hurtT = Math.max(0, (this.hurtT || 0) - dt * 4);
      this.squash = Math.max(0, (this.squash || 0) - dt * 5);
      this.strumK = Math.max(0, (this.strumK || 0) - dt * 8);
      const pd = this.pillVisual.children[0].userData;
      pd.aimPitch = this.firstPerson ? 0 : -this.camPitch * 0.9; pd.kick = this.kick;
      // direção do movimento em relação ao corpo (andar de lado / de costas)
      const vx = b.vel.x, vz = b.vel.z, sp = Math.hypot(vx, vz);
      if (sp > 0.5) { pd.mf = (vx * Math.sin(this.yaw) + vz * Math.cos(this.yaw)) / sp; pd.ms = (vx * Math.cos(this.yaw) - vz * Math.sin(this.yaw)) / sp; }
      else { pd.mf = 1; pd.ms = 0; }
      pd.vy = b.vel.y;
      // curva e aceleração (suavizadas) para a inclinação do corpo
      let dyaw = this.yaw - (this._prevYaw ?? this.yaw); dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); this._prevYaw = this.yaw;
      pd.turn = (pd.turn || 0) + ((dt > 0 ? dyaw / dt : 0) - (pd.turn || 0)) * Math.min(1, 6 * dt);
      pd.accel = (pd.accel || 0) + ((dt > 0 ? (sp - (this._prevSp ?? sp)) / dt : 0) - (pd.accel || 0)) * Math.min(1, 5 * dt); this._prevSp = sp;
      pd.armed = !w ? 'none' : w.tool && w.tool !== 'martelo' ? 'tool' : w.melee ? 'melee' : GUN_TYPE[w.id] || 'pistol';
      pd.gunType = GUN_TYPE[w && w.id] || 'pistol';
      pd.shellPlan = c.reloading > 0 ? c.reloadPlan : null; // escopeta: quantos cartuchos e em que fase
      pd.weaponSpec = this.weaponSpec; // pegadas/peças do modelo da arma (pulso, mão de apoio, recarga)
      pd.reloadKind = w && w.id === 'escopeta' ? 'shotgun' : w && w.id === 'revolver' ? 'revolver' : 'mag';
      pd.useItem = this.useAnim ? this.useAnim.item : null;
      pd.hurt = this.hurtT; pd.hurtSide = this.hurtSide || 1; pd.squash = this.squash; pd.strum = this.strumK;
      pd.vaultSide = 1;
      pd.crouch = Math.max(0, this.crouchK); pd.crouchV = this.crouchV;
      pd.talk = G.voice && G.voice.talking ? Math.min(1, G.voice.level * 30) : 0; // boca mexe com a voz
      this.anim = { pose: pose === 'climb' || pose === 'vault' ? pose : pose, progress, armed: pd.armed };
      if (this.flashMesh) {
        this.flashT -= dt; this.flashMesh.visible = this.flashT > 0;
        if (this.flashMesh.visible) { this.flashMesh.rotation.z = Math.random() * 6.28; this.flashMesh.scale.setScalar(2.2 + Math.random()); }
      }
      animatePill(this.pillVisual.children[0], speed, dt, pose, progress);
      return;
    }
  }

  // Soco de FOV (impacto pesado, parry, riposta): fecha/abre o campo de visão por um instante.
  // Melee chama punchFov(graus); valor negativo = "zoom" de impacto.
  punchFov(deg) { const k = this.G.gfx ? this.G.gfx.shakeMul : 1; this.fovPunch = (this.fovPunch || 0) + deg * k; this.fovPunchV = 0; }
  fovPunchStep(dt) {
    if (!this.fovPunch && !this.fovPunchV) return 0;
    // mola amortecida: vai rápido e volta com um leve repique
    this.fovPunchV = (this.fovPunchV || 0) + (-160 * this.fovPunch - 16 * this.fovPunchV) * dt;
    this.fovPunch += this.fovPunchV * dt;
    if (Math.abs(this.fovPunch) < 0.01 && Math.abs(this.fovPunchV) < 0.05) { this.fovPunch = 0; this.fovPunchV = 0; }
    return this.fovPunch;
  }

  // Câmera nos olhos. O viewmodel dá o FOV de mira e um pequeno balanço/tranco.
  updateFirstPersonCamera(dt, t) {
    const G = this.G, cam = G.camera, vm = G.viewmodel;
    this.mesh.updateWorldMatrix(true, false);
    this.mesh.getWorldPosition(_v);
    this.eyeHeight += ((this.dead ? 0.35 : this.downed ? 0.5 : 1.38) - this.eyeHeight) * Math.min(1, 6 * dt);
    _v.y -= 0.5 * Math.max(0, this.crouchK); // agachado: olhos mais baixos (segue a mola, com o mesmo quique)
    _v.y += this.eyeHeight + (vm ? vm.camOff.y : 0);
    this.camTarget.copy(_v);
    this.camDist = 0;
    const fovTarget = vm ? vm.fovTarget : 75;
    this.fovBase = lerp(this.fovBase ?? cam.fov, fovTarget, Math.min(1, 14 * dt));
    cam.fov = this.fovBase + this.fovPunchStep(dt);
    cam.updateProjectionMatrix();
    this.fovSens = clamp(Math.tan(cam.fov * Math.PI / 360) / Math.tan(camSet.fov1p * Math.PI / 360), 0.15, 1.2);
    cam.position.copy(_v);
    const wy = cameraWaterY(cam.position.x, cam.position.z, t);
    if (cam.position.y < wy) cam.position.y = wy;
    const pitch = this.camPitch - (vm ? vm.camOff.pitch : 0), yaw = this.camYaw + (vm ? vm.camOff.yaw || 0 : 0);
    const cp = Math.cos(pitch);
    _d.set(-Math.sin(yaw) * cp, -Math.sin(pitch), -Math.cos(yaw) * cp);
    cam.up.set(0, 1, 0);
    cam.lookAt(_v.copy(cam.position).add(_d));
    // esquiva em 1ª pessoa: a câmera abaixa e inclina para o lado do movimento
    const dg = G.melee && G.melee.dodge;
    let dodgeRoll = 0;
    if (dg) {
      const k = Math.sin(Math.min(1, dg.t / (dg.dur || 0.34)) * Math.PI);
      cam.position.y -= (dg.anim === 'roll' ? 0.55 : 0.3) * k;
      dodgeRoll = dg.anim === 'sidestep' ? -Math.sign(dg.side || 1) * 0.18 * k : 0;
    }
    // deslize: câmera bem baixa e levemente inclinada para o lado em que você está virando
    this.slideK = lerp(this.slideK || 0, this.sliding ? 1 : 0, Math.min(1, 12 * dt));
    if (this.slideK > 0.01) { cam.position.y -= 0.18 * this.slideK; dodgeRoll += 0.05 * this.slideK; }
    // rolamento da queda: a cabeça mergulha e a visão gira para baixo e volta
    if (this.landRoll) {
      const k = Math.sin(Math.min(1, this.landRoll.t / this.landRoll.dur) * Math.PI);
      cam.position.y -= 0.6 * k; cam.rotateX(-0.75 * k);
    }
    const roll = (vm ? vm.camOff.roll : 0) + dodgeRoll + (this.dead ? (1.6 - this.eyeHeight) * 0.6 : 0);
    if (roll) cam.rotateZ(roll);
  }

  updateCamera(dt, t) {
    // retícula: anel "sobre o ombro" em 3ª pessoa, abre com o recuo e fecha ao mirar
    const xh = this._xh || (this._xh = document.getElementById('crosshair'));
    if (xh) {
      const tp = !this.firstPerson, w = this.G.combat.weapon;
      xh.classList.toggle('tp', tp);
      if (tp) xh.classList.remove('ads'); // a classe de mira da 1ª pessoa não pode ficar presa na 3ª
      xh.classList.toggle('melee', !!(tp && w && w.melee));
      if (tp) xh.style.setProperty('--s', (1 + (this.G.combat.bloom || 0) * 0.9 - (this.aimBlend || 0) * 0.3).toFixed(3));
    }
    if (this.G.naval && this.G.naval.manning && this.G.naval.updateCamera(this.G.camera, dt, t)) return;
    if (this.firstPerson) { this.updateFirstPersonCamera(dt, t); return; }
    const G = this.G, cam = G.camera, aiming = G.combat.aiming;
    this.mesh.updateWorldMatrix(true, false);
    this.mesh.getWorldPosition(_v); _v.y += this.downed ? 0.7 : 1.4 - 0.45 * Math.max(0, this.crouchK);
    this.camTarget.lerp(_v, 1 - Math.exp(-20 * dt));
    // zoom da 3ª pessoa: [I] aproxima, [O] afasta (mira sempre puxa para perto do ombro)
    const typing = G.tools && G.tools.menuOpen;
    if (!typing && G.input.act('zoomIn')) this.zoom = clamp(this.zoom - 0.8, 1.8, 10);
    if (!typing && G.input.act('zoomOut')) this.zoom = clamp(this.zoom + 0.8, 1.8, 10);
    this.aimBlend = lerp(this.aimBlend || 0, aiming ? 1 : 0, Math.min(1, 12 * dt));
    this.camDist = lerp(this.camDist, aiming ? Math.min(this.zoom, 1.9) : this.zoom, Math.min(1, 10 * dt));
    this.fovBase = lerp(this.fovBase ?? cam.fov, aiming ? camSet.fov3p * 0.7 : camSet.fov3p, Math.min(1, 10 * dt));
    cam.fov = this.fovBase + this.fovPunchStep(dt);
    cam.updateProjectionMatrix();
    // Câmera sobre o ombro direito (o personagem não tapa a mira).
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    // sobre o ombro: mais para a direita e um pouco mais baixo quando mira
    const sh = 0.6 + this.aimBlend * 0.25;
    const origin = _v.copy(this.camTarget); origin.x += rx * sh; origin.z += rz * sh; origin.y -= this.aimBlend * 0.15;
    const cp = Math.cos(this.camPitch);
    _d.set(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
    let dist = this.camDist;
    this.ray.set(origin, _d); this.ray.far = dist + 0.3;
    const hit = this.ray.intersectObjects(G.solids, false)[0];
    if (hit) dist = Math.max(0.5, hit.distance - 0.3);
    cam.position.copy(origin).addScaledVector(_d, dist);
    const wy = cameraWaterY(cam.position.x, cam.position.z, t);
    if (cam.position.y < wy) cam.position.y = wy;
    cam.lookAt(origin);
  }

  respawn() {
    const G = this.G, b = this.body;
    const spawn = G.startup.spawnPosition();
    b.pos.set(spawn.x, spawn.y, spawn.z); b.vel.set(0, 0, 0);
    b.carrier = spawn.groundSet; b.groundSet = spawn.groundSet; b.grounded = !!spawn.groundSet;
    this.camTarget.set(b.pos.x, b.pos.y + 1.6, b.pos.z);
    this.swimming = false; this.mantle = null; this.dead = false; this.downed = false; this.throwT = -1;
    this.crouching = false; this.crouchK = this.crouchV = 0; b.height = 1.7;
    this.sliding = null; this.landRoll = null; this.landLag = 0; this.ctrlLock = 0; this.jumpBuf = 0; this.takeoffY = b.pos.y;
  }
}
