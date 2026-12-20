// Primero: platform.js lee (y quita) ?source=twa de la URL al cargarse, antes de que nadie más la toque.
import { canSellDigitalGoods, withoutUpsell } from './platform.js';
import { narrator } from './ui/narrator.js';
import { analyzeBuffer, LiveAnalyzer } from './audio/features.js';
import { Painter, STYLE_NAMES } from './paint/painter.js';
import { OilPainter } from './paint/oil.js';
import { heuristicDirection } from './paint/direction.js';
import { loadImage, loadImageUrl, imageToBase64, analyzePainting } from './compose/image.js';
import { MUSIC, renderPiece } from './library/music.js';
import { PAINTINGS } from './library/paintings.js';
import { paintFigures } from './paint/figures.js';
import { EMOTIONS, EMOTION_IDS, describeEmotion, composeFitted, emotionDirection, emotionOfSummary } from './compose/emotion.js';
import { MOVEMENTS, MOVEMENT_IDS, ERAS, resolveEra, movementFromText, movementOfSummary, movementForGenre, GENRES as MOVEMENT_GENRES } from './compose/movements.js';
import { GENRES as SIGNAL_GENRES, genreDirection } from './audio/genre.js';
// Catálogo de géneros para la UI: el de audio/genre.js (con pincel y paleta) y, si faltara un id, el de movements.js
const GENRES = { ...MOVEMENT_GENRES, ...SIGNAL_GENRES };
import ARTE from './paint/direccion-arte.json';
import { ScoreStream } from './audio/stream.js';
import { initLive } from './ui/live.js';
import { noteColor, chromaColor, rgbCss, NOTE_NAMES_ES } from './paint/notecolor.js';
import { Recorder, brandedCanvas, storyCard } from './recorder.js';
import { readChallenge, challengeUrl, dailyChallenge, shareLink, gallery, slug, tabForMode, bareMode, terms, hiddenWorks } from './growth.js';
import { settings, MODELS, describeLocalError } from './ai/settings.js';
import { apiEnabled, apiUrl, health, proActive, license, api, publishImage } from './api.js';
import { toast } from './robust/toast.js';
import { installGlobalHandlers } from './robust/handlers.js';
import { initOfflineBanner } from './robust/online.js';
import { registerServiceWorker } from './robust/pwa.js';
import { canRecordVideo } from './robust/formats.js';

// IA bajo demanda: el SDK de Anthropic (y los esquemas) se descargan solo la primera vez que se usa Claude.
// Mientras tanto los mensajes de error salen de ai/settings.js (sin SDK); una vez cargado, claude.js los afina.
let aiModule = null;
const loadAI = () => import('./ai/claude.js').then((m) => (aiModule = m));
const describeError = (err) => (aiModule ? aiModule.describeError(err) : describeLocalError(err));
const interpretMusic = async (...a) => (await loadAI()).interpretMusic(...a);
const readPainting = async (...a) => (await loadAI()).readPainting(...a);

const $ = (id) => document.getElementById(id);
/** Correo de contacto (reportes de la IA). Único sitio: reemplazar junto con privacidad.html y terminos.html. */
const CONTACT_EMAIL = 'rjrm84@gmail.com';
const FORMATS = { h: [1280, 720], v: [720, 1280], s: [1080, 1080] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Red de seguridad: errores inesperados → aviso discreto (la app sigue); y banner sin conexión
installGlobalHandlers(toast);
initOfflineBanner(toast);

/** Grabador con plan B: si el navegador no puede grabar video, seguimos sin grabar y lo avisamos (queda el PNG). */
let pro = false; // licencia Pro activa (sin marca de agua, más IA del servidor)
function makeRecorder(canvas, stream, opts) {
  try {
    return new Recorder(canvas, stream, pro ? { ...opts, brand: false } : opts);
  } catch (err) {
    const reason = canRecordVideo() ? 'No pude arrancar la grabación de video' : 'Este navegador no graba video';
    toast(`${reason}. Sigo igual y al final te dejo el cuadro en PNG y la tarjeta para compartir.`, { kind: 'warn', ms: 9000 });
    console.warn('[sinestesia] grabación no disponible:', describeError(err));
    return null;
  }
}

// ---------- Utilidades de interfaz ----------
let statusTimer;
/** info: desaparece a los 6 s · busy: persiste · error: persiste y se anuncia como alerta */
function status(msg, kind = 'info') {
  if (!canSellDigitalGoods()) msg = withoutUpsell(msg); // app de Play: ningún mensaje invita a comprar Pro
  const el = $('status');
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; }); // fuerza el anuncio aunque se repita
  el.dataset.kind = kind;
  el.classList.add('show');
  clearTimeout(statusTimer);
  if (kind === 'info') statusTimer = setTimeout(() => el.classList.remove('show'), 6000);
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Sustituye las descargas de la sesión anterior (y libera su memoria). */
function clearDownloads(containerId) {
  $(containerId).querySelectorAll('.dl').forEach((a) => { if (a.href) URL.revokeObjectURL(a.href); a.remove(); });
}
function addDownload(containerId, blob, name, label) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.className = 'dl';
  a.textContent = `${label} · ${(blob.size / 1048576).toFixed(1)} MB`;
  $(containerId).append(a);
  // Compartir directo (móvil: WhatsApp, Instagram, TikTok…) si el navegador lo permite
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] })) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dl share';
    b.textContent = `Compartir ${label.split(' ')[0].toLowerCase()}`;
    b.addEventListener('click', () => navigator.share({ files: [file], title: 'Sinestesia', text: 'Hecho con Sinestesia: la música pinta, los cuadros cantan.' }).catch(() => {}));
    $(containerId).append(b);
  }
}
function stamp() { return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'); }
function setCanvasFormat(canvas, fmt) {
  const [w, h] = FORMATS[fmt] || FORMATS.h;
  canvas.width = w; canvas.height = h;
  canvas.closest('.stage').dataset.format = fmt;
}
function pngDownload(containerId, canvas, mode, title) {
  (pro ? canvas : brandedCanvas(canvas)).toBlob((b) => b && addDownload(containerId, b, `sinestesia-${mode}-${stamp()}.png`, `Cuadro PNG${title ? ` «${title}»` : ''}`), 'image/png');
}
/**
 * Un fotograma de pintura con las figuras del sonido. Painter las pinta dentro de step(), justo antes
 * de su único render() (si no, quedarían un fotograma atrás); el óleo no tiene ese gancho y van después.
 */
function paintStep(painter, fr, progress) {
  if (painter instanceof Painter) painter.step(fr, progress, { figures: (_g, dt) => paintFigures(painter, fr, dt) });
  else { painter.step(fr, progress); paintFigures(painter, fr); }
}
function setBusy(ids, on) { ids.forEach((id) => { $(id).disabled = on; }); }

let audioCtx;
function ctx() {
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// ---------- Pestañas (patrón ARIA tabs: flechas, Inicio, Fin) ----------
const tabs = [...document.querySelectorAll('[role=tab]')];
function selectTab(tab) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
  loadPanel(tab.id);
  tab.focus();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', (e) => {
    const k = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
    if (k === undefined) return;
    e.preventDefault();
    selectTab(tabs[k]);
  });
});

// Enlaces internos a otra pestaña (p. ej. «Pintar otra pestaña» desde la sección de música)
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-goto]');
  if (!a || !$(a.dataset.goto)) return;
  e.preventDefault();
  selectTab($(a.dataset.goto));
});

// ---------- Ajustes de IA ----------
const dlg = $('settings');
$('api-model').innerHTML = MODELS.map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('');
$('btn-settings').addEventListener('click', () => {
  $('api-key').value = ''; // nunca se vuelve a mostrar la clave guardada
  $('api-key').placeholder = settings.hasKey ? 'Clave guardada (escribe otra para reemplazarla)' : 'sk-ant-…';
  $('api-model').value = settings.model;
  $('api-remember').checked = settings.remember;
  $('advanced').open = settings.hasKey; // sin clave, la sección avanzada arranca cerrada
  dlg.showModal();
});
dlg.addEventListener('close', () => {
  if (dlg.returnValue === 'save') {
    const typed = $('api-key').value.trim();
    settings.setApiKey(typed || settings.apiKey, $('api-remember').checked);
    settings.model = $('api-model').value;
    status(settings.hasKey ? 'Ajustes guardados.' : 'Listo. Sin clave todo funciona igual, con el análisis en tu dispositivo.');
  }
  if (dlg.returnValue === 'clear') { settings.setApiKey('', false); status('Clave borrada.'); }
  syncAiToggles();
  $('btn-settings').focus();
});
function syncAiToggles() {
  for (const id of ['music-ai', 'paint-ai']) {
    $(id).disabled = !settings.canUseAI;
    $(id).checked = settings.canUseAI;
    $(id).closest('label').hidden = !settings.canUseAI; // la opción de IA aparece con clave propia o con la IA del servidor
    $(`${id}-note`).hidden = settings.canUseAI;
  }
  // Con IA disponible, el SDK se precarga en un momento ocioso (sin clave nunca se descarga)
  if (settings.canUseAI && !aiModule) (window.requestIdleCallback || setTimeout)(() => loadAI().catch(() => {}));
}
syncAiToggles();

