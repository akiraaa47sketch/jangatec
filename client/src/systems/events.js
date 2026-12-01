// Eventos aleatórios em alto-mar (só depois da partida):
//   • Onda gigante (tsunami): uma frente de água atravessa o mar. Baixe a vela e segure-se
//     perto do mastro; com a vela cheia a jangada é arremessada e todos se machucam.
//   • Redemoinho (id 'furacao' na rede, por compatibilidade): o mar se abre num REDEMOINHO gigante ao
//     lado da rota que gira e vai sugando a jangada aos poucos. Levante a vela e gire-a para o lado
//     OPOSTO ao redemoinho para escapar. Sem vento: ninguém é empurrado nem arremessado da jangada.
//   • Tempestade forte: céu fecha, raios e uma SÉRIE de ondas gigantes (todas do norte) que
//     chacoalham a jangada (segure no mastro!).
// Nada é anunciado: os eventos são raros, chegam do nada e cada um sai um pouco diferente.
// O host sorteia e anuncia o evento pela rede; todos os clientes derivam o estado do mesmo
// relógio comum (clock), então ondas e funil aparecem iguais para todos. Só o host move o barco.
import * as THREE from '../three.js';
import { clamp, clock, mulberry32 } from '../core/util.js';
import { sea, eventHeight } from '../world/ocean.js';
import { sfx, ambience } from '../core/sfx.js';
import { SEA_KINDS, SEA_BALANCE } from './seaevents.js';
import { EXTRA_KINDS, EXTRA_SEA, EXTRA_DRY } from './extraevents.js';
import { setSeabedVortex } from '../world/seabed.js';
import { SOS } from './sos.js';
import { WORLD_LOOT_PARAMS } from './loot.js';

// peso de cada evento no sorteio (1 = normal). Peixes-voadores: ~1/5 da chance dos outros.
export const EVENT_WEIGHT = { peixes: 0.2, aguasvivas: 0.8, acampamento: 0.9 };
export const EVENT_BALANCE = {
  first: [40, 70],           // s depois da partida até o primeiro evento (cai no 1º mar cheio)
  interval: [75, 125],       // s entre o fim de um evento e o próximo (antes 100–165)
  quiet: 0.05,               // chance de o mar simplesmente ficar quieto mais um pouco
  // onda gigante: uma MURALHA de água (fora da escala real, de propósito) — 16–24 m de altura
  tsunami: { speed: [15, 20], startDist: 380, A: [16, 24], sigma: [22, 30], damage: 22, knock: 8.5 },
  // R = raio do redemoinho, depth = fundura do funil d'água, pull = puxão (m/s), swirl = giro (m/s)
  // tempestade de ONDAS GIGANTESCAS: maiores que a onda gigante (tsunami), com chuva forte e raios
  tempestade: { dur: [80, 110], waves: [5, 8], A: [7, 11], speed: [14, 18], sigma: [12, 17], start: 150, knock: 6 },
  // redemoinho GIGANTE e muito fundo (funil de 25–35 m), 2–3× maior que antes e puxando mais
  furacao: { push: 2.6, dur: [65, 85], pull: 2.3, swirl: 3.0, R: [140, 190], depth: [25, 35], ahead: 70, damage: 30 },
};
const between = ([a, b]) => a + Math.random() * (b - a);
// eventos que dependem do mar cheio (os da seca — galeão, desembarque, areia — não; o navio-fantasma
// é batalha naval, que já segura a maré no cheio; o SOS é só o aviso da plataforma)
const WATER_EVENT = (k) => !EXTRA_DRY.includes(k) && k !== 'fantasma' && k !== 'sos';
// dá para encurtar sem estragar (chefes e travessias com duração própria esperam a próxima maré)
const SHORTENABLE = new Set(['tempestade', 'raios', 'furacao', 'tubaroes', 'neblina', 'aguasvivas']);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

let dotTex = null;
function softDot() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c);
  return dotTex;
}

// Faixas de vento/nuvem para o funil (alfa em tiras inclinadas).
function streakTexture(seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, 256, 512);
  for (let i = 0; i < 120; i++) {
    const x = rnd() * 256, w = 4 + rnd() * 22, a = 0.1 + rnd() * 0.35, l = 0.7 + rnd() * 0.3;
    g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; g.lineCap = 'round';
    const top = 512 * (1 - l);
    g.beginPath(); g.moveTo(x, 512); g.bezierCurveTo(x + 30, 340, x - 20, 180, x + 50, top); g.stroke();
    g.beginPath(); g.moveTo(x - 256, 512); g.bezierCurveTo(x - 226, 340, x - 276, 180, x - 206, top); g.stroke();
  }
  // some nas pontas (topo some na nuvem, base no mar de espuma)
  const fade = g.createLinearGradient(0, 0, 0, 512);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.12, 'rgba(0,0,0,0)');
  fade.addColorStop(0.93, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = fade; g.fillRect(0, 0, 256, 512);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Braços em espiral da nuvem do furacão, com o olho vazio no meio.
function spiralTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), cx = S / 2;
  for (let arm = 0; arm < 4; arm++) {
    for (let i = 0; i < 260; i++) {
      const u = i / 260, ang = arm * Math.PI / 2 + u * 7.5, r = 22 + u * (S / 2 - 30);
      const x = cx + Math.cos(ang) * r, y = cx + Math.sin(ang) * r, rad = 10 + u * 46;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(255,255,255,${0.16 * (1 - u * 0.5)})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }
  const base = g.createRadialGradient(cx, cx, 18, cx, cx, cx);
  base.addColorStop(0, 'rgba(255,255,255,0)'); base.addColorStop(0.12, 'rgba(255,255,255,0.35)');
  base.addColorStop(0.75, 'rgba(255,255,255,0.3)'); base.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}

