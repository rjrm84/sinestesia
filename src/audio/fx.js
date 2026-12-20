// Eventos sonoros de la escena (dictamen de física acústica y psicoacústica).
// Se sintetizan en el mismo contexto (normalmente OfflineAudioContext) que la orquesta.

const noiseCache = new WeakMap();
/** Ruido de 4 s: blanco, rosa (Paul Kellet) o marrón (paseo aleatorio integrado). */
function noise(ctx, type = 'pink') {
  let m = noiseCache.get(ctx);
  if (!m) { m = {}; noiseCache.set(ctx, m); }
  if (m[type]) return m[type];
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (type === 'white') d[i] = w * 0.5;
    else if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
  }
  m[type] = buf;
  return buf;
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function src(ctx, type, t, dur) {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx, type);
  s.loop = true;
  s.start(t, Math.random() * 3);
  s.stop(t + dur + 0.1);
  return s;
}
function env(ctx, t, { a = 0.01, peak = 0.5, hold = 0, r = 0.5, curve = 'lin' } = {}) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  if (curve === 'exp') g.gain.exponentialRampToValueAtTime(peak, t + a); else g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
  return g;
}

/**
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} out   destino (salida maestra de la orquesta)
 * @param {{kind:string,t:number,dur?:number,dir?:number,bpm?:number,midi?:number}} e
 * @param {GainNode} [master] ganancia maestra (para el silencio antes del impacto)
 */