// =====================================================================
// EMOCIÓN → MÚSICA + PINTURA
// =====================================================================
const INST_ES = {
  piano: 'piano', strings: 'cuerdas', violin: 'violín', cello: 'violonchelo', contrabass: 'contrabajo', pizzicato: 'pizzicato',
  brass: 'metales', horn: 'trompa', choir: 'coro', flute: 'flauta', harp: 'arpa', harpsichord: 'clave', celesta: 'celesta',
  organ: 'órgano', synthpad: 'pad', synthlead: 'sinte', subbass: 'subgrave', guitar: 'guitarra', epiano: 'piano eléctrico',
  oboe: 'oboe', clarinet: 'clarinete', bassoon: 'fagot', trumpet: 'trompeta', trombone: 'trombón', tuba: 'tuba', viola: 'viola',
  tremolo: 'cuerdas en trémolo', piccolo: 'flautín', glockenspiel: 'glockenspiel', marimba: 'marimba', timpaniM: 'timbales',
  recorder: 'flauta dulce', lute: 'laúd', voices: 'voces', strings2: 'cuerdas', vibraphone: 'vibráfono', musicbox: 'caja de música',
  bells: 'campanas', dulcimer: 'salterio', koto: 'koto', shakuhachi: 'shakuhachi', sax: 'saxo', jbass: 'bajo',
  drive: 'guitarra con distorsión', eguitar: 'guitarra eléctrica', rhodes: 'piano eléctrico', supersaw: 'supersaw',
  epad: 'pad analógico', synthpluck: 'pluck con eco', ebass: 'bajo analógico', sub808: 'subgrave 808',
};
const emo = { id: 'tristeza', gen: 0, painter: null, stream: null, raf: 0, idle: 0, rec: null, busy: false, out: null, dest: null, live: null, score: null, share10: false, t0: 0 };
const eCanvas = $('emo-canvas');
const E_BUTTONS = ['emo-record'];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ART = ARTE.emociones || {};
const accentOf = (id) => ART[id]?.acento || EMOTIONS[id].color;

const movementOptions = (sel, auto) => { sel.innerHTML = (auto ? `<option value="">${esc(auto)}</option>` : '') + MOVEMENT_IDS.map((m) => `<option value="${m}">${MOVEMENTS[m].emoji} ${esc(MOVEMENTS[m].label)} · ${esc(MOVEMENTS[m].era)}</option>`).join(''); };
movementOptions($('emo-movement'), 'Automático (según la emoción)');
movementOptions($('paint-movement'));
// Estilo de interpretación del cuadro (piano solo, guitarra, coro, orquesta, épico); se recuerda.
// Las opciones están en index.html (el intérprete, compose/perform.js, se carga con el recorrido)
try { const sv = localStorage.getItem('sinestesia.style'); if ([...$('paint-style').options].some((o) => o.value === sv)) $('paint-style').value = sv; } catch { /* sin almacenamiento */ }
$('emo-movement').addEventListener('change', () => { syncEraChips(); renderEmotionNotes(); });

// Línea de tiempo de épocas: chips que manejan el mismo <select> (enlaces y retos siguen igual)
const eraLabel = (s) => esc(s).replaceAll('Renacimiento', 'Renaci&shy;miento').replaceAll('Impresionismo', 'Impresio&shy;nismo');
const ERA_CHIPS = [{ id: '', year: '', label: 'Automático', icon: '✦' }, ...ERAS.map((e) => ({ ...e, icon: MOVEMENTS[e.id].emoji }))];
ERA_CHIPS.forEach((era, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'era';
  b.dataset.era = era.id;
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-label', era.year ? `${era.label}, ${era.year}` : 'Automático: la época la elige la emoción');
  b.innerHTML = `<span class="i" aria-hidden="true">${era.icon}</span><span class="l">${eraLabel(era.label)}</span>${era.year ? `<span class="y" aria-hidden="true">${era.year}</span>` : ''}`;
  b.addEventListener('click', () => {
    if (emo.busy) return;
    $('emo-movement').value = era.id;
    syncEraChips();
    renderEmotionNotes();
  });
  b.addEventListener('keydown', (ev) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!k) return;
    ev.preventDefault();
    const nb = $('emo-eras').children[(i + k + ERA_CHIPS.length) % ERA_CHIPS.length];
    nb.click(); nb.focus();
  });
  $('emo-eras').append(b);
});
function syncEraChips(scroll = false) {
  const v = $('emo-movement').value;
  [...$('emo-eras').children].forEach((x) => {
    const on = x.dataset.era === v;
    x.setAttribute('aria-checked', String(on));
    x.tabIndex = on || (!ERA_CHIPS.some((e) => e.id === v) && x.dataset.era === '') ? 0 : -1;
    if (on && scroll) x.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  });
}
syncEraChips();

function renderEmotionNotes() {
  const mv = $('emo-movement').value || undefined;
  const d = describeEmotion(emo.id, undefined, mv);
  const chip = (x) => `<span>${esc(x)}</span>`;
  $('emo-notes').style.setProperty('--emo', d.color);
  $('emo-notes').innerHTML = `
    <header><span class="emo-big" aria-hidden="true">${d.emoji}</span><div><h3>Las notas de la ${esc(d.label.toLowerCase())}${d.movement ? ` <em>· ${esc(d.movement)}</em>` : ''}</h3><p>${esc(d.key)} · ${esc(d.tempo)}${d.era ? ` · ${esc(d.era)}` : ''}</p></div></header>
    <dl>
      <dt>Escala</dt><dd class="chips">${d.scale.map(chip).join('')}</dd>
      <dt>Intervalos firma</dt><dd class="chips">${d.intervals.map(chip).join('')}</dd>
      <dt>Acordes</dt><dd class="chips mono">${d.chords.map(chip).join('')}${d.chords2.length ? `<span class="arrow" aria-label="y después">→</span>${d.chords2.map(chip).join('')}` : ''}</dd>
      <dt>Orquesta</dt><dd class="chips">${d.instruments.map((i) => chip(INST_ES[i] || i)).join('')}</dd>
    </dl>
    <p class="why">${esc(d.why)}</p>`;
}

