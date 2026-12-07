// Modo «En vivo · micrófono»: construye y gestiona toda la interfaz de #panel-live.
// Muestra la nota que cantas (con su color y un afinador), una estela de notas de ~10 s,
// el acorde dominante si tocas algo polifónico, el pulso (BPM) y la intensidad (dB),
// mientras el pintor pinta con lo que oye. Además reconoce el género (K-pop, rock, metal, hip-hop,
// reguetón, electrónica, jazz, clásica, lo-fi, folk) y pinta con sus formas, figuras y colores.
import { FigureLayer } from '../paint/figures.js';
import { LiveAnalyzer } from '../audio/features.js';
import { GenreTracker, GENRES, genreDirection } from '../audio/genre.js';
import { micErrorMessage } from '../robust/messages.js';
import './live.css';

const ROLL_SECONDS = 10;
const ANNOUNCE_MS = 2000;
const IN_TUNE_CENTS = 10;
const FORMAT_LABELS = { h: 'Horizontal 16:9', v: 'Vertical 9:16', s: 'Cuadrado 1:1' };

// Acordes: intervalos desde la raíz, nombre en español
const CHORDS = [
  [[0, 4, 7], 'mayor'],
  [[0, 3, 7], 'menor'],
  [[0, 4, 7, 10], '7'],
  [[0, 4, 7, 11], 'maj7'],
  [[0, 3, 7, 10], 'm7'],
  [[0, 3, 6], 'disminuido'],
  [[0, 4, 8], 'aumentado'],
  [[0, 5, 7], 'sus4'],
  [[0, 2, 7], 'sus2'],
];

const CHORD_SUFFIX = { mayor: ' mayor', menor: ' menor', 7: '7', maj7: ' maj7', m7: ' m7', disminuido: ' disminuido', aumentado: ' aumentado', sus4: ' sus4', sus2: ' sus2' };

const DYNAMICS = [
  [-52, 'silencio'],
  [-40, 'pianissimo'],
  [-30, 'piano'],
  [-20, 'mezzoforte'],
  [-11, 'forte'],
  [Infinity, 'fortissimo'],
];

/**
 * @param {object} deps funciones y clases compartidas que aporta main.js
 * @returns {{ stop: () => Promise<void>, isRunning: () => boolean }}
 */
