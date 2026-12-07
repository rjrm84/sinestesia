// Benchmark reproducible de Sinestesia.
//   npm run bench                 → bench/results-<sha>.json + tabla en consola
//   BENCH_OUT=bench/baseline.json → guarda en otra ruta
//   BENCH_RUNS=50 BENCH_WARMUP=5  → repeticiones de las medidas en Node
//   BENCH_SKIP_BUILD=1            → mide el dist/ que ya existe (sin `vite build`)
//   BENCH_BROWSER=0               → salta la parte de Chrome (también se salta sola si no hay Chrome)
//   CHROME_PATH=/ruta/a/chrome    → igual que test/smoke.mjs
//
// (a) bytes, gzip y brotli de dist/assets/*.js|css, con presupuesto para el JS principal
// (b) archivos/bytes de public/samples y public/art
// (c) perf_hooks en Node: composición 45 s por emoción × movimiento, scoreForPainting de las
//     lecturas curadas, detectPitch y analyzeBuffer sobre un buffer sintético de 30 s
// (d) opcional, Chrome headless sobre `vite preview`: renderScore de 30 s y ms/fotograma del pintor
import { spawn, spawnSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, mkdtempSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants as zc } from 'node:zlib';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VITE_BIN = join(ROOT, 'node_modules/vite/bin/vite.js');
const RUNS = Number(process.env.BENCH_RUNS || 50);
const WARMUP = Number(process.env.BENCH_WARMUP || 5);
const BUDGET_MAIN_GZIP = 150 * 1024; // JS principal ≤ 150 KB gzip (por ahora solo avisa)
const KB = (b) => `${(b / 1024).toFixed(1)} KB`;
const MB = (b) => `${(b / 1048576).toFixed(1)} MB`;
const ms = (v) => (v == null ? '—' : `${v.toFixed(v < 10 ? 2 : 1)} ms`);

function git(cmd, fallback) { try { return execSync(`git ${cmd}`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return fallback; } }
const sha = git('rev-parse --short HEAD', 'nogit');
const dirty = git('status --porcelain', '') !== '';

// ---------- estadística ----------
function stats(samples) {
  const s = [...samples].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
  const mid = s.length >> 1;
  const median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return { median: +median.toFixed(3), p95: +q(0.95).toFixed(3), min: +s[0].toFixed(3), max: +s[s.length - 1].toFixed(3), n: s.length };
}
function measure(fn, { runs = RUNS, warmup = WARMUP } = {}) {
  for (let i = 0; i < warmup; i++) fn(i);
  const out = [];
  for (let i = 0; i < runs; i++) { const t = performance.now(); fn(i); out.push(performance.now() - t); }
  return stats(out);
}

// ---------- (a) bundle ----------
function runBuild() {
  if (process.env.BENCH_SKIP_BUILD) return { skipped: true };
  const t = performance.now();
  const r = spawnSync(process.execPath, [VITE_BIN, 'build', '--logLevel', 'warn'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`vite build falló:\n${r.stdout}\n${r.stderr}`);
  return { ms: Math.round(performance.now() - t) };
}
function bundleSizes() {
  const dir = join(ROOT, 'dist/assets');
  if (!existsSync(dir)) throw new Error('No hay dist/assets: corré vite build.');
  const html = readFileSync(join(ROOT, 'dist/index.html'), 'utf8');
  const entry = /<script[^>]+type="module"[^>]+src="\.?\/?assets\/([^"]+)"/.exec(html)?.[1];
  const files = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f)).sort().map((f) => {
    const buf = readFileSync(join(dir, f));
    return {
      file: f, kind: extname(f).slice(1), main: f === entry, bytes: buf.length,
      gzip: gzipSync(buf, { level: 9 }).length,
      brotli: brotliCompressSync(buf, { params: { [zc.BROTLI_PARAM_QUALITY]: 11 } }).length,
    };
  });
  const sum = (k, pred = () => true) => files.filter(pred).reduce((a, f) => a + f[k], 0);
  const main = files.find((f) => f.main) || null;
  // JS que se baja al abrir: el principal + los que importa estáticamente (modulepreload)
  const preloads = [...html.matchAll(/rel="modulepreload"[^>]+href="\.?\/?assets\/([^"]+)"/g)].map((m) => m[1]);
  const initial = files.filter((f) => f.main || preloads.includes(f.file) || (f.kind === 'css' && html.includes(f.file)));
  return {
    files, mainFile: entry || null, main,
    totals: { jsBytes: sum('bytes', (f) => f.kind === 'js'), jsGzip: sum('gzip', (f) => f.kind === 'js'), jsBrotli: sum('brotli', (f) => f.kind === 'js'), cssGzip: sum('gzip', (f) => f.kind === 'css') },
    initialGzip: initial.reduce((a, f) => a + f.gzip, 0),
    budget: { mainGzipMax: BUDGET_MAIN_GZIP, ok: !!main && main.gzip <= BUDGET_MAIN_GZIP },
  };
}

