import { analyzeBuffer, LiveAnalyzer } from './audio/features.js';
import { Painter, STYLE_NAMES } from './paint/painter.js';
import { heuristicDirection } from './paint/direction.js';
import { loadImage, loadImageUrl, imageToBase64, analyzePainting } from './compose/image.js';
import { MUSIC, renderPiece } from './library/music.js';
import { PAINTINGS } from './library/paintings.js';
import { Tour } from './compose/tour.js';
import { EMOTIONS, EMOTION_IDS, describeEmotion, emotionSections, compose, emotionDirection, emotionOfSummary } from './compose/emotion.js';
import { renderScore } from './audio/render.js';
import './ui/hero.js';
import { Recorder } from './recorder.js';
import { settings, MODELS, interpretMusic, readPainting, describeError } from './ai/claude.js';

const $ = (id) => document.getElementById(id);
const FORMATS = { h: [1280, 720], v: [720, 1280], s: [1080, 1080] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Utilidades de interfaz ----------
let statusTimer;
/** info: desaparece a los 6 s · busy: persiste · error: persiste y se anuncia como alerta */
function status(msg, kind = 'info') {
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
  canvas.toBlob((b) => b && addDownload(containerId, b, `sinestesia-${mode}-${stamp()}.png`, `Cuadro PNG${title ? ` «${title}»` : ''}`), 'image/png');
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

// ---------- Ajustes de IA ----------
const dlg = $('settings');
$('api-model').innerHTML = MODELS.map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('');
$('btn-settings').addEventListener('click', () => {
  $('api-key').value = ''; // nunca se vuelve a mostrar la clave guardada
  $('api-key').placeholder = settings.hasKey ? 'Clave guardada (escribe otra para reemplazarla)' : 'sk-ant-…';
  $('api-model').value = settings.model;
  $('api-remember').checked = settings.remember;
  dlg.showModal();
});
dlg.addEventListener('close', () => {
  if (dlg.returnValue === 'save') {
    const typed = $('api-key').value.trim();
    settings.setApiKey(typed || settings.apiKey, $('api-remember').checked);
    settings.model = $('api-model').value;
    status(settings.hasKey ? 'Ajustes guardados.' : 'Sin clave: se usará el análisis sin IA.');
  }
  if (dlg.returnValue === 'clear') { settings.setApiKey('', false); status('Clave borrada.'); }
  syncAiToggles();
  $('btn-settings').focus();
});
function syncAiToggles() {
  for (const id of ['music-ai', 'paint-ai']) {
    $(id).disabled = !settings.hasKey;
    $(id).checked = settings.hasKey;
    $(`${id}-note`).hidden = settings.hasKey;
  }
}
syncAiToggles();

// =====================================================================
// EMOCIÓN → MÚSICA + PINTURA
// =====================================================================
const INST_ES = {
  piano: 'piano', strings: 'cuerdas', violin: 'violín', cello: 'violonchelo', contrabass: 'contrabajo', pizzicato: 'pizzicato',
  brass: 'metales', horn: 'trompa', choir: 'coro', flute: 'flauta', harp: 'arpa', harpsichord: 'clave', celesta: 'celesta',
  organ: 'órgano', synthpad: 'pad', synthlead: 'sinte', subbass: 'subgrave', guitar: 'guitarra', epiano: 'piano eléctrico',
};
const emo = { id: 'tristeza', gen: 0, painter: null, src: null, raf: 0, rec: null, busy: false, out: null, dest: null, live: null, score: null };
const eCanvas = $('emo-canvas');
const E_BUTTONS = ['emo-play', 'emo-record'];

function renderEmotionNotes() {
  const d = describeEmotion(emo.id);
  const chip = (x) => `<span>${esc(x)}</span>`;
  $('emo-notes').style.setProperty('--emo', d.color);
  $('emo-notes').innerHTML = `
    <header><span class="emo-big" aria-hidden="true">${d.emoji}</span><div><h3>Las notas de la ${esc(d.label.toLowerCase())}</h3><p>${esc(d.key)} · ${esc(d.tempo)}</p></div></header>
    <dl>
      <dt>Escala</dt><dd class="chips">${d.scale.map(chip).join('')}</dd>
      <dt>Intervalos firma</dt><dd class="chips">${d.intervals.map(chip).join('')}</dd>
      <dt>Acordes</dt><dd class="chips mono">${d.chords.map(chip).join('')}${d.chords2.length ? `<span class="arrow" aria-label="y después">→</span>${d.chords2.map(chip).join('')}` : ''}</dd>
      <dt>Orquesta</dt><dd class="chips">${d.instruments.map((i) => chip(INST_ES[i] || i)).join('')}</dd>
    </dl>
    <p class="why">${esc(d.why)}</p>`;
}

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
  b.addEventListener('click', () => selectEmotion(id, b));
  b.addEventListener('keydown', (ev) => {
    const all = [...$('emo-wheel').children];
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!k) return;
    ev.preventDefault();
    const nb = all[(i + k + all.length) % all.length];
    nb.click(); nb.focus();
  });
  $('emo-wheel').append(b);
});
function selectEmotion(id, btn) {
  if (emo.raf || emo.busy) return;
  emo.id = id;
  [...$('emo-wheel').children].forEach((x) => { const on = x === btn; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
  document.documentElement.style.setProperty('--accent-emo', EMOTIONS[id].color);
  renderEmotionNotes();
}
$('emo-intensity').addEventListener('input', () => { $('emo-int-out').textContent = `${Math.round($('emo-intensity').value * 100)}%`; });
renderEmotionNotes();
document.documentElement.style.setProperty('--accent-emo', EMOTIONS[emo.id].color);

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

async function startEmotion(record) {
  if (emo.busy || emo.raf) return;
  emo.busy = true;
  const gen = ++emo.gen;
  setBusy([...E_BUTTONS, 'emo-format', 'emo-seconds'], true);
  clearDownloads('emo-downloads');
  const id = emo.id;
  const e = EMOTIONS[id];
  try {
    const intensity = Number($('emo-intensity').value);
    const seed = (Date.now() / 1000) | 0;
    status(`Componiendo ${e.label.toLowerCase()} para orquesta…`, 'busy');
    const { tempo, sections } = emotionSections(id, { intensity, seconds: Number($('emo-seconds').value), seed });
    const score = compose({ emotion: id, sections, tempo, seed });
    const buffer = await renderScore(score);
    if (gen !== emo.gen) return;
    const c = emotionGraph();
    setCanvasFormat(eCanvas, $('emo-format').value);
    const dir = emotionDirection(id, intensity);
    emo.painter = new Painter(eCanvas, dir);
    eCanvas.setAttribute('aria-label', `Pintura: ${dir.title}`);
    $('emo-desc').textContent = `${dir.title}. ${dir.interpretation}`;
    emo.score = score;
    if (record) emo.rec = new Recorder(eCanvas, emo.dest.stream); // si falla, no llega a sonar
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(emo.out);
    const start = c.currentTime + 0.1;
    src.start(start);
    emo.src = src;
    $('emo-stop').disabled = false;
    status(`${e.emoji} ${e.label}: ${describeEmotion(id).key}, ${tempo} BPM. ${record ? 'Grabando…' : 'Pintando…'}`, 'busy');
    const nowEl = $('emo-now');
    nowEl.classList.add('on');
    const loop = () => {
      const t = c.currentTime - start;
      const p = t / buffer.duration;
      if (p >= 1) { finishEmotion(true); return; }
      emo.painter.step(emo.live.read(), Math.max(0, p));
      const sec = score.timeline.find((x) => t >= x.t && t < x.t + x.dur);
      if (sec) {
        nowEl.querySelector('.chord').textContent = sec.name;
        nowEl.querySelector('i').style.width = `${Math.round(sec.level * 100)}%`;
      }
      emo.raf = requestAnimationFrame(loop);
    };
    emo.raf = requestAnimationFrame(loop);
  } catch (err) {
    try { emo.src?.stop(); } catch { /* nada sonando */ }
    emo.src = null;
    emo.rec = null;
    status(`No pude componer: ${describeError(err)}`, 'error');
    setBusy([...E_BUTTONS, 'emo-format', 'emo-seconds'], false);
  } finally {
    emo.busy = false;
  }
}

async function finishEmotion(signed) {
  if (emo.busy) return;
  emo.busy = true;
  cancelAnimationFrame(emo.raf);
  emo.raf = 0;
  $('emo-stop').disabled = true;
  $('emo-now').classList.remove('on');
  try {
    try { emo.src?.stop(); } catch { /* ya terminó */ }
    emo.src = null;
    if (signed) emo.painter?.sign();
    if (emo.rec) {
      const rec = emo.rec;
      emo.rec = null;
      if (signed) await wait(1500);
      const { blob, ext } = await rec.stop();
      addDownload('emo-downloads', blob, `sinestesia-${emo.id}-${stamp()}.${ext}`, `Video ${ext.toUpperCase()}`);
    }
    if (emo.painter) pngDownload('emo-downloads', eCanvas, emo.id, emo.painter.dir.title);
    status(signed ? `Listo: «${emo.painter?.dir.title}». Descárgalo o compártelo.` : 'Detenido.');
  } finally {
    emo.busy = false;
    setBusy([...E_BUTTONS, 'emo-format', 'emo-seconds'], false);
  }
}
$('emo-play').addEventListener('click', () => startEmotion(false));
$('emo-record').addEventListener('click', () => startEmotion(true));
$('emo-stop').addEventListener('click', () => { if (emo.raf) finishEmotion(false); });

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
  status(`Canción lista: ${title || f.name}. Pulsa «Escuchar e interpretar».`);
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
      const file = await renderPiece(piece);
      const title = piece.author.startsWith('Original') ? `${piece.title} (${piece.genre}, original)` : `${piece.title} — ${piece.author}`;
      useMusicFile(file, title);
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
    let source = 'Lectura de la señal (sin IA)';
    let aiFailed = false;
    if ($('music-ai').checked && settings.hasKey) {
      status('Claude está escuchando y decidiendo qué pintar…', 'busy');
      try {
        const d = await interpretMusic(summary, title);
        direction = { ...direction, ...d, palette: d.palette.length === 5 ? d.palette : direction.palette };
        source = `Interpretación de ${settings.model}`;
      } catch (err) {
        aiFailed = true;
        status(`IA no disponible: ${describeError(err)}. Uso la lectura de la señal.`, 'error');
      }
    }
    if (gen !== music.gen) return;
    music.summary = summary;
    music.direction = direction;
    renderMusicReading(source);
    setCanvasFormat(mCanvas, $('music-format').value);
    music.painter = new Painter(mCanvas, music.direction);
    setBusy(M_BUTTONS, false);
    if (!aiFailed) status(`Listo: «${direction.title}». Pulsa «Pintar» para empezar.`);
  } catch (err) {
    if (gen === music.gen) status(`No pude analizar el audio: ${describeError(err)}`, 'error');
  } finally {
    if (gen === music.gen) btn.disabled = false;
  }
});

