// Construye la "imagen base" (underpainting) de la escena que la IA imaginó.
// El pintor nunca la muestra: solo toma sus colores pincelada a pincelada.

import { hexToRgb } from './painter.js';

export const ELEMENTS = [
  'luna', 'sol', 'estrellas', 'agua', 'olas', 'montañas', 'árboles',
  'nubes', 'ciudad', 'figura', 'flores', 'niebla', 'campo', 'aurora',
];

const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
const shade = (c, k) => c.map((v) => Math.max(0, Math.min(255, v * k)));

// Generador determinista para que la misma dirección produzca la misma escena
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function renderUnderpainting(W, H, dir) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const R = rng(hash(JSON.stringify(dir.elements) + dir.title));
  const pal = (dir.palette || []).map(hexToRgb);
  while (pal.length < 5) pal.push([110, 120, 150]);
  const [skyTop, skyLow, ground, deep, light] = pal;
  const hz = H * Math.max(0.25, Math.min(0.85, dir.horizon ?? 0.6));
  const has = (e) => (dir.elements || []).includes(e);

  // Cielo
  let gr = g.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, rgb(skyTop));
  gr.addColorStop(1, rgb(skyLow));
  g.fillStyle = gr; g.fillRect(0, 0, W, hz);
  // Suelo
  gr = g.createLinearGradient(0, hz, 0, H);
  gr.addColorStop(0, rgb(ground));
  gr.addColorStop(1, rgb(deep));
  g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);

  if (has('aurora')) {
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = rgb(mix(light, [80, 255, 180], 0.5), 0.18);
      g.lineWidth = H * 0.08;
      g.beginPath();
      const y0 = hz * (0.2 + i * 0.08);
      g.moveTo(0, y0);
      g.bezierCurveTo(W * 0.3, y0 - H * 0.15, W * 0.6, y0 + H * 0.1, W, y0 - H * 0.05);
      g.stroke();
    }
  }
  if (has('estrellas')) {
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rgb(mix(light, [255, 255, 255], 0.6), 0.5 + R() * 0.5);
      g.beginPath();
      g.arc(R() * W, R() * hz * 0.9, R() * 2.2 + 0.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  const orb = (color, x, y, r, glow) => {
    const rg = g.createRadialGradient(x, y, r * 0.2, x, y, r * glow);
    rg.addColorStop(0, rgb(color, 0.9));
    rg.addColorStop(0.35, rgb(color, 0.35));
    rg.addColorStop(1, rgb(color, 0));
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r * glow, 0, Math.PI * 2); g.fill();
    g.fillStyle = rgb(mix(color, [255, 255, 255], 0.5));
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  let orbPos = null;
  if (has('luna')) {
    orbPos = [W * (0.62 + R() * 0.2), hz * 0.3, H * 0.07];
    orb(mix(light, [235, 235, 255], 0.5), ...orbPos, 5);
  }
  if (has('sol')) {
    orbPos = [W * (0.2 + R() * 0.6), hz * 0.55, H * 0.09];
    orb(mix(light, [255, 200, 90], 0.5), ...orbPos, 6);
  }
  if (has('nubes')) {
    for (let i = 0; i < 9; i++) {
      const x = R() * W, y = R() * hz * 0.7, rx = W * (0.08 + R() * 0.12);
      const rg = g.createRadialGradient(x, y, 0, x, y, rx);
      rg.addColorStop(0, rgb(mix(skyLow, [255, 255, 255], 0.5), 0.55));
      rg.addColorStop(1, rgb(skyLow, 0));
      g.fillStyle = rg;
      g.beginPath(); g.ellipse(x, y, rx, rx * 0.35, 0, 0, Math.PI * 2); g.fill();
    }
  }
  if (has('montañas')) {
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = rgb(mix(shade(deep, 0.8), skyLow, 0.55 - layer * 0.2));
      g.beginPath(); g.moveTo(0, hz);
      let y = hz - H * (0.12 + layer * 0.04);
      for (let x = 0; x <= W; x += W / 40) {
        y += (R() - 0.5) * H * 0.05;
        y = Math.min(hz - H * 0.02, Math.max(hz - H * 0.3, y));
        g.lineTo(x, y);
      }
      g.lineTo(W, hz); g.closePath(); g.fill();
    }
  }
  if (has('ciudad')) {
    let x = 0;
    while (x < W) {
      const w = W * (0.03 + R() * 0.05), h = H * (0.08 + R() * 0.25);
      g.fillStyle = rgb(shade(deep, 0.6));
      g.fillRect(x, hz - h, w, h);
      for (let wy = hz - h + 8; wy < hz - 6; wy += 14)
        for (let wx = x + 5; wx < x + w - 5; wx += 11)
          if (R() > 0.55) { g.fillStyle = rgb(mix(light, [255, 220, 140], 0.5), 0.9); g.fillRect(wx, wy, 4, 6); }
      x += w + 2;
    }
  }
  if (has('agua') || has('olas')) {
    // Reflejo del cielo
    g.save(); g.globalAlpha = 0.55;
    g.translate(0, hz * 2); g.scale(1, -1);
    g.drawImage(c, 0, 0, W, hz, 0, 0, W, hz);
    g.restore();
    for (let y = hz; y < H; y += 5) {
      g.fillStyle = rgb(mix(deep, skyLow, R() * 0.4), 0.35);
      g.fillRect(R() * -50, y, W + 100, 2 + R() * 2);
    }
    if (orbPos) {
      for (let y = hz + 4; y < H; y += 7) {
        const spread = (y - hz) * 0.25 + 10;
        g.fillStyle = rgb(mix(light, [255, 255, 255], 0.5), 0.5 * (1 - (y - hz) / (H - hz)));
        g.fillRect(orbPos[0] - spread * R(), y, spread * (0.5 + R()), 3);
      }
    }
    if (has('olas')) {
      g.strokeStyle = rgb(mix(light, [255, 255, 255], 0.6), 0.5);
      g.lineWidth = 3;
      for (let i = 0; i < 30; i++) {
        const y = hz + R() * (H - hz), x = R() * W, w = W * 0.1;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 14, x + w, y); g.stroke();
      }
    }
  }
  if (has('campo')) {
    for (let i = 0; i < 400; i++) {
      g.strokeStyle = rgb(mix(ground, light, R() * 0.4), 0.6);
      g.lineWidth = 2;
      const x = R() * W, y = hz + R() * (H - hz);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 6, y - 10 - R() * 20); g.stroke();
    }
  }
  if (has('árboles')) {
    const n = 3 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? W * (0.78 + R() * 0.2) : W * R() * 0.22;
      const base = hz + (H - hz) * R() * 0.6, h = H * (0.25 + R() * 0.25);
      g.fillStyle = rgb(shade(deep, 0.5));
      g.fillRect(side - 6, base - h, 12, h);
      for (let k = 0; k < 7; k++) {
        g.fillStyle = rgb(mix(shade(ground, 0.6), deep, R()), 0.85);
        g.beginPath();
        g.arc(side + (R() - 0.5) * h * 0.5, base - h + (R() - 0.3) * h * 0.4, h * (0.12 + R() * 0.12), 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  if (has('flores')) {
    for (let i = 0; i < 160; i++) {
      g.fillStyle = rgb(pal[Math.floor(R() * 5)], 0.9);
      g.beginPath(); g.arc(R() * W, H - R() * (H - hz) * 0.5, 3 + R() * 6, 0, Math.PI * 2); g.fill();
    }
  }
  if (has('figura')) {
    const x = W * (0.35 + R() * 0.3), base = hz + (H - hz) * 0.35, h = H * 0.16;
    g.fillStyle = rgb(shade(deep, 0.3));
    g.beginPath(); g.ellipse(x, base - h * 0.45, h * 0.12, h * 0.4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x, base - h * 0.95, h * 0.09, 0, Math.PI * 2); g.fill();
  }
  if (has('niebla')) {
    gr = g.createLinearGradient(0, hz - H * 0.15, 0, hz + H * 0.15);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, rgb(mix(light, [255, 255, 255], 0.7), 0.45));
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, hz - H * 0.15, W, H * 0.3);
  }
  return c;
}