// Chips de emoción (fila horizontal bajo el lienzo). Tocar un chip ya arranca con sonido.
EMOTION_IDS.forEach((id, i) => {
  const e = EMOTIONS[id];
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'emo';
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(id === emo.id));
  b.tabIndex = id === emo.id ? 0 : -1;
  b.style.setProperty('--c', e.color);
  b.innerHTML = `<span class="e" aria-hidden="true">${e.emoji}</span><span class="l">${esc(e.label)}</span>`;
  b.addEventListener('click', () => { selectEmotion(id); startEmotion(false); });
  b.addEventListener('keydown', (ev) => {
    const all = [...$('emo-wheel').children];
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!k) return;
    ev.preventDefault();
    const nb = all[(i + k + all.length) % all.length];
    selectEmotion(EMOTION_IDS[(i + k + all.length) % all.length]);
    nb.focus();
  });
  $('emo-wheel').append(b);
});
function selectEmotion(id) {
  if (!EMOTIONS[id] || emo.busy) return;
  emo.id = id;
  [...$('emo-wheel').children].forEach((x, i) => { const on = EMOTION_IDS[i] === id; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; if (on) x.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
  document.documentElement.style.setProperty('--accent-emo', accentOf(id));
  document.documentElement.style.setProperty('--emo-color', EMOTIONS[id].color);
  renderEmotionNotes();
}
$('emo-intensity').addEventListener('input', () => { $('emo-int-out').textContent = `${Math.round($('emo-intensity').value * 100)}%`; });

// Nombre para firmar el cuadro (queda en este dispositivo)
const NAME_KEY = 'sinestesia.nombre';
try { $('emo-name').value = localStorage.getItem(NAME_KEY) || ''; } catch { /* sin almacenamiento */ }
$('emo-name').addEventListener('change', () => { try { localStorage.setItem(NAME_KEY, $('emo-name').value.trim()); } catch { /* nada */ } });
const userName = () => $('emo-name').value.trim().replace(/\s+/g, ' ').slice(0, 28);

function emotionGraph() {
  const c = ctx();
  if (!emo.out) {
    emo.out = c.createGain();
    emo.out.connect(c.destination);
    emo.dest = c.createMediaStreamDestination();
    emo.out.connect(emo.dest);
    emo.live = new LiveAnalyzer(c, emo.out);
  }
  return c;
}

// ---------- El cuadro se pinta solo desde el segundo 0 (sin sonido hasta el primer toque)
function idleFeatures(id, t) {
  t = Math.max(0, t);
  const e = EMOTIONS[id];
  const prog = e.progs[0];
  const tempo = (e.tempo[0] + e.tempo[1]) / 2;
  const bar = (60 / tempo) * 4;
  const [semi, q] = prog[Math.floor(t / bar) % prog.length];
  const root = (e.tonic + semi) % 12;
  const chroma = new Array(12).fill(0.04);
  chroma[root] = 1; chroma[(root + ((q.startsWith('m') && !q.startsWith('maj')) || q === 'dim' ? 3 : 4)) % 12] = 0.75; chroma[(root + 7) % 12] = 0.6;
  const beatPhase = (t * tempo / 60) % 1;
  const energy = 0.32 + 0.22 * Math.sin(t * 0.7) ** 2 + (beatPhase < 0.12 ? 0.12 : 0);
  return { energy, chroma, pitchClass: root, bass: 0.38, treble: 0.3, centroid: 900 + 500 * Math.sin(t * 0.4), bpm: tempo, beat: beatPhase < 0.05, pitch: { midi: 60 + root + 12 * (Math.sin(t * 1.3) > 0.6), clarity: 0.8 } };
}
function startIdle(id) {
  stopIdle();
  selectEmotion(id);
  setCanvasFormat(eCanvas, 'v');
  const dir = { ...emotionDirection(id, 0.7), tempo: (EMOTIONS[id].tempo[0] + EMOTIONS[id].tempo[1]) / 2, tonic: EMOTIONS[id].tonic, captions: [] };
  emo.painter = new OilPainter(eCanvas, { ...dir, emotion: id });
  const T = 26; // s hasta que el cuadro idle queda terminado (después se detiene: ahorra batería)
  const t0 = performance.now();
  let last = 0;
  const loop = (now) => {
    const t = (now - t0) / 1000;
    if (now - last > 30) { // ~30 fps alcanza y deja aire al celular
      last = now;
      emo.painter.step(idleFeatures(id, t), Math.min(0.97, t / T));
    }
    if (t < T && !REDUCED) emo.idle = requestAnimationFrame(loop);
    else emo.idle = 0;
  };
  if (REDUCED) emo.painter.finishAll(idleFeatures(id, 0));
  else emo.idle = requestAnimationFrame(loop);
}
function stopIdle() { cancelAnimationFrame(emo.idle); emo.idle = 0; }

/** Letra la dedicatoria (emoción + nombre) sobre el cuadro ya firmado. */
function letterDedication(painter, id, name) {
  if (!painter || !name) return;
  const c = painter.ctx, W = painter.W;
  const fs = Math.round(painter.H * 0.04);
  c.save();
  c.textAlign = 'center';
  c.font = `italic 600 ${fs}px "Cormorant Garamond", Georgia, serif`;
  const text = `${EMOTIONS[id].label} de ${name}`;
  const y = painter.H * 0.075;
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = fs * 0.4;
  c.fillStyle = 'rgba(255,246,228,0.94)';
  c.fillText(text, W / 2, y, W * 0.86);
  c.shadowBlur = 0;
  c.fillStyle = accentOf(id);
  c.fillRect(W / 2 - fs * 1.2, y + fs * 0.35, fs * 2.4, Math.max(1, fs * 0.05));
  c.restore();
  painter.render(false);
}

function plaqueFor(id, dir, movement) {
  const d = describeEmotion(id, undefined, movement);
  const style = movement ? MOVEMENTS[movement].label : (dir.style ? dir.style[0].toUpperCase() + dir.style.slice(1) : '');
  return {
    title: dir.title,
    emotion: `${EMOTIONS[id].label}`,
    accent: accentOf(id),
    meta: [d.key, dir.tempo ? `${Math.round(dir.tempo)} bpm` : '', style].filter(Boolean).join(' · '),
    date: new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' }).format(new Date()),
    name: userName(),
    cta: '¿Qué emoción sos vos? Probalo gratis',
  };
}

async function startEmotion(record, { seconds, share10 = false, preset } = {}) {
  const c = emotionGraph(); // dentro del gesto: desbloquea el audio en iOS/Android
  if (emo.busy) return;
  if (emo.raf) await finishEmotion(false, { quiet: true });
  stopIdle();
  emo.busy = true;
  const gen = ++emo.gen;
  setBusy([...E_BUTTONS, 'emo-format', 'emo-seconds'], true);
  clearDownloads('emo-downloads');
  $('emo-play').hidden = true;
  $('emo-stop').hidden = false; $('emo-stop').disabled = false;
  const id = emo.id;
  const e = EMOTIONS[id];
  try {
    const intensity = preset?.intensity ?? Number($('emo-intensity').value);
    const seed = (Date.now() / 1000) | 0;
    const movement = (preset ? preset.movement : $('emo-movement').value) || undefined;
    const secs = seconds || preset?.seconds || Number($('emo-seconds').value) || 15;
    const { tempo, score } = composeFitted(id, { intensity, seconds: secs, seed, movement, lead: preset?.lead });
    // Lecturas externas (el clima de un mes): sus eventos sonoros (lluvia, viento, nieve) entran en la pieza
    for (const f of preset?.fx || []) {
      const t = 0.3 + Math.max(0, Math.min(1, f.at || 0)) * score.duration * 0.8;
      score.events.push({ ...f, k: 'fx', t, dur: Math.min(f.dur || 4, Math.max(1, score.duration - t)) });
    }
    const format = share10 ? 'v' : $('emo-format').value;
    setCanvasFormat(eCanvas, format);
    const dir = { ...emotionDirection(id, intensity), tempo, tonic: EMOTIONS[id].tonic, movement: movement ? MOVEMENTS[movement].paint : undefined };
    if (movement) dir.title = `${EMOTIONS[id].label} · ${MOVEMENTS[movement].label}`;
    if (preset?.title) { dir.title = preset.title; dir.interpretation = preset.text || dir.interpretation; }
    // Sin movimiento elegido: óleo con claroscuro (direccion-arte.json). Con movimiento: su estilo.
    emo.painter = movement ? new Painter(eCanvas, dir) : new OilPainter(eCanvas, { ...dir, emotion: id });
    eCanvas.setAttribute('aria-label', `Pintura: ${dir.title}`);
    $('emo-desc').textContent = `${dir.title}. ${dir.interpretation}`;
    emo.score = score;
    emo.movement = movement;
    emo.share10 = share10;
    // El lienzo arranca a pintar ya; la música entra apenas está listo el primer tramo (<1 s)
    const pre = performance.now();
    const preLoop = () => {
      if (gen !== emo.gen || emo.t0) return;
      emo.painter.step(idleFeatures(id, (performance.now() - pre) / 1000), 0);
      emo.preRaf = requestAnimationFrame(preLoop);
    };
    emo.t0 = 0;
    emo.preRaf = requestAnimationFrame(preLoop);
    status(`${e.emoji} Afinando la orquesta…`, 'busy');
    emo.stream = new ScoreStream(score, c, emo.out, {
      onStage: (s) => { if (s === 'synth') status(`${e.emoji} Arranco con la orquesta liviana mientras llegan los instrumentos grabados…`, 'busy'); },
    });
    if (record) emo.rec = makeRecorder(eCanvas, emo.dest.stream, { endCard: plaqueFor(id, dir, movement) });
    const t0 = await emo.stream.start();
    cancelAnimationFrame(emo.preRaf);
    if (gen !== emo.gen || t0 == null) return;
    emo.t0 = t0;
    status(`${e.emoji} ${e.label}${movement ? ` · ${MOVEMENTS[movement].label}` : ''}: ${describeEmotion(id, undefined, movement).key}, ${tempo} BPM. ${record ? 'Grabando…' : 'Pintando…'}`, 'busy');
    const nowEl = $('emo-now');
    nowEl.classList.add('on');
    document.body.classList.add('playing', 'painted');
    // «Grabar 10 s»: la pieza se corta a los 10 s con un fundido (justo para un Reel)
    const total = share10 ? Math.min(score.duration, 10) : score.duration;
    const loop = () => {
      const t = c.currentTime - t0;
      const p = t / total;
      if (p >= 1) { finishEmotion(true); return; }
      const fr = emo.live.read();
      paintStep(emo.painter, fr, Math.max(0, p)); // con las figuras que nacen del sonido
      const sec = score.timeline.find((x) => t >= x.t && t < x.t + x.dur);
      if (sec) {
        nowEl.querySelector('.chord').textContent = sec.name;
        nowEl.querySelector('i').style.width = `${Math.round(sec.level * 100)}%`;
      }
      emo.raf = requestAnimationFrame(loop);
    };
    emo.raf = requestAnimationFrame(loop);
  } catch (err) {
    cancelAnimationFrame(emo.preRaf);
    cancelAnimationFrame(emo.raf);
    emo.raf = 0;
    disposeStream(emo.stream);
    emo.stream = null;
    emo.rec?.dispose();
    emo.rec = null;
    status(`No pude componer: ${describeError(err)}`, 'error');
    resetEmotionButtons();
  } finally {
    emo.busy = false;
  }
}

/** Detiene una reproducción por tramos y suelta sus nodos de audio (sin esto cada corrida deja un bus colgado). */
function disposeStream(stream, fade = 0) {
  if (!stream) return;
  stream.stop(fade);
  setTimeout(() => { try { stream.bus?.disconnect(); } catch { /* ya */ } }, fade * 1000 + 250);
}

function resetEmotionButtons() {
  setBusy([...E_BUTTONS, 'emo-format', 'emo-seconds'], false);
  $('emo-play').hidden = false;
  $('emo-stop').hidden = true;
  document.body.classList.remove('playing');
}

async function finishEmotion(signed, { quiet = false } = {}) {
  if (emo.busy && !quiet) return;
  emo.busy = true;
  cancelAnimationFrame(emo.raf);
  cancelAnimationFrame(emo.preRaf);
  emo.raf = 0;
  $('emo-stop').disabled = true;
  $('emo-now').classList.remove('on');
  try {
    disposeStream(emo.stream, signed ? 0.8 : 0.15);
    emo.stream = null;
    if (signed) { emo.painter?.sign(); letterDedication(emo.painter, emo.id, userName()); }
    const plaque = emo.painter ? plaqueFor(emo.id, emo.painter.dir, emo.movement) : null;
    if (emo.rec) {
      const rec = emo.rec;
      emo.rec = null;
      if (plaque) rec.endCard = plaque;
      if (signed) await wait(900);
      const { blob, ext } = await rec.stop();
      const name = `sinestesia-${emo.id}-${stamp()}.${ext}`;
      addDownload('emo-downloads', blob, name, `Video ${ext.toUpperCase()}`);
      if (emo.share10 && signed) offerShare(blob, name, plaque);
    }
    if (emo.painter && !quiet) {
      pngDownload('emo-downloads', eCanvas, emo.id, emo.painter.dir.title);
      if (plaque) storyCard(eCanvas, plaque).toBlob((b) => b && addDownload('emo-downloads', b, `sinestesia-tarjeta-${emo.id}-${stamp()}.png`, 'Tarjeta 9:16 PNG'), 'image/png');
    }
    if (signed && emo.painter) {
      gallery.add({ canvas: eCanvas, title: emo.painter.dir.title, mode: 'emocion', url: emotionChallengeUrl() }); renderGallery(); requestPersistentStorage();
      offerPublish('emo-downloads', eCanvas, { title: emo.painter.dir.title, mode: 'emocion', url: emotionChallengeUrl(), emotion: emo.id, movement: $('emo-movement').value || '' });
    }
    if (!quiet) status(signed ? `Listo: «${emo.painter?.dir.title}». Descargalo o compartilo.` : 'Detenido.');
  } finally {
    emo.busy = false;
    emo.share10 = false;
    resetEmotionButtons();
  }
}

/** Después de grabar: un botón grande para compartir (Web Share necesita un toque nuevo). */
function offerShare(blob, name, plaque) {
  const file = new File([blob], name, { type: blob.type || 'video/mp4' });
  const text = `${plaque?.name ? `${plaque.name} pintó su ${plaque.emotion.toLowerCase()}` : `Así suena y se ve la ${plaque?.emotion?.toLowerCase() || 'emoción'}`} con Sinestesia. ¿Qué emoción sos vos? ${emotionChallengeUrl()}`;
  if (navigator.canShare?.({ files: [file] })) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dl share gold big';
    b.textContent = 'Compartir video ↗';
    b.addEventListener('click', () => navigator.share({ files: [file], title: 'Sinestesia', text }).catch(() => {}));
    $('emo-downloads').prepend(b);
    b.focus();
    status('Video listo. Tocá «Compartir video» para mandarlo a Instagram, TikTok o WhatsApp.');
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    status('Video descargado. Subilo a tus historias o reels.');
  }
}

$('emo-play').addEventListener('click', () => startEmotion(false));
$('emo-record').addEventListener('click', () => startEmotion(true));
$('emo-rec10').addEventListener('click', () => startEmotion(true, { seconds: 10, share10: true }));
$('emo-stop').addEventListener('click', () => { if (emo.raf || emo.stream) finishEmotion(false); });

// Botones de la portada: saltan al modo correspondiente
document.querySelectorAll('[data-tab]').forEach((a) => a.addEventListener('click', (ev) => {
  ev.preventDefault();
  selectTab($(a.dataset.tab));
  $('main').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}));

// =====================================================================
// MÚSICA → PINTURA
// =====================================================================
const music = { gen: 0, file: null, summary: null, direction: null, painter: null, live: null, source: null, stream: null, raf: 0, rec: null, busy: false };
const mAudio = $('music-audio');
const mCanvas = $('music-canvas');
const M_BUTTONS = ['music-paint', 'music-record'];

$('music-file').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  markSelected('music-library', null);
  $('music-title').value = '';
  music.movement = null;
  music.pieceId = null;
  $('music-share').disabled = true;
  useMusicFile(f);
});