export class Events {
  constructor(G) {
    this.G = G;
    this.current = null;
    this.timer = between(EVENT_BALANCE.first);
    this.lastKind = null;
    this.bag = [];
    this.shake = 0;
    this.flash = 0;
    this.impacted = false;
    this.sucked = false;
    this.visuals = null;
  }

  get active() { return !!this.current; }
  // Inclinação máxima permitida ao barco (onda gigante e furacão balançam bem mais).
  get tiltMax() {
    const e = this.current;
    if (!e) return 0.18; // mar normal: a jangada balança mais (dá uma chacoalhada)
    return e.kind === 'tsunami' ? 0.55 : e.kind === 'tempestade' ? 0.45 : e.kind === 'kraken' ? 0.24 : e.kind === 'furacao' ? 0.3 : 0.18;
  }
  // Quanto o evento escurece o céu / engrossa o mar (0..1).
  stormBoost(t) {
    const e = this.current;
    if (!e) return 0;
    if (e.kind === 'furacao') return 0.25 * smooth((t - e.t0) / 10) * (1 - smooth((t - e.t0 - e.dur + 8) / 8)); // redemoinho: céu só um pouco fechado
    const u = t - e.t0, inK = smooth(u / 10), outK = 1 - smooth((u - e.dur + 8) / 8);
    const k = EXTRA_KINDS.includes(e.kind) && this.G.extra ? this.G.extra.storminess(e.kind) : { tsunami: 0.7, kraken: 0.55, tubaroes: 0.15, peixes: 0, raios: 1, fantasma: 0.6, sos: 0 }[e.kind] ?? 1;
    return k * inK * outK;
  }
  // névoa verde do navio-fantasma (0..1)
  ghostFog(t) {
    const e = this.current;
    if (!e || e.kind !== 'fantasma') return 0;
    const u = t - e.t0;
    return smooth(u / 12) * (1 - smooth((u - e.dur + 10) / 10));
  }

  // ---------- agendamento (host) ----------
  _isHost() { const n = this.G.net; return !n.online || n.isHost; }

