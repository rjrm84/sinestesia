// Graba el lienzo + el audio en un video descargable (MP4 si el navegador puede, si no WebM).

const TYPES = [
  ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'],
  ['video/webm;codecs=vp8,opus', 'webm'],
  ['video/webm', 'webm'],
];

export class Recorder {
  constructor(canvas, audioStream, fps = 30) {
    if (typeof MediaRecorder === 'undefined') throw new Error('Este navegador no puede grabar video.');
    const [mime, ext] = TYPES.find(([t]) => MediaRecorder.isTypeSupported(t)) || ['', 'webm'];
    this.ext = ext;
    const stream = new MediaStream([
      ...canvas.captureStream(fps).getVideoTracks(),
      ...(audioStream ? audioStream.getAudioTracks() : []),
    ]);
    this.rec = new MediaRecorder(stream, { ...(mime && { mimeType: mime }), videoBitsPerSecond: 8_000_000 });
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
  }

  stop() {
    return new Promise((resolve) => {
      this.rec.onstop = () => resolve({ blob: new Blob(this.chunks, { type: this.rec.mimeType || `video/${this.ext}` }), ext: this.ext });
      if (this.rec.state !== 'inactive') this.rec.stop();
      else this.rec.onstop();
    });
  }
}
