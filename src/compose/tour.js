// Recorrido del cuadro: la cámara viaja escena por escena mientras la orquesta "canta" el cuadro.
// La música se compone con el motor de emociones (cada escena tiene su emoción y sus acordes),
// se renderiza sin tiempo real y luego se reproduce sincronizada con la cámara.

import { drawCaption } from '../paint/painter.js';
import { compose, emotionFromText, EMOTIONS, chordName } from './emotion.js';
import { renderScore } from '../audio/render.js';
import { perform, STYLES } from './perform.js';
import { readLight } from './image.js';
import { dominantNm, nmToMidi } from '../paint/optics.js';
import { movementFromText, movementForGenre, feelFor, MOVEMENTS } from './movements.js';

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, DO: 0, RE: 2, MI: 4, FA: 5, SOL: 7, LA: 9, SI: 11 };
/** "Re menor", "F# minor", "Sol♭ mayor" → { tonic, minor } */
function parseKey(key = '', mode) {
  const m = /^\s*(do|re|mi|fa|sol|la|si|[a-g])\s*([#♯b♭]|sostenido|bemol)?/i.exec(key);
  let tonic = m ? NOTE_PC[m[1].toUpperCase()] : 2;
  if (m && m[2]) tonic += /[#♯]|sost/i.test(m[2]) ? 1 : -1;
  const minor = mode ? mode === 'minor' : /menor|minor|m\b/i.test(key);
  return { tonic: ((tonic % 12) + 12) % 12, minor };
}

/** Ajusta un bbox normalizado a la proporción del lienzo, en píxeles de la imagen. */
function fitRect(img, bbox, aspect) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  let w = Math.max(0.12, bbox.w) * iw, h = Math.max(0.12, bbox.h) * ih;
  const cx = (bbox.x + bbox.w / 2) * iw, cy = (bbox.y + bbox.h / 2) * ih;
  if (w / h > aspect) h = w / aspect; else w = h * aspect;
  const k = Math.min(1, iw / w, ih / h);
  w *= k; h *= k;
  return { x: Math.min(iw - w, Math.max(0, cx - w / 2)), y: Math.min(ih - h, Math.max(0, cy - h / 2)), w, h };
}

/** Partitura completa del cuadro a partir de la composición (de Claude o heurística). */
export function scoreForPainting(comp, light = null) {
  const { tonic, minor } = parseKey(comp.key, comp.mode);
  const fallback = minor ? 'tristeza' : 'calma';
  const scenes = comp.scenes.map((s) => ({ ...s, emotionId: emotionFromText(s.emotion || '') || emotionFromText(s.mood || '') || fallback }));
  // Emoción dominante: la de la escena más intensa
  const main = scenes.reduce((a, b) => ((b.intensity ?? 0.5) > (a.intensity ?? 0.5) ? b : a), scenes[0]).emotionId;
  // La época elegida manda (curada, de Claude o del selector); si no hay, el movimiento musical del género leído
  let movement = (comp.movement && movementFromText(comp.movement)) || movementForGenre(comp.genre, comp.era) || undefined;
  // Estilo de interpretación elegido (piano, guitarra, coro, orquesta, épico): toca sobre armonía orquestal, no de banda
  const style = STYLES[comp.style] ? comp.style : 'auto';
  if (style !== 'auto' && MOVEMENTS[movement]?.band) movement = 'romanticismo';
  const M = MOVEMENTS[movement];
  const meter = M?.meter || 4;
  // Géneros de banda (k-pop, hip hop, rock, jazz, electrónica…): su pulso y su modo, no los de la lectura
  const bandGenre = !!M?.band;
  const singable = !!(comp.people || comp.genre?.people);
  // Sin IA, la armonía la pone la época del cuadro (no una progresión genérica):
  // cada escena toma la progresión del movimiento rotada, para que avance sin repetirse
  if (comp.heuristic && M) {
    const prog = M.progs[minor ? 'minor' : 'major'];
    const flats = [5, 10, 3, 8, 1, 6].includes(tonic);
    scenes.forEach((sc, si) => {
      const n = Math.max(2, Math.min(4, prog.length));
      sc.chords = Array.from({ length: n }, (_, k) => chordName(tonic, prog[(si * 2 + k) % prog.length], flats));
    });
  }
  let h = 0;
  for (const ch of String(comp.title || '') + (comp.scenes[0]?.description || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const sections = [];
  const owner = []; // índice de escena de cada sección (-1 = introducción)
  const first = scenes[0]?.chords?.[0] || (minor ? 'Am' : 'C');
  sections.push({ chordName: first, beats: meter, level: 0.15, emotion: scenes[0]?.emotionId }); owner.push(-1);
  sections.push({ chordName: first, beats: meter, level: 0.18, emotion: scenes[0]?.emotionId }); owner.push(-1); // apertura de época
  scenes.forEach((s, si) => {
    const chords = s.chords?.length ? s.chords : [first];
    const total = Math.max(meter * 2, Math.min(meter * 8, s.beats || meter * 4));
    const per = Math.max(meter, Math.round(total / chords.length / meter) * meter); // acordes que respetan el compás
    chords.forEach((c, ci) => {
      // dentro de la escena el nivel crece un poco: cada escena respira
      const lvl = Math.max(0.12, Math.min(1, (s.intensity ?? 0.5) * (0.85 + 0.3 * (ci / Math.max(1, chords.length - 1)))));
      sections.push({ chordName: c, beats: per, level: lvl, emotion: s.emotionId });
      owner.push(si);
    });
  });
  let tempo = Math.max(48, Math.min(160, Math.round((comp.tempo || 72) * (comp.heuristic && M ? M.tempo : 1))));
  if (bandGenre) {
    const bpm = feelFor(movement, main)?.bpm;
    const [lo, hi] = M.bpmRange || [48, 160];
    tempo = Math.round(bpm || Math.max(lo, Math.min(hi, comp.tempo || 72)));
  }
  const maxBeats = (140 / (60 / tempo)) - 8;
  const totalBeats = sections.reduce((a, s) => a + s.beats, 0);
  if (totalBeats > maxBeats) { const k = maxBeats / totalBeats; sections.forEach((s) => { s.beats = Math.max(2, Math.floor(s.beats * k)); }); }
  // La tonalidad (de Claude o del análisis) manda sobre el modo de la emoción
  const mode = bandGenre ? M.mode[minor ? 'minor' : 'major'] : minor ? (movement === 'gotico' ? 'frigio' : 'eolico') : 'jonico';
  const score = perform(compose({
    emotion: main, sections, tempo, tonic, movement, mode, seed: (h % 9973) + tempo,
    // con personas en el cuadro, la melodía canta (voces) y se mueve más por grados
    ...(singable ? { lead: M?.vocal, singable } : null),
  }), style, { meter, band: bandGenre, seed: h % 9973 });
  // La luz del cuadro (estilo «luz»): física inversa, color → λ dominante → nota, e imagen → espectrograma
  if (style === 'luz' && light) addLight(score, light, { tonic, minor, scenesN: scenes.length, owner });
  // Tiempos de cada escena (para la cámara)
  const sceneTimes = scenes.map(() => ({ t0: Infinity, t1: 0 }));
  score.timeline.forEach((sec, k) => {
    const si = owner[k];
    if (si >= 0) { sceneTimes[si].t0 = Math.min(sceneTimes[si].t0, sec.t); sceneTimes[si].t1 = Math.max(sceneTimes[si].t1, sec.t + sec.dur); }
  });
  // Eventos sonoros de lo que PASA en cada escena (lecturas curadas o Claude): la ola que se alza, el grito…
  scenes.forEach((s, si) => {
    const st = sceneTimes[si];
    if (!Array.isArray(s.fx) || !Number.isFinite(st.t0)) return;
    for (const f of s.fx) {
      const t = st.t0 + Math.max(0, Math.min(1, Number(f.at) || 0)) * (st.t1 - st.t0);
      const dur = Math.min(Number(f.dur) || 4, Math.max(1, st.t1 - t + 2));
      score.events.push({ ...f, k: 'fx', t, dur });
      score.duration = Math.max(score.duration, t + dur + 2.5);
    }
  });
  return { score, scenes, sceneTimes, introEnd: score.timeline[2]?.t ?? 2, main, movement };
}

/** Suma a la partitura las notas de la luz de cada escena y la capa espectral de la imagen. */
export function addLight(score, light, { tonic, minor, scenesN, owner }) {
  const scale = (minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((i) => (i + tonic) % 12);
  const snap = (m) => { let best = m, bd = 99; for (let d = -2; d <= 2; d++) if (scale.includes((((Math.round(m) + d) % 12) + 12) % 12) && Math.abs(d) < bd) { bd = Math.abs(d); best = Math.round(m) + d; } return best; };
  const notes = [];
  for (let si = 0; si < scenesN; si++) {
    const rgb = light.colors?.[si];
    if (!rgb) continue;
    const { nm, purity } = dominantNm(rgb);
    const raw = nmToMidi(nm); // la octava visible cae en Fa4–Fa5: rojo grave, violeta agudo
    const midi = snap(raw);
    // momento en que entra la escena
    const k = owner.indexOf(si);
    const sec = score.timeline[k];
    if (!sec) continue;
    notes.push({ si, nm, midi });
    // la nota de la luz: una campana clara (más pura la luz, más fuerte) y su sombra grave en las cuerdas
    score.events.push({ k: 'n', inst: 'celesta', midi: midi + 12, t: sec.t + 0.02, dur: 2.5, vel: 0.35 + purity * 0.45 });
    score.events.push({ k: 'n', inst: 'strings', midi: midi - 12, t: sec.t, dur: Math.min(8, sec.dur * 1.5), vel: 0.18 + purity * 0.2 });
  }
  const t0 = score.timeline[2]?.t ?? 1;
  const end = score.timeline.at(-1) ? score.timeline.at(-1).t + score.timeline.at(-1).dur : score.duration;
  if (light.grid?.length) score.events.push({ k: 'fx', kind: 'luz', t: t0, dur: Math.max(4, end - t0), grid: light.grid, scale, base: 48 + tonic });
  score.events.sort((a, b) => a.t - b.t);
  score.light = notes;
  return score;
}

export class Tour {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.ctx = ctx;
    this.raf = 0;
    this.src = null;
    this.out = ctx.createGain();
    this.out.connect(ctx.destination);
    this.stream = ctx.createMediaStreamDestination();
    this.out.connect(this.stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.out.connect(this.analyser);
    this.levels = new Uint8Array(this.analyser.frequencyBinCount);
  }

  /** Compone y renderiza la música del cuadro (puede tardar unos segundos). */
  async prepare(comp, onProgress, img) {
    let light = null;
    if (comp.style === 'luz' && img) { try { light = readLight(img, comp.scenes); } catch { /* imagen sin CORS: sin capa de luz */ } }
    const plan = scoreForPainting(comp, light);
    plan.buffer = await renderScore(plan.score, { onProgress });
    this.plan = plan;
    return plan;
  }

  play(img, comp, { onScene, onEnd } = {}) {
    this.stop();
    const { buffer, scenes, sceneTimes, introEnd, score } = this.plan;
    const ctx = this.ctx;
    const aspect = this.canvas.width / this.canvas.height;
    const full = fitRect(img, { x: 0, y: 0, w: 1, h: 1 }, aspect);
    const rects = scenes.map((s) => fitRect(img, s.bbox, aspect));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.out);
    const start = ctx.currentTime + 0.12;
    src.start(start);
    this.src = src;
    const total = buffer.duration;
    const lastEnd = Math.max(...sceneTimes.map((s) => s.t1));
    let lastScene = -2;

    const frame = () => {
      const now = ctx.currentTime - start;
      let rect = full, caption = comp.title || '', label = '', idx = -1;
      if (now >= introEnd && now < lastEnd) {
        idx = sceneTimes.findIndex((s) => now < s.t1);
        const s = sceneTimes[idx];
        const prev = idx > 0 ? rects[idx - 1] : full;
        const p = Math.max(0, (now - s.t0) / (s.t1 - s.t0));
        const tr = ease(Math.min(1, p / 0.3));
        const zoom = 1 - 0.08 * Math.max(0, (p - 0.3) / 0.7);
        const r = rects[idx];
        const w = lerp(prev.w, r.w * zoom, tr), h = lerp(prev.h, r.h * zoom, tr);
        const cx = lerp(prev.x + prev.w / 2, r.x + r.w / 2, tr), cy = lerp(prev.y + prev.h / 2, r.y + r.h / 2, tr);
        rect = { x: cx - w / 2, y: cy - h / 2, w, h };
        caption = scenes[idx].description || '';
        const sec = score.timeline.find((x) => now >= x.t && now < x.t + x.dur);
        label = `${scenes[idx].name} · ${EMOTIONS[scenes[idx].emotionId]?.label || ''}${sec ? ` · ${sec.name}` : ''}`;
      } else if (now >= lastEnd) {
        const last = rects.at(-1) || full;
        const tr = ease(Math.min(1, (now - lastEnd) / 3));
        rect = { x: lerp(last.x, full.x, tr), y: lerp(last.y, full.y, tr), w: lerp(last.w, full.w, tr), h: lerp(last.h, full.h, tr) };
      }
      if (idx !== lastScene) { lastScene = idx; onScene?.(idx, scenes[idx]); }
      this.analyser.getByteFrequencyData(this.levels);
      let e = 0;
      for (let k = 0; k < 64; k++) e += this.levels[k];
      this.draw(img, rect, caption, label, now, e / (64 * 255), EMOTIONS[scenes[Math.max(0, idx)]?.emotionId]?.color);
      if (now < total) this.raf = requestAnimationFrame(frame);
      else { this.raf = 0; this.src = null; onEnd?.(); }
    };
    this.raf = requestAnimationFrame(frame);
    return total;
  }

  draw(img, r, caption, label, now, energy = 0, tint = '#d9a95b') {
    const { g, canvas } = this;
    const W = canvas.width, H = canvas.height;
    g.fillStyle = '#0b0a09';
    g.fillRect(0, 0, W, H);
    // La música "respira" en la imagen: leve pulso de zoom con la energía
    const pulse = 1 + energy * 0.025;
    const pw = r.w / pulse, ph = r.h / pulse;
    g.drawImage(img, r.x + (r.w - pw) / 2, r.y + (r.h - ph) / 2, pw, ph, 0, 0, W, H);
    // Tinte emocional y viñeta
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = tint || '#d9a95b';
    g.globalAlpha = 0.18 + energy * 0.25;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${0.62 - energy * 0.2})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // Ondas de sonido sobre el cuadro
    g.strokeStyle = `rgba(255,240,210,${0.12 + energy * 0.4})`;
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const k = Math.floor((x / W) * 48);
      const a = (this.levels[k] / 255) * H * 0.08;
      const y = H * 0.86 + Math.sin(x * 0.02 + now * 3) * a;
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    if (label) {
      const fs = Math.round(H * 0.03);
      g.font = `600 ${fs}px Inter, system-ui, sans-serif`;
      g.textAlign = 'left';
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(fs * 0.6, fs * 0.6, g.measureText(label).width + fs, fs * 1.6);
      g.fillStyle = 'rgba(255,248,235,0.95)';
      g.fillText(label, fs * 1.1, fs * 1.75);
    }
    if (caption) drawCaption(g, W, H, caption, 1);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    try { this.src?.stop(); } catch { /* ya detenida */ }
    this.src = null;
  }
}