  _schedule(dt, t) {
    const G = this.G;
    if (!G.startup.departed || this.current) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    if (G.enemies.list.some((e) => e.pirate && e.state !== 'dead')) { this.timer = 15; return; }
    if (G.naval && G.naval.active) { this.timer = 30; return; } // nada de onda/furacão no meio da batalha naval
    const tide = G.startup.tide.state; // só com o mar cheio e longe da próxima seca
    if (G.startup.waterLevel < 0.5 || (tide && (tide.phase.id === 'seco' || tide.nextIn < 35))) { this.timer = 10; return; }
    // às vezes o mar simplesmente fica quieto
    if (Math.random() < EVENT_BALANCE.quiet) { this.timer = between([30, 60]); return; }
    // chefes do mar (kraken, navio-fantasma) só do meio da rota em diante
    const prog = Math.min(1, Math.hypot(G.boat.x, G.boat.z) / (4 * WORLD_LOOT_PARAMS.diffStep));
    // SOS da plataforma de petróleo: só no fim da jornada, uma de cada vez (e no máximo 2 por partida)
    const sosOk = prog >= SOS.minProgress && !G.sos.rig && G.sos.done < 3;
    const kind = sosOk && Math.random() < 0.3 ? 'sos' : this._drawKind(prog);
    if (!kind) { this.timer = 10; return; }
    const ev = this.make(kind, t);
    if (!ev) { this.timer = 10; return; }
    // eventos de ÁGUA precisam acabar antes da seca (senão sobravam ondas gigantes no mar seco):
    // encurta o evento para caber no mar cheio; se não couber nem encurtado, espera a próxima maré
    if (WATER_EVENT(kind) && tide) {
      const room = tide.nextIn - 8;
      if (ev.dur > room) {
        if (!SHORTENABLE.has(kind) || room < 35) { this.bag.push(kind); this.timer = 10; return; }
        ev.dur = room;
      }
    }
    this.begin(ev, true);
  }
  // "Baralho" de eventos: cada tipo sai UMA vez antes de qualquer um repetir (variedade garantida,
  // sem sequência do mesmo evento). O primeiro da partida evita o primeiro da partida anterior.
  _drawKind(prog) {
    const G = this.G, campOk = G.extra && G.extra.campSpot(); // acampamento: só com ilha vazia à frente
    const ok = (k) => !((k === 'kraken' || k === 'fantasma') && prog < 0.2) && (k !== 'acampamento' || campOk);
    let avail = this.bag.filter(ok);
    if (!avail.length) { // baralho novo (peixes-voadores entram só às vezes: são os mais raros)
      this.bag = ['tsunami', 'furacao', 'tempestade', ...SEA_KINDS, 'fantasma', ...EXTRA_SEA].filter((k) => k !== 'peixes' || Math.random() < EVENT_WEIGHT.peixes * 2);
      avail = this.bag.filter(ok);
    }
    let pool = avail.filter((k) => k !== this.lastKind);
    if (!this.lastKind) { // primeiro evento da partida: diferente do primeiro da partida anterior
      let prev = null; try { prev = localStorage.getItem('jangatec.firstEvent'); } catch { /* sem storage */ }
      const fresh = pool.filter((k) => k !== prev);
      if (fresh.length) pool = fresh;
    }
    if (!pool.length) pool = avail;
    if (!pool.length) return null;
    const kind = pool[Math.floor(Math.random() * pool.length)];
    this.bag.splice(this.bag.indexOf(kind), 1);
    if (!this.lastKind) { try { localStorage.setItem('jangatec.firstEvent', kind); } catch { /* sem storage */ } }
    return kind;
  }
  make(kind, t) {
    if (EXTRA_KINDS.includes(kind)) return this.G.extra ? this.G.extra.make(kind, t) : null;
    if (kind === 'tsunami') return this._makeTsunami(t);
    if (kind === 'furacao') return this._makeHurricane(t);
    if (kind === 'tempestade') return this._makeStorm(t);
    if (kind === 'sos') { // pedido de socorro: a plataforma fica à frente da rota (evento curto; a plataforma continua)
      const spot = this.G.sos.pickSpot();
      if (!spot) return this._makeStorm(t);
      return { id: `ev${Math.floor(t * 10)}`, kind: 'sos', t0: t, dur: 12, seed: Math.floor(Math.random() * 1e9), ...spot };
    }
    const dur = kind === 'fantasma' ? 240 : SEA_BALANCE[kind].dur;
    const e = { id: `ev${Math.floor(t * 10)}`, kind, t0: t, dur, seed: Math.floor(Math.random() * 1e9) };
    if (kind === 'raios') { // caos: série densa de ondas gigantes junto com os raios
      const boat = this.G.boat;
      Object.assign(e, { n: 9 + Math.floor(Math.random() * 4), gap: 5, cx: boat.x, cz: boat.z, fx: Math.sin(boat.yaw), fz: Math.cos(boat.yaw) });
    }
    return e;
  }

  // Tempestade: a série de ondas sai de uma seed (todos os clientes calculam igual).
  _makeStorm(t) {
    const B = EVENT_BALANCE.tempestade, boat = this.G.boat;
    return {
      id: `ev${Math.floor(t * 10)}`, kind: 'tempestade', t0: t, dur: between(B.dur),
      seed: Math.floor(Math.random() * 1e9), n: Math.round(between(B.waves)), cx: boat.x, cz: boat.z, fx: Math.sin(boat.yaw), fz: Math.cos(boat.yaw),
    };
  }
  _stormWaves(e) {
    if (e._waves) return e._waves;
    const B = EVENT_BALANCE.tempestade, r = mulberry32(e.seed | 0), list = [];
    let at = 12 + r() * 6;
    for (let i = 0; i < e.n && at < e.dur - 14; i++) {
      const a = (r() - 0.5) * 1.0; // de onde vem: sempre do NORTE (+Z), no máximo ~30° para os lados (como o marulho)
      list.push({ at, ang: a, A: B.A[0] + r() * (B.A[1] - B.A[0]), speed: B.speed[0] + r() * (B.speed[1] - B.speed[0]), sigma: B.sigma[0] + r() * (B.sigma[1] - B.sigma[0]), hit: false });
      at += (e.gap || 8) + r() * (e.gap ? 4 : 7);
    }
    return (e._waves = list);
  }

  _makeTsunami(t) {
    const B = EVENT_BALANCE.tsunami, boat = this.G.boat;
    // Vem do NORTE (+Z), como o resto das ondas, com até ~25° de desvio. A rota também aponta
    // para o norte: a parede de água aparece à frente da jangada e dá para se preparar.
    const a = (Math.random() - 0.5) * 0.9; // direção de onde a onda vem
    const sx = Math.sin(a), sz = Math.cos(a), speed = between(B.speed);
    return {
      id: `ev${Math.floor(t * 10)}`, kind: 'tsunami', t0: t, dur: (B.startDist + 170) / speed,
      ox: boat.x + sx * B.startDist, oz: boat.z + sz * B.startDist, dx: -sx, dz: -sz,
      speed, A: between(B.A), sigma: between(B.sigma),
    };
  }

