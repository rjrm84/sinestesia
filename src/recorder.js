// Graba el lienzo + el audio en un video descargable (MP4 si el navegador puede, si no WebM).
// Cada video lleva una marca discreta y una pantalla final con el enlace: cada video
// compartido es una invitación a probar Sinestesia.

const TYPES = [
  ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'],
  ['video/webm;codecs=vp8,opus', 'webm'],
  ['video/webm', 'webm'],
];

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

/** Pantalla final: fundido sobre el último cuadro con título, lema y enlace. */
export function drawEndCard(g, W, H, k, { title = '', cta = '¿Qué sonaría tu cuadro?' } = {}) {
  const e = Math.min(1, k * 1.6);
  g.fillStyle = `rgba(14,11,8,${0.82 * e})`;
  g.fillRect(0, 0, W, H);
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, (k - 0.15) * 2));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const u = Math.min(W, H);
  if (title) {
    g.font = `italic ${Math.round(u * 0.045)}px "Cormorant Garamond", Georgia, serif`;
    g.fillStyle = 'rgba(242,233,218,0.8)';
    g.fillText(title, W / 2, H * 0.3, W * 0.9);
  }
  g.font = `600 ${Math.round(u * 0.11)}px "Cormorant Garamond", Georgia, serif`;
  g.fillStyle = INK;
  g.fillText('Sinestesia', W / 2, H * 0.44);
  g.font = `italic ${Math.round(u * 0.042)}px "Cormorant Garamond", Georgia, serif`;
  g.fillStyle = GOLD;
  g.fillText('La música pinta. Los cuadros cantan.', W / 2, H * 0.53, W * 0.9);
  g.font = `500 ${Math.round(u * 0.034)}px Inter, system-ui, sans-serif`;
  g.fillStyle = INK;
  g.fillText(cta, W / 2, H * 0.64, W * 0.9);
  g.font = `600 ${Math.round(u * 0.036)}px Inter, system-ui, sans-serif`;
  g.fillStyle = GOLD;
  g.fillText(BRAND_URL, W / 2, H * 0.71, W * 0.9);
  g.restore();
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
    if (typeof MediaRecorder === 'undefined') throw new Error('Este navegador no puede grabar video.');
    const o = typeof opts === 'number' ? { fps: opts } : opts;
    this.fps = o.fps || 30;
    this.brand = o.brand !== false;
    this.endCard = o.endCard || {};
    this.src = canvas;
    const [mime, ext] = TYPES.find(([t]) => MediaRecorder.isTypeSupported(t)) || ['', 'webm'];
    this.ext = ext;

    // Lienzo compuesto: cuadro + marca (los lienzos de la app quedan limpios)
    this.out = document.createElement('canvas');
    this.out.width = canvas.width;
    this.out.height = canvas.height;
    this.g = this.out.getContext('2d');
    this.ending = 0;
    this.frame();
    this.timer = setInterval(() => this.frame(), 1000 / this.fps);

    const stream = new MediaStream([
      ...this.out.captureStream(this.fps).getVideoTracks(),
      ...(audioStream ? audioStream.getAudioTracks() : []),
    ]);
    this.rec = new MediaRecorder(stream, { ...(mime && { mimeType: mime }), videoBitsPerSecond: 8_000_000 });
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
  }

  frame() {
    const { g, out, src } = this;
    if (out.width !== src.width || out.height !== src.height) { out.width = src.width; out.height = src.height; }
    g.drawImage(src, 0, 0, out.width, out.height);
    if (this.ending) {
      const k = Math.min(1, (performance.now() - this.ending) / 2500);
      drawEndCard(g, out.width, out.height, k, this.endCard);
    } else if (this.brand) {
      drawWatermark(g, out.width, out.height);
    }
  }

  /** Detiene la grabación; con pantalla final añade ~2,5 s antes de cerrar el archivo. */
  async stop({ endCard = this.brand } = {}) {
    if (endCard && this.rec.state === 'recording') {
      this.ending = performance.now();
      await new Promise((r) => setTimeout(r, 2700));
    }
    clearInterval(this.timer);
    return new Promise((resolve) => {
      this.rec.onstop = () => resolve({ blob: new Blob(this.chunks, { type: this.rec.mimeType || `video/${this.ext}` }), ext: this.ext });
      if (this.rec.state !== 'inactive') this.rec.stop();
      else this.rec.onstop();
    });
  }
}
