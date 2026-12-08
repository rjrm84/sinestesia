// Meditación sonora: drones afinados en proporciones justas, cuencos tibetanos, respiración guiada
// y (con auriculares) pulsos binaurales. Las presets nombran tradiciones populares (432 Hz,
// Solfeggio, «frecuencia de Dios», registros akáshicos) SIN prometer efectos de salud: cada una
// dice qué es y qué está comprobado. Ver docs/MEDITACION.md.

/** Proporciones justas (sin el temperamento igual): un acorde que no «bate». */
export const JUST = { unison: 1, third: 5 / 4, fifth: 3 / 2, octave: 2, sixth: 5 / 3, fourth: 4 / 3 };

/** Respiración resonante: ~6 respiraciones por minuto (inhalar 4,5 s, retener 0,5, exhalar 5 s). */
export const BREATH = { inhale: 4.5, hold: 0.5, exhale: 5, get period() { return this.inhale + this.hold + this.exhale; } };

/**
 * Fase de la respiración en el segundo t: { phase: 'inhala'|'retén'|'exhala', k: 0..1 (amplitud del
 * pulmón), left: segundos que quedan de la fase }.
 */
export function breathAt(t, b = BREATH) {
  const p = ((t % b.period) + b.period) % b.period;
  if (p < b.inhale) { const x = p / b.inhale; return { phase: 'inhala', k: 0.5 - 0.5 * Math.cos(Math.PI * x), left: b.inhale - p }; }
  if (p < b.inhale + b.hold) return { phase: 'retén', k: 1, left: b.inhale + b.hold - p };
  const x = (p - b.inhale - b.hold) / b.exhale;
  return { phase: 'exhala', k: 0.5 + 0.5 * Math.cos(Math.PI * x), left: b.period - p };
}

/** Parciales de un cuenco tibetano (relaciones medidas de cuencos reales, no armónicas). */
export function bowlPartials(f0) {
  return [
    { f: f0, g: 1, decay: 22, wobble: 0.6 },
    { f: f0 * 2.71, g: 0.5, decay: 12, wobble: 1.1 },
    { f: f0 * 5.15, g: 0.22, decay: 7, wobble: 1.7 },
    { f: f0 * 8.43, g: 0.09, decay: 4, wobble: 2.3 },
  ];
}

/** Ondas cerebrales por banda, para los pulsos binaurales (solo con auriculares). */
export const BANDS = {
  delta: { hz: 2, label: 'delta (2 Hz)', note: 'la de dormir profundo' },
  theta: { hz: 6, label: 'theta (6 Hz)', note: 'la de la meditación profunda y el duermevela' },
  schumann: { hz: 7.83, label: 'Schumann (7,83 Hz)', note: 'la resonancia natural entre la Tierra y la ionosfera' },
  alpha: { hz: 10, label: 'alfa (10 Hz)', note: 'la de estar relajado con los ojos cerrados' },
};

const SOLFEGGIO = {
  174: 'base', 285: 'tejidos', 396: 'soltar el miedo', 417: 'el cambio', 528: 'el amor', 639: 'los vínculos',
  741: 'la expresión', 852: 'la intuición', 963: 'la conexión con lo divino',
};
export const SOLFEGGIO_HZ = Object.keys(SOLFEGGIO).map(Number);

/** Lleva una frecuencia aguda a un registro cómodo para un drone (110–260 Hz) por octavas. */
export function droneOf(hz) {
  let f = hz;
  while (f > 260) f /= 2;
  while (f < 110) f *= 2;
  return f;
}

/**
 * Presets. hz = frecuencia que da nombre a la experiencia (se oye tal cual, suave, arriba);
 * el drone y los cuencos van a la misma nota por octavas, así todo está afinado entre sí.
 */