function renderMusicReading(source) {
  const s = music.summary, d = music.direction;
  const el = $('music-reading');
  el.innerHTML = `
    <p class="chips"><span>${esc(s.key)}</span><span>${num(s.tempo)} BPM</span><span>${esc(s.emotion.label)}</span><span>${Math.round(num(s.duration))} s</span><span>${esc(d.style)}</span></p>
    <h3>${esc(d.title)}</h3>
    <p class="feeling">${esc(d.feeling)}</p>
    <p>${esc(d.interpretation)}</p>
    <ul class="swatches" aria-label="Paleta de colores"></ul>
    <p class="src">${esc(source)} · elementos: ${esc((d.elements || []).join(', '))}</p>`;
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
  el.hidden = false;
  mCanvas.setAttribute('aria-label', `Pintura «${d.title}»`);
  $('music-desc').textContent = `${d.title}. ${d.feeling}. ${d.interpretation} Estilo ${d.style}. Elementos: ${(d.elements || []).join(', ')}.`;
}

$('music-format').addEventListener('change', () => {
  if (!music.direction || music.raf || music.busy) return;
  setCanvasFormat(mCanvas, $('music-format').value);
  music.painter = new Painter(mCanvas, music.direction);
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
    if (record) music.rec = new Recorder(mCanvas, music.stream.stream);
    $('music-stop').disabled = false;
    status(record ? 'Pintando y grabando…' : 'Pintando…', 'busy');
    const loop = () => {
      if (!mAudio.paused) music.painter.step(music.live.read(), mAudio.currentTime / (mAudio.duration || 1));
      music.raf = requestAnimationFrame(loop);
    };
    music.raf = requestAnimationFrame(loop);
  } catch (err) {
    music.rec?.stop();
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
    $('paint-desc').textContent = 'Cuadro cargado. Pulsa «Leer el cuadro» para obtener su descripción y su música.';
    status(`Obra lista: ${name}. Pulsa «Leer el cuadro».`);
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
    let comp = analyzePainting(paint.img);
    let source = 'Lectura de color, luz y bordes (sin IA)';
    let aiFailed = false;
    if ($('paint-ai').checked && settings.hasKey) {
      status('Claude está leyendo el cuadro y componiendo…', 'busy');
      try {
        comp = await readPainting(imageToBase64(paint.img), $('paint-hint').value.trim());
        source = `Lectura de ${settings.model}`;
      } catch (err) {
        aiFailed = true;
        status(`IA no disponible: ${describeError(err)}. Uso la lectura intuitiva.`, 'error');
      }
    }
    if (gen !== paint.gen) return;
    paint.comp = comp;
    renderPaintReading(source);
    setBusy(P_BUTTONS, false);
    if (!aiFailed) status(`Composición lista: «${comp.title}», ${comp.scenes.length} escenas.`);
  } catch (err) {
    if (gen === paint.gen) status(describeError(err), 'error');
  } finally {
    if (gen === paint.gen) btn.disabled = false;
  }
});

