// Sintetizador Web Audio: pad, bajo, arpegio y campanas, con reverb generada.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITIES = [
  ['maj7', [0, 4, 7, 11]], ['m7b5', [0, 3, 6, 10]], ['m7', [0, 3, 7, 10]],
  ['dim', [0, 3, 6]], ['aug', [0, 4, 8]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]],
  ['add9', [0, 4, 7, 14]], ['m9', [0, 3, 7, 10, 14]], ['9', [0, 4, 7, 10, 14]],
  ['7', [0, 4, 7, 10]], ['m', [0, 3, 7]], ['', [0, 4, 7]],
];

/** "F#m7" → { root: 6, intervals: [0,3,7,10], name } */
export function parseChord(name) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(String(name).trim().replace('♯', '#').replace('♭', 'b'));
  if (!m) return { root: 0, intervals: [0, 4, 7], name: 'C' };
  let root = PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  root = (root + 12) % 12;
  const rest = m[3].replace(/^min/, 'm').replace(/^maj(?!7)/, '').replace(/\/.*$/, '');
  const q = QUALITIES.find(([k]) => rest === k) || QUALITIES.find(([k]) => k && rest.startsWith(k)) || QUALITIES.at(-1);
  return { root, intervals: q[1], name };
}

const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function impulse(ctx, seconds = 3.2, decay = 2.5) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

export class Synth {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.45;
    const verb = ctx.createConvolver();
    verb.buffer = impulse(ctx);
    this.dry.connect(comp);
    this.wet.connect(verb).connect(comp);
    comp.connect(this.out);
    this.out.connect(ctx.destination);
    this.stream = ctx.createMediaStreamDestination();
    this.out.connect(this.stream);
    this.voices = new Set();
  }

  send(node, wet = 1) {
    node.connect(this.dry);
    if (wet) {
      const w = this.ctx.createGain();
      w.gain.value = wet;
      node.connect(w).connect(this.wet);
    }
  }

  track(osc) {
    this.voices.add(osc);
    osc.onended = () => this.voices.delete(osc);
  }

  note({ midi, t, dur, type = 'sine', gain = 0.1, attack = 0.02, release = 0.4, cutoff = 6000, detune = 0, wet = 1 }) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = midiToHz(midi);
    o.detune.value = detune;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, dur - release));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + release);
    o.connect(f).connect(g);
    this.send(g, wet);
    o.start(t);
    o.stop(t + dur + release + 0.05);
    this.track(o);
  }

  /** Campana FM (melodía que "lee" la luz del cuadro). */
  bell(midi, t, gain = 0.06) {
    const ctx = this.ctx;
    const car = ctx.createOscillator(), mod = ctx.createOscillator();
    const mg = ctx.createGain(), g = ctx.createGain();
    const hz = midiToHz(midi);
    car.frequency.value = hz;
    mod.frequency.value = hz * 3.5;
    mg.gain.setValueAtTime(hz * 2, t);
    mg.gain.exponentialRampToValueAtTime(1, t + 1.5);
    mod.connect(mg).connect(car.frequency);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    car.connect(g);
    this.send(g, 1.2);
    car.start(t); mod.start(t);
    car.stop(t + 2.3); mod.stop(t + 2.3);
    this.track(car);
    this.track(mod);
  }

  /**
   * Toca un acorde con textura según intensidad (0..1) y brillo (0..1).
   * @returns notas del acorde (midi) para que la melodía las use
   */
  chord(chordName, t, dur, { intensity = 0.5, brightness = 0.5, beat = 0.5, instrument = 'pad' } = {}) {
    const { root, intervals } = parseChord(chordName);
    const notes = intervals.map((iv) => 48 + root + iv);
    const cutoff = 600 + brightness * 3500 + intensity * 1500;
    for (const n of notes) {
      for (const d of [-7, 7]) {
        this.note({ midi: n, t, dur, type: instrument === 'organo' ? 'square' : 'sawtooth', gain: 0.022 + intensity * 0.012, attack: 0.6 + (1 - intensity) * 1.2, release: 1.2, cutoff, detune: d });
      }
    }
    this.note({ midi: 36 + root, t, dur, type: 'triangle', gain: 0.1 + intensity * 0.06, attack: 0.05, release: 0.6, cutoff: 800, wet: 0.2 });
    if (intensity > 0.25) {
      const step = intensity > 0.7 ? beat / 2 : beat;
      const arp = [...notes, notes[0] + 12, notes[1] + 12];
      let i = 0;
      for (let tt = t; tt < t + dur - 0.05; tt += step, i++) {
        this.note({ midi: arp[i % arp.length] + 12, t: tt, dur: step * 0.9, type: instrument === 'piano' ? 'triangle' : 'sine', gain: 0.035 + intensity * 0.03, attack: 0.01, release: 0.25, cutoff: 5000, wet: 0.8 });
      }
    }
    return notes;
  }

  stopAll() {
    for (const v of this.voices) { try { v.stop(); } catch { /* ya detenida */ } }
    this.voices.clear();
  }
}