export const PRESETS = [
  {
    id: 'respira', emoji: '🌬️', label: 'Respiración 6 por minuto', hz: 216, band: 'alpha', hue: 200,
    what: 'Un drone suave que crece cuando inhalas y baja cuando exhalas, a unas 6 respiraciones por minuto.',
    science: 'Comprobado: respirar lento (unas 6 veces por minuto) aumenta la variabilidad del ritmo cardíaco y ayuda a calmarse.',
  },
  {
    id: 'tierra', emoji: '🌍', label: 'Latido de la Tierra (7,83 Hz)', hz: 136.1, band: 'schumann', hue: 30,
    what: 'Un drone en 136,1 Hz (el «Om», la nota del año terrestre según Hans Cousto) con un pulso binaural de 7,83 Hz.',
    science: 'La resonancia de Schumann (7,83 Hz) es real: es una onda electromagnética de la atmósfera. Que oírla en un pulso nos «sincronice» con la Tierra no está probado.',
  },
  {
    id: '432', emoji: '🎼', label: 'Afinación 432 Hz', hz: 432, band: 'alpha', hue: 140, chord: 'major',
    what: 'Un acorde mayor en proporciones justas con el La a 432 Hz en lugar de 440.',
    science: 'Dicen que 432 Hz es «la afinación natural». Un estudio piloto (Calamassi y Pomponi, 2019) vio un pulso algo más lento, con pocas personas; no hay pruebas de que sea más sanadora.',
  },
  {
    id: '528', emoji: '💚', label: '528 Hz · la frecuencia del amor', hz: 528, band: 'theta', hue: 120, chord: 'major',
    what: 'La frecuencia «Mi» de las escalas Solfeggio, suave y arriba, sobre un drone en la misma nota dos octavas abajo.',
    science: 'Las frecuencias Solfeggio son una tradición moderna (difundida en los años 70 y 90). La idea de que 528 Hz repara el ADN no tiene pruebas.',
  },
  {
    id: '963', emoji: '✨', label: '963 Hz · la frecuencia de Dios', hz: 963, band: 'theta', hue: 280, chord: 'open',
    what: 'La más aguda de las Solfeggio, la que llaman de la conexión con lo divino o «de la glándula pineal», con cuencos y quintas abiertas.',
    science: 'Es una tradición espiritual, no un hallazgo científico. Úsala como un sonido para meditar, no como un tratamiento.',
  },
  {
    id: 'akasha', emoji: '📜', label: 'Registros akáshicos', hz: 111, band: 'theta', hue: 260, chord: 'open', shimmer: 963,
    what: 'Un viaje lento: drone grave en 111 Hz, quintas abiertas, cuencos y un brillo en 963 Hz, con pulso theta.',
    science: 'Los registros akáshicos son una idea de la teosofía de fines del siglo XIX: una «memoria del universo». En templos antiguos como el hipogeo de Malta se midieron resonancias cerca de 110 Hz; de ahí que muchos usen esa frecuencia, aunque sus efectos no están probados.',
  },
  {
    id: 'sueno', emoji: '🌙', label: 'Para dormir (delta)', hz: 174, band: 'delta', hue: 230, chord: 'open',
    what: 'Un drone muy grave y lento, sin cuencos fuertes, con pulso delta y respiración más larga.',
    science: 'Escuchar sonidos suaves y constantes ayuda a muchas personas a dormirse; el efecto propio del pulso binaural es pequeño y variable.',
  },
];

export function solfeggioPreset(hz) {
  return {
    id: `sol-${hz}`, emoji: '🔔', label: `${hz} Hz · ${SOLFEGGIO[hz]}`, hz, band: 'theta', hue: (hz * 0.37) % 360, chord: 'open',
    what: `Frecuencia Solfeggio de ${hz} Hz, que la tradición asocia con ${SOLFEGGIO[hz]}.`,
    science: 'Tradición moderna sin respaldo científico: tómala como una experiencia sonora.',
  };
}

/** Notas del acorde (Hz) del drone de un preset: proporciones justas sobre la nota base. */
export function droneChord(p) {
  const f = droneOf(p.hz);
  const r = p.chord === 'major' ? [1, JUST.third, JUST.fifth, 2] : p.chord === 'open' ? [0.5, 1, JUST.fifth, 2] : [0.5, 1, 2];
  return r.map((x) => f * x);
}

// ---------------------------------------------------------------- motor (Web Audio, tiempo real)

