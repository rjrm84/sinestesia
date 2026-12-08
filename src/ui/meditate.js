// Modo «Meditar»: frecuencias, cuencos y respiración guiada. El cuadro respira con el sonido:
// la figura de Chladni de la frecuencia (la que dibuja la arena sobre una placa que vibra a esa nota)
// gira despacio y se expande al inhalar.
import { PRESETS, SOLFEGGIO_HZ, BANDS, MeditationEngine, breathAt, droneOf, solfeggioPreset, guideCues } from '../audio/meditation.js';
import { narrator } from './narrator.js';
import { chladniMode } from '../paint/figures.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Puntos de las líneas nodales de Chladni (n, m) en una placa cuadrada de lado 1. */
export function chladniPoints(n, m, N = 220) {
  const pts = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = i / (N - 1), y = j / (N - 1);
    const v = Math.cos(n * Math.PI * x) * Math.cos(m * Math.PI * y) - Math.cos(m * Math.PI * x) * Math.cos(n * Math.PI * y);
    if (Math.abs(v) < 0.04) pts.push(x - 0.5, y - 0.5);
  }
  return pts;
}

export function initMeditate({ getContext, status, addDownload, Recorder, setCanvasFormat }) {
  const panel = document.getElementById('panel-medit');
  if (!panel) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  panel.innerHTML = `
    <div class="controls medit-controls">
      <p class="hint">Elegí una frecuencia, ponete cómodo y respirá con el círculo; la voz te guía. Con auriculares se suma un pulso binaural.</p>
      <div class="chips medit-presets" role="radiogroup" aria-label="Frecuencia">
        ${PRESETS.map((p, i) => `<button type="button" class="chip" role="radio" aria-checked="${i === 0}" data-id="${p.id}">${p.emoji} ${esc(p.label)}</button>`).join('')}
      </div>
      <label class="field"><span>Escala Solfeggio</span>
        <select id="medit-sol"><option value="">— elegir —</option>${SOLFEGGIO_HZ.map((h) => `<option value="${h}">${esc(solfeggioPreset(h).label)}</option>`).join('')}</select>
      </label>
      <div class="medit-info" id="medit-info" aria-live="polite"></div>
      <label class="check" id="medit-guide-field"><input id="medit-guide" type="checkbox" checked /> Meditación guiada: una voz suave te acompaña (postura, respiración, cuerpo)</label>
      <label class="check"><input id="medit-binaural" type="checkbox" /> Tengo auriculares: sumar pulso binaural</label>
      <label class="check"><input id="medit-bowls" type="checkbox" checked /> Cuencos tibetanos</label>
      <label class="check"><input id="medit-ocean" type="checkbox" /> Mar de fondo</label>
      <label class="field"><span>Duración</span>
        <select id="medit-min"><option value="3">3 minutos</option><option value="5" selected>5 minutos</option><option value="10">10 minutos</option><option value="20">20 minutos</option></select>
      </label>
      <div class="row actions">
        <button id="medit-start" class="primary big" type="button">Empezar a respirar 🌬️</button>
        <button id="medit-record" type="button" disabled>Grabar video ●</button>
        <button id="medit-stop" class="ghost" type="button" disabled>Terminar ■</button>
      </div>
      <p class="hint small">Las frecuencias con nombre (432 Hz, Solfeggio, «de Dios», akáshicos) son tradiciones, no tratamientos: no reemplazan ninguna atención médica. Lo comprobado es que respirar lento y escuchar sonidos suaves ayuda a relajarse.</p>
      <div class="row downloads" id="medit-downloads"></div>
    </div>
    <figure class="stage"><canvas id="medit-canvas" width="1280" height="720" role="img" aria-label="Figura de la frecuencia que respira" aria-describedby="medit-desc"></canvas>
      <figcaption id="medit-desc" class="sr-only">Elige una frecuencia y empieza: un círculo guía la respiración.</figcaption></figure>`;

  const $ = (id) => document.getElementById(id);
  const canvas = $('medit-canvas');
  const g = canvas.getContext('2d');
  const S = { preset: PRESETS[0], engine: null, raf: 0, end: 0, rec: null, pts: null, lastPhase: '', cues: [], ci: 0 };
  const guideOn = () => narrator.supported() && $('medit-guide').checked;
  if (!narrator.supported()) $('medit-guide-field').hidden = true;
  $('medit-guide').addEventListener('change', (e) => { if (!e.target.checked) narrator.stop(); });

  function choose(p) {
    S.preset = p;
    for (const b of panel.querySelectorAll('.medit-presets .chip')) b.setAttribute('aria-checked', String(b.dataset.id === p.id));
    const band = BANDS[p.band];
    $('medit-info').innerHTML = `<p><strong>${p.emoji} ${esc(p.label)}</strong> — ${esc(p.what)}</p>
      <p class="small"><strong>¿Qué está comprobado?</strong> ${esc(p.science)}</p>
      ${band ? `<p class="small">Pulso binaural: ${esc(band.label)}, ${esc(band.note)}.</p>` : ''}`;
    const [n, m] = chladniMode(droneOf(p.hz));
    S.pts = chladniPoints(n, m);
    S.nm = [n, m];
    if (!S.raf) draw(0, 0.3);
    if (S.engine?.t0) start(); // cambiar de frecuencia durante la sesión: vuelve a empezar con la nueva
  }
  panel.querySelectorAll('.medit-presets .chip').forEach((b) => b.addEventListener('click', () => { $('medit-sol').value = ''; choose(PRESETS.find((p) => p.id === b.dataset.id)); }));
  $('medit-sol').addEventListener('change', (e) => { if (e.target.value) choose(solfeggioPreset(Number(e.target.value))); });

  function draw(t, k, phase = '', left = 0) {
    const W = canvas.width, H = canvas.height;
    const hue = S.preset.hue;
    const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    bg.addColorStop(0, `hsl(${hue} 45% ${10 + k * 8}%)`);
    bg.addColorStop(1, `hsl(${(hue + 40) % 360} 40% 4%)`);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const R = Math.min(W, H) * (0.3 + 0.12 * k);
    // figura de Chladni: gira muy despacio, crece al inhalar
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(reduce?.matches ? 0 : t * 0.02);
    const sz = R * 1.5;
    g.fillStyle = `hsla(${hue} 80% ${60 + k * 20}% / ${0.35 + 0.45 * k})`;
    const pts = S.pts || [];
    for (let i = 0; i < pts.length; i += 2) g.fillRect(pts[i] * sz, pts[i + 1] * sz, 2, 2);
    g.restore();
    // círculo de la respiración
    g.beginPath();
    g.arc(W / 2, H / 2, R, 0, Math.PI * 2);
    g.strokeStyle = `hsla(${hue} 90% 80% / 0.8)`;
    g.lineWidth = 3;
    g.stroke();
    // texto
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.textAlign = 'center';
    g.font = `600 ${Math.round(H * 0.06)}px system-ui, sans-serif`;
    if (phase) g.fillText(phase === 'inhala' ? 'Inhala' : phase === 'exhala' ? 'Exhala' : 'Retén', W / 2, H / 2 + H * 0.02);
    if (phase) { g.font = `${Math.round(H * 0.035)}px system-ui, sans-serif`; g.fillText(String(Math.ceil(left)), W / 2, H / 2 + H * 0.08); }
    g.font = `${Math.round(H * 0.03)}px system-ui, sans-serif`;
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.fillText(`${S.preset.label}${S.nm ? ` · figura de Chladni ${S.nm[0]}×${S.nm[1]}` : ''}`, W / 2, H - H * 0.05);
    if (S.end) {
      const rest = Math.max(0, S.end - performance.now()) / 1000;
      g.fillText(`${Math.floor(rest / 60)}:${String(Math.floor(rest % 60)).padStart(2, '0')}`, W / 2, H * 0.08);
    }
  }

  function loop() {
    const t = S.engine.elapsed();
    const b = breathAt(t, S.engine.breathShape);
    draw(t, b.k, b.phase, b.left);
    // la voz guía: cada frase cae en su inhalación o exhalación
    while (S.cues[S.ci] && t >= S.cues[S.ci].at) {
      if (guideOn()) narrator.say(S.cues[S.ci].text, { rate: 0.82, pitch: 1, volume: 0.85, female: true });
      S.ci++;
    }
    if (b.phase !== S.lastPhase) { S.lastPhase = b.phase; $('medit-desc').textContent = b.phase === 'inhala' ? 'Inhala' : b.phase === 'exhala' ? 'Exhala' : 'Retén'; }
    if (performance.now() >= S.end) { stop(); status('Sesión terminada. Quédate un momento en silencio antes de volver. 🙏', 'ok'); return; }
    S.raf = requestAnimationFrame(loop);
  }

  function setButtons(running) {
    $('medit-start').disabled = running;
    $('medit-stop').disabled = !running;
    $('medit-record').disabled = !running || !!S.rec;
  }

  async function start() {
    const ctx = getContext();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    S.engine ||= new MeditationEngine(ctx);
    S.engine.start({ preset: S.preset, binaural: $('medit-binaural').checked, bowls: $('medit-bowls').checked, ocean: $('medit-ocean').checked });
    S.end = performance.now() + Number($('medit-min').value) * 60000;
    S.cues = guideCues(Number($('medit-min').value) * 60, S.engine.breathShape, S.preset);
    S.ci = 0;
    narrator.stop();
    cancelAnimationFrame(S.raf);
    S.raf = requestAnimationFrame(loop);
    setButtons(true);
    status(`${S.preset.emoji} Respira con el círculo: inhala cuando crece, exhala cuando se achica.`, 'busy');
  }

  async function stop() {
    narrator.stop();
    S.cues = [];
    cancelAnimationFrame(S.raf);
    S.raf = 0;
    S.end = 0;
    S.engine?.stop(4);
    if (S.rec) {
      const rec = S.rec; S.rec = null;
      try { const { blob, ext } = await rec.stop(); addDownload('medit-downloads', blob, `sinestesia-meditacion-${S.preset.id}.${ext}`, `Video ${ext.toUpperCase()}`); }
      catch { status('No pude terminar el video.', 'error'); }
    }
    setButtons(false);
    draw(0, 0.3);
  }

  $('medit-start').addEventListener('click', start);
  $('medit-stop').addEventListener('click', () => { stop(); status('Sesión terminada.', 'ok'); });
  $('medit-record').addEventListener('click', () => {
    if (!S.engine || S.rec) return;
    try { S.rec = new Recorder(canvas, S.engine.rec.stream, { endCard: { title: S.preset.label, cta: 'Respira conmigo en Sinestesia' } }); setButtons(true); status('Grabando la meditación…', 'busy'); }
    catch { status('Este navegador no puede grabar video.', 'error'); }
  });
  setCanvasFormat?.(canvas, 'h');
  choose(PRESETS[0]);
}
