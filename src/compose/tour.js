// Recorrido del cuadro: la cámara viaja escena por escena mientras suenan sus acordes.

import { lightProfile } from './image.js';
import { drawCaption } from '../paint/painter.js';

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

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

export class Tour {
  constructor(canvas, synth) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.synth = synth;
    this.raf = 0;
  }

  /** Construye la línea de tiempo y programa todo el audio. Devuelve duración en s. */
  play(img, comp, { onScene, onEnd } = {}) {
    this.stop();
    const ctx = this.synth.ctx;
    const beat = 60 / Math.max(40, Math.min(180, comp.tempo || 72));
    const aspect = this.canvas.width / this.canvas.height;
    const full = fitRect(img, { x: 0, y: 0, w: 1, h: 1 }, aspect);
    const start = ctx.currentTime + 0.15;
    const intro = beat * 4;
    let t = intro;
    const timeline = [];
    // Introducción: el cuadro completo con el primer acorde
    const first = comp.scenes[0]?.chords?.[0] || 'C';
    this.synth.chord(first, start, intro, { intensity: 0.15, brightness: 0.3, beat, instrument: comp.instrument });

    for (const sc of comp.scenes) {
      const beats = Math.max(4, Math.min(48, sc.beats || 16));
      const dur = beats * beat;
      const chords = sc.chords?.length ? sc.chords : ['C'];
      const per = dur / chords.length;
      const prof = lightProfile(img, sc.bbox, Math.max(4, Math.round(beats / 2)));
      chords.forEach((ch, i) => {
        const notes = this.synth.chord(ch, start + t + i * per, per, { intensity: sc.intensity ?? 0.5, brightness: sc.brightness ?? 0.5, beat, instrument: comp.instrument });
        // Melodía de campanas: la luz de la escena, leída de izquierda a derecha, elige la nota
        for (let k = 0; k < per / (beat * 2) - 0.01; k++) {
          const idx = Math.min(prof.length - 1, Math.floor(((i * per + k * beat * 2) / dur) * prof.length));
          const lv = prof[idx];
          const pick = notes[Math.floor(lv * notes.length) % notes.length] + 24 + (lv > 0.7 ? 12 : 0);
          if (lv > 0.18) this.synth.bell(pick, start + t + i * per + k * beat * 2, 0.03 + lv * 0.05);
        }
      });
      timeline.push({ sc, t0: t, t1: t + dur, rect: fitRect(img, sc.bbox, aspect), chords, per });
      t += dur;
    }
    const outro = beat * 6;
    const lastChord = comp.scenes.at(-1)?.chords?.at(-1) || first;
    this.synth.chord(lastChord, start + t, outro, { intensity: 0.1, brightness: 0.2, beat, instrument: comp.instrument });
    const total = t + outro;

    let lastScene = -1;
    const frame = () => {
      const now = ctx.currentTime - start;
      let rect = full, caption = comp.title || '', label = '', idx = -1;
      if (now < intro) {
        caption = comp.title || 'Sinestesia';
      } else if (now < t) {
        idx = timeline.findIndex((s) => now < s.t1);
        const s = timeline[idx];
        const prev = idx > 0 ? timeline[idx - 1].rect : full;
        const p = (now - s.t0) / (s.t1 - s.t0);
        const tr = ease(Math.min(1, p / 0.3));
        const zoom = 1 - 0.07 * Math.max(0, (p - 0.3) / 0.7); // acercamiento lento
        const r = s.rect;
        const w = lerp(prev.w, r.w * zoom, tr), h = lerp(prev.h, r.h * zoom, tr);
        const cx = lerp(prev.x + prev.w / 2, r.x + r.w / 2, tr), cy = lerp(prev.y + prev.h / 2, r.y + r.h / 2, tr);
        rect = { x: cx - w / 2, y: cy - h / 2, w, h };
        caption = s.sc.description || '';
        label = `${s.sc.name} · ${s.chords[Math.min(s.chords.length - 1, Math.floor((now - s.t0) / s.per))]}`;
      } else {
        const last = timeline.at(-1)?.rect || full;
        const tr = ease(Math.min(1, (now - t) / (outro * 0.6)));
        rect = { x: lerp(last.x, full.x, tr), y: lerp(last.y, full.y, tr), w: lerp(last.w, full.w, tr), h: lerp(last.h, full.h, tr) };
        caption = comp.title || '';
      }
      if (idx !== lastScene) { lastScene = idx; onScene?.(idx, timeline[idx]?.sc); }
      this.draw(img, rect, caption, label, now);
      if (now < total) this.raf = requestAnimationFrame(frame);
      else { this.raf = 0; onEnd?.(); }
    };
    this.raf = requestAnimationFrame(frame);
    return total;
  }

  draw(img, r, caption, label, now) {
    const { g, canvas } = this;
    const W = canvas.width, H = canvas.height;
    g.fillStyle = '#0b0a09';
    g.fillRect(0, 0, W, H);
    g.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, W, H);
    // Viñeta
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // Luz de lectura que recorre la escena
    const sx = ((now * 0.18) % 1) * W;
    const lg = g.createLinearGradient(sx - 80, 0, sx + 80, 0);
    lg.addColorStop(0, 'rgba(255,240,200,0)');
    lg.addColorStop(0.5, 'rgba(255,240,200,0.07)');
    lg.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = lg; g.fillRect(sx - 80, 0, 160, H);
    if (label) {
      const fs = Math.round(H * 0.03);
      g.font = `600 ${fs}px Inter, system-ui, sans-serif`;
      g.textAlign = 'left';
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(fs * 0.6, fs * 0.6, g.measureText(label).width + fs, fs * 1.6);
      g.fillStyle = 'rgba(255,248,235,0.95)';
      g.fillText(label, fs * 1.1, fs * 1.75);
    }
    if (caption) drawCaption(g, W, H, caption, 1);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.synth.stopAll();
  }
}
