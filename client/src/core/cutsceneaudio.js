// Trilha e sons da cutscene de abertura, sincronizados com o roteiro de intro.js (tempo da cena em s).
// Tudo sintetizado na hora (WebAudio): nada de arquivos.
//   voo na tempestade: chuva no casco, vento, rádio chiando, trilha grave e tensa
//   turbulência: chacoalhar de metal na cabine, tambor grave acelerando
//   raio: "subida" que suga tudo → pancada orquestral (BRAAM) + descarga elétrica, motor morrendo,
//         alarme da cabine
//   queda: vento rugindo cada vez mais rápido → impacto enorme → silêncio (só o zumbido)
//   despertar: som abafado que vai abrindo (ondas), coração e respiração, gaivotas e um tema de
//              esperança quando a jangada aparece
import { audioCore } from './sfx.js';

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // número MIDI → Hz

export class CutsceneAudio {
  constructor(T) {
    this.T = T; this.fired = new Set(); this.nodes = []; this.timers = [];
    const A = audioCore(); this.A = A;
    if (!A) return;
    const { ctx, out } = A;
    // mixagem própria: tudo passa por um filtro (abafa no despertar) e por uma reverberação longa
    this.master = ctx.createGain(); this.master.gain.value = 0.95;
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.Q.value = 0.5;
    this.rev = ctx.createConvolver(); this.rev.buffer = A.impulse(3.6, 2.4);
    this.revG = ctx.createGain(); this.revG.gain.value = 0.32;
    this.dry = ctx.createGain(); this.dry.gain.value = 1;
    this.master.connect(this.muffle); this.muffle.connect(this.dry); this.dry.connect(out);
    this.muffle.connect(this.rev); this.rev.connect(this.revG); this.revG.connect(out);
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.master);
  }
  get ctx() { return this.A.ctx; }
  now() { return this.A.ctx.currentTime; }
  keep(n) { this.nodes.push(n); return n; }

  // ---------- blocos de som ----------
  _osc(type, f, t, dur, peak, dest, { attack = 0.01, bend = 1, detune = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  _noise(t, dur, type, f0, f1, q, peak, dest, attack = 0.01) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.A.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // ruído contínuo (chuva, vento, mar) com ganho/filtro controláveis
  _loop(type, f, q) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.A.noiseBuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = 0;
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start();
    this.keep(s);
    return { s, fl, g };
  }
  // acorde sustentado (pad): várias serras desafinadas num filtro que respira
  _pad(notes, t, dur, peak, { cutoff = 900, attack = 2, type = 'sawtooth' } = {}) {
    const c = this.ctx, g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setValueAtTime(peak, t + dur - 1.2); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.music);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = cutoff * 0.35; lfo.connect(lg); lg.connect(f.frequency); lfo.start(t); lfo.stop(t + dur + 0.1);
    for (const n of notes) for (const d of [-7, 6]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = NOTE(n); o.detune.value = d + (Math.random() - 0.5) * 4;
      o.connect(f); o.start(t); o.stop(t + dur + 0.1);
    }
    return { g, f };
  }
  // tambor grave (tímpano): batida curta com cauda
  _drum(t, peak = 0.7, f = 58) {
    this._osc('sine', f * 1.6, t, 0.9, peak, this.master, { attack: 0.004, bend: 0.55 });
    this._noise(t, 0.12, 'lowpass', 900, 160, 0.8, peak * 0.5, this.master, 0.003);
  }
  // pancada orquestral: metais graves desafinados com filtro abrindo e fechando + prato invertido
  _braam(t, root = 38, peak = 0.9) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.Q.value = 2.5; f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.12); f.frequency.exponentialRampToValueAtTime(300, t + 3.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
    f.connect(g); g.connect(this.master);
    for (const n of [root, root + 7, root + 12, root + 13]) for (const d of [-14, 0, 13]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n); o.detune.value = d;
      o.connect(f); o.start(t); o.stop(t + 4.3);
    }
    this._osc('sine', NOTE(root - 12), t, 3.5, peak * 0.9, this.master, { attack: 0.01, bend: 0.9 }); // sub
  }
  // descarga elétrica: estalos agudos e zumbido de 50 Hz distorcido
  _zap(t, dur = 0.9) {
    for (let i = 0; i < 14; i++) this._noise(t + Math.random() * dur, 0.03 + Math.random() * 0.05, 'highpass', 2500 + Math.random() * 3000, 1800, 1, 0.5, this.master, 0.002);
    this._osc('square', 50, t, dur, 0.18, this.master, { attack: 0.005, bend: 0.8 });
    this._osc('sawtooth', 2200, t, 0.5, 0.06, this.master, { attack: 0.005, bend: 0.3 });
  }
  // chiado de rádio com "bip" de transmissão
  _radio(t) {
    this._noise(t, 0.6, 'bandpass', 1900, 1500, 3, 0.16, this.master, 0.02);
    this._osc('square', 1240, t + 0.62, 0.08, 0.05, this.master);
    for (let i = 0; i < 6; i++) this._noise(t + 0.05 + i * 0.09, 0.05, 'bandpass', 900 + Math.random() * 1200, 700, 6, 0.1, this.master, 0.005); // "voz" ininteligível
  }
  // metal da cabine chacoalhando
  _rattle(t) { this._osc('triangle', 600 + Math.random() * 1400, t, 0.06, 0.05 + Math.random() * 0.05, this.master, { attack: 0.002, bend: 0.97 }); this._noise(t, 0.04, 'bandpass', 2600, 2000, 5, 0.08, this.master, 0.002); }
  // batida de coração (tum-tum)
  _heart(t, peak = 0.5) { this._osc('sine', 52, t, 0.22, peak, this.master, { attack: 0.006, bend: 0.7 }); this._osc('sine', 46, t + 0.24, 0.24, peak * 0.75, this.master, { attack: 0.006, bend: 0.7 }); }
  // respiração (inspira / expira)
  _breath(t, dur = 1.6, peak = 0.12) { this._noise(t, dur * 0.45, 'bandpass', 700, 1400, 1.2, peak, this.master, dur * 0.3); this._noise(t + dur * 0.5, dur * 0.5, 'bandpass', 1100, 500, 1.2, peak * 0.8, this.master, dur * 0.12); }
  // gaivota: dois ou três gritos curtos descendo
  _gull(t, pan = 0) {
    const c = this.ctx, p = c.createStereoPanner ? c.createStereoPanner() : null, dest = p || this.master;
    if (p) { p.pan.value = pan; p.connect(this.master); }
    const n = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const tt = t + i * 0.22, f = 1500 + Math.random() * 300;
      const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 0.62, tt + 0.18);
      m.frequency.value = 38; mg.gain.value = 90; m.connect(mg); mg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(0.06, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.2);
      o.connect(g); g.connect(dest); o.start(tt); m.start(tt); o.stop(tt + 0.25); m.stop(tt + 0.25);
    }
  }
  // nota dedilhada (tema de esperança): seno com harmônico, ataque rápido e cauda longa
  _pluck(t, n, peak = 0.12) {
    this._osc('triangle', NOTE(n), t, 2.2, peak, this.music, { attack: 0.005 });
    this._osc('sine', NOTE(n + 12), t, 1.2, peak * 0.35, this.music, { attack: 0.005 });
  }
  // subida (riser): ruído e tom subindo até o ponto de impacto
  _riser(t, dur, peak = 0.35) {
    this._noise(t, dur, 'bandpass', 300, 6000, 1.5, peak, this.master, dur * 0.95);
    this._osc('sawtooth', 110, t, dur, peak * 0.25, this.master, { attack: dur * 0.9, bend: 4 });
  }

  // ---------- linha do tempo ----------
  once(key, at, ct, fn) { if (ct >= at && !this.fired.has(key)) { this.fired.add(key); fn(this.now()); } }

  update(ct) {
    if (!this.A || this.stopped) return;
    const T = this.T, c = this.ctx, now = this.now();
    // abertura: trilha grave, chuva, vento e o rádio do piloto
    this.once('start', 0, ct, (t) => {
      this.music.gain.setValueAtTime(0.0001, t); this.music.gain.linearRampToValueAtTime(0.5, t + 3);
      this.rain = this._loop('highpass', 2400, 0.4); this.rumble = this._loop('lowpass', 160, 0.8); this.wind = this._loop('bandpass', 600, 0.9);
      this.padA = this._pad([38, 45, 50, 53], t, T.strike + 0.3, 0.07, { cutoff: 520, attack: 3 }); // Ré menor bem grave
      this._radio(t + 2.4); this._radio(t + 5.6);
    });
    // turbulência: tambor acelerando e dissonância
    this.once('B', T.B, ct, (t) => {
      this.padB = this._pad([51, 56], t, T.strike - T.B + 0.3, 0.03, { cutoff: 700, attack: 3 });
      let at = 0, gap = 1.3;
      while (at < T.strike - T.B - 0.9) { this._drum(t + at, 0.32 + at * 0.05); at += gap; gap = Math.max(0.42, gap * 0.86); }
    });
    this.once('rise', T.strike - 1.3, ct, (t) => this._riser(t, 1.3, 0.4));
    // o raio: BRAAM + descarga + alarme + motor morrendo
    this.once('strike', T.strike, ct, (t) => {
      this._braam(t, 26, 0.85); this._zap(t, 1.1);
      this._osc('sawtooth', 190, t, T.crash - T.strike, 0.09, this.master, { attack: 0.05, bend: 0.22 }); // turbina morrendo
      for (let a = 0.5; a < T.crash - T.strike - 0.2; a += 0.5) { this._osc('square', 980, t + a, 0.2, 0.05, this.master); this._osc('square', 735, t + a + 0.25, 0.2, 0.05, this.master); }
      this.padC = this._pad([37, 38, 44, 49], t + 0.4, T.crash - T.strike, 0.045, { cutoff: 1100, attack: 1 }); // cluster tenso
    });
    // ejetados: o vento ruge e acelera até o chão
    this.once('eject', T.eject, ct, (t) => {
      this._noise(t, T.crash - T.eject, 'bandpass', 400, 2600, 1.1, 0.5, this.master, T.crash - T.eject - 0.2);
      this._riser(t + 1.2, T.crash - T.eject - 1.2, 0.45);
      this._heart(t + 0.6, 0.35); this._heart(t + 1.5, 0.4); this._heart(t + 2.3, 0.45); this._heart(t + 3.0, 0.5);
    });
    // impacto: estrondo grave enorme, depois silêncio
    this.once('crash', T.crash, ct, (t) => {
      this._osc('sine', 44, t, 3.5, 1, this.master, { attack: 0.005, bend: 0.5 });
      this._noise(t, 2.6, 'lowpass', 3000, 60, 0.7, 0.9, this.master, 0.005);
      this.music.gain.cancelScheduledValues(t); this.music.gain.setValueAtTime(this.music.gain.value, t); this.music.gain.linearRampToValueAtTime(0.0001, t + 0.15);
      for (const L of [this.rain, this.wind, this.rumble]) if (L) { L.g.gain.cancelScheduledValues(t); L.g.gain.setTargetAtTime(0, t, 0.08); }
      this.muffle.frequency.setTargetAtTime(500, t + 0.6, 0.4); // fica tudo abafado (atordoado)
    });
    // despertar: mar abafado abrindo aos poucos, coração desacelerando, respiração funda
    this.once('wake', T.wake, ct, (t) => {
      this.surf = this._loop('lowpass', 500, 0.6);
      this.surf.g.gain.setTargetAtTime(0.18, t, 1.2);
      this.muffle.frequency.setValueAtTime(320, t); this.muffle.frequency.exponentialRampToValueAtTime(9000, t + 7);
      [0, 1.1, 2.3, 3.6, 5.1].forEach((d, i) => this._heart(t + 0.4 + d, 0.45 - i * 0.06));
      this._breath(t + 1.2, 1.9, 0.14); this._breath(t + 3.6, 2.1, 0.12); this._breath(t + 6.2, 2.2, 0.08);
      this.music.gain.cancelScheduledValues(t); this.music.gain.setValueAtTime(0.0001, t); this.music.gain.linearRampToValueAtTime(0.55, t + 4);
      this.padD = this._pad([53, 57, 60, 64], t + 1.5, T.end - T.wake + 1, 0.035, { cutoff: 1300, attack: 4, type: 'triangle' }); // Fá maior, quente
    });
    this.once('gulls', T.sit, ct, (t) => { this._gull(t + 0.3, -0.6); this._gull(t + 1.9, 0.5); this._gull(t + 4.2, -0.2); });
    // vê a jangada: tema curto de esperança
    this.once('look', T.look, ct, (t) => {
      const mel = [[0, 72], [0.32, 74], [0.64, 77], [1.2, 79], [1.6, 77], [2.2, 81]];
      for (const [d, n] of mel) this._pluck(t + d, n, 0.1);
      this._pad([41, 48, 53, 57, 60], t + 0.2, T.end - T.look + 0.8, 0.03, { cutoff: 1800, attack: 2.5, type: 'triangle' });
    });
    this.once('stand', T.stand, ct, (t) => { for (const [d, n] of [[0, 77], [0.4, 81], [0.8, 84]]) this._pluck(t + d, n, 0.09); this._gull(t + 1.2, 0.3); });
    this.once('outro', T.end - 1.6, ct, (t) => this.stop(1.6, t));

    // contínuos: chuva/vento seguem a tempestade; a cabine treme na turbulência
    if (this.rain && ct < T.crash) {
      const storm = ct < T.strike ? 1 : 1.25, cabin = ct < T.eject ? 0.55 : 1; // dentro da cabine a chuva soa mais abafada
      this.rain.g.gain.setTargetAtTime(0.1 * storm, now, 0.3);
      this.rain.fl.frequency.setTargetAtTime(cabin < 1 ? 1500 : 3200, now, 0.4);
      this.rumble.g.gain.setTargetAtTime(0.16 * storm, now, 0.3);
      this.wind.g.gain.setTargetAtTime((0.05 + 0.04 * Math.sin(ct * 0.8) ** 2) * storm * (ct > T.eject ? 1.8 : 1), now, 0.25);
      this.wind.fl.frequency.setTargetAtTime(500 + 500 * Math.sin(ct * 0.37) ** 2 + (ct > T.eject ? 900 : 0), now, 0.4);
      if (ct > T.B && ct < T.eject && Math.random() < (ct > T.strike ? 0.35 : 0.12)) this._rattle(now + Math.random() * 0.05);
    }
    if (this.surf && ct >= T.wake) { // ondas indo e vindo na praia
      const s = 0.5 + 0.5 * Math.sin(ct * 0.9) * Math.sin(ct * 0.31 + 1);
      this.surf.g.gain.setTargetAtTime(0.1 + 0.12 * s, now, 0.4);
      this.surf.fl.frequency.setTargetAtTime(380 + 900 * s, now, 0.4);
    }
    void c;
  }

  // pular a cena ou terminar: tudo desce suave e é desligado
  stop(fade = 0.4, at = null) {
    if (!this.A || this.stopped) return;
    this.stopped = true;
    const t = at ?? this.now();
    this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t); this.master.gain.linearRampToValueAtTime(0.0001, t + fade);
    this.timers.push(setTimeout(() => {
      for (const n of this.nodes) { try { n.stop(); } catch { /* já parou */ } }
      try { this.master.disconnect(); this.rev.disconnect(); this.revG.disconnect(); this.dry.disconnect(); } catch { /* ok */ }
    }, (fade + 0.3) * 1000 + Math.max(0, t - this.now()) * 1000));
  }
}