// ---------- (b) recursos estáticos ----------
function walk(dir) {
  let files = 0, bytes = 0;
  if (!existsSync(dir)) return { files, bytes, missing: true };
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { const r = walk(p); files += r.files; bytes += r.bytes; }
    else if (e.isFile()) { files++; bytes += statSync(p).size; }
  }
  return { files, bytes };
}

// ---------- (c) Node ----------
/** AudioBuffer simulado: 30 s estéreo, notas armónicas que cambian cada 0,5 s, pulso a 120 BPM y algo de ruido. */
function syntheticBuffer(seconds = 30, sampleRate = 44100) {
  const length = Math.floor(seconds * sampleRate);
  const L = new Float32Array(length), R = new Float32Array(length);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1;
  const melody = [57, 60, 64, 62, 65, 64, 60, 59, 57, 64, 69, 67];
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const note = melody[Math.floor(t * 2) % melody.length];
    const hz = 440 * 2 ** ((note - 69) / 12);
    const beat = (t * 2) % 1; // 120 BPM
    const env = 0.35 + 0.65 * Math.exp(-beat * 6);
    const tone = Math.sin(2 * Math.PI * hz * t) + 0.5 * Math.sin(4 * Math.PI * hz * t) + 0.25 * Math.sin(6 * Math.PI * hz * t);
    const bass = 0.6 * Math.sin(2 * Math.PI * (hz / 4) * t);
    const kick = beat < 0.04 ? Math.sin(2 * Math.PI * 60 * t) * (1 - beat / 0.04) : 0;
    const s = 0.22 * env * tone + 0.15 * bass + 0.5 * kick + 0.01 * rnd();
    L[i] = s; R[i] = s * 0.9 + 0.005 * rnd();
  }
  return { sampleRate, length, duration: length / sampleRate, numberOfChannels: 2, getChannelData: (c) => (c ? R : L) };
}

async function nodeTimings() {
  const imp = (p) => import(pathToFileURL(join(ROOT, p)).href);
  // Node no tiene localStorage: algunos módulos lo tocan al importar
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  globalThis.localStorage ??= mem();
  globalThis.sessionStorage ??= mem();
  const { composeFitted, EMOTION_IDS } = await imp('src/compose/emotion.js');
  const { MOVEMENTS } = await imp('src/compose/movements.js');
  const { READINGS } = await imp('src/library/readings.js');
  const { scoreForPainting } = await imp('src/compose/tour.js');
  const { detectPitch } = await imp('src/audio/pitch.js');
  const { analyzeBuffer } = await imp('src/audio/features.js');

  const wanted = ['jazz', 'rock', 'electronica', 'kpop', 'hiphop', 'reggaeton', 'metal', 'lofi', 'folk'];
  const movements = [undefined, ...wanted.filter((m) => MOVEMENTS[m])];
  const compose = {};
  for (const mv of movements) {
    const key = mv || 'sin-movimiento';
    compose[key] = {};
    for (const id of EMOTION_IDS) {
      compose[key][id] = measure((i) => composeFitted(id, { seconds: 45, intensity: 0.8, seed: 1 + i, movement: mv }));
    }
    process.stdout.write(`  compuesto: ${key}\n`);
  }
  const composeByMovement = Object.fromEntries(Object.entries(compose).map(([k, byEmo]) => {
    const meds = Object.values(byEmo).map((s) => s.median), p95s = Object.values(byEmo).map((s) => s.p95);
    return [k, { medianOfMedians: stats(meds).median, worstP95: Math.max(...p95s) }];
  }));

  const readings = {};
  for (const [id, r] of Object.entries(READINGS)) readings[id] = measure(() => scoreForPainting(structuredClone(r)));

  const buf = syntheticBuffer(30);
  const ch = buf.getChannelData(0);
  const BLOCK = 2048;
  // detectPitch trabaja por bloques (como el analizador en vivo): una pasada = todo el buffer de 30 s
  const pitchPass = () => { let hits = 0; for (let s = 0; s + BLOCK <= ch.length; s += BLOCK) if (detectPitch(ch.subarray(s, s + BLOCK), buf.sampleRate)) hits++; return hits; };
  const pitchBlocks = Math.floor(ch.length / BLOCK);
  const heavy = { runs: Number(process.env.BENCH_HEAVY_RUNS || RUNS), warmup: WARMUP };
  const pitch = measure(pitchPass, heavy);
  const analyze = measure(() => analyzeBuffer(buf), heavy);
  const summary = analyzeBuffer(buf);
  return {
    runs: RUNS, warmup: WARMUP, movements: movements.map((m) => m || 'sin-movimiento'),
    compose45s: compose, composeByMovement, scoreForPainting: readings,
    detectPitch30s: { ...pitch, blocks: pitchBlocks, blockSize: BLOCK },
    analyzeBuffer30s: analyze,
    syntheticSummary: { key: summary.key, tempo: summary.tempo, genre: summary.genre || null },
  };
}

