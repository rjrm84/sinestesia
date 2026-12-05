// Graba el lienzo + el audio en un video descargable (MP4 si el navegador puede, si no WebM).
// Cada video lleva una marca discreta y una pantalla final con el enlace: cada video
// compartido es una invitación a probar Sinestesia.

import { pickVideoType, extOfMime, canRecordVideo } from './robust/formats.js';

export const BRAND_URL = 'rjrm84.github.io/sinestesia';
const GOLD = '#ecc883';
const INK = '#f2e9da';

/** Marca de agua: píldora arriba a la derecha (no tapa subtítulos ni la partitura de color). */
export function drawWatermark(g, W, H) {
  const fs = Math.max(12, Math.round(Math.min(W, H) * 0.026));
  g.save();
  g.font = `600 ${fs}px Inter, system-ui, sans-serif`;
  const text = `✦ Sinestesia · ${BRAND_URL}`;
  const w = g.measureText(text).width + fs * 1.4;
  const x = W - w - fs * 0.8, y = fs * 0.8, h = fs * 1.9;
  g.globalAlpha = 0.78;
  g.fillStyle = 'rgba(10,8,6,0.55)';
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, h / 2); else g.rect(x, y, w, h);
  g.fill();
  g.fillStyle = INK;
  g.textBaseline = 'middle';
  g.fillText(text, x + fs * 0.7, y + h / 2 + 1);
  g.restore();
}

const NIGHT = '#14100c';
const SERIF = '"Cormorant Garamond", Georgia, serif';
const SANS = 'Inter, system-ui, sans-serif';

/** Texto en versalitas con tracking (+0.06em), alineado a la izquierda. */
function smallCaps(g, text, x, y, size, maxW) {
  g.font = `600 ${Math.round(size)}px ${SANS}`;
  if ('letterSpacing' in g) g.letterSpacing = `${(size * 0.06).toFixed(1)}px`;
  g.fillText(String(text).toUpperCase(), x, y, maxW);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
}

/**
 * Tarjeta de museo: el cuadro a sangre arriba con marco fino dorado y, debajo, la placa
 * (emoción, tonalidad · bpm · estilo, fecha y firma). Todo el texto queda dentro de la zona
 * segura de Instagram/TikTok en 9:16 (y entre 13 % y 75 % del alto, x ≤ 84 % del ancho).
 * @param {CanvasImageSource} art imagen del cuadro terminado
 */
export function drawPlaqueCard(g, W, H, art, o = {}, k = 1) {
  const e = Math.min(1, k * 2.5);
  const vertical = H > W * 1.2;
  g.save();
  g.globalAlpha = e;
  g.fillStyle = NIGHT;
  g.fillRect(0, 0, W, H);
  // cuadro a sangre (recorte "cover"), dejando abajo lugar para la placa
  const artH = Math.round(H * (vertical ? 0.6 : 0.62));
  if (art) {
    const aw = art.width, ah = art.height * (o.artFrac || 1);
    const sc = Math.max(W / aw, artH / ah);
    const dw = aw * sc, dh = ah * sc;
    g.drawImage(art, 0, 0, aw, ah, (W - dw) / 2, (artH - dh) / 2, dw, dh);
  }
  // marco de museo: filete dorado doble y sombra hacia la placa
  const m = Math.round(Math.min(W, H) * 0.018);
  g.strokeStyle = GOLD; g.lineWidth = Math.max(2, m * 0.28);
  g.strokeRect(m, m, W - 2 * m, artH - 2 * m);
  g.strokeStyle = 'rgba(236,200,131,0.45)'; g.lineWidth = Math.max(1, m * 0.1);
  g.strokeRect(m * 1.7, m * 1.7, W - 3.4 * m, artH - 3.4 * m);
  const sh = g.createLinearGradient(0, artH, 0, artH + m * 3);
  sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(0, artH, W, m * 3);
  // placa
  g.globalAlpha = Math.min(1, Math.max(0, (k - 0.4) * 2.5));
  const x = Math.round(W * 0.08), maxW = Math.round(W * 0.76);
  const u = vertical ? W : Math.min(W, H) * 1.15;
  let y = artH + Math.round(u * 0.11);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.font = `italic 600 ${Math.round(u * 0.085)}px ${SERIF}`;
  g.fillStyle = o.accent || GOLD;
  g.fillText(o.emotion || o.title || 'Sinestesia', x, y, maxW);
  y += Math.round(u * 0.06);
  g.fillStyle = INK;
  if (o.meta) { smallCaps(g, o.meta, x, y, u * 0.026, maxW); y += Math.round(u * 0.05); }
  g.fillStyle = 'rgba(242,233,218,0.7)';
  const who = [o.name ? `por ${o.name}` : '', o.date || ''].filter(Boolean).join(' · ');
  if (who) { g.font = `400 ${Math.round(u * 0.03)}px ${SANS}`; g.fillText(who, x, y, maxW); y += Math.round(u * 0.07); }
  if (o.cta) { g.font = `italic 500 ${Math.round(u * 0.042)}px ${SERIF}`; g.fillStyle = INK; g.fillText(o.cta, x, y, maxW); y += Math.round(u * 0.05); }
  g.fillStyle = GOLD;
  smallCaps(g, BRAND_URL, x, y, u * 0.026, maxW);
  // firma chica abajo a la derecha, 40 %
  g.globalAlpha *= 0.4;
  g.textAlign = 'right';
  g.fillStyle = INK;
  g.font = `600 ${Math.round(u * 0.028)}px ${SERIF}`;
  g.fillText('✦ sinestesia', W - m * 2, H - m * 2.2);
  g.restore();
}