export function initLive({
  getContext, status, addDownload, pngDownload, setCanvasFormat,
  Painter, Recorder, heuristicDirection, STYLE_NAMES,
  noteColor, chromaColor, rgbCss, NOTE_NAMES_ES,
}) {
  const panel = document.getElementById('panel-live');
  if (!panel) throw new Error('No existe #panel-live');
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  panel.classList.add('live-panel');
  panel.innerHTML = `
    <div class="controls live-controls">
      <p class="hint">Canta, toca un instrumento o pon música cerca del micrófono: verás la nota y su color, el pulso y la intensidad, y el cuadro se pintará con lo que oye.</p>

      <section class="live-hud" aria-labelledby="live-hud-title">
        <h2 id="live-hud-title" class="sr-only">Lo que oye el micrófono</h2>

        <div class="live-note" id="live-note" data-state="idle">
          <span class="live-note-label" id="live-note-label">Nota</span>
          <span class="live-note-name" id="live-note-name">—</span>
          <span class="live-note-sub" id="live-note-sub">Activá el micrófono para empezar</span>
        </div>

        <div class="live-tuner" id="live-tuner" data-state="idle" aria-hidden="true">
          <div class="live-tuner-track">
            <span class="live-tuner-zone"></span>
            <span class="live-tuner-tick" style="--x:0%"></span>
            <span class="live-tuner-tick" style="--x:25%"></span>
            <span class="live-tuner-tick mid" style="--x:50%"></span>
            <span class="live-tuner-tick" style="--x:75%"></span>
            <span class="live-tuner-tick" style="--x:100%"></span>
            <i class="live-tuner-needle" id="live-tuner-needle"></i>
          </div>
          <div class="live-tuner-scale"><span>♭ grave</span><span id="live-tuner-text">afinador</span><span>agudo ♯</span></div>
        </div>

        <div class="live-roll-wrap">
          <canvas class="live-roll" id="live-roll" aria-hidden="true"></canvas>
          <span class="live-roll-caption" aria-hidden="true">Estela de notas · últimos ${ROLL_SECONDS} s</span>
        </div>

        <div class="live-stats">
          <div class="live-stat live-bpm" id="live-bpm-box">
            <span class="live-stat-label">Pulso</span>
            <span class="live-stat-value"><b id="live-bpm">—</b> <small>BPM</small><i class="live-beat" id="live-beat" aria-hidden="true"></i></span>
            <span class="live-stat-sub" id="live-bpm-sub">en espera</span>
          </div>
          <div class="live-stat live-int">
            <span class="live-stat-label">Intensidad</span>
            <span class="live-stat-value"><b id="live-db">—</b> <small>dB</small></span>
            <span class="live-db-meter" aria-hidden="true"><i id="live-db-fill"></i><em id="live-db-peak"></em></span>
            <span class="live-stat-sub" id="live-dyn">en espera</span>
          </div>
          <div class="live-stat live-genre" id="live-genre-box" data-genre="">
            <span class="live-stat-label">Género</span>
            <span class="live-stat-value" aria-hidden="true"><span id="live-genre-emoji">🎵</span> <b id="live-genre">—</b></span>
            <span class="live-stat-sub" id="live-genre-sub" aria-hidden="true">escuchando…</span>
            <span class="sr-only" id="live-genre-sr" role="status" aria-live="polite" aria-atomic="true"></span>
          </div>
        </div>
      </section>

      <div class="row">
        <label class="field inline"><span>Estilo</span>
          <select id="live-style">${STYLE_NAMES.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
        </label>
        <label class="field inline"><span>Formato</span>
          <select id="live-format">${Object.entries(FORMAT_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        </label>
      </div>
      <label class="check live-announce"><input id="live-announce" type="checkbox" checked /> Anunciar la nota al lector de pantalla</label>
      <label class="check live-genre-auto"><input id="live-genre-auto" type="checkbox" checked /> Pintar según el género que suena (formas, figuras y colores)</label>

      <div class="row actions">
        <button id="live-start" class="primary big" type="button">Activar micrófono 🎙</button>
        <button id="live-tab" type="button" hidden title="Elegí la pestaña donde suena Spotify, YouTube o cualquier música y marcá «Compartir audio»">Pintar otra pestaña 🎧</button>
        <button id="live-record" type="button" disabled>Grabar ●</button>
        <button id="live-stop" class="ghost" type="button" disabled>Detener ■</button>
      </div>
      <p class="hint live-tab-hint" id="live-tab-hint" hidden>¿Tu música está en Spotify o YouTube? Ábrela en otra pestaña del navegador, toca «Pintar otra pestaña», elige esa pestaña y marca <strong>Compartir audio</strong>. Sinestesia solo escucha el sonido para pintar: no lo graba ni lo envía.</p>
      <div class="row downloads" id="live-downloads"></div>
      <p class="sr-only" id="live-sr" aria-live="polite" aria-atomic="true"></p>
    </div>
    <figure class="stage" data-format="h">
      <canvas id="live-canvas" width="1280" height="720" role="img" aria-label="Lienzo en vivo: pintura generada con el sonido del micrófono" aria-describedby="live-canvas-desc"></canvas>
      <figcaption id="live-canvas-desc" class="sr-only">Activá el micrófono: el cuadro se pinta en tiempo real con la nota, el pulso y la intensidad de lo que suena.</figcaption>
      <div class="live-badge" id="live-badge" aria-hidden="true"><i></i><span>—</span></div>
    </figure>`;

  const $ = (id) => panel.querySelector(`#${id}`);
  const el = {
    note: $('live-note'), noteName: $('live-note-name'), noteSub: $('live-note-sub'), noteLabel: $('live-note-label'),
    tuner: $('live-tuner'), needle: $('live-tuner-needle'), tunerText: $('live-tuner-text'),
    roll: $('live-roll'), bpm: $('live-bpm'), bpmSub: $('live-bpm-sub'), beat: $('live-beat'), bpmBox: $('live-bpm-box'),
    db: $('live-db'), dbFill: $('live-db-fill'), dbPeak: $('live-db-peak'), dyn: $('live-dyn'),
    style: $('live-style'), format: $('live-format'), announce: $('live-announce'),
    start: $('live-start'), tab: $('live-tab'), tabHint: $('live-tab-hint'), record: $('live-record'), stop: $('live-stop'),
    sr: $('live-sr'), canvas: $('live-canvas'), badge: $('live-badge'),
    genreBox: $('live-genre-box'), genre: $('live-genre'), genreEmoji: $('live-genre-emoji'), genreSub: $('live-genre-sub'),
    genreSr: $('live-genre-sr'), genreAuto: $('live-genre-auto'),
  };
  el.style.value = STYLE_NAMES.includes('impresionista') ? 'impresionista' : STYLE_NAMES[0];
  el.badgeDot = el.badge.querySelector('i');
  el.badgeText = el.badge.querySelector('span');

  const S = {
    phase: 'idle', // idle | starting | running | stopping
    stream: null, src: null, dest: null, analyzer: null, painter: null, rec: null,
    raf: 0, t0: 0, history: [], beats: [],
    lastNote: null, lastNoteAt: 0, shownText: '', lastUi: 0,
    lastAnnounce: 0, announced: '', announcedBpm: 0, dbPeak: -100, centsSmooth: 0,
    rollLo: 48, rollHi: 76, rollW: 0, rollH: 0, dpr: 1,
    tracker: new GenreTracker(), genre: null, genreConf: 0, figures: null, lastFrame: 0,
  };

  // ---------- lienzo ----------
  function paintBlank() {
    const cv = el.canvas, g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, cv.width, cv.height);
    gr.addColorStop(0, '#1b1712'); gr.addColorStop(1, '#2a2119');
    g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
  }
  function newPainter() {
    const dir = heuristicDirection({ tonic: 9, mode: 'major', meanEnergy: 0.5, meanBrightness: 0.45, tempo: 100, emotion: { valence: 0.2, arousal: 0.1, label: 'serenidad' } }, '');
    Object.assign(dir, { title: 'Improvisación en vivo', style: el.style.value, elements: ['nubes', 'agua', 'árboles', 'sol'], captions: [] });
    // Si ya sabemos el género (p. ej. al cambiar de formato), el cuadro nuevo nace con su dirección
    if (S.genre && el.genreAuto.checked) Object.assign(dir, genreDirection(S.genre), { captions: [] });
    S.painter = new Painter(el.canvas, dir);
    S.figures = new FigureLayer(S.painter.W, S.painter.H, S.painter.P);
  }
  setCanvasFormat(el.canvas, el.format.value);
  paintBlank();

  el.style.addEventListener('change', () => S.painter?.setStyle(el.style.value));
  el.format.addEventListener('change', () => {
    setCanvasFormat(el.canvas, el.format.value);
    if (S.phase === 'running') newPainter(); else paintBlank();
  });

  // ---------- utilidades ----------
  const noteText = (midi) => {
    const m = Math.round(midi);
    return { pc: ((m % 12) + 12) % 12, octave: Math.floor(m / 12) - 1, name: NOTE_NAMES_ES[((m % 12) + 12) % 12] };
  };
  function detectChord(chroma) {
    const strong = [];
    for (let i = 0; i < 12; i++) if (chroma[i] > 0.45) strong.push(i);
    if (!strong.length) return null;
    if (strong.length === 1) return { text: NOTE_NAMES_ES[strong[0]], kind: 'nota', pcs: strong };
    let norm = 0;
    for (let i = 0; i < 12; i++) norm += chroma[i] * chroma[i];
    norm = Math.sqrt(norm) || 1;
    let best = null;
    for (let root = 0; root < 12; root++) {
      for (const [iv, name] of CHORDS) {
        let dot = 0;
        for (const k of iv) dot += chroma[(root + k) % 12] * (k === 0 ? 1.15 : 1);
        const score = dot / (norm * Math.sqrt(iv.length));
        if (!best || score > best.score) best = { score, root, name, iv };
      }
    }
    if (best && best.score > 0.78) {
      return { text: `${NOTE_NAMES_ES[best.root]}${CHORD_SUFFIX[best.name]}`, kind: 'acorde', pcs: best.iv.map((k) => (best.root + k) % 12) };
    }
    const top = strong.sort((a, b) => chroma[b] - chroma[a]).slice(0, 3);
    return { text: top.map((i) => NOTE_NAMES_ES[i]).join(' · '), kind: 'notas', pcs: top };
  }
  const dynamicOf = (db) => DYNAMICS.find(([lim]) => db < lim)[1];

  // ---------- género ----------
  function showGenre(id, conf, announceIt) {
    const g = id ? GENRES[id] : null;
    const pct = Math.round((conf || 0) * 100);
    const name = g ? g.label : '—';
    if (el.genre.textContent !== name) el.genre.textContent = name;
    const emoji = g ? g.emoji : '🎵';
    if (el.genreEmoji.textContent !== emoji) el.genreEmoji.textContent = emoji;
    const sub = g ? `confianza ${pct} %` : 'escuchando…';
    if (el.genreSub.textContent !== sub) el.genreSub.textContent = sub;
    el.genreBox.dataset.genre = id || '';
    el.genreBox.title = g ? g.why : '';
    if (announceIt && g) el.genreSr.textContent = `Género detectado: ${g.label}, confianza ${pct} por ciento.${el.genreAuto.checked ? ' El cuadro cambia a sus formas y colores.' : ''}`;
  }
  function applyGenre(id) {
    const g = GENRES[id];
    if (!g || !S.painter || !el.genreAuto.checked) return;
    S.painter.setGenre?.(id);
    if (STYLE_NAMES.includes(g.paint)) el.style.value = g.paint;
  }
  el.genreAuto.addEventListener('change', () => { if (el.genreAuto.checked && S.genre) applyGenre(S.genre); });
  const fmtDb = (db) => (db <= -99 ? '−∞' : `${db < 0 ? '−' : ''}${Math.abs(Math.round(db))}`);

  // ---------- estela / piano-roll ----------
  const rctx = el.roll.getContext('2d');
  function sizeRoll() {
    const r = el.roll.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(200, Math.round(r.width)), h = Math.max(100, Math.round(r.height));
    if (w === S.rollW && h === S.rollH && dpr === S.dpr) return;
    S.rollW = w; S.rollH = h; S.dpr = dpr;
    el.roll.width = Math.round(w * dpr);
    el.roll.height = Math.round(h * dpr);
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { sizeRoll(); if (S.phase !== 'running') drawRoll(performance.now() / 1000); }) : null;
  ro?.observe(el.roll);

  function drawRoll(now) {
    if (!S.rollW) sizeRoll();
    const W = S.rollW, H = S.rollH, g = rctx;
    g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const hist = S.history;
    // Rango vertical adaptable a lo que se canta (mínimo dos octavas)
    let lo = Infinity, hi = -Infinity;
    for (const h of hist) if (h.note !== null) { lo = Math.min(lo, h.note); hi = Math.max(hi, h.note); }
    let tLo = 48, tHi = 76;
    if (lo <= hi) {
      tLo = Math.min(lo - 3, Math.round((lo + hi) / 2) - 12);
      tHi = Math.max(hi + 3, tLo + 24);
    }
    const k = 0.08;
    S.rollLo += (tLo - S.rollLo) * k; S.rollHi += (tHi - S.rollHi) * k;
    const bandH = 8, top = 6, bottom = H - bandH - 6;
    const span = S.rollHi - S.rollLo;
    const yOf = (m) => bottom - ((m - S.rollLo) / span) * (bottom - top);
    const rowH = Math.max(3, (bottom - top) / span);
    const xOf = (t) => W - ((now - t) / ROLL_SECONDS) * W;

    // Pentagrama tenue: líneas en cada Do y etiquetas
    g.font = '600 10px Inter, system-ui, sans-serif';
    g.textBaseline = 'middle';
    for (let m = Math.ceil(S.rollLo); m <= S.rollHi; m++) {
      const y = yOf(m);
      if (m % 12 === 0) {
        g.fillStyle = 'rgba(242,233,218,0.16)'; g.fillRect(0, y, W, 1);
        g.fillStyle = 'rgba(188,174,154,0.9)'; g.fillText(`${NOTE_NAMES_ES[0]}${m / 12 - 1}`, 4, y - 7);
      } else if ([2, 4, 5, 7, 9, 11].includes(m % 12)) {
        g.fillStyle = 'rgba(242,233,218,0.04)'; g.fillRect(0, y, W, 1);
      }
    }
    // Pulsos
    g.fillStyle = 'rgba(214,168,90,0.28)';
    for (const t of S.beats) { const x = xOf(t); if (x >= 0) g.fillRect(x, top, 1, bottom - top); }

    // Banda inferior: color del sonido (croma) en el tiempo
    for (let i = 1; i < hist.length; i++) {
      const a = hist[i - 1], b = hist[i];
      if (!b.color) continue;
      const x0 = xOf(a.t), x1 = xOf(b.t);
      if (x1 < 0) continue;
      g.fillStyle = rgbCss(b.color, 0.25 + 0.75 * b.energy);
      g.fillRect(x0, H - bandH - 2, Math.max(1, x1 - x0 + 0.5), bandH);
    }

    // Notas: barras de color por tramos de la misma nota estable
    let i = 0;
    while (i < hist.length) {
      if (hist[i].note === null) { i++; continue; }
      const n = hist[i].note;
      let j = i, eSum = 0;
      while (j < hist.length && hist[j].note === n) { eSum += hist[j].energy; j++; }
      const x0 = Math.max(0, xOf(hist[i].t)), x1 = xOf(hist[j - 1].t) + 2;
      if (x1 > 0) {
        const { pc, octave } = noteText(n);
        const e = eSum / (j - i);
        const c = noteColor(pc, { octave, energy: 0.6 + e * 0.4 });
        const y = yOf(n) - rowH * 0.42;
        g.fillStyle = rgbCss(c, 0.35);
        g.fillRect(x0, y - 2, x1 - x0, rowH * 0.84 + 4);
        g.fillStyle = rgbCss(c, 0.95);
        roundRect(g, x0, y, x1 - x0, rowH * 0.84, Math.min(4, rowH * 0.4));
        if (x1 - x0 > 34 && rowH >= 6) {
          g.fillStyle = 'rgba(20,16,12,0.85)';
          g.font = `700 ${Math.min(11, Math.max(8, rowH * 0.75)) | 0}px Inter, system-ui, sans-serif`;
          g.fillText(`${NOTE_NAMES_ES[pc]}${octave}`, x0 + 4, y + rowH * 0.42);
        }
      }
      i = j;
    }
    // Curva fina de la altura real (vibrato, glissando)
    g.strokeStyle = 'rgba(242,233,218,0.75)';
    g.lineWidth = 1.25;
    g.beginPath();
    let pen = false;
    for (const h of hist) {
      if (h.midi === null) { pen = false; continue; }
      const x = xOf(h.t), y = yOf(h.midi);
      if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y);
    }
    g.stroke();
    // Cursor de "ahora"
    const last = hist[hist.length - 1];
    if (last && last.midi !== null) {
      const { pc, octave } = noteText(last.note);
      g.fillStyle = rgbCss(noteColor(pc, { octave, energy: 1 }), 1);
      g.beginPath(); g.arc(W - 3, yOf(last.midi), 4, 0, Math.PI * 2); g.fill();
    }
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
    g.fill();
  }

  // ---------- indicadores ----------
  function setNote(text, sub, color, state, label = 'Nota') {
    if (text !== S.shownText) { el.noteName.textContent = text; S.shownText = text; }
    if (el.noteSub.textContent !== sub) el.noteSub.textContent = sub;
    if (el.noteLabel.textContent !== label) el.noteLabel.textContent = label;
    el.note.dataset.state = state;
    el.badge.dataset.state = state;
    if (el.badgeText.textContent !== text) el.badgeText.textContent = text;
    if (color) {
      const css = rgbCss(color);
      panel.style.setProperty('--live-note', css);
    }
  }

  function updateUi(f, now) {
    const p = f.pitch;
    const tNow = now / 1000;
    // Nota o acorde
    // Mientras la histéresis decide si cambia de nota, la lectura cruda no corresponde a la nota mostrada
    if (p && Math.abs(p.midi - p.note) > 0.7) {
      S.lastNoteAt = tNow;
    } else if (p) {
      const { pc, octave, name } = noteText(p.note);
      const color = noteColor(pc, { octave, energy: 0.55 + f.energy * 0.45 });
      S.lastNote = { pc, octave, name, color, cents: p.cents };
      S.lastNoteAt = tNow;
      setNote(`${name} ${octave}`, `${p.hz.toFixed(1)} Hz`, color, 'note');
      // Afinador (suavizado)
      S.centsSmooth += (p.cents - S.centsSmooth) * 0.35;
      const c = S.centsSmooth;
      el.needle.style.setProperty('--c', (c / 50).toFixed(3));
      const tuned = Math.abs(c) <= IN_TUNE_CENTS;
      el.tuner.dataset.state = tuned ? 'tuned' : c < 0 ? 'flat' : 'sharp';
      const cTxt = `${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(Math.round(c))} ¢`;
      const tTxt = tuned ? `afinado ✓ ${cTxt}` : c < 0 ? `un poco grave ${cTxt}` : `un poco agudo ${cTxt}`;
      if (el.tunerText.textContent !== tTxt) el.tunerText.textContent = tTxt;
    } else if (S.lastNote && tNow - S.lastNoteAt < 0.45) {
      el.note.dataset.state = 'fading';
    } else {
      el.tuner.dataset.state = 'idle';
      if (el.tunerText.textContent !== 'afinador') el.tunerText.textContent = 'afinador';
      const chord = f.db > -55 ? detectChord(f.chroma) : null;
      if (chord) {
        const color = chromaColor(f.chroma, { octave: 4, energy: 0.5 + f.energy * 0.5 });
        const label = chord.kind === 'acorde' ? 'Acorde' : chord.kind === 'nota' ? 'Nota dominante' : 'Notas dominantes';
        setNote(chord.text, 'sin una nota única clara', color, 'chord', label);
      } else {
        setNote('—', f.db > -55 ? 'escuchando…' : 'silencio — canta o toca algo', null, 'idle');
      }
    }

    // BPM
    const bpmTxt = f.bpm ? String(Math.round(f.bpm)) : '—';
    if (el.bpm.textContent !== bpmTxt) el.bpm.textContent = bpmTxt;
    const bpmSub = f.bpm ? tempoName(f.bpm) : 'buscando el pulso…';
    if (el.bpmSub.textContent !== bpmSub) el.bpmSub.textContent = bpmSub;

    // Intensidad
    const dbTxt = fmtDb(f.db);
    if (el.db.textContent !== dbTxt) el.db.textContent = dbTxt;
    const dyn = dynamicOf(f.db);
    if (el.dyn.textContent !== dyn) el.dyn.textContent = dyn;
  }
  function tempoName(bpm) {
    if (bpm < 66) return 'largo';
    if (bpm < 76) return 'adagio';
    if (bpm < 108) return 'andante';
    if (bpm < 120) return 'moderato';
    if (bpm < 156) return 'allegro';
    return 'presto';
  }
  function updateMeter(db) {
    const lvl = Math.max(0, Math.min(1, (db + 60) / 60));
    S.dbPeak = Math.max(lvl, S.dbPeak - 0.006);
    // Frío (azul) → cálido (oro, rojo coral)
    const hue = 215 - lvl * 200;
    el.dbFill.style.transform = `scaleX(${lvl.toFixed(3)})`;
    el.dbFill.style.background = `linear-gradient(90deg, hsl(215 55% 58%), hsl(${hue.toFixed(0)} 80% 60%))`;
    el.dbPeak.style.left = `${(S.dbPeak * 100).toFixed(1)}%`;
  }
  function pulse() {
    if (reduceMotion?.matches) {
      el.bpmBox.classList.add('on');
      setTimeout(() => el.bpmBox.classList.remove('on'), 140);
      return;
    }
    el.beat.animate?.(
      [{ transform: 'scale(1.9)', opacity: 1, boxShadow: '0 0 18px var(--gold-hi)' }, { transform: 'scale(1)', opacity: 0.55, boxShadow: '0 0 0 transparent' }],
      { duration: 260, easing: 'cubic-bezier(0.2,0.8,0.2,1)' },
    );
    panel.classList.add('beat');
    setTimeout(() => panel.classList.remove('beat'), 110);
  }
  function announce(f, now) {
    if (!el.announce.checked || now - S.lastAnnounce < ANNOUNCE_MS) return;
    let msg;
    if (f.pitch) {
      const { name, octave } = noteText(f.pitch.note);
      const c = f.pitch.cents;
      msg = `${name} ${octave}, ${Math.abs(c) <= IN_TUNE_CENTS ? 'afinado' : c < 0 ? 'un poco grave' : 'un poco agudo'}`;
    } else if (S.shownText && S.shownText !== '—') {
      msg = `${el.noteLabel.textContent}: ${S.shownText}`;
    } else return;
    const bpm = Math.round(f.bpm);
    const bpmChanged = bpm && Math.abs(bpm - S.announcedBpm) >= 4;
    if (msg === S.announced && !bpmChanged) return;
    if (bpmChanged) { msg += `. Pulso ${bpm} por minuto`; S.announcedBpm = bpm; }
    S.announced = msg.split('.')[0];
    S.lastAnnounce = now;
    el.sr.textContent = `${msg}.`;
  }

  // ---------- bucle ----------
  function loop() {
    if (S.phase !== 'running') return;
    const now = performance.now();
    const dt = S.lastFrame ? Math.min(0.1, Math.max(0, (now - S.lastFrame) / 1000)) : 1 / 60;
    S.lastFrame = now;
    const f = S.analyzer.read();
    // Género: puntajes suavizados (≈8 s) con histéresis; al cambiar, el pintor cambia de paleta y pincel
    const gr = S.tracker.update(f, dt);
    S.genreConf = gr.confidence;
    if (gr.changed) {
      S.genre = gr.id;
      applyGenre(gr.id);
      showGenre(gr.id, gr.confidence, true);
    }
    if (S.genre && el.genreAuto.checked) f.genre = S.genre;
    // Un solo render por fotograma: las figuras (Chladni, Lissajous, rulos, bouba/kiki y las del género)
    // se pintan dentro de step(), justo antes de mostrar el cuadro.
    S.painter.step(f, Math.min(1, (now - S.t0) / 180000), { dt, figures: (g, d) => S.figures.draw(g, f, d) }); // 3 min para "terminar"

    const t = now / 1000;
    const p = f.pitch;
    S.history.push({
      t,
      midi: p ? p.midi : null,
      note: p ? p.note : null,
      energy: f.energy,
      color: f.db > -55 ? chromaColor(f.chroma, { octave: 4, energy: 0.4 + 0.6 * f.energy }) : null,
    });
    while (S.history.length && t - S.history[0].t > ROLL_SECONDS + 0.5) S.history.shift();
    if (f.beat) { S.beats.push(t); pulse(); }
    while (S.beats.length && t - S.beats[0] > ROLL_SECONDS + 0.5) S.beats.shift();

    updateMeter(f.db);
    if (now - S.lastUi > 66) { S.lastUi = now; updateUi(f, now); if (S.genre) showGenre(S.genre, S.genreConf, false); } // textos ~15 Hz
    drawRoll(t);
    announce(f, now);
    S.raf = requestAnimationFrame(loop);
  }

  function setButtons() {
    const ph = S.phase;
    el.start.disabled = ph !== 'idle';
    el.tab.disabled = ph !== 'idle';
    el.stop.disabled = ph !== 'running';
    el.record.disabled = ph !== 'running' || !!S.rec;
    el.format.disabled = !!S.rec || ph === 'stopping';
    el.record.textContent = S.rec ? 'Grabando… ●' : 'Grabar ●';
    el.record.classList.toggle('rec-on', !!S.rec);
    panel.dataset.live = ph;
  }

  function clearDownloads() {
    const box = $('live-downloads');
    box.querySelectorAll('a[href^="blob:"]').forEach((a) => URL.revokeObjectURL(a.href));
    box.replaceChildren();
  }

  const micError = micErrorMessage;

  function release() {
    cancelAnimationFrame(S.raf);
    S.raf = 0;
    S.stream?.getTracks().forEach((t) => t.stop());
    S.analyzer?.disconnect();
    try { S.src?.disconnect(); } catch { /* ya desconectado */ }
    try { S.dest?.disconnect(); } catch { /* idem */ }
    S.stream = S.src = S.dest = S.analyzer = null;
  }

  /**
   * Fuente del sonido: el micrófono o el audio de otra pestaña (Spotify, YouTube…) con getDisplayMedia.
   * Las plataformas de streaming no dejan leer su audio por API; compartir la pestaña sí, y es
   * el usuario quien elige qué compartir. El video de la pestaña se descarta en el acto.
   */
  async function openSource(kind) {
    if (kind === 'tab') {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        selfBrowserSurface: 'exclude', systemAudio: 'include', preferCurrentTab: false,
      });
      stream.getVideoTracks().forEach((t) => t.stop());
      if (!stream.getAudioTracks().length) {
        stream.getTracks().forEach((t) => t.stop());
        throw Object.assign(new Error('no llegó audio: al elegir la pestaña marcá «Compartir audio de la pestaña».'), { name: 'NoAudio' });
      }
      return stream;
    }
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('este navegador no permite usar el micrófono (hace falta HTTPS).');
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  }

  async function start(kind = 'mic') {
    if (S.phase !== 'idle') return; // evita abrir dos micrófonos por doble clic
    S.phase = 'starting';
    S.kind = kind === 'tab' ? 'tab' : 'mic';
    setButtons();
    try {
      const c = getContext();
      S.stream = await openSource(S.kind);
      if (c.state === 'suspended') await c.resume().catch(() => {});
      S.src = c.createMediaStreamSource(S.stream);
      S.analyzer = new LiveAnalyzer(c, S.src);
      S.dest = c.createMediaStreamDestination();
      S.src.connect(S.dest); // solo para el video: nunca a los altavoces (evita acoples)
      S.stream.getAudioTracks().forEach((t) => t.addEventListener('ended', () => {
        if (S.phase === 'running') { status(S.kind === 'tab' ? 'Se dejó de compartir la pestaña.' : 'El micrófono se ha desconectado.', S.kind === 'tab' ? 'ok' : 'error'); stop(); }
      }));
      clearDownloads();
      S.tracker.reset(); S.genre = null; S.genreConf = 0; S.lastFrame = 0;
      showGenre(null, 0, false);
      el.genreSr.textContent = '';
      newPainter();
      S.history = []; S.beats = []; S.lastNote = null; S.announced = ''; S.announcedBpm = 0; S.dbPeak = 0;
      S.t0 = performance.now();
      S.phase = 'running';
      setButtons();
      sizeRoll();
      S.raf = requestAnimationFrame(loop);
      status(S.kind === 'tab' ? 'Pintando lo que suena en la otra pestaña…' : 'Escuchando el micrófono… canta o toca algo.', 'busy');
    } catch (err) {
      release();
      S.phase = 'idle';
      setButtons();
      if (S.kind === 'tab') status(err?.name === 'NotAllowedError' ? 'No se compartió ninguna pestaña.' : `No pude escuchar la pestaña: ${err?.name === 'NoAudio' ? err.message : micError(err)}`, 'error');
      else status(`No se pudo usar el micrófono: ${micError(err)}`, 'error');
    }
  }

  function record() {
    if (S.phase !== 'running' || S.rec) return;
    try {
      S.rec = new Recorder(el.canvas, S.dest.stream);
      setButtons();
      status('Grabando el cuadro y el sonido del micrófono…', 'busy');
    } catch (err) {
      S.rec = null;
      setButtons();
      status('No pude grabar el video en este navegador. Seguí tocando igual: al terminar te llevás el cuadro en PNG.', 'error');
      console.warn('[sinestesia] grabación no disponible:', err?.message || err);
    }
  }

  async function stop() {
    if (S.phase !== 'running') return;
    S.phase = 'stopping';
    setButtons();
    cancelAnimationFrame(S.raf);
    S.raf = 0;
    try {
      S.painter?.sign();
      S.painter?.render(false);
      if (S.rec) {
        const rec = S.rec;
        await new Promise((r) => setTimeout(r, 1500)); // que la firma llegue al video
        const { blob, ext } = await rec.stop();
        addDownload('live-downloads', blob, `sinestesia-vivo-${stamp()}.${ext}`, `Video ${ext.toUpperCase()}`);
      }
      pngDownload('live-downloads', el.canvas, 'vivo', 'Improvisación en vivo');
      status('Sesión terminada. Tu cuadro está listo para descargar.');
    } catch (err) {
      status(`No se pudo guardar la sesión: ${err?.message || err}`, 'error');
    } finally {
      S.rec = null;
      release();
      S.phase = 'idle';
      setButtons();
      el.note.dataset.state = 'idle';
      el.tuner.dataset.state = 'idle';
      el.noteSub.textContent = 'Sesión terminada — vuelve a activar el micrófono cuando quieras';
      el.sr.textContent = 'Micrófono desactivado.';
    }
  }
  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

  el.start.addEventListener('click', () => start('mic'));
  // Compartir el audio de una pestaña: escritorio (Chrome, Edge); en el móvil no existe
  const canTab = !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  el.tab.hidden = el.tabHint.hidden = !canTab;
  el.tab.addEventListener('click', () => start('tab'));
  el.record.addEventListener('click', record);
  el.stop.addEventListener('click', stop);
  setButtons();
  requestAnimationFrame(() => { sizeRoll(); drawRoll(performance.now() / 1000); });

  return { stop, isRunning: () => S.phase === 'running' };
}