// ---------- (d) Chrome ----------
async function browserTimings() {
  if (process.env.BENCH_BROWSER === '0') return { skipped: 'BENCH_BROWSER=0' };
  const CHROME = process.env.CHROME_PATH || [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].find(existsSync);
  if (!CHROME) return { skipped: 'no encontré Chrome (definí CHROME_PATH)' };
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { return { skipped: 'falta playwright-core' }; }

  // Paquete de medición aparte (sin tocar la app): se compila a dist/__bench y se sirve con vite preview
  const tmp = mkdtempSync(join(tmpdir(), 'sinestesia-bench-'));
  const entry = join(tmp, 'entry.js');
  const src = (p) => JSON.stringify(join(ROOT, p));
  writeFileSync(entry, `
import { composeFitted, emotionDirection, EMOTIONS } from ${src('src/compose/emotion.js')};
import { renderScore } from ${src('src/audio/render.js')};
import { OilPainter } from ${src('src/paint/oil.js')};
import { Painter } from ${src('src/paint/painter.js')};
import { paintFigures } from ${src('src/paint/figures.js')};
export async function benchRender(id, seconds, sampled) {
  const { score } = composeFitted(id, { seconds, seed: 1 });
  const t = performance.now();
  await renderScore(score, { sampled });
  return performance.now() - t;
}
function features(id, t) {
  const e = EMOTIONS[id], tempo = (e.tempo[0] + e.tempo[1]) / 2, root = (e.tonic + Math.floor(t)) % 12;
  const chroma = new Array(12).fill(0.04); chroma[root] = 1; chroma[(root + 4) % 12] = 0.75; chroma[(root + 7) % 12] = 0.6;
  const ph = (t * tempo / 60) % 1;
  return { energy: 0.32 + 0.22 * Math.sin(t * 0.7) ** 2 + (ph < 0.12 ? 0.12 : 0), chroma, pitchClass: root, bass: 0.38, treble: 0.3,
    centroid: 900 + 500 * Math.sin(t * 0.4), bpm: tempo, beat: ph < 0.05, pitch: { midi: 60 + root, clarity: 0.8 } };
}
export function benchPaint(id, kind, frames, warm) {
  const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
  const dir = { ...emotionDirection(id, 0.8), tempo: 100, tonic: EMOTIONS[id].tonic, captions: [] };
  const p = kind === 'oil' ? new OilPainter(c, { ...dir, emotion: id }) : new Painter(c, dir);
  const out = [];
  for (let i = 0; i < warm + frames; i++) {
    const f = features(id, i / 30);
    const t = performance.now();
    p.step(f, i / (warm + frames)); paintFigures(p, f);
    c.getContext('2d').getImageData(0, 0, 1, 1); // fuerza a terminar el trabajo de la GPU
    if (i >= warm) out.push(performance.now() - t);
  }
  return out;
}
`);
  const { build } = await import(pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href).catch(() => import('vite'));
  const outDir = join(ROOT, 'dist/__bench');
  await build({ configFile: false, root: ROOT, logLevel: 'warn', publicDir: false,
    build: { outDir, emptyOutDir: true, target: 'es2022', minify: true, lib: { entry, formats: ['es'], fileName: () => 'bench.js' } } });
  rmSync(tmp, { recursive: true, force: true });

  const PORT = Number(process.env.BENCH_PORT || 4189);
  const BASE = `http://127.0.0.1:${PORT}/`;
  const server = spawn(process.execPath, [VITE_BIN, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock' /* puede haber otro vite preview del proyecto en marcha */], { cwd: ROOT, stdio: 'ignore' });
  const stop = () => { try { server.kill('SIGTERM'); } catch { /* ya */ } };
  process.on('exit', stop);
  let browser;
  try {
    for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* todavía no */ } await new Promise((r) => setTimeout(r, 250)); }
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    const res = await page.evaluate(async () => {
      const b = await import('./__bench/bench.js');
      const render = [];
      const cold = await b.benchRender('alegria', 30, true); // primera: incluye bajar y decodificar muestras
      for (let i = 0; i < 3; i++) render.push(await b.benchRender('alegria', 30, true));
      const synth = [];
      for (let i = 0; i < 3; i++) synth.push(await b.benchRender('alegria', 30, false));
      return { cold, render, synth, oil: b.benchPaint('alegria', 'oil', 300, 30), painter: b.benchPaint('alegria', 'painter', 300, 30) };
    });
    return {
      chrome: CHROME, version: browser.version(),
      renderScore30s: { coldMs: +res.cold.toFixed(1), warm: stats(res.render), synthOnly: stats(res.synth) },
      paintFrameMs: { oil: stats(res.oil), painter: stats(res.painter) },
    };
  } catch (err) {
    return { skipped: `error en Chrome: ${err.message.split('\n')[0]}` };
  } finally {
    await browser?.close().catch(() => {});
    stop();
    rmSync(outDir, { recursive: true, force: true });
  }
}