/** Pantalla final del video: funde hacia la tarjeta de museo. */
export function drawEndCard(g, W, H, k, opts = {}, art = null) {
  drawPlaqueCard(g, W, H, art, opts, k);
}

/** Tarjeta 9:16 (1080×1920) para historias, como PNG. */
export function storyCard(src, opts = {}, { W = 1080, H = 1920 } = {}) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  drawPlaqueCard(c.getContext('2d'), W, H, src, { artFrac: 0.93, ...opts }, 1);
  return c;
}

/** Copia de un lienzo con la marca de agua (para los PNG descargados). */
export function brandedCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  drawWatermark(g, c.width, c.height);
  return c;
}

export class Recorder {
  /**
   * @param {HTMLCanvasElement} canvas  lienzo de la app (no se modifica)
   * @param {MediaStream} audioStream
   * @param {{fps?: number, brand?: boolean, endCard?: {title?: string, cta?: string}}} [opts]
   */
  constructor(canvas, audioStream, opts = {}) {
    if (!canRecordVideo()) throw new Error('Este navegador no puede grabar video.');
    const o = typeof opts === 'number' ? { fps: opts } : opts;
    this.fps = o.fps || 30;
    this.brand = o.brand !== false;
    this.endCard = o.endCard || {};
    this.src = canvas;
    const [mime, ext] = pickVideoType((t) => MediaRecorder.isTypeSupported(t));
    this.ext = ext;

    // Lienzo compuesto: cuadro + marca (los lienzos de la app quedan limpios)
    this.out = document.createElement('canvas');
    this.out.width = canvas.width;
    this.out.height = canvas.height;
    this.g = this.out.getContext('2d');
    this.ending = 0;
    this.frame();
    this.timer = setInterval(() => this.frame(), 1000 / this.fps);

    try {
      this.tracks = this.out.captureStream(this.fps).getVideoTracks();
      const stream = new MediaStream([...this.tracks, ...(audioStream ? audioStream.getAudioTracks() : [])]);
      try {
        this.rec = new MediaRecorder(stream, { ...(mime && { mimeType: mime }), videoBitsPerSecond: 5_000_000 });
      } catch {
        this.rec = new MediaRecorder(stream); // el navegador elige el formato (iOS viejo, WebViews)
      }
      this.chunks = [];
      this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.rec.start(1000);
    } catch (err) {
      this.dispose(); // sin esto el temporizador de cuadros quedaría vivo para siempre
      throw err;
    }
  }

  /** Libera el temporizador, las pistas de video y la referencia a los lienzos. Se puede llamar más de una vez. */
  dispose() {
    clearInterval(this.timer);
    this.timer = 0;
    try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); } catch { /* ya */ }
    for (const t of this.tracks || []) { try { t.stop(); } catch { /* ya */ } }
    this.tracks = [];
    this.snapshot = null;
  }

  frame() {
    const { g, out, src } = this;
    if (out.width !== src.width || out.height !== src.height) { out.width = src.width; out.height = src.height; }
    g.drawImage(src, 0, 0, out.width, out.height);
    if (this.ending) {
      const k = Math.min(1, (performance.now() - this.ending) / 1400);
      drawEndCard(g, out.width, out.height, k, { artFrac: 0.93, ...this.endCard }, this.snapshot);
    } else if (this.brand) {
      drawWatermark(g, out.width, out.height);
    }
  }

  /** Detiene la grabación; con pantalla final añade ~2 s (la placa de museo) antes de cerrar. */
  async stop({ endCard = this.brand } = {}) {
    if (endCard && this.rec.state === 'recording') {
      // copia fija del cuadro terminado para la tarjeta de museo
      this.snapshot = document.createElement('canvas');
      this.snapshot.width = this.src.width; this.snapshot.height = this.src.height;
      this.snapshot.getContext('2d').drawImage(this.src, 0, 0);
      this.ending = performance.now();
      await new Promise((r) => setTimeout(r, 2200)); // ~1 s de fundido + 1 s quieto en la placa
    }
    clearInterval(this.timer);
    return new Promise((resolve) => {
      const done = () => {
        const type = this.rec.mimeType || `video/${this.ext}`;
        const blob = new Blob(this.chunks, { type });
        this.chunks = [];
        this.dispose();
        resolve({ blob, ext: extOfMime(type, this.ext) });
      };
      this.rec.onstop = done;
      if (this.rec.state !== 'inactive') { try { this.rec.stop(); } catch { done(); } } else done();
    });
  }
}