export class MeditationEngine {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(ctx.destination);
    this.rec = ctx.createMediaStreamDestination(); // para grabar video
    this.out.connect(this.rec);
    this.nodes = [];
    this.timers = [];
  }

  /** @param {{preset: object, binaural?: boolean, bowls?: boolean, ocean?: boolean, volume?: number}} o */
  start(o) {
    this.stop(0);
    const { ctx } = this;
    const p = o.preset;
    const t = ctx.currentTime + 0.05;
    this.t0 = t;
    this.preset = p;
    const vol = o.volume ?? 0.8;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(0, t);
    this.out.gain.linearRampToValueAtTime(vol, t + 6); // entra despacio

    // la respiración: el colchón crece al inhalar y baja al exhalar
    const breathGain = ctx.createGain();
    breathGain.gain.value = 0.7;
    breathGain.connect(this.out);
    this.breathGain = breathGain;
    this._scheduleBreath(t, p.id === 'sueno' ? 1.3 : 1);

    // drone: acorde en proporciones justas, ondas suaves y filtro cálido
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.3;
    lp.connect(breathGain);
    droneChord(p).forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = [0.16, 0.12, 0.08, 0.06][i] ?? 0.05;
      osc.connect(g); g.connect(lp);
      osc.start(t);
      this.nodes.push(osc, g);
    });
    this.nodes.push(lp, breathGain);

    // la frecuencia que da nombre, tal cual y muy suave (si es aguda, brilla por encima)
    const name = p.shimmer || p.hz;
    if (name > 300) this._sine(name, 0.018, this.out, t);

    // pulsos binaurales: un tono distinto en cada oído; el cerebro oye la diferencia. Solo con auriculares.
    if (o.binaural && BANDS[p.band]) {
      const carrier = droneOf(p.hz) < 180 ? droneOf(p.hz) * 2 : droneOf(p.hz);
      const merger = ctx.createChannelMerger(2);
      merger.connect(this.out);
      const l = this._sine(carrier, 0.07, null, t);
      const r = this._sine(carrier + BANDS[p.band].hz, 0.07, null, t);
      l.connect(merger, 0, 0); r.connect(merger, 0, 1);
      this.nodes.push(merger);
    }

    // océano: ruido rosa filtrado que sube y baja con la respiración
    if (o.ocean) this._ocean(breathGain, t);

    // cuencos tibetanos en la nota del drone, cada 18–28 s (el primero a los 3 s)
    if (o.bowls !== false && p.id !== 'sueno') {
      const strike = (at) => this.bowl(droneOf(p.hz) * 2, at, 0.22);
      strike(t + 3);
      let next = t + 3;
      const loop = () => {
        next += 18 + Math.random() * 10;
        strike(next);
        this.timers.push(setTimeout(loop, (next - ctx.currentTime - 1) * 1000));
      };
      this.timers.push(setTimeout(loop, 4000));
    }
  }

  _sine(f, gain, dest, t) {
    const o = this.ctx.createOscillator();
    o.type = 'sine'; o.frequency.value = f;
    const g = this.ctx.createGain(); g.gain.value = gain;
    o.connect(g); if (dest) g.connect(dest);
    o.start(t);
    this.nodes.push(o, g);
    return g;
  }

  _scheduleBreath(t, slow) {
    // se programa la curva de 20 minutos de una vez (sin temporizadores): k de breathAt
    const g = this.breathGain.gain;
    const B = { inhale: BREATH.inhale * slow, hold: BREATH.hold, exhale: BREATH.exhale * slow, get period() { return this.inhale + this.hold + this.exhale; } };
    const curve = new Float32Array(2400);
    const total = 20 * 60;
    for (let i = 0; i < curve.length; i++) curve[i] = 0.45 + 0.55 * breathAt((i / curve.length) * total, B).k;
    g.setValueCurveAtTime(curve, t, total);
    this.breathShape = B;
  }

  _ocean(dest, t) {
    const { ctx } = this;
    const n = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) { // ruido rosa (Paul Kellet, versión corta)
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    const g = ctx.createGain(); g.gain.value = 0.35;
    src.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t);
    this.nodes.push(src, lp, g);
  }

  /** Un golpe de cuenco: parciales inarmónicos con su «ondulación» natural (dos modos casi iguales). */
  bowl(f0, at, gain = 0.2) {
    const { ctx } = this;
    for (const pt of bowlPartials(f0)) {
      for (const dw of [0, pt.wobble]) {
        const o = ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = pt.f + dw;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gain * pt.g * 0.5, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + pt.decay);
        o.connect(g); g.connect(this.out);
        o.start(at); o.stop(at + pt.decay + 0.1);
      }
    }
  }

  /** Segundos desde que empezó, para que la imagen respire en fase con el sonido. */
  elapsed() { return this.t0 ? this.ctx.currentTime - this.t0 : 0; }

  stop(fade = 3) {
    const { ctx } = this;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const nodes = this.nodes;
    this.nodes = [];
    const t = ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => nodes.forEach((n) => { try { n.stop?.(); } catch { /* ya */ } try { n.disconnect(); } catch { /* ya */ } }), fade * 1000 + 100);
    this.t0 = 0;
  }
}