// ---------- main ----------
const t0 = performance.now();
console.log(`Sinestesia bench · ${sha}${dirty ? ' (con cambios sin commit)' : ''} · node ${process.version}`);
console.log('(a) vite build…');
const build = runBuild();
const bundle = bundleSizes();
const assets = { samples: walk(join(ROOT, 'public/samples')), art: walk(join(ROOT, 'public/art')) };
console.log('(c) medidas en Node…');
const node = await nodeTimings();
console.log('(d) Chrome…');
const browser = await browserTimings();
const result = { sha, dirty, date: new Date().toISOString(), node: process.version, platform: `${process.platform}-${process.arch}`, build, bundle, assets, timings: node, browser, totalMs: Math.round(performance.now() - t0) };

const out = process.env.BENCH_OUT ? join(ROOT, process.env.BENCH_OUT) : join(ROOT, `bench/results-${sha}.json`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);

// ---------- tabla ----------
console.log('\nBundle (dist/assets)');
console.table(bundle.files.map((f) => ({ archivo: f.file + (f.main ? ' ★' : ''), bytes: KB(f.bytes), gzip: KB(f.gzip), brotli: KB(f.brotli) })));
console.log(`JS total gzip ${KB(bundle.totals.jsGzip)} · inicial (principal+preload+css) gzip ${KB(bundle.initialGzip)}`);
if (!bundle.main) console.warn('⚠ No encontré el JS principal en dist/index.html');
else if (!bundle.budget.ok) console.warn(`⚠ PRESUPUESTO: el JS principal pesa ${KB(bundle.main.gzip)} gzip (> ${KB(BUDGET_MAIN_GZIP)})`);
else console.log(`✓ JS principal ${KB(bundle.main.gzip)} gzip (presupuesto ${KB(BUDGET_MAIN_GZIP)})`);
console.log(`public/samples: ${assets.samples.files} archivos, ${MB(assets.samples.bytes)} · public/art: ${assets.art.files} archivos, ${MB(assets.art.bytes)}`);

console.log(`\nComposición 45 s (mediana de medianas / peor p95 entre ${Object.keys(node.compose45s['sin-movimiento']).length} emociones, ${RUNS} reps)`);
console.table(Object.fromEntries(Object.entries(node.composeByMovement).map(([k, v]) => [k, { mediana: ms(v.medianOfMedians), 'peor p95': ms(v.worstP95) }])));
console.log('scoreForPainting (lecturas curadas)');
console.table(Object.fromEntries(Object.entries(node.scoreForPainting).map(([k, v]) => [k, { mediana: ms(v.median), p95: ms(v.p95) }])));
console.table({
  'detectPitch (30 s, bloques 2048)': { mediana: ms(node.detectPitch30s.median), p95: ms(node.detectPitch30s.p95) },
  'analyzeBuffer (30 s)': { mediana: ms(node.analyzeBuffer30s.median), p95: ms(node.analyzeBuffer30s.p95) },
});
if (browser.skipped) console.warn(`(d) Chrome omitido: ${browser.skipped}`);
else {
  console.log(`Chrome ${browser.version}`);
  console.table({
    'renderScore 30 s (frío)': { mediana: ms(browser.renderScore30s.coldMs), p95: '—' },
    'renderScore 30 s (muestras en caché)': { mediana: ms(browser.renderScore30s.warm.median), p95: ms(browser.renderScore30s.warm.p95) },
    'renderScore 30 s (orquesta liviana)': { mediana: ms(browser.renderScore30s.synthOnly.median), p95: ms(browser.renderScore30s.synthOnly.p95) },
    'fotograma óleo (720×1280)': { mediana: ms(browser.paintFrameMs.oil.median), p95: ms(browser.paintFrameMs.oil.p95) },
    'fotograma Painter (720×1280)': { mediana: ms(browser.paintFrameMs.painter.median), p95: ms(browser.paintFrameMs.painter.p95) },
  });
}
console.log(`\nResultados: ${out.replace(`${ROOT}/`, '')} (${(result.totalMs / 1000).toFixed(0)} s)`);
process.exit(0);