function useMusicFile(f, title) {
  stopMusic();
  music.gen++; // invalida análisis o cierres en curso del archivo anterior
  music.file = f; music.summary = null; music.direction = null;
  if (mAudio.src) URL.revokeObjectURL(mAudio.src);
  mAudio.src = URL.createObjectURL(f);
  mAudio.hidden = false;
  $('music-title').value = title || $('music-title').value || f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  $('music-analyze').disabled = false;
  setBusy(M_BUTTONS, true);
  $('music-reading').hidden = true;
  status(`Canción lista: ${title || f.name}. Tocá «Escuchar e interpretar».`);
}

function markSelected(containerId, btn) {
  $(containerId).querySelectorAll('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
}

// Biblioteca musical generada en el navegador
for (const piece of MUSIC) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'lib-item';
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = `<span class="genre">${esc(piece.genre)}</span><span class="t">${esc(piece.title)}</span><span class="a">${esc(piece.author)}</span>`;
  b.addEventListener('click', async () => {
    if (music.raf || music.busy) return;
    markSelected('music-library', b);
    $('music-library').setAttribute('aria-busy', 'true');
    status(`Interpretando «${piece.title}»…`, 'busy');
    try {
      const file = await renderPiece(piece, (d, n) => status(`Afinando instrumentos para «${piece.title}»: ${d}/${n}…`, 'busy'));
      const title = piece.author.startsWith('Original') ? `${piece.title} (${piece.genre}, original)` : `${piece.title} — ${piece.author}`;
      useMusicFile(file, title);
      music.movement = piece.movement;
      music.pieceId = piece.id;
      $('music-share').disabled = false;
    } catch (err) {
      status(`No pude generar la pieza: ${describeError(err)}`, 'error');
    } finally {
      $('music-library').removeAttribute('aria-busy');
    }
  });
  $('music-library').append(b);
}

$('music-analyze').addEventListener('click', async () => {
  const gen = music.gen;
  const btn = $('music-analyze');
  btn.disabled = true;
  try {
    status('Escuchando la canción…', 'busy');
    const buffer = await ctx().decodeAudioData(await music.file.arrayBuffer());
    if (gen !== music.gen) return;
    const summary = analyzeBuffer(buffer);
    const title = $('music-title').value.trim();
    // Sin IA: la emoción detectada (valencia × activación) decide paleta, estilo y subtítulos
    const emoId = emotionOfSummary(summary);
    const base = heuristicDirection(summary, title);
    let direction = { ...base, ...emotionDirection(emoId, 0.5 + summary.meanEnergy * 0.5), title: base.title, emotionId: emoId };
    direction.interpretation = `Escucho ${EMOTIONS[emoId].label.toLowerCase()}: ${summary.key}, ${summary.tempo} BPM. ${EMOTIONS[emoId].why}`;
    direction.feeling = `${EMOTIONS[emoId].emoji} ${EMOTIONS[emoId].label}`;
    // Género detectado (features.js → genre.js): con confianza suficiente decide la dirección pictórica
    // (paleta, pincel, figuras, subtítulos) y el movimiento; la emoción sigue aportando el ánimo.
    const genre = genreOf(summary);
    if (genre?.strong && SIGNAL_GENRES[genre.id]) {
      const gd = genreDirection(genre.id);
      direction = { ...direction, ...gd, title: base.title, genreId: genre.id };
      direction.interpretation = `Escucho ${GENRES[genre.id].label} ${GENRES[genre.id].emoji} con ${EMOTIONS[emoId].label.toLowerCase()}: ${summary.key}, ${summary.tempo} BPM. ${GENRES[genre.id].why}`;
      direction.feeling = `${GENRES[genre.id].emoji} ${GENRES[genre.id].label} · ${EMOTIONS[emoId].emoji} ${EMOTIONS[emoId].label}`;
    } else if (genre) direction.genreId = genre.id;
    // Movimiento SONORO del género (las épocas clásicas caen en la que sugiere la señal); MOVEMENTS[mv].paint pinta
    const genreMv = genre?.strong ? movementForGenre(genre.id, movementOfSummary(summary)) : null;
    const mvId = music.movement || genreMv || movementOfSummary(summary);
    Object.assign(direction, { movement: MOVEMENTS[mvId].paint, movementId: mvId, tonic: summary.tonic, tempo: summary.tempo });
    let source = 'Lectura de la señal (sin IA)';
    let aiFailed = false, fromAI = false;
    if ($('music-ai').checked && settings.canUseAI) {
      status('Claude está escuchando y decidiendo qué pintar…', 'busy');
      try {
        const d = await interpretMusic(summary, title);
        // Claude manda: su género (si lo dio) decide el movimiento sonoro; su movimiento pictórico, la época
        const aiEra = movementFromText(d.movement);
        const aiMv = (d.genre && movementForGenre(d.genre, aiEra)) || aiEra;
        const mv = music.movement || (MOVEMENTS[aiMv] ? aiMv : direction.movementId);
        direction = { ...direction, ...d, palette: d.palette.length === 5 ? d.palette : direction.palette, movement: MOVEMENTS[mv].paint, movementId: mv, genreId: GENRES[d.genre] ? d.genre : direction.genreId };
        source = `Interpretación de ${settings.model}`;
        fromAI = true;
      } catch (err) {
        aiFailed = true;
        status(`IA no disponible: ${describeError(err)}. Uso la lectura de la señal.`, 'error');
      }
    }
    if (gen !== music.gen) return;
    music.summary = summary;
    music.direction = direction;
    renderMusicReading(source, fromAI);
    setCanvasFormat(mCanvas, $('music-format').value);
    music.painter = new Painter(mCanvas, music.direction);
    music.painter.setPhysics($('music-physics').checked);
    setBusy(M_BUTTONS, false);
    if (!aiFailed) status(`Listo: «${direction.title}». Tocá «Pintar» para empezar.`);
  } catch (err) {
    if (gen === music.gen) status(`No pude analizar el audio: ${describeError(err)}`, 'error');
  } finally {
    if (gen === music.gen) btn.disabled = false;
  }
});

/** Género leído de la señal: { id, label, emoji, confidence, strong } o null si el análisis no lo trae. */
const GENRE_MIN_CONFIDENCE = 0.2; // por debajo, el género se muestra como «probable» y manda la emoción
function genreOf(x) {
  const raw = x?.genre;
  const g = typeof raw === 'string' ? { id: raw } : raw; // Claude puede darlo como id suelto
  if (!g || !GENRES[g.id]) return null;
  // Sin confianza (lectura de Claude): se muestra sin porcentaje y cuenta como firme
  const confidence = g.confidence == null ? null : Math.max(0, Math.min(1, num(g.confidence)));
  return { id: g.id, label: g.label || GENRES[g.id].label, emoji: GENRES[g.id].emoji || '🎵', confidence, strong: confidence == null || confidence >= GENRE_MIN_CONFIDENCE };
}
const genreChip = (g) => (g ? `<span title="Género detectado">${esc(g.emoji)} ${esc(g.label)}${g.confidence == null ? '' : ` · ${Math.round(g.confidence * 100)}%`}${g.strong ? '' : ' (probable)'}</span>` : '');