  _makeHurricane(t) {
    const B = EVENT_BALANCE.furacao, boat = this.G.boat;
    const fx = Math.sin(boat.yaw), fz = Math.cos(boat.yaw), lx = fz, lz = -fx; // lx,lz = local +X
    const side = Math.random() < 0.5 ? 1 : -1, R = between(B.R);
    // O redemoinho se abre ao lado da rota (a jangada já começa na borda dele) e acompanha a
    // jangada: começa um pouco à frente e termina atrás. Baixar a vela não faz ele "passar".
    return {
      id: `ev${Math.floor(t * 10)}`, kind: 'furacao', t0: t, dur: between(B.dur),
      cx: boat.x, cz: boat.z, fx, fz, lat: side * R * (0.92 + Math.random() * 0.18), latV: -side * (0.15 + Math.random() * 0.15),
      ahead: B.ahead * (0.6 + Math.random() * 0.8), R, depth: between(B.depth), spin: Math.random() < 0.5 ? 1 : -1,
    };
  }

  // ---------- início / fim (todos os clientes) ----------
  begin(e, announce = false) {
    if (!e || (this.current && this.current.id === e.id)) { if (e && this.current) Object.assign(this.current, e); return; }
    this.current = e;
    this.impacted = false;
    this.sucked = false; this.pushWarned = false; this.stormWarned = false;
    this.lastKind = e.kind;
    this._ensureVisuals();
    if (announce && this.G.net.online) this.G.net.send({ t: 'event', e });
    if (e.kind === 'sos') this.G.sos.start(e);
    if (e.kind === 'fantasma') {
      if (announce && this._isHost()) this.G.naval.startGhost();
      this.G.hud.msg('Uma névoa estranha e esverdeada cobre o mar...');
    }
  }

  receive(e) {
    if (!e || typeof e.kind !== 'string') return;
    if (e.end) { if (this.current && this.current.id === e.id) this._end(); return; }
    if (clock() > e.t0 + e.dur) return;
    this.begin(e);
  }

  _end() {
    const old = this.current;
    this.current = null;
    if (old && SEA_KINDS.includes(old.kind) && this.G.seaEvents) this.G.seaEvents.finish(old);
    if (old && EXTRA_KINDS.includes(old.kind) && this.G.extra) this.G.extra.finish(old);

    for (const sg of sea.surges) sg.A = 0;
    sea.vortex.k = 0;
    this.timer = between(EVENT_BALANCE.interval);
    const enemies = this.G.enemies;
    enemies.pirateSpawnTimer = Math.max(enemies.pirateSpawnTimer, 45); // folga antes de piratas
    if (this.visuals) this._hideVisuals();
  }