function renderPaintReading(source) {
  const c = paint.comp;
  const el = $('paint-reading');
  el.innerHTML = `
    <p class="chips"><span>${esc(c.key)}</span><span>${num(c.tempo)} BPM</span><span>${esc(c.instrument)}</span><span>${num(c.scenes.length)} escenas</span></p>
    <h3>${esc(c.title)}</h3>
    <p>${esc(c.reading)}</p>
    <p class="src">${esc(source)}</p>`;
  el.hidden = false;
  const ol = $('paint-scenes');
  ol.innerHTML = c.scenes.map((s) => `<li><strong>${esc(s.name)}</strong> — ${esc(s.description)}<br><code>${(s.chords || []).map(esc).join(' · ')}</code> <em>${esc(s.mood)}</em></li>`).join('');
  ol.hidden = false;
  $('paint-desc').textContent = `${c.title}. ${c.reading} Escenas: ${c.scenes.map((s) => `${s.name}: ${s.description}`).join('. ')}.`;
}

async function startPaint(record) {
  if (!paint.img || !paint.comp || paint.tour?.raf || paint.busy) return;
  const c = ctx();
  paint.tour ||= new Tour(pCanvas, c);
  setBusy([...P_BUTTONS, 'paint-analyze', 'paint-format'], true);
  clearDownloads('paint-downloads');
  setCanvasFormat(pCanvas, $('paint-format').value);
  const items = [...$('paint-scenes').children];
  const gen = paint.gen;
  try {
    if (paint.prepared !== paint.comp) {
      status('La orquesta está ensayando la música del cuadro…', 'busy');
      await paint.tour.prepare(paint.comp);
      paint.prepared = paint.comp;
      if (gen !== paint.gen) { setBusy(['paint-format'], false); return; }
    }
    paint.tour.play(paint.img, paint.comp, {
      onScene: (i, sc) => {
        items.forEach((li, k) => {
          li.classList.toggle('active', k === i);
          if (k === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        });
        if (sc) $('paint-desc').textContent = `Escena ${i + 1} de ${items.length}: ${sc.name}. ${sc.description}`;
      },
      onEnd: () => { if (gen === paint.gen) finishPaint(true); },
    });
    if (record) paint.rec = new Recorder(pCanvas, paint.tour.stream.stream);
    $('paint-stop').disabled = false;
    status(record ? 'Recorriendo y grabando…' : 'Recorriendo el cuadro…', 'busy');
  } catch (err) {
    paint.tour.stop();
    paint.rec?.stop();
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
    status(done ? 'Fin del recorrido.' : 'Detenido.');
  } finally {
    paint.busy = false;
    setBusy(['paint-analyze', 'paint-format'], !paint.img);
    setBusy(P_BUTTONS, !paint.comp);
  }
}
function stopPaint() {
  if (!paint.tour?.raf) return;
  paint.tour.stop();
  finishPaint(false);
}
$('paint-play').addEventListener('click', () => startPaint(false));
$('paint-record').addEventListener('click', () => startPaint(true));
$('paint-stop').addEventListener('click', stopPaint);

// =====================================================================
// EN VIVO (MICRÓFONO)
// =====================================================================
const live = { stream: null, src: null, painter: null, analyzer: null, raf: 0, rec: null, t0: 0, dest: null };
const lCanvas = $('live-canvas');
$('live-style').innerHTML = STYLE_NAMES.map((s) => `<option>${esc(s)}</option>`).join('');
$('live-style').value = 'impresionista';
$('live-style').addEventListener('change', () => live.painter?.setStyle($('live-style').value));

$('live-start').addEventListener('click', async () => {
  $('live-start').disabled = true; // antes del await: evita abrir dos micrófonos
  try {
    const c = ctx();
    live.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
    live.src = c.createMediaStreamSource(live.stream);
    live.analyzer = new LiveAnalyzer(c, live.src);
    live.dest = c.createMediaStreamDestination();
    live.src.connect(live.dest); // para el video, no a los altavoces (evita acoples)
    const dir = heuristicDirection({ tonic: 9, mode: 'major', meanEnergy: 0.5, meanBrightness: 0.45, emotion: { valence: 0.2, arousal: 0.1, label: 'serenidad' } }, '');
    Object.assign(dir, { title: 'Improvisación en vivo', style: $('live-style').value, elements: ['nubes', 'agua', 'árboles', 'sol'], captions: [] });
    live.painter = new Painter(lCanvas, dir);
    clearDownloads('live-downloads');
    live.t0 = performance.now();
    const loop = () => {
      const f = live.analyzer.read();
      live.painter.step(f, Math.min(1, (performance.now() - live.t0) / 180000)); // 3 min para "terminar"
      $('live-meter').style.setProperty('--level', f.energy.toFixed(2));
      live.raf = requestAnimationFrame(loop);
    };
    live.raf = requestAnimationFrame(loop);
    $('live-stop').disabled = $('live-record').disabled = false;
    status('Escuchando el micrófono…', 'busy');
  } catch (err) {
    $('live-start').disabled = false;
    status(`No se pudo usar el micrófono: ${describeError(err)}`, 'error');
  }
});
$('live-record').addEventListener('click', () => {
  try {
    live.rec = new Recorder(lCanvas, live.dest.stream);
    $('live-record').disabled = true;
    status('Grabando…', 'busy');
  } catch (err) {
    status(describeError(err), 'error');
  }
});
$('live-stop').addEventListener('click', async () => {
  $('live-stop').disabled = $('live-record').disabled = true;
  cancelAnimationFrame(live.raf);
  live.raf = 0;
  live.stream?.getTracks().forEach((t) => t.stop());
  live.src?.disconnect();
  live.painter?.sign();
  live.painter?.render(false);
  if (live.rec) {
    const rec = live.rec;
    live.rec = null;
    await wait(1500); // que la firma llegue al video
    const { blob, ext } = await rec.stop();
    addDownload('live-downloads', blob, `sinestesia-vivo-${stamp()}.${ext}`, `Video ${ext.toUpperCase()}`);
  }
  pngDownload('live-downloads', lCanvas, 'vivo', 'Improvisación en vivo');
  $('live-start').disabled = false;
  status('Sesión terminada.');
});

// Lienzo inicial decorativo
for (const cv of [mCanvas, lCanvas, eCanvas]) {
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, cv.width, cv.height);
  gr.addColorStop(0, '#1b1712'); gr.addColorStop(1, '#2a2119');
  g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
}

// ---------- PWA ----------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
