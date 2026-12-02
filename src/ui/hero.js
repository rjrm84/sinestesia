// Portada animada: una onda sonora a la izquierda suelta partículas que
// siguen un campo de flujo y se convierten en pinceladas. El color se tiñe
// con --accent-emo (la emoción elegida), leído en cada frame.
// Sin dependencias. Se pausa fuera de pantalla o con la pestaña oculta.

const canvas = document.getElementById('hero-canvas');
const hero = canvas?.closest('.hero') || canvas?.parentElement;

if (canvas && hero && canvas.getContext) {
  const g = canvas.getContext('2d', { alpha: false });
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const BG = [20, 16, 12]; // --night
  const GOLD = [214, 168, 90];
  let W = 0, H = 0, dpr = 1;
  let parts = [];
  let t = 0;
  let raf = 0;
  let visible = true;
  let lastSpec = '';
  const target = [245, 184, 61];
  const cur = [245, 184, 61];

  // ---------- color ----------
  function parseColor(str) {
    const s = str.trim();
    let m = s.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      let h = m[1];
      if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  function readAccent() {
    // inline primero (lo escribe main.js, sin recálculo de estilos); si no, el calculado
    const spec = root.style.getPropertyValue('--accent-emo') || getComputedStyle(root).getPropertyValue('--accent-emo');
    if (spec && spec !== lastSpec) {
      lastSpec = spec;
      const c = parseColor(spec);
      if (c) { target[0] = c[0]; target[1] = c[1]; target[2] = c[2]; }
    }
  }
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  // ---------- campo de flujo (barato: suma de senos) ----------
  function angle(x, y, time) {
    const a = Math.sin(x * 0.0019 + time * 0.00031) * 1.5
      + Math.cos(y * 0.0026 - time * 0.00023) * 1.3
      + Math.sin((x + y) * 0.0011 + time * 0.00017) * 0.9;
    return a * 0.75; // sesgo hacia la derecha: la música "avanza"
  }
  // onda sonora de origen
  const waveY = (x, time) => H * 0.52
    + Math.sin(x * 0.012 / dpr + time * 0.0022) * H * 0.07
    + Math.sin(x * 0.031 / dpr - time * 0.0031) * H * 0.025;

  function spawn(p, time, anywhere) {
    p.x = anywhere ? Math.random() * W : Math.random() * W * 0.28;
    p.y = waveY(p.x, time) + (Math.random() - 0.5) * H * 0.22;
    p.px = p.x; p.py = p.y;
    p.life = 0;
    p.max = 90 + Math.random() * 200;
    p.v = (0.7 + Math.random() * 1.3) * dpr;
    p.k = Math.random() < 0.62 ? 0 : Math.random() < 0.6 ? 1 : 2; // 0 acento, 1 oro, 2 papel
  }

  function reset() {
    const r = hero.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width * dpr));
    H = Math.max(1, Math.round(r.height * dpr));
    canvas.width = W; canvas.height = H;
    const n = Math.round(Math.min(260, Math.max(70, (r.width * r.height) / 4200)));
    parts = Array.from({ length: n }, () => { const p = {}; spawn(p, t, true); return p; });
    g.fillStyle = rgba(BG, 1);
    g.fillRect(0, 0, W, H);
  }

  // ---------- un paso de pintura ----------
  const buckets = [[], [], []];
  function step(dt, fade) {
    t += dt;
    readAccent();
    const k = Math.min(1, dt / 600);
    cur[0] += (target[0] - cur[0]) * k; cur[1] += (target[1] - cur[1]) * k; cur[2] += (target[2] - cur[2]) * k;

    if (fade) { g.fillStyle = rgba(BG, 0.045); g.fillRect(0, 0, W, H); }

    // ondas sonoras: tres trazos finos que vibran
    g.lineWidth = 1 * dpr;
    for (let w = 0; w < 3; w++) {
      g.strokeStyle = rgba(w === 1 ? GOLD : cur, 0.05 + w * 0.012);
      g.beginPath();
      const off = (w - 1) * H * 0.035;
      for (let x = 0; x <= W * 0.45; x += 8 * dpr) {
        const fadeX = 1 - x / (W * 0.45);
        const y = H * 0.52 + off + (waveY(x, t + w * 400) - H * 0.52) * (0.6 + w * 0.25) * fadeX;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }

    buckets[0].length = buckets[1].length = buckets[2].length = 0;
    const sp = dt / 16.7;
    for (const p of parts) {
      const a = angle(p.x / dpr, p.y / dpr, t);
      p.px = p.x; p.py = p.y;
      p.x += Math.cos(a) * p.v * sp;
      p.y += Math.sin(a) * p.v * sp;
      p.life += sp;
      if (p.life > p.max || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) { spawn(p, t, false); continue; }
      buckets[p.k].push(p);
    }
    const accentLight = mix(cur, [242, 233, 218], 0.45);
    const styles = [[cur, 0.36, 2.4], [GOLD, 0.26, 1.5], [accentLight, 0.2, 1]];
    for (let b = 0; b < 3; b++) {
      const list = buckets[b];
      if (!list.length) continue;
      const [c, al, lw] = styles[b];
      g.strokeStyle = rgba(c, al);
      g.lineWidth = lw * dpr;
      g.lineCap = 'round';
      g.beginPath();
      for (const p of list) { g.moveTo(p.px, p.py); g.lineTo(p.x, p.y); }
      g.stroke();
    }
  }

  // ---------- bucle ----------
  let last = 0;
  function frame(now) {
    const dt = last ? Math.min(50, now - last) : 16.7;
    last = now;
    step(dt, true);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (raf || reduce.matches || !visible || document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  // frame estático (movimiento reducido): pinta un cuadro ya "terminado"
  function still() {
    stop();
    reset();
    for (let i = 0; i < 160; i++) step(16.7, false);
    // un velo suave para que el texto se lea
    g.fillStyle = rgba(BG, 0.35);
    g.fillRect(0, 0, W, H);
  }
  function render() {
    if (reduce.matches) still();
    else { reset(); start(); }
  }

  // tamaño
  let resizeT = 0;
  new ResizeObserver(() => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      const r = hero.getBoundingClientRect();
      const d = Math.min(2, window.devicePixelRatio || 1);
      if (Math.round(r.width * d) === W && Math.round(r.height * d) === H) return;
      render();
    }, 120);
  }).observe(hero);

  // visibilidad
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start(); else stop();
  }, { threshold: 0 }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  reduce.addEventListener?.('change', render);

  // con movimiento reducido, volver a pintar el frame fijo si cambia la emoción
  new MutationObserver(() => {
    if (!reduce.matches) return;
    const spec = root.style.getPropertyValue('--accent-emo');
    if (spec && spec !== lastSpec) { readAccent(); cur[0] = target[0]; cur[1] = target[1]; cur[2] = target[2]; still(); }
  }).observe(root, { attributes: true, attributeFilter: ['style'] });

  readAccent();
  cur[0] = target[0]; cur[1] = target[1]; cur[2] = target[2];
  render();
}