// ---------- Reportar lecturas generadas por IA (política de contenido generado por IA de Google Play) ----------
// Sin servidor: la persona escribe qué pasó y lo manda por correo (mailto) o lo copia.
let reportCtx = null;
function aiReportButton(getCtx) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ghost small ai-report';
  b.textContent = 'Reportar ⚑';
  b.setAttribute('aria-label', 'Reportar esta lectura generada por IA');
  b.addEventListener('click', () => {
    reportCtx = getCtx();
    $('report-text').value = '';
    $('report-to').textContent = `Se enviará a ${CONTACT_EMAIL} junto con la lectura reportada.`;
    $('report-dlg').showModal();
    $('report-text').focus();
  });
  return b;
}
function reportBody() {
  const c = reportCtx || {};
  const excerpt = String(c.text || '').slice(0, 1200);
  return `${$('report-text').value.trim() || '(sin comentario)'}\n\n---\nModo: ${c.what || ''}\nFuente: ${c.source || ''}\nTítulo: ${c.title || ''}\nLectura:\n${excerpt}`;
}
$('report-dlg').addEventListener('close', async () => {
  const dlgR = $('report-dlg');
  const subject = `Sinestesia · reporte de lectura de IA${reportCtx?.what ? ` (${reportCtx.what})` : ''}`;
  if (dlgR.returnValue === 'mail') {
    location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(reportBody())}`;
    status('Gracias por avisar. Se abrió tu app de correo con el reporte.');
  } else if (dlgR.returnValue === 'copy') {
    try { await navigator.clipboard.writeText(`Para: ${CONTACT_EMAIL}\nAsunto: ${subject}\n\n${reportBody()}`); status(`Reporte copiado. Pegalo en un correo a ${CONTACT_EMAIL}.`); }
    catch { status(`No pude copiar. Escribinos a ${CONTACT_EMAIL}.`, 'error'); }
  }
  dlgR.returnValue = '';
});

function renderMusicReading(source, fromAI = false) {
  const s = music.summary, d = music.direction;
  const el = $('music-reading');
  el.innerHTML = `
    <p class="chips"><span>${esc(s.key)}</span><span>${num(s.tempo)} BPM</span>${genreChip(genreOf(s))}<span>${esc(s.emotion.label)}</span><span>${Math.round(num(s.duration))} s</span><span>${esc(d.style)}</span></p>
    <h3>${esc(d.title)}</h3>
    <p class="feeling">${esc(d.feeling)}</p>
    <p>${esc(d.interpretation)}</p>
    <ul class="swatches" aria-label="Paleta de colores"></ul>
    <p class="src">${esc(source)} · ${d.movementId ? `${esc(MOVEMENTS[d.movementId].label)} · ` : ''}elementos: ${esc((d.elements || []).join(', '))}</p>`;
  const ul = el.querySelector('.swatches');
  for (const c of d.palette) {
    const li = document.createElement('li');
    const sw = document.createElement('i');
    sw.style.background = c; // asignación por DOM: nunca se interpreta como HTML/CSS arbitrario
    sw.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = c;
    li.append(sw, label);
    ul.append(li);
  }
  if (fromAI) el.append(aiReportButton(() => ({ what: 'Música → Pintura', source, title: d.title, text: `${d.feeling}\n${d.interpretation}` })));
  el.hidden = false;
  mCanvas.setAttribute('aria-label', `Pintura «${d.title}»`);
  $('music-desc').textContent = `${d.title}. ${d.feeling}. ${d.interpretation} Estilo ${d.style}. Elementos: ${(d.elements || []).join(', ')}.`;
}

$('music-format').addEventListener('change', () => {
  if (!music.direction || music.raf || music.busy) return;
  setCanvasFormat(mCanvas, $('music-format').value);
  music.painter = new Painter(mCanvas, music.direction);
  music.painter.setPhysics($('music-physics').checked);
});
// Física de la luz (se recuerda y se puede prender o apagar mientras pinta)
try { $('music-physics').checked = localStorage.getItem('sinestesia.physics') === '1'; } catch { /* sin almacenamiento */ }
$('music-physics').addEventListener('change', (e) => {
  try { localStorage.setItem('sinestesia.physics', e.target.checked ? '1' : '0'); } catch { /* sin almacenamiento */ }
  music.painter?.setPhysics(e.target.checked);
});

function connectMusic() {
  const c = ctx();
  if (!music.source) {
    music.source = c.createMediaElementSource(mAudio);
    music.stream = c.createMediaStreamDestination();
    music.source.connect(c.destination);
    music.source.connect(music.stream);
    music.live = new LiveAnalyzer(c, music.source);
  }
}

function stopLoop() { cancelAnimationFrame(music.raf); music.raf = 0; }

async function startMusic(record) {
  if (music.busy || music.raf || !music.painter) return;
  music.busy = music.starting = true;
  setBusy([...M_BUTTONS, 'music-analyze', 'music-format'], true);
  const gen = music.gen;
  try {
    connectMusic();
    music.painter.setDirection(music.direction);
    clearDownloads('music-downloads');
    mAudio.currentTime = 0;
    await mAudio.play();
    if (gen !== music.gen || !music.starting) {
      mAudio.pause();
      setBusy(['music-analyze', 'music-format'], false);
      setBusy(M_BUTTONS, !music.direction || gen !== music.gen);
      return;
    }
    if (record) music.rec = makeRecorder(mCanvas, music.stream.stream, { endCard: { title: music.direction?.title, cta: '¿Qué cuadro pinta tu canción?' } });
    $('music-stop').disabled = false;
    status(record ? 'Pintando y grabando…' : 'Pintando…', 'busy');
    const loop = () => {
      if (!mAudio.paused) {
        const fr = music.live.read();
        // el pincel y las figuras siguen al género (el de Claude si lo dio; si no, el de la señal)
        const gid = SIGNAL_GENRES[music.direction?.genreId] ? music.direction.genreId : music.summary?.genre?.id;
        if (gid) fr.genre = gid;
        paintStep(music.painter, fr, mAudio.currentTime / (mAudio.duration || 1));
      }
      music.raf = requestAnimationFrame(loop);
    };
    music.raf = requestAnimationFrame(loop);
  } catch (err) {
    music.rec?.dispose();
    music.rec = null;
    setBusy([...M_BUTTONS, 'music-analyze', 'music-format'], false);
    status(describeError(err), 'error');
  } finally {
    music.busy = music.starting = false;
  }
}

async function finishMusic(signed) {
  if (music.busy) return;
  music.busy = true;
  stopLoop();
  $('music-stop').disabled = true;
  try {
    if (signed) music.painter.sign();
    if (music.rec) {
      const rec = music.rec;
      music.rec = null;
      if (signed) await wait(1500); // la firma queda en el video
      const { blob, ext } = await rec.stop();
      addDownload('music-downloads', blob, `sinestesia-musica-${stamp()}.${ext}`, `Video ${ext.toUpperCase()}`);
    }
    pngDownload('music-downloads', mCanvas, 'pintura', music.direction?.title);
    if (signed) {
      const url = music.pieceId ? challengeUrl({ mode: 'musica', piece: music.pieceId }) : null;
      gallery.add({ canvas: mCanvas, title: music.direction?.title, mode: 'musica', url }); renderGallery(); requestPersistentStorage();
      offerPublish('music-downloads', mCanvas, { title: music.direction?.title, mode: 'musica', url, movement: music.direction?.movementId || '' });
    }
    status(signed ? `Cuadro terminado y firmado: «${music.direction?.title}».` : 'Detenido.');
  } finally {
    music.busy = false;
    setBusy(['music-analyze', 'music-format'], false);
    setBusy(M_BUTTONS, !music.direction);
  }
}
function stopMusic() {
  if (music.starting) { music.starting = false; mAudio.pause(); return; } // cancelar un arranque pendiente
  if (!music.raf) return;
  mAudio.pause();
  finishMusic(false);
}

$('music-paint').addEventListener('click', () => startMusic(false));
$('music-record').addEventListener('click', () => startMusic(true));
$('music-stop').addEventListener('click', stopMusic);
mAudio.addEventListener('ended', () => { if (music.raf) finishMusic(true); });

// =====================================================================
// PINTURA → MÚSICA
// =====================================================================
const paint = { gen: 0, img: null, comp: null, synth: null, tour: null, rec: null, busy: false };
const pCanvas = $('paint-canvas');
const P_BUTTONS = ['paint-play', 'paint-record'];

$('paint-file').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  markSelected('paint-library', null);
  $('paint-hint').value = '';
  paint.movement = null;
  paint.artSlug = null;
  $('paint-share').disabled = true;
  usePainting(() => loadImage(f), f.name);
});

for (const art of PAINTINGS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'art';
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = `<img src="${esc(art.thumb)}" alt="" loading="lazy" crossorigin="anonymous" /><span>${esc(art.title)}<br><em>${esc(art.author)}</em></span>`;
  b.addEventListener('click', () => {
    markSelected('paint-library', b);
    $('paint-hint').value = art.hint;
    paint.movement = art.movement;
    paint.artSlug = slug(art.title);
    $('paint-share').disabled = false;
    usePainting(() => loadImageUrl(art.src), `${art.title} (${art.author})`);
  });
  $('paint-library').append(b);
}

async function usePainting(load, name) {
  stopPaint();
  const gen = ++paint.gen;
  setBusy([...P_BUTTONS, 'paint-analyze'], true);
  status(`Cargando ${name}…`, 'busy');
  try {
    const img = await load();
    if (gen !== paint.gen) { if (img.dataset.url) URL.revokeObjectURL(img.dataset.url); return; }
    if (paint.img?.dataset.url) URL.revokeObjectURL(paint.img.dataset.url);
    paint.img = img;
    paint.comp = null;
    setCanvasFormat(pCanvas, $('paint-format').value);
    drawStill();
    $('paint-analyze').disabled = false;
    $('paint-reading').hidden = $('paint-scenes').hidden = true;
    pCanvas.setAttribute('aria-label', `Cuadro: ${name}`);
    $('paint-desc').textContent = 'Cuadro cargado. Tocá «Leer el cuadro» para obtener su descripción y su música.';
    status(`Obra lista: ${name}. Tocá «Leer el cuadro».`);
  } catch (err) {
    if (gen === paint.gen) status(describeError(err), 'error');
  }
}

function drawStill() {
  const g = pCanvas.getContext('2d');
  const { width: W, height: H } = pCanvas;
  const img = paint.img;
  g.fillStyle = '#0b0a09'; g.fillRect(0, 0, W, H);
  const k = Math.min(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}
$('paint-format').addEventListener('change', () => {
  if (paint.img && !paint.tour?.raf && !paint.busy) { setCanvasFormat(pCanvas, $('paint-format').value); drawStill(); }
});

$('paint-analyze').addEventListener('click', async () => {
  const gen = paint.gen;
  const btn = $('paint-analyze');
  btn.disabled = true;
  setBusy(P_BUTTONS, true);
  try {
    status('Mirando el cuadro…', 'busy');
    // Obra de la galería: lectura curada de lo que PASA en la escena (no solo sus colores)
    // las lecturas curadas (36 obras) se cargan al analizar, no en el arranque
    const curated = paint.artSlug && (await import('./library/readings.js')).READINGS[paint.artSlug];
    let comp = curated ? structuredClone(curated) : analyzePainting(paint.img);
    let source = curated ? 'Lectura de la escena: qué pasa en cada zona del cuadro' : 'Lectura de color, luz y bordes (sin IA)';
    let aiFailed = false, fromAI = false;
    if (!curated && $('paint-ai').checked && settings.canUseAI) {
      status('Claude está leyendo el cuadro y componiendo…', 'busy');
      try {
        comp = await readPainting(imageToBase64(paint.img), $('paint-hint').value.trim());
        source = `Lectura de ${settings.model}`;
        fromAI = true;
      } catch (err) {
        aiFailed = true;
        status(`IA no disponible: ${describeError(err)}. Uso la lectura intuitiva.`, 'error');
      }
    }
    if (gen !== paint.gen) return;
    // El género leído del cuadro (analyzePainting → comp.genre) solo vale para la lectura sin IA;
    // las obras curadas y la lectura de Claude traen su propia época.
    if (curated) { delete comp.genre; delete comp.era; }
    // época: la de la galería manda; si no, la de Claude; si no, la lectura sin IA (movimiento del género)
    comp.movement = movementFromText(paint.movement || '') || movementFromText(comp.movement || '') || 'romanticismo';
    comp.style = $('paint-style').value;
    paint.comp = comp;
    renderPaintReading(source, fromAI);
    setBusy(P_BUTTONS, false);
    if (!aiFailed) status(`Composición lista: «${comp.title}», ${comp.scenes.length} escenas.`);
  } catch (err) {
    if (gen === paint.gen) status(describeError(err), 'error');
  } finally {
    if (gen === paint.gen) btn.disabled = false;
  }
});

function renderPaintReading(source, fromAI = false) {
  const c = paint.comp;
  const el = $('paint-reading');
  el.innerHTML = `
    <p class="chips"><span>${esc(c.key)}</span><span class="bpm">${num(c.tempo)} BPM</span>${genreChip(genreOf(c))}${c.era && MOVEMENTS[c.era] ? `<span title="Época del cuadro">${esc(MOVEMENTS[c.era].emoji)} ${esc(MOVEMENTS[c.era].label)}</span>` : ''}<span>${esc(c.instrument)}</span><span>${num(c.scenes.length)} escenas</span></p>
    <h3>${esc(c.title)}</h3>
    <p>${esc(c.reading)}</p>
    <p class="src">${esc(source)}</p>`;
  if (fromAI) el.append(aiReportButton(() => ({ what: 'Pintura → Música', source, title: c.title, text: `${c.reading}\n${c.scenes.map((sc) => `${sc.name}: ${sc.description}`).join('\n')}` })));
  el.hidden = false;
  const ol = $('paint-scenes');
  ol.innerHTML = c.scenes.map((s) => `<li><strong>${esc(s.name)}</strong> — ${esc(s.description)}<br><code>${(s.chords || []).map(esc).join(' · ')}</code> <em>${esc(s.mood)}</em></li>`).join('');
  ol.hidden = false;
  $('paint-movement').value = c.movement;
  $('paint-movement-field').hidden = false;
  $('paint-desc').textContent = `${c.title}. ${c.reading} Escenas: ${c.scenes.map((s) => `${s.name}: ${s.description}`).join('. ')}.`;
}

// La obra te habla: narración con la voz del navegador (no entra en el video grabado)
const voiceOn = () => narrator.supported() && $('paint-voice')?.checked;
// Silenciar la voz en cualquier momento (también a mitad del recorrido): botón 🔊/🔇 y casilla sincronizados
function setVoice(on) {
  $('paint-voice').checked = on;
  const b = $('paint-voice-btn');
  b.setAttribute('aria-pressed', String(on));
  b.textContent = on ? '🔊 Voz' : '🔇 Voz';
  if (!on) narrator.stop();
  try { localStorage.setItem('sinestesia.voice', on ? '1' : '0'); } catch { /* sin almacenamiento */ }
}
if (!narrator.supported()) $('paint-voice-field').hidden = $('paint-voice-btn').hidden = true;
else {
  let saved = null;
  try { saved = localStorage.getItem('sinestesia.voice'); } catch { /* nada */ }
  setVoice(saved !== '0');
  $('paint-voice').addEventListener('change', (e) => setVoice(e.target.checked));
  $('paint-voice-btn').addEventListener('click', () => setVoice(!$('paint-voice').checked));
}

async function startPaint(record) {
  if (!paint.img || !paint.comp || paint.tour?.raf || paint.busy) return;
  const c = ctx();
  if (!paint.tour) { const { Tour } = await import('./compose/tour.js'); paint.tour ||= new Tour(pCanvas, c); }
  setBusy([...P_BUTTONS, 'paint-analyze', 'paint-format'], true);
  clearDownloads('paint-downloads');
  setCanvasFormat(pCanvas, $('paint-format').value);
  const items = [...$('paint-scenes').children];
  const gen = paint.gen;
  try {
    if (paint.prepared !== paint.comp) {
      status('La orquesta está ensayando la música del cuadro…', 'busy');
      const plan = await paint.tour.prepare(paint.comp, (d, n) => status(`Afinando la orquesta (${MOVEMENTS[paint.comp.movement]?.label || ''}): ${d}/${n} notas grabadas…`, 'busy'), paint.img);
      paint.prepared = paint.comp;
      // El recorrido toca al tempo del género/época, no al del análisis: la lectura muestra el que suena
      const bpmChip = $('paint-reading').querySelector('.bpm');
      if (bpmChip && Number.isFinite(plan?.score?.tempo)) bpmChip.textContent = `${Math.round(plan.score.tempo)} BPM`;
      if (gen !== paint.gen) { setBusy(['paint-format'], false); return; }
    }
    paint.tour.play(paint.img, paint.comp, {
      onScene: (i, sc) => {
        if (voiceOn() && sc) narrator.say(`${sc.name}. ${sc.description}`);
        items.forEach((li, k) => {
          li.classList.toggle('active', k === i);
          if (k === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        });
        if (sc) $('paint-desc').textContent = `Escena ${i + 1} de ${items.length}: ${sc.name}. ${sc.description}`;
      },
      onEnd: () => { narrator.stop(); if (gen === paint.gen) finishPaint(true); },
    });
    // introducción breve (título y primera frase de la lectura): termina antes de la primera escena
    if (voiceOn()) narrator.say(`${paint.comp.title}. ${String(paint.comp.reading || '').split(/(?<=[.!?])\s/)[0]}`);
    if (record) paint.rec = makeRecorder(pCanvas, paint.tour.stream.stream, { endCard: { title: paint.comp?.title, cta: '¿Cómo suena tu cuadro favorito?' } });
    $('paint-stop').disabled = false;
    status(record ? 'Recorriendo y grabando…' : 'Recorriendo el cuadro…', 'busy');
  } catch (err) {
    paint.tour.stop();
    paint.rec?.dispose();
    paint.rec = null;
    setBusy([...P_BUTTONS, 'paint-analyze', 'paint-format'], false);
    status(describeError(err), 'error');
  }
}
async function finishPaint(done) {
  if (paint.busy) return;
  paint.busy = true;
  $('paint-stop').disabled = true;
  try {
    if (paint.rec) {
      const rec = paint.rec;
      paint.rec = null;
      const { blob, ext } = await rec.stop();
      addDownload('paint-downloads', blob, `sinestesia-cuadro-${stamp()}.${ext}`, `Video ${ext.toUpperCase()}`);
    }
    if (done && paint.comp) {
      const url = paint.artSlug ? challengeUrl({ mode: 'cuadro', art: paint.artSlug, movement: paint.comp.movement }) : null;
      gallery.add({ canvas: pCanvas, title: paint.comp.title, mode: 'cuadro', url }); renderGallery(); requestPersistentStorage();
      offerPublish('paint-downloads', pCanvas, { title: paint.comp.title, mode: 'cuadro', url, movement: paint.comp.movement || '' });
    }
    status(done ? 'Fin del recorrido.' : 'Detenido.');
  } finally {
    paint.busy = false;
    setBusy(['paint-analyze', 'paint-format'], !paint.img);
    setBusy(P_BUTTONS, !paint.comp);
  }
}
function stopPaint() {
  narrator.stop();
  if (!paint.tour?.raf) return;
  paint.tour.stop();
  finishPaint(false);
}
$('paint-style').addEventListener('change', () => {
  const v = $('paint-style').value;
  try { localStorage.setItem('sinestesia.style', v); } catch { /* sin almacenamiento */ }
  if (paint.comp) { paint.comp = { ...paint.comp, style: v }; status(`Estilo: ${$('paint-style').selectedOptions[0].text}. Tocá «Recorrer y tocar».`); }
});
$('paint-movement').addEventListener('change', () => { if (paint.comp) { paint.comp = { ...paint.comp, movement: $('paint-movement').value }; status(`Época: ${MOVEMENTS[paint.comp.movement].label}. Tocá «Recorrer y tocar».`); } });
$('paint-play').addEventListener('click', () => startPaint(false));
$('paint-record').addEventListener('click', () => startPaint(true));
$('paint-stop').addEventListener('click', stopPaint);

// =====================================================================
// EN VIVO (MICRÓFONO): notas cantadas, color, afinación, BPM e intensidad
// =====================================================================
// Meditar y Clima se cargan la primera vez que se abre su pestaña (no pesan en el arranque)
// (declaraciones de función: selectTab puede llamarla desde cualquier punto del arranque)
function loadPanel(id) {
  const load = {
    'tab-medit': () => import('./ui/meditate.js').then((m) => m.initMeditate({ getContext: ctx, status, addDownload, Recorder, setCanvasFormat })),
    'tab-clima': () => import('./ui/climate.js').then((m) => m.initClimate(climateOpts)),
  }[id];
  loadPanel.done ||= new Set();
  if (!load || loadPanel.done.has(id)) return;
  loadPanel.done.add(id);
  // en la vuelta siguiente: climateOpts ya está definido aunque la pestaña se abra durante el arranque
  Promise.resolve().then(load).catch(() => { loadPanel.done.delete(id); status('No pude cargar esta sección. Revisa la conexión.', 'error'); });
}
// Con la app ya abierta y en reposo se bajan estas partes, para que queden en caché y funcionen sin conexión
const idle = window.requestIdleCallback || ((f) => setTimeout(f, 4000));
window.addEventListener('load', () => idle(() => {
  Promise.allSettled([import('./compose/tour.js'), import('./ui/meditate.js'), import('./ui/climate.js'), import('./library/readings.js')]);
}), { once: true });
const climateOpts = ({
  status,
  // un mes del clima se escucha y se pinta con todo el modo Emoción (video, compartir, galería)
  play: (r) => {
    selectTab($('tab-emotion'));
    selectEmotion(r.emotion);
    startEmotion(false, { preset: r });
  },
});
initLive({
  getContext: ctx, status, addDownload, pngDownload, setCanvasFormat, Painter, Recorder, heuristicDirection, STYLE_NAMES,
  noteColor, chromaColor, rgbCss, NOTE_NAMES_ES,
});

// Lienzo inicial decorativo
for (const cv of [mCanvas, eCanvas]) {
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, cv.width, cv.height);
  gr.addColorStop(0, '#1b1712'); gr.addColorStop(1, '#2a2119');
  g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
}

// =====================================================================
// CRECIMIENTO: retos por enlace, reto del día, compartir y galería
// =====================================================================
function emotionChallengeUrl() {
  return challengeUrl({
    mode: 'emocion', emotion: emo.id, movement: $('emo-movement').value || undefined,
    intensity: Number($('emo-intensity').value), seconds: Number($('emo-seconds').value), format: $('emo-format').value,
    from: userName() || undefined,
  });
}
async function share(url, title) {
  const r = await shareLink({ url, title: 'Sinestesia', text: `${title} · ¿Te animás?` });
  if (r === 'copied') status('Enlace del reto copiado. Pegalo en tu bio, en un comentario o en un mensaje.');
  else if (r === 'failed') status(`Copiá este enlace: ${url}`, 'error');
}
$('emo-share').addEventListener('click', () => {
  const mv = $('emo-movement').value;
  share(emotionChallengeUrl(), `${EMOTIONS[emo.id].emoji} ${EMOTIONS[emo.id].label}${mv ? ` · ${MOVEMENTS[mv].label}` : ''}`);
});
$('paint-share').addEventListener('click', () => {
  if (!paint.artSlug) return;
  const mv = $('paint-movement').value || paint.movement;
  share(challengeUrl({ mode: 'cuadro', art: paint.artSlug, movement: mv, format: $('paint-format').value }), `Así suena «${paint.comp?.title || paint.artSlug}»`);
});
$('music-share').addEventListener('click', () => {
  if (!music.pieceId) return;
  const piece = MUSIC.find((p) => p.id === music.pieceId);
  share(challengeUrl({ mode: 'musica', piece: music.pieceId }), `Si «${piece?.title}» fuera un cuadro`);
});

const waitFor = async (fn, ms = 20000) => { const t0 = performance.now(); while (!fn() && performance.now() - t0 < ms) await wait(150); return fn(); };

/** Prepara la app para un reto (enlace, reto del día o galería). Con autoplay arranca solo. */
async function applyChallenge(c, { autoplay = false } = {}) {
  if (!c) return;
  if (c.mode === 'emocion') {
    if (EMOTIONS[c.emotion]) selectEmotion(c.emotion);
    const mv = resolveEra(c.movement);
    if (mv) { $('emo-movement').value = mv; syncEraChips(true); }
    if (c.intensity) { $('emo-intensity').value = c.intensity; $('emo-int-out').textContent = `${Math.round(c.intensity * 100)}%`; }
    if (c.seconds && [...$('emo-seconds').options].some((o) => Number(o.value) === c.seconds)) $('emo-seconds').value = String(c.seconds);
    if (c.format) $('emo-format').value = c.format;
    renderEmotionNotes();
    $('top').scrollIntoView({ behavior: 'auto' });
    const e = EMOTIONS[emo.id];
    if (autoplay) { startEmotion(false); return; }
    status(`Reto: ${e.emoji} ${e.label}${mv ? ` · ${MOVEMENTS[mv].label}` : ''}. Tocá «Pintar lo que siento».`);
    $('emo-play').focus();
    return;
  }
  const tab = $(tabForMode(c.mode));
  if (tab) selectTab(tab);
  $('main').scrollIntoView({ behavior: 'auto' });
  if (c.mode === 'emocion') {
    // la emoción ya quedó elegida arriba
  } else if (c.mode === 'cuadro') {
    const idx = PAINTINGS.findIndex((a) => slug(a.title) === c.art);
    if (idx < 0) { status('No encontré esa obra; elegí una de la galería.'); return; }
    if (c.format) $('paint-format').value = c.format;
    [...$('paint-library').children][idx].click();
    if (resolveEra(c.movement)) paint.movement = resolveEra(c.movement);
    await waitFor(() => !$('paint-analyze').disabled);
    $('paint-analyze').click();
    await waitFor(() => !$('paint-play').disabled);
    if (autoplay && !$('paint-play').disabled) { $('paint-play').click(); return; }
    status(`Reto: así suena «${PAINTINGS[idx].title}». Tocá «Recorrer y tocar».`);
    $('paint-play').focus();
  } else if (c.mode === 'musica') {
    const idx = MUSIC.findIndex((p) => p.id === c.piece);
    if (idx < 0) { status('No encontré esa pieza; elegí una de la biblioteca.'); return; }
    [...$('music-library').children][idx].click();
    await waitFor(() => !$('music-analyze').disabled, 40000);
    if (autoplay && !$('music-analyze').disabled) {
      $('music-analyze').click();
      if (await waitFor(() => !$('music-paint').disabled, 40000)) $('music-paint').click();
      return;
    }
    status(`Reto: ¿qué cuadro pinta «${MUSIC[idx].title}»? Tocá «Escuchar e interpretar».`);
    $('music-analyze').focus();
  }
}

// Reto del día en la portada
const daily = dailyChallenge({ EMOTION_IDS, MOVEMENT_IDS, PAINTINGS });
{
  let what;
  if (daily.mode === 'emocion') {
    const e = EMOTIONS[daily.emotion], m = MOVEMENTS[daily.movement];
    what = `${e.emoji} ${e.label} · ${m.label} ${m.emoji}: compón y pinta la emoción de hoy.`;
  } else {
    const art = PAINTINGS.find((a) => slug(a.title) === daily.art);
    what = `🖼️ ¿Cómo suena «${art.title}» (${art.author})? Escuchala en su época.`;
  }
  $('daily').querySelector('.daily-what').textContent = what;
  $('daily').hidden = false;
  $('daily-go').addEventListener('click', () => { ctx(); applyChallenge(daily, { autoplay: true }); });
  $('daily-share').addEventListener('click', () => share(challengeUrl(daily), `Reto del día de Sinestesia: ${what}`));
}

// Galería personal
function renderGallery() {
  const items = gallery.list();
  $('gallery').hidden = !items.length;
  const ul = $('gallery-list');
  ul.innerHTML = '';
  const fmt = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });
  for (const it of items) {
    const li = document.createElement('li');
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'g-open';
    const img = document.createElement('img');
    img.src = it.thumb; img.alt = '';
    const t = document.createElement('span'); t.className = 'g-t'; t.textContent = it.title;
    const d = document.createElement('span'); d.className = 'g-d'; d.textContent = fmt.format(new Date(it.date));
    open.append(img, t, d);
    open.setAttribute('aria-label', `${it.title}${it.url ? ', repetir el reto' : ''}`);
    open.addEventListener('click', () => { if (it.url) applyChallenge(readChallenge(new URL(it.url).search)); else status('Esta creación venía de un archivo tuyo; volvé a subirlo para repetirla.'); });
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'g-del'; del.textContent = '✕';
    del.setAttribute('aria-label', `Quitar «${it.title}» de la galería`);
    del.addEventListener('click', () => { gallery.remove(it.id); renderGallery(); });
    li.append(open, del);
    ul.append(li);
  }
}
renderGallery();

// Si se abrió con un enlace de reto: el cuadro ya se pinta y un solo toque lo hace sonar
// (los navegadores exigen un gesto para el audio).
// Acceso directo (manifest / app de Android): solo ?modo=… → abre esa pestaña y nada más.
// Sin «Tocá para empezar», sin sonido y, en «vivo», sin encender el micrófono: lo activa la persona.
const shortcut = bareMode();
if (shortcut && shortcut !== 'emocion') { // «emocion» es la portada: ya está a la vista
  selectTab($(tabForMode(shortcut)));
  $('main').scrollIntoView({ behavior: 'auto' });
}
const incoming = shortcut ? null : readChallenge();
startIdle(incoming?.mode === 'emocion' && EMOTIONS[incoming.emotion] ? incoming.emotion : EMOTION_IDS[Math.floor(Math.random() * EMOTION_IDS.length)]);
if (incoming) {
  const tap = $('tap-start');
  const e = EMOTIONS[incoming.emotion];
  const from = incoming.from ? `${incoming.from} te mandó ` : 'Te mandaron ';
  const era = incoming.mode === 'emocion' ? resolveEra(incoming.movement) : undefined;
  if (era) { $('emo-movement').value = era; syncEraChips(); } // la época del reto ya queda marcada
  tap.querySelector('.tap-what').textContent = incoming.mode === 'emocion' && e
    ? `${from}su ${e.label.toLowerCase()} ${e.emoji}${era ? ` en ${MOVEMENTS[era].label} ${MOVEMENTS[era].emoji}` : ''}`
    : incoming.mode === 'cuadro' ? `${from}un cuadro que canta 🖼️` : incoming.mode === 'musica' ? `${from}una música que pinta ♪` : `${from}un reto`;
  tap.hidden = false;
  tap.addEventListener('click', () => { tap.hidden = true; ctx(); applyChallenge(incoming, { autoplay: true }); }, { once: true });
  tap.focus();
}

// =====================================================================
// SERVIDOR (opcional): IA sin clave propia, galería de la comunidad y Pro
// Solo se activa si la app se compiló con VITE_API_BASE; si no, nada de esto aparece.
// =====================================================================
const server = { gallery: false, next: null };

/** Botón «Publicar en la comunidad» junto a las descargas de una creación. */
function offerPublish(containerId, canvas, meta) {
  if (!server.gallery) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'dl publish';
  b.textContent = 'Publicar en la comunidad ✦';
  b.addEventListener('click', async () => {
    // Primera publicación: aceptar los términos (contenido generado por usuarios)
    if (!terms.accepted()) {
      if (!(await askTerms())) return;
      terms.accept();
    }
    b.disabled = true;
    b.textContent = 'Publicando…';
    try {
      await api.publish({ ...meta, title: meta.title || 'Sin título', url: meta.url || '', image: publishImage(canvas) });
      b.textContent = 'Publicado en la comunidad ✓';
      status('¡Listo! Tu obra ya está en la galería de la comunidad.');
      loadCommunity();
    } catch (err) {
      b.disabled = false;
      b.textContent = 'Publicar en la comunidad ✦';
      status(err.message, 'error');
    }
  }, { once: false });
  $(containerId).append(b);
}

/** Diálogo «Antes de publicar»: resuelve true si la persona toca «Acepto y publico». */
function askTerms() {
  const d = $('terms-dlg');
  return new Promise((resolve) => {
    d.addEventListener('close', () => { resolve(d.returnValue === 'accept'); d.returnValue = ''; }, { once: true });
    d.showModal();
  });
}

function communityCard(it) {
  const li = document.createElement('li');
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'g-open';
  const img = document.createElement('img');
  img.src = apiUrl(it.image); img.alt = ''; img.loading = 'lazy'; img.crossOrigin = 'anonymous';
  const t = document.createElement('span'); t.className = 'g-t'; t.textContent = it.title;
  const d = document.createElement('span'); d.className = 'g-d';
  d.textContent = new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(new Date(it.created));
  open.append(img, t, d);
  let challenge = null;
  try { const u = new URL(it.url); if (u.origin === location.origin) challenge = readChallenge(u.search); } catch { /* sin enlace */ }
  open.setAttribute('aria-label', `${it.title}${challenge ? ', hacer el mismo reto' : ''}`);
  open.addEventListener('click', () => { if (challenge) { ctx(); applyChallenge(challenge, { autoplay: true }); } else status('Esta obra no trae un reto para repetir.'); });
  const bar = document.createElement('div');
  bar.className = 'g-bar';
  const like = document.createElement('button');
  like.type = 'button'; like.className = 'g-like';
  like.textContent = `♥ ${it.likes}`;
  like.setAttribute('aria-label', `Me gusta (${it.likes})`);
  like.addEventListener('click', async () => {
    like.disabled = true;
    try { const r = await api.vote(it.id, 'like'); like.textContent = `♥ ${r.likes}`; like.setAttribute('aria-label', `Me gusta (${r.likes})`); } catch (err) { status(err.message, 'error'); like.disabled = false; }
  });
  const rep = document.createElement('button');
  rep.type = 'button'; rep.className = 'g-report'; rep.textContent = 'Denunciar';
  rep.setAttribute('aria-label', `Denunciar «${it.title}»`);
  rep.addEventListener('click', async () => {
    if (!confirm('¿Denunciar esta obra por contenido inapropiado? Con varias denuncias se oculta.')) return;
    try { await api.vote(it.id, 'report'); li.remove(); status('Gracias. La revisaremos.'); } catch (err) { status(err.message, 'error'); }
  });
  const hide = document.createElement('button');
  hide.type = 'button'; hide.className = 'g-hide'; hide.textContent = 'Ocultar';
  hide.setAttribute('aria-label', `Ocultar esta obra («${it.title}») en este dispositivo`);
  hide.addEventListener('click', () => {
    hiddenWorks.add(it.id);
    li.remove();
    if (!$('community-list').children.length) $('community').hidden = true;
    status('Obra oculta. No la vas a ver más en este dispositivo.');
  });
  const acts = document.createElement('span');
  acts.className = 'g-acts';
  acts.append(hide, rep);
  bar.append(like, acts);
  li.append(open, bar);
  return li;
}

async function loadCommunity(more = false) {
  if (!server.gallery) return;
  try {
    const data = await api.gallery(more ? server.next : undefined);
    const ul = $('community-list');
    if (!more) ul.innerHTML = '';
    data.items.filter((it) => !hiddenWorks.has(it.id)).forEach((it) => ul.append(communityCard(it)));
    server.next = data.next;
    $('community-more').hidden = !data.next;
    $('community').hidden = !ul.children.length;
  } catch { /* la galería es un extra: si falla, no molesta */ }
}
$('community-more').addEventListener('click', () => loadCommunity(true));

function renderPro() {
  const b = $('btn-pro');
  b.textContent = pro ? '✦ Pro' : '✦ Hazte Pro';
  b.setAttribute('aria-label', pro ? 'Pro activo' : 'Hazte Pro: sin marca de agua y más interpretaciones con IA');
}
$('btn-pro').addEventListener('click', async () => {
  // En la app de Google Play no se vende nada fuera de Play Billing (y no se dirige a comprar en la web)
  if (!canSellDigitalGoods()) return;
  if (pro) { status('Tenés Pro activo: videos sin marca de agua y más interpretaciones con IA. ¡Gracias!'); return; }
  const b = $('btn-pro');
  b.disabled = true;
  try {
    const { url } = await api.checkout(location.pathname);
    if (url && new URL(url).origin === 'https://checkout.stripe.com') location.assign(url);
    else throw new Error('No pude abrir la página de pago.');
  } catch (err) {
    status(err.message, 'error');
  } finally {
    b.disabled = false;
  }
});

if (apiEnabled()) {
  (async () => {
    // Vuelta desde Stripe: ?pro=ok&session_id=cs_… → licencia en este dispositivo
    const q = new URLSearchParams(location.search);
    if (q.get('pro')) {
      const sid = q.get('session_id');
      q.delete('pro'); q.delete('session_id');
      history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}${location.hash}`);
      if (sid) {
        try { const r = await api.claim(sid); license.set(r.license); status('¡Bienvenido a Pro! Ya no hay marca de agua y tenés más IA.'); } catch (err) { status(err.message, 'error'); }
      } else status('Pago cancelado. Podés seguir usando Sinestesia gratis.');
    }
    const h = await health();
    settings.serverAI = !!h.ai;
    syncAiToggles();
    server.gallery = !!h.gallery;
    if (h.gallery) loadCommunity();
    if (h.pro || license.get()) {
      pro = await proActive(); // una licencia ya comprada sigue valiendo también en la app de Play
      renderPro();
      // En la app de Google Play (TWA) el botón no aparece: ni compra ni enlaces para comprar fuera
      $('btn-pro').hidden = !canSellDigitalGoods();
    }
  })();
}