// ---------------------------------------------------------------- meditación guiada
// Guion con voz baja: llegada (postura), respiración acompañada, escaneo corporal,
// el sonido elegido y un cierre suave. Las frases caen en el inicio de cada inhalación o
// exhalación del círculo, así la voz y la respiración van juntas. Ideas cruzadas con Gemini.
const ARRIVE = [
  'Te doy la bienvenida. Buscá una posición cómoda para sentarte o recostarte.',
  'Cerrá los ojos, o dejá la mirada suave, hacia abajo.',
  'Vamos a respirar juntos, lento, siguiendo el círculo.',
];
const SCAN = [
  'Llevá la atención a la coronilla.',
  'Aflojá la frente y el entrecejo.',
  'Soltá la mandíbula. La lengua descansa.',
  'Dejá caer los hombros.',
  'Sentí los brazos pesados, hasta la punta de los dedos.',
  'El pecho sube y baja solo.',
  'Ablandá el abdomen.',
  'Relajá la espalda, vértebra por vértebra.',
  'Soltá las caderas.',
  'Las piernas pesan. Se hunden.',
  'Sentí las plantas de los pies.',
  'Todo el cuerpo respira junto.',
];
const DRIFT = [
  'Con cada exhalación, soltá un poco más.',
  'Si aparece un pensamiento, dejalo pasar como una nube. Y volvé a la respiración.',
  'No hay nada que hacer. Sólo respirar.',
];
const CLOSE = [
  'Quedate unos momentos sintiendo todo el cuerpo en calma.',
  'Empezá a mover suavemente los dedos de las manos y de los pies.',
  'Cuando quieras, abrí los ojos. Gracias por regalarte este momento.',
];
const SOUND = {
  sueno: 'Dejate llevar por el sonido. Si llega el sueño, dejalo venir.',
  akasha: 'Imaginá un espacio inmenso y silencioso. Escuchá el sonido que lo llena.',
  tierra: 'Sentí el peso de tu cuerpo sobre la tierra. El sonido late lento, como ella.',
};

/**
 * Frases de la meditación guiada, con su momento (segundos desde el inicio).
 * @param {number} total duración de la sesión en segundos
 * @param {{inhale:number, hold:number, exhale:number, period:number}} [B] forma de la respiración
 * @param {{id?:string, label?:string}} [preset]
 * @returns {{at:number, text:string}[]}
 */
export function guideCues(total, B = BREATH, preset = {}) {
  const P = B.period;
  const inAt = (k) => k * P;
  const exAt = (k) => k * P + B.inhale + B.hold;
  const cues = ARRIVE.map((text, i) => ({ at: 1 + i * 6.5, text }));
  const c0 = Math.ceil(19 / P);
  const cEnd = Math.max(c0 + 3, Math.floor((total - 40) / P));
  const n = cEnd - c0;
  const nA = Math.max(4, Math.round(n * 0.35));
  const nB = Math.max(3, Math.round(n * 0.45));
  // A) respiración acompañada: primero frases completas, después sólo un susurro de vez en cuando
  for (let j = 0; j < nA; j++) {
    const k = c0 + j;
    if (j < 2) { cues.push({ at: inAt(k), text: 'Inhalá… despacio, por la nariz.' }, { at: exAt(k), text: 'Exhalá… largo, por la boca.' }); }
    else if (j < 4) { cues.push({ at: inAt(k), text: 'Inhalá…' }, { at: exAt(k), text: 'Exhalá…' }); }
    else if (j % 3 === 1) cues.push({ at: exAt(k), text: DRIFT[Math.floor(j / 3) % DRIFT.length] });
    else if (j % 3 === 0) cues.push({ at: inAt(k), text: 'Inhalá…' });
  }
  // B) escaneo corporal: una parte del cuerpo por exhalación, repartidas en el tramo
  const kB = c0 + nA;
  const lines = SCAN.length <= nB ? SCAN : SCAN.filter((_, i) => i % Math.ceil(SCAN.length / nB) === 0 || i === SCAN.length - 1);
  lines.forEach((text, i) => cues.push({ at: exAt(kB + Math.floor((i * nB) / lines.length)), text }));
  // C) el sonido y el silencio (con un recordatorio cada tanto en las sesiones largas)
  const kC = kB + nB;
  cues.push({ at: exAt(kC), text: SOUND[preset.id] || `Escuchá el sonido${preset.label ? ` de ${preset.label}` : ''}. Dejá que vibre en el pecho.` });
  for (let k = kC + 8; k < cEnd - 2; k += 8) cues.push({ at: exAt(k), text: DRIFT[k % DRIFT.length] });
  // cierre
  CLOSE.forEach((text, i) => cues.push({ at: Math.max(exAt(kC) + 6, total - 34 + i * 12), text }));
  return cues.filter((c) => c.at < total - 1).sort((a, b) => a.at - b.at);
}