  // ---------- loop ----------
  update(dt, t) {
    const G = this.G;
    if (!G.started) return;
    if (this._isHost()) this._schedule(dt, t);
    const e = this.current;
    // som ambiente: mar e vento (mais forte na tempestade e no furacão)
    const amb = !e || e.kind === 'sos' ? 0 : e.kind === 'tempestade' || e.kind === 'raios' ? 1 : e.kind === 'furacao' ? 0.85 : e.kind === 'peixes' ? 0.1 : 0.35;
    this.ambK = (this.ambK || 0) + (amb - (this.ambK || 0)) * Math.min(1, dt * 0.5);
    ambience(this.ambK, G.startup && G.startup.waterLevel < 0.5 ? 0.15 : 1);
    // trava de segurança: o mar secou com um evento de água ainda rolando → ele acaba (sem ondas
    // gigantes nem raios no mar seco); vale para todos os clientes (a maré sai do relógio comum)
    const tideNow = G.startup.tide && G.startup.tide.state;
    if (e && WATER_EVENT(e.kind) && tideNow && tideNow.phase.id === 'seco' && !(G.naval && G.naval.holdK > 0)) {
      this._end();
      return;
    }
    if (e) {
      if (t > e.t0 + e.dur) this._end();
      else if (e.kind === 'tsunami') this._updateTsunami(e, dt, t);
      else if (e.kind === 'tempestade') this._updateStorm(e, dt, t);
      else if (e.kind === 'furacao') this._updateHurricane(e, dt, t);
      else if (EXTRA_KINDS.includes(e.kind)) { if (G.extra) G.extra.update(e, dt, t); }
      else if (SEA_KINDS.includes(e.kind)) {
        G.seaEvents.update(e, dt, t);
        if (e.kind === 'raios' && e.n) this._updateStorm(e, dt, t); // ondas gigantes até a tempestade acabar
      }
      else if (e.kind === 'fantasma' && this._isHost() && t - e.t0 > 15 && ![...G.naval.ships.values()].some((s) => s.ghost && s.sinkT <= 0 && !s.retreat)) {
        e.dur = Math.min(e.dur, t - e.t0 + 8); // navio afundou (ou fugiu): a névoa se dissipa
        if (G.net.online) G.net.send({ t: 'event', e });
      }
    }
    if (!e || (e.kind !== 'furacao' && e.kind !== 'areia')) G.player.drift = null;
    if (this._isHost() && G.extra) G.extra.scheduleDry(dt, t); // eventos da seca (galeão, desembarque, areia)
    setSeabedVortex(sea.vortex);
    if (e && e.kind === 'tempestade' && Math.random() < dt * 0.6 * this.stormBoost(t)) {
      this.flash = 1; G.hud.flash('lightning'); this.shake = Math.max(this.shake, 0.15);
      sfx.thunder(0.2 + Math.random() * 1.2, Math.random());
      this._farBolt(); // raio visível caindo no mar ao longe
    }
    // relâmpagos durante o furacão
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);
    if (e && e.kind === 'tempestade' && Math.random() < dt * 0.45 * this.stormBoost(t)) { // raios durante a tempestade de ondas gigantes
      this.flash = 1;
      G.hud.flash('lightning');
      sfx.thunder(0.3 + Math.random() * 1.5, Math.random() * 0.7);
      this._farBolt();
    }
    G.startup.hemisphere.intensity += this.flash * 2.2;
  }

  // raio caindo no mar a 60–150 m do jogador (só visual: o raio que machuca é o da tempestade de raios)
  _farBolt() {
    const G = this.G; if (!G.seaEvents || !G.seaEvents._bolt) return;
    const p = G.player.body.pos, a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 90;
    G.seaEvents._bolt(p.x + Math.cos(a) * d, sea.level, p.z + Math.sin(a) * d);
  }

  applyShake(camera, dt) {
    if (this.shake <= 0) return;
    const mul = this.G.gfx ? this.G.gfx.shakeMul : 1; // menu Gráficos → Imersão → Tremor
    this.shakeT = (this.shakeT || 0) + dt;
    if (mul > 0) {
      // tremor suave (ruído de senos) em vez de pulos aleatórios: posição + um pouco de rotação
      const s = this.shake * 0.16 * mul, t = this.shakeT * 31;
      const n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 2.3 + b * 1.7) * 0.4;
      camera.position.x += n(1.0, 0.3) * s; camera.position.y += n(1.3, 2.1) * s; camera.position.z += n(0.9, 4.2) * s;
      camera.rotateX(n(1.1, 1.2) * s * 0.05); camera.rotateZ(n(0.8, 3.3) * s * 0.07);
    }
    this.shake = Math.max(0, this.shake - dt * 0.9);
  }

  _relativeDir(x, z) {
    // Direção relativa à câmera do jogador local ("à frente", "à esquerda"...)
    const p = this.G.player, pp = p.body.pos;
    const dx = x - pp.x, dz = z - pp.z, len = Math.hypot(dx, dz) || 1;
    const fx = -Math.sin(p.camYaw), fz = -Math.cos(p.camYaw), rx = Math.cos(p.camYaw), rz = -Math.sin(p.camYaw);
    const f = (dx * fx + dz * fz) / len, r = (dx * rx + dz * rz) / len;
    const ang = Math.atan2(r, f);
    const label = Math.abs(f) > Math.abs(r) ? (f > 0 ? 'à frente' : 'atrás') : (r > 0 ? 'à direita' : 'à esquerda');
    return { ang, label };
  }

  // Jogador local se segura no mastro se estiver perto dele (a bordo).
  _holdingMast() {
    const G = this.G, pp = G.player.body.pos, [mx, mz] = G.boat.mastWorld();
    return G.player.aboard && Math.hypot(pp.x - mx, pp.z - mz) < 2.6;
  }

  _updateTsunami(e, dt, t) {
    const G = this.G, boat = G.boat, B = EVENT_BALANCE.tsunami, u = t - e.t0;
    const ramp = smooth(u / 3) * (1 - smooth((u - e.dur + 4) / 4));
    const front = e.speed * u;
    Object.assign(sea.surge, { A: e.A * ramp, ox: e.ox, oz: e.oz, dx: e.dx, dz: e.dz, front, sigma: e.sigma });

    const sd = (boat.x - e.ox) * e.dx + (boat.z - e.oz) * e.dz - front; // >0: onda ainda não chegou
    if (!this.impacted && sd <= 0) {
      this.impacted = true;
      this._tsunamiImpact(e);
    }
    this._updateSpray(e, front, ramp, t);
  }

  // Ondas da tempestade: cada uma passa pela jangada e dá um tranco (menor que a onda gigante).
  // Várias ondas podem estar no mar ao mesmo tempo: cada uma usa a sua vaga (sea.surges[i % 3]) até
  // passar da jangada e sumir longe — a próxima não apaga mais a que está chegando.
  _updateStorm(e, dt, t) {
    const G = this.G, boat = G.boat, B = EVENT_BALANCE.tempestade, u = t - e.t0;
    let spray = null, best = Infinity;
    const used = new Set();
    this._stormWaves(e).forEach((w, i) => {
      const wu = u - w.at; if (wu < 0) return;
      const front = w.speed * wu;
      if (front > B.start + 90) return;
      // centro da tempestade acompanha a jangada (as ondas sempre chegam até ela)
      const ox = boat.x + Math.sin(w.ang) * B.start, oz = boat.z + Math.cos(w.ang) * B.start;
      if (!w.o) w.o = { x: ox, z: oz, dx: -Math.sin(w.ang), dz: -Math.cos(w.ang) };
      const ramp = smooth(wu / 2) * (1 - smooth((front - B.start - 50) / 40));
      const slot = i % sea.surges.length; used.add(slot);
      Object.assign(sea.surges[slot], { A: w.A * ramp, ox: w.o.x, oz: w.o.z, dx: w.o.dx, dz: w.o.dz, front, sigma: w.sigma });
      const sd = (boat.x - w.o.x) * w.o.dx + (boat.z - w.o.z) * w.o.dz - front;
      if (!w.hit && sd <= 0) { w.hit = true; this._stormImpact(w); }
      // o spray da crista acompanha a onda que está mais perto de chegar (ou a que acabou de passar)
      const score = sd >= -15 ? sd : 1e6;
      if (score < best) { best = score; spray = { w, front, ramp }; }
    });
    sea.surges.forEach((sg, i) => { if (!used.has(i)) sg.A *= Math.max(0, 1 - dt * 2); });
    if (spray) this._updateSpray({ ox: spray.w.o.x, oz: spray.w.o.z, dx: spray.w.o.dx, dz: spray.w.o.dz, A: spray.w.A }, spray.front, spray.ramp, t);
    else if (this.visuals) this.visuals.crest.visible = false;
    if (G.player.aboard) this.shake = Math.max(this.shake, 0.12 * this.stormBoost(t)); // jangada sempre chacoalhando
  }
  _stormImpact(w) {
    const G = this.G, boat = G.boat, B = EVENT_BALANCE.tempestade, player = G.player, b = player.body;
    this.shake = Math.max(this.shake, 0.85);
    if (G.gfx && player.aboard) G.gfx.wetLens(0.9);
    if (this._isHost()) {
      const push = (boat.sailUp ? 5 : 2.5) * (w.A / 3.5);
      boat.fling = { vx: w.o.dx * push, vz: w.o.dz * push, t: 1.6, T: 1.6 };
      boat.spin = { rate: (Math.random() < 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.6), t: 0.9 };
    }
    // a onda só levanta e joga a jangada; quem está a bordo vai junto (ninguém é arrastado para fora)
    if (!player.dead && player.aboard && !this.stormWarned) { this.stormWarned = true; G.hud.msg('🌊 Ondas gigantescas! A jangada vai subir e descer feito montanha-russa.'); }
    void b; void B;
  }

  _tsunamiImpact(e) {
    const G = this.G, boat = G.boat, B = EVENT_BALANCE.tsunami, player = G.player, b = player.body;
    const sailUp = boat.sailUp;
    this.shake = 1;
    if (G.gfx && G.player.aboard) G.gfx.wetLens(1);
    if (this._isHost()) {
      const push = sailUp ? 9 : 3.5;
      boat.fling = { vx: e.dx * push, vz: e.dz * push, t: 2.2, T: 2.2 };
      if (sailUp) {
        boat.spin = { rate: (Math.random() < 0.5 ? 1 : -1) * 1.4, t: 1.6 };
        boat.setSail(false, boat.sailAngle);
      }
    }
    if (player.dead) return;
    if (player.aboard) {
      // só a jangada é jogada pela onda; quem está a bordo vai junto
      G.hud.msg(sailUp ? 'A onda pegou a vela cheia e jogou a jangada de lado!' : 'A jangada subiu a onda inteira!');
    } else if (player.swimming) {
      b.vel.x += e.dx * 6; b.vel.z += e.dz * 6;
      G.survival.damage(10, 'Onda gigante');
      G.hud.msg('A onda te engoliu!');
    }
  }

  _updateHurricane(e, dt, t) {
    const G = this.G, boat = G.boat, B = EVENT_BALANCE.furacao, u = t - e.t0;
    const R = e.R || 70, depth = e.depth || 9, spin = e.spin || 1, eyeR = R * 0.17;
    // o redemoinho "abre" devagar (~14 s) e fecha no fim
    const k = smooth(u / 14) * (1 - smooth((u - e.dur + 10) / 10));
    const lx0 = e.fz, lz0 = -e.fx; // eixo lateral (+X local no início)
    const along = (boat.x - e.cx) * e.fx + (boat.z - e.cz) * e.fz + e.ahead * (1 - 2 * u / e.dur);
    const lat = e.lat + e.latV * u;
    const cx = e.cx + e.fx * along + lx0 * lat, cz = e.cz + e.fz * along + lz0 * lat;
    Object.assign(sea.vortex, { k, x: cx, z: cz, R, depth, spin }); this.lastCx = cx; this.lastCz = cz;
    this._updateFunnel(cx, cz, k, dt, t, R, spin);

    const dx = cx - boat.x, dz = cz - boat.z, d = Math.hypot(dx, dz) || 1;
    const [lx] = boat.toLocal(cx, cz);
    const side = lx >= 0 ? 1 : -1;                // redemoinho à esquerda (+X local) ou à direita
    const away = clamp(-side * boat.sailAngle / 0.6, -1, 1); // 1 = vela toda para o lado oposto
    const factor = boat.sailUp ? (away >= 0 ? 1 - 0.85 * away : 1 - 0.5 * away) : 0.9;
    const q = d / R, reach = clamp(1.35 - q, 0, 1);          // fora de ~1.35 R não puxa
    // puxão cresce aos poucos com o tempo e com a proximidade do centro
    const grow = smooth(u / 30) * 0.6 + 0.4;
    const pull = B.pull * reach * k * factor * grow * (0.55 + 0.9 * clamp(1 - q, 0, 1));
    const swirl = B.swirl * reach * k * (0.4 + 0.6 * clamp(1 - q, 0, 1));

    if (this._isHost() && !this.sucked && G.startup.departed) {
      const ux = dx / d, uz = dz / d;
      boat.x += (ux * pull + -uz * swirl * spin) * dt;
      boat.z += (uz * pull + ux * swirl * spin) * dt;
      boat.yaw += swirl * spin * dt / Math.max(d, 10) * 0.6; // a jangada gira junto com a água
    }
    if (!this.sucked && d < eyeR + 2 && k > 0.5) {
      this.sucked = true;
      this._hurricaneSucked(e, dx / d, dz / d);
    }
    if (G.player.aboard && !this.sucked) this.shake = Math.max(this.shake, 0.22 * k * reach * (1.2 - q * 0.6));
    // REDEMOINHO (sem furacão): só a água puxa e gira a jangada; quem está a bordo vai junto com ela
    // (sem vento empurrando o personagem) e quem está nadando não é sugado.
    G.player.drift = null;
    if (G.gfx && G.player.aboard && k * reach > 0.5 && Math.random() < dt * 0.4) G.gfx.wetLens(0.55); // spray do redemoinho
  }

  _hurricaneSucked(e, ux, uz) {
    const G = this.G, boat = G.boat, B = EVENT_BALANCE.furacao, player = G.player, b = player.body;
    this.shake = 1.2;
    if (this._isHost()) {
      // gira em volta do olho e é cuspido para o lado oposto
      boat.fling = { vx: -ux * 12, vz: -uz * 12, t: 2.4, T: 2.4 };
      boat.spin = { rate: 1.6, t: 1.8 };
      boat.setSail(false, 0);
      e.dur = Math.min(e.dur, clock() - e.t0 + 9);
      if (G.net.online) G.net.send({ t: 'event', e });
    }
    if (player.dead) return;
    void b; // ninguém é arremessado: a jangada gira e é cuspida, com todo mundo a bordo
    if (player.aboard) G.survival.damage(B.damage * 0.5, 'Redemoinho');
    G.hud.msg('O redemoinho engoliu a jangada e cuspiu de volta!');
  }

  // ---------- visuais ----------
  _ensureVisuals() {
    if (this.visuals) return;
    const scene = this.G.scene, V = {};
    // Funil: três camadas de "torno" com faixas girando em velocidades diferentes.
    V.funnel = new THREE.Group();
    const profile = [];
    for (let i = 0; i <= 24; i++) { const y = (i / 24) * 150; profile.push(new THREE.Vector2(5 + 0.08 * y + 0.0022 * y * y, y)); }
    const lathe = new THREE.LatheGeometry(profile, 48);
    V.layers = [];
    [[0x7d868e, 1.0, 0.55, 11], [0xa3abb2, 1.15, -0.35, 23], [0x50585f, 0.85, 0.9, 37]].forEach(([color, scale, speed, seed]) => {
      const map = streakTexture(seed); map.repeat.set(3, 1);
      const m = new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const mesh = new THREE.Mesh(lathe, m);
      mesh.scale.set(scale, 1, scale);
      mesh.frustumCulled = false;
      V.funnel.add(mesh);
      V.layers.push({ mesh, speed, map });
    });
    // Nuvem em espiral no topo.
    V.cloud = new THREE.Mesh(new THREE.CircleGeometry(260, 64),
      new THREE.MeshBasicMaterial({ color: 0x3c434a, map: spiralTexture(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    V.cloud.rotation.x = -Math.PI / 2; V.cloud.position.y = 95;
    V.funnel.add(V.cloud);
    // Spray na base + destroços orbitando.
    const N = 700, pos = new Float32Array(N * 3);
    V.sprayData = Array.from({ length: N }, () => ({ r: 7 + Math.random() * 34, a: Math.random() * 6.28, h: Math.random(), s: 0.6 + Math.random() }));
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    V.spray = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ee, size: 1.3, map: softDot(), transparent: true, opacity: 0, depthWrite: false }));
    V.spray.frustumCulled = false;
    const plank = new THREE.BoxGeometry(0.35, 0.08, 1.6);
    V.debris = new THREE.InstancedMesh(plank, new THREE.MeshStandardMaterial({ color: 0x6d5234, roughness: 1 }), 36);
    V.debrisData = Array.from({ length: 36 }, () => ({ r: 9 + Math.random() * 30, a: Math.random() * 6.28, y: 2 + Math.random() * 55, s: Math.random() * 6 }));
    V.debris.frustumCulled = false;
    // Spray da crista da onda gigante.
    const M = 520, tpos = new Float32Array(M * 3);
    V.crestData = Array.from({ length: M }, () => ({ u: (Math.random() - 0.5) * 200, ph: Math.random(), f: (Math.random() - 0.5) * 6 }));
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
    V.crest = new THREE.Points(tg, new THREE.PointsMaterial({ color: 0xf2f8ff, size: 0.7, map: softDot(), transparent: true, opacity: 0, depthWrite: false }));
    V.crest.frustumCulled = false;
    scene.add(V.funnel, V.spray, V.debris, V.crest);
    this.visuals = V;
    this._hideVisuals();
  }

  _hideVisuals() {
    const V = this.visuals;
    V.funnel.visible = V.spray.visible = V.debris.visible = V.crest.visible = false;
  }

  _updateFunnel(cx, cz, k, dt, t, R = 70, spin = 1) {
    const V = this.visuals;
    V.spray.visible = V.debris.visible = k > 0.01;
    if (!V.spray.visible) { V.funnel.visible = false; return; }
    V.funnel.visible = false; // sem tornado/nuvem: só o redemoinho na água (espuma e destroços girando)
    V.funnel.position.set(cx, sea.level - sea.vortex.depth * 1.5, cz);
    V.funnel.scale.set(R / 75, 1.3, R / 75); // funil e nuvem acompanham o tamanho do redemoinho
    // o funil se inclina e serpenteia um pouco
    V.funnel.rotation.z = Math.sin(t * 0.21) * 0.07;
    V.funnel.rotation.x = Math.cos(t * 0.17) * 0.06;
    for (const L of V.layers) {
      L.map.offset.x = (L.map.offset.x + dt * L.speed * 0.12) % 1;
      L.mesh.material.opacity = k * 0.85;
    }
    V.cloud.rotation.z += dt * 0.05;
    V.cloud.material.opacity = k * 0.9;
    const sp = V.spray.geometry.attributes.position.array;
    // espuma girando na parede do redemoinho, descendo em espiral para o centro
    const sc = R / 41;
    V.sprayData.forEach((p, i) => {
      p.a += dt * (0.5 + 9 / p.r) * p.s * spin;
      p.h = (p.h + dt * 0.08 * p.s) % 1;
      const r = Math.max(3, p.r * sc * (1.15 - p.h * 0.95));
      const x = cx + Math.cos(p.a) * r, z = cz + Math.sin(p.a) * r;
      sp[i * 3] = x;
      sp[i * 3 + 1] = sea.level + eventHeight(x, z, t) + 0.35 + (i % 5 === 0 ? (1 - p.h) * 3 : 0);
      sp[i * 3 + 2] = z;
    });
    V.spray.geometry.attributes.position.needsUpdate = true;
    V.spray.material.opacity = k * 0.7;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
    V.debrisData.forEach((d, i) => {
      d.a += dt * (0.6 + 14 / d.r) * spin;
      d.y += dt * 1.5; if (d.y > 60) d.y = 2;
      const r = (d.r + d.y * 0.25) * sc * 0.8;
      e3.set(t * 2 + d.s, t * 1.3 + d.s, t * 1.7);
      m.compose(pv.set(cx + Math.cos(d.a) * r, sea.level + d.y, cz + Math.sin(d.a) * r), q.setFromEuler(e3), one.setScalar(k));
      V.debris.setMatrixAt(i, m);
    });
    V.debris.instanceMatrix.needsUpdate = true;
  }

  _updateSpray(e, front, ramp, t) {
    const V = this.visuals, pp = this.G.player.body.pos;
    V.crest.visible = ramp > 0.02;
    if (!V.crest.visible) return;
    const px = -e.dz, pz = e.dx; // perpendicular à frente
    const lat = (pp.x - e.ox) * px + (pp.z - e.oz) * pz;
    const a = e.A * ramp, arr = V.crest.geometry.attributes.position.array;
    V.crestData.forEach((c, i) => {
      c.ph = (c.ph + 0.012 + (i % 7) * 0.001) % 1;
      const along = front + c.f + c.ph * 4;          // espirra para frente da crista
      const u = lat + c.u;
      arr[i * 3] = e.ox + e.dx * along + px * u;
      arr[i * 3 + 1] = sea.level + a * (0.85 + Math.sin(c.ph * Math.PI) * 0.7);
      arr[i * 3 + 2] = e.oz + e.dz * along + pz * u;
    });
    V.crest.geometry.attributes.position.needsUpdate = true;
    V.crest.material.opacity = 0.55 * ramp;
  }
}