// ---------- Limpieza al cerrar o recargar la pestaña: nodos de audio, animaciones, grabadores y URLs ----------
window.addEventListener('pagehide', (ev) => {
  if (ev.persisted) { audioCtx?.suspend?.().catch(() => {}); return; } // bfcache: la página puede volver tal cual
  stopIdle();
  cancelAnimationFrame(emo.raf); cancelAnimationFrame(emo.preRaf);
  stopLoop();
  emo.stream?.stop(); emo.rec?.dispose();
  music.rec?.dispose(); paint.rec?.dispose();
  paint.tour?.stop();
  mAudio.pause();
  for (const id of ['emo-downloads', 'music-downloads', 'paint-downloads']) clearDownloads(id);
  if (mAudio.src) URL.revokeObjectURL(mAudio.src);
  audioCtx?.close?.().catch(() => {});
  audioCtx = null;
});

// ---------- PWA ----------
if (import.meta.env.PROD) registerServiceWorker(toast);

/**
 * Almacenamiento persistente (las muestras, las obras y la galería no se borran solas si falta espacio).
 * No intrusivo: se pide una sola vez, y solo con la app instalada o cuando el usuario ya guardó su
 * primer cuadro (en Chrome se concede sin preguntar; Firefox muestra un aviso, por eso esperamos ese momento).
 */
let persistAsked = false;
async function requestPersistentStorage() {
  if (persistAsked || !navigator.storage?.persist) return;
  persistAsked = true;
  try {
    if (await navigator.storage.persisted()) return;
    const ok = await navigator.storage.persist();
    if (!ok) console.info('[sinestesia] el navegador no concedió almacenamiento persistente (las cachés pueden liberarse si falta espacio).');
  } catch { /* navegadores sin Storage API completa: seguimos igual */ }
}
if (import.meta.env.PROD && window.matchMedia?.('(display-mode: standalone)').matches) window.addEventListener('load', () => requestPersistentStorage(), { once: true });