export function scheduleFx(ctx, out, e, master) {
  const t = Math.max(0, e.t);
  const dur = Math.max(0.3, e.dur || 4);
  switch (e.kind) {
    case 'riser': { // amenaza que se acerca: el sonido que crece se percibe como algo que viene (Neuhoff 1998)
      const n = src(ctx, 'pink', t, dur);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(200, t); bp.frequency.exponentialRampToValueAtTime(3000, t + dur);
      const g = env(ctx, t, { a: dur, peak: 0.55, r: 0.05, curve: 'exp' });
      n.connect(bp).connect(g).connect(out);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(41, t); o.frequency.exponentialRampToValueAtTime(82, t + dur);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      const g2 = env(ctx, t, { a: dur, peak: 0.25, r: 0.05, curve: 'exp' });
      o.connect(lp).connect(g2).connect(out); o.start(t); o.stop(t + dur + 0.1);
      break;
    }
    case 'impact': { // silencio breve (expectativa) + golpe grave + cola de ruido
      if (master && t > 0.4) {
        master.gain.setTargetAtTime(0.2, t - 0.35, 0.05);
        master.gain.setTargetAtTime(1, t, 0.01);
      }
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.45);
      const g = env(ctx, t, { a: 0.005, peak: 0.95, r: 1.6 });
      o.connect(g).connect(out); o.start(t); o.stop(t + 1.8);
      const n = src(ctx, 'white', t, 2.6);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(300, t + 2.5);
      n.connect(lp).connect(env(ctx, t, { a: 0.004, peak: 0.5, r: 2.5 })).connect(out);
      break;
    }
    case 'shepard': { // glissando de Shepard–Risset: caída (o subida) sin fin; vértigo, angustia
      const dir = e.dir || -1;
      const cycle = 5; // s por octava
      const f0 = 55, oct = 8;
      for (let c = 0; c * cycle < dur; c++) {
        const tc = t + c * cycle;
        for (let k = 0; k < oct; k++) {
          const o = ctx.createOscillator(); o.type = 'sine';
          const a = f0 * 2 ** k, b = dir < 0 ? a / 2 : a * 2;
          o.frequency.setValueAtTime(a, tc); o.frequency.exponentialRampToValueAtTime(b, tc + cycle);
          const g = ctx.createGain();
          // envolvente gaussiana en log f: las octavas extremas entran y salen sin que se note
          const curve = new Float32Array(32);
          for (let i = 0; i < 32; i++) {
            const pos = k + (dir < 0 ? -1 : 1) * (i / 31); // posición en octavas
            const x = (pos - (oct - 1) / 2) / 1.6;
            curve[i] = 0.09 * Math.exp(-x * x);
          }
          g.gain.setValueCurveAtTime(curve, tc, cycle);
          o.connect(g).connect(out); o.start(tc); o.stop(tc + cycle + 0.02);
        }
      }
      break;
    }
    case 'cluster': { // tres semitonos agudos con modulación de amplitud a ~60 Hz: rugosidad del grito (Arnal 2015)
      const base = hz(e.midi || 83);
      const am = ctx.createOscillator(); am.frequency.value = 60;
      const amg = ctx.createGain(); amg.gain.value = 0.5;
      const sum = ctx.createGain(); sum.gain.value = 0.5;
      am.connect(amg).connect(sum.gain);
      [0, 1, 2].forEach((s) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = base * 2 ** (s / 12);
        o.connect(sum); o.start(t); o.stop(t + dur + 0.2);
      });
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.8;
      sum.connect(bp).connect(env(ctx, t, { a: Math.min(1.5, dur / 3), peak: 0.22, hold: dur * 0.5, r: dur * 0.3 })).connect(out);
      am.start(t); am.stop(t + dur + 0.2);
      break;
    }
    case 'grains': { // granos de ruido a ritmo de Poisson: arena que cae, lluvia, chisporroteo
      let tt = t;
      while (tt < t + dur) {
        tt += -Math.log(1 - Math.random()) / 22;
        const n = ctx.createBufferSource(); n.buffer = noise(ctx, 'white'); n.start(tt, Math.random() * 3); n.stop(tt + 0.03);
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500 + Math.random() * 4000; bp.Q.value = 6;
        n.connect(bp).connect(env(ctx, tt, { a: 0.002, peak: 0.12 + Math.random() * 0.1, r: 0.025 })).connect(out);
      }
      break;
    }
    case 'drone': { // pedal grave inmóvil (quinta), con un temblor lento
      const root = hz(e.midi || 38);
      [root, root * 1.5, root * 2].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f;
        const g = env(ctx, t, { a: Math.min(3, dur / 3), peak: i ? 0.07 : 0.12, hold: dur * 0.5, r: dur * 0.3 });
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12 + i * 0.03;
        const lg = ctx.createGain(); lg.gain.value = 0.03;
        lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + dur + 0.2);
        o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.2);
      });
      break;
    }
    case 'tick': { // reloj, pasos, remos: clic seco a tempo
      const step = 60 / (e.bpm || 60);
      for (let tt = t; tt < t + dur; tt += step) {
        const n = ctx.createBufferSource(); n.buffer = noise(ctx, 'white'); n.start(tt, Math.random() * 3); n.stop(tt + 0.02);
        const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 3;
        n.connect(hp).connect(env(ctx, tt, { a: 0.001, peak: 0.25, r: 0.03 })).connect(out);
      }
      break;
    }
    case 'wind': { // viento: ruido rosa con un filtro que respira lento (~0,1 Hz)
      const n = src(ctx, 'pink', t, dur);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.9;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
      const lg = ctx.createGain(); lg.gain.value = 350;
      lfo.connect(lg).connect(bp.frequency); lfo.start(t); lfo.stop(t + dur + 0.2);
      n.connect(bp).connect(env(ctx, t, { a: dur * 0.35, peak: 0.3, hold: dur * 0.35, r: dur * 0.3 })).connect(out);
      break;
    }
    case 'doppler': { // algo que pasa a toda velocidad: f' = f·c/(c − v·cosθ)
      const f = 180, v = 40, c = 343;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps - 0.5) * 2; // −1 (viniendo) .. 1 (yéndose)
        const cos = -x / Math.sqrt(x * x + 0.05);
        o.frequency.setValueAtTime((f * c) / (c - v * cos), t + (i / steps) * dur);
      }
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + dur * 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(lp).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.1);
      break;
    }
    case 'bell': { // campana: parciales inarmónicos, con la 3ª menor que da su color melancólico
      const f = hz(e.midi || 67);
      [[0.5, 0.25, 6], [1, 0.3, 4], [1.183, 0.18, 3.5], [1.506, 0.12, 2.5], [2, 0.12, 2], [2.514, 0.06, 1.5], [3.011, 0.05, 1.2]].forEach(([r, a, d]) => {
        const o = ctx.createOscillator(); o.frequency.value = f * r;
        o.connect(env(ctx, t, { a: 0.003, peak: a * 0.6, r: d })).connect(out); o.start(t); o.stop(t + d + 0.1);
      });
      break;
    }
    case 'drops': { // gotas: senos breves que suben de altura (burbuja que se abre)
      let tt = t;
      while (tt < t + dur) {
        tt += 0.15 + Math.random() * 0.5;
        const f = 900 + Math.random() * 1600;
        const o = ctx.createOscillator(); o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 1.6, tt + 0.06);
        o.connect(env(ctx, tt, { a: 0.002, peak: 0.08, r: 0.09 })).connect(out); o.start(tt); o.stop(tt + 0.12);
      }
      break;
    }
    case 'beats': { // dos voces que se encuentran: la octava se apaga y queda una sola nota, afinada
      // (antes entraban a 7 Hz de distancia y sonaban como una flauta desafinada)
      const f = hz(e.midi || 69);
      const a = ctx.createOscillator(); a.type = 'sine'; a.frequency.value = f;
      const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = f * 2;
      const g = env(ctx, t, { a: dur * 0.3, peak: 0.05, hold: dur * 0.4, r: dur * 0.3 });
      const gb = ctx.createGain(); gb.gain.setValueAtTime(0.5, t); gb.gain.linearRampToValueAtTime(0.15, t + dur);
      a.connect(g); b.connect(gb); gb.connect(g); g.connect(out);
      a.start(t); b.start(t); a.stop(t + dur + 0.1); b.stop(t + dur + 0.1);
      break;
    }
    case 'luz': { // el cuadro leído como espectrograma: cada fila es una frecuencia, cada columna un instante,
      // el brillo es la amplitud (síntesis aditiva, como el sonido de una imagen en un sonógrafo).
      // Las filas se afinan a la escala de la pieza para que la luz suene dentro de la música.
      const grid = e.grid || [];
      const rows = grid.length;
      if (!rows) break;
      const scale = e.scale?.length ? e.scale : [0, 2, 4, 5, 7, 9, 11];
      const pitches = [];
      for (let m = e.base || 48; pitches.length < rows; m++) if (scale.includes(((m % 12) + 12) % 12)) pitches.push(m);
      const bus = ctx.createGain(); bus.gain.value = 1;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4000;
      bus.connect(lp); lp.connect(out);
      grid.forEach((row, r) => {
        const midi = pitches[rows - 1 - r]; // arriba de la imagen = agudo
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(midi);
        const g = ctx.createGain();
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        // la luz (luminancia^1,5) en el tiempo, con bordes suaves; los agudos, más bajos (curva de igual sonoridad)
        const k = 0.011 * (1 - (rows - 1 - r) / rows * 0.45);
        const curve = new Float32Array(row.length + 2);
        row.forEach((v, i) => { curve[i + 1] = k * Math.pow(Math.max(0, v), 1.5); });
        g.gain.setValueAtTime(0, t);
        g.gain.setValueCurveAtTime(curve, t + 0.01, dur);
        o.connect(g);
        if (pan) { pan.pan.value = ((r % 2) ? 1 : -1) * 0.35; g.connect(pan); pan.connect(bus); } else g.connect(bus);
        o.start(t); o.stop(t + dur + 0.1);
      });
      break;
    }
    default: break;
  }
}
