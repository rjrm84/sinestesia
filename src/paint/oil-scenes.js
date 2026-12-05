// Composiciones de valor para el óleo: cada emoción tiene un "boceto" de luces y sombras
// (horizonte, masa focal, formas) que después se cubre con pinceladas. Devuelven:
//   v: valor 0..1 antes de la curva de claroscuro; c: máscara del contracolor (0..1)
//   col, w: color RGB explícito (0..255) y su peso 0..1, para piezas que el diseñador fijó en hex
// Coordenadas normalizadas: x, y en 0..1 (y hacia abajo); k = { ax, ay } escala al lado corto.

export function makeNoise(rand) {
  const P = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
  for (let i = 0; i < 512; i++) P[i] = base[i & 255];
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const h = (i, j) => P[P[X + i] + Y + j] / 255;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
  };
  const fbm = (x, y, o = 4) => { let a = 0.5, s = 0, t = 0; for (let i = 0; i < o; i++) { s += a * n2(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s / t; };
  return { n2, fbm };
}

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Compone un color explícito encima (src over dst, w es cobertura). */
const over = (dst, src, a) => {
  if (a <= 0) return dst;
  const w = dst?.w || 0;
  const nw = a + w * (1 - a);
  if (!dst || nw <= 0) return { col: src.slice(), w: Math.min(1, a) };
  const u = a / nw;
  return { col: mix3(dst.col, src, u), w: Math.min(1, nw) };
};

/** Distancia en unidades del lado corto. */
const dist = (x, y, fx, fy, k) => Math.hypot((x - fx) * k.ax, (y - fy) * k.ay);
/** Luz que cae desde el foco: hardness 0 = difusa, 1 = vela. */
const glow = (d, r, hard) => Math.exp(-Math.pow(d / r, 1.2 + hard * 1.4));

/** Intersección del rayo inverso (dX, dY) con un rectángulo centrado. Devuelve largo de t > 0. */
export function rayHitRect(X, Y, cx, cy, hx, hy, dX, dY) {
  const ty0 = (Y - (cy + hy)) / dY, ty1 = (Y - (cy - hy)) / dY;
  const tx0 = (cx - hx - X) / -dX, tx1 = (cx + hx - X) / -dX;
  const tLo = Math.max(Math.min(ty0, ty1), Math.min(tx0, tx1), 0);
  const tHi = Math.min(Math.max(ty0, ty1), Math.max(tx0, tx1));
  return Math.max(0, tHi - tLo);
}

export const INTERIOR = { wx: 0.78, wy: 0.52, hw: 0.15, hh: 0.25, dX: -0.5, dY: 0.866, floorY: 1.22 };

/** Máscara del haz de la ventana de nostalgia (1 = dentro). airOnly: entre el alféizar y el piso. */
export function interiorShaft(x, y, k, airOnly = false) {
  const X = x * k.ax, Y = y * k.ay, g = INTERIOR;
  const hit = rayHitRect(X, Y, g.wx, g.wy, g.hw, g.hh, g.dX, g.dY);
  if (hit <= 0) return 0;
  if (airOnly && (Y <= g.wy + g.hh + 0.01 || Y >= g.floorY)) return 0;
  return sstep(0, 0.02, hit);
}

export const SCENES = {
  // Alegría: paisaje a pleno aire, sol arriba a la derecha, nubes que se abren, campos en diagonal
  'pleno-aire'(x, y, k, N, p) {
    const [fx, fy] = p.focus, hz = 0.6;
    const g = glow(dist(x, y, fx, fy, k), p.radius, p.hardness);
    if (y < hz) {
      const cl = sstep(0.46, 0.72, N.fbm(x * 2.2 * k.ax + 3, y * 4.5 * k.ay));
      const lit = 0.45 + 0.55 * g;
      const v = 0.36 + 0.5 * g + cl * (0.12 + 0.35 * lit) - (1 - y / hz) * 0.06;
      return { v, c: (1 - cl) * (1 - g * 0.8) };
    }
    const t = (y - hz) / (1 - hz);
    const band = Math.sin((x * 1.3 - t * 2.4) * Math.PI * 2 * 0.7 + N.fbm(x * 3, y * 3) * 3);
    const patch = glow(dist(x, y, fx - 0.1, hz + 0.1, k), 0.5, 0.2);
    const tree = sstep(0.55, 0.75, N.fbm(x * 4 + 7, y * 4)) * sstep(0.4, 0.1, x) * sstep(hz - 0.05, hz + 0.12, y);
    let v = 0.3 - t * 0.25 + 0.12 * band + 0.2 * (N.fbm(x * 5, y * 9) - 0.5) + 0.3 * patch;
    v = mix(v, 0.06, tree * 0.9);
    // copas de árboles que asoman sobre el horizonte
    return { v, c: 0.15 * (1 - t) };
  },

  // Tristeza: noche de lluvia sobre el agua, una sola luz cálida chiquita abajo a la izquierda
  lluvia(x, y, k, N, p) {
    const [fx, fy] = p.focus, hz = 0.66;
    const d = dist(x, y, fx, fy, k);
    const g = glow(d, p.radius, p.hardness);
    const rain = (N.n2(x * 70 * k.ax, y * 3) - 0.5) * 0.12;
    if (y < hz) {
      const bands = N.fbm(x * 1.2 * k.ax, y * 9 * k.ay);
      const v = 0.18 + 0.28 * (y / hz) + 0.28 * (bands - 0.5) + 0.5 * g + rain;
      return { v, c: 0 };
    }
    // agua: reflejo vertical de la luz que se rompe en franjas
    const refl = Math.exp(-Math.pow((x - fx) * k.ax / 0.06, 2)) * Math.exp(-(y - hz) * 3.2);
    const rip = 0.5 + 0.5 * Math.sin(y * 260 + N.n2(x * 8, y * 30) * 6);
    const v = 0.2 - (y - hz) * 0.35 + 0.12 * (N.fbm(x * 2, y * 18) - 0.5) + refl * rip * 0.75 + 0.35 * g + rain * 0.6;
    return { v, c: 0 };
  },

  // Incertidumbre: niebla; siluetas que se deshacen, foco descentrado y borroso
  niebla(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const g = glow(dist(x, y, fx, fy, k), p.radius, p.hardness);
    const hz = 0.62 + 0.05 * (N.fbm(x * 2, 3) - 0.5);
    const ground = sstep(hz - 0.08, hz + 0.25, y);
    const sil = sstep(0.5, 0.7, N.fbm(x * 3.5 * k.ax + 11, y * 2.2)) * sstep(0.25, 0.6, y) * (1 - g);
    const mist = N.fbm(x * 1.5 * k.ax + 5, y * 2.5 * k.ay);
    const v = 0.4 + 0.42 * g + 0.25 * (mist - 0.5) - 0.18 * ground - 0.25 * sil;
    return { v, c: 0 };
  },

  // Miedo: una vela corta en la oscuridad. Cuerpo color cera, rim light del lado de la llama,
  // núcleo chico crema (no una figura brillante) y un óvalo de luz cálida sobre la mesa.
  vela(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const dx = (x - fx) * k.ax, dy = (y - fy) * k.ay;
    const CERA = [201, 162, 122]; // #C9A27A
    const RIM = [242, 212, 155]; // #F2D49B
    const CORE = [255, 241, 201]; // #FFF1C9
    const MESA = [224, 190, 140]; // mezcla 55% entre #C9A27A y #F2D49B
    // llama chica en gota, separada del cuerpo por la mecha, con núcleo crema
    const flame = Math.exp(-((dx / 0.007) ** 2 + (Math.max(0, -(dy + 0.016)) / 0.018 + Math.max(0, dy + 0.016) / 0.007) ** 2));
    const core = Math.exp(-((dx / 0.0028) ** 2 + ((dy + 0.022) / 0.0045) ** 2));
    const r = Math.hypot(dx, dy);
    const halo = glow(r, p.radius, p.hardness);
    // cilindro corto y claramente de cera, no una figura
    const top = 0.012, h = 0.10, w = 0.034;
    const inBody = sstep(w, w - 0.005, Math.abs(dx)) * sstep(top - 0.003, top + 0.003, dy) * sstep(top + h + 0.003, top + h - 0.003, dy);
    const lit = 0.78 + 0.12 * Math.exp(-Math.max(0, dy - top) / 0.08) - 0.06 * Math.max(0, dx / w);
    const wick = sstep(0.0032, 0.0014, Math.abs(dx)) * sstep(-0.016, -0.01, dy) * sstep(top + 0.003, top - 0.002, dy);
    const rimW = 0.005;
    const onTop = sstep(top + rimW * 2.4, top, dy) * sstep(top - rimW, top + rimW * 0.4, dy);
    const onShoulder = sstep(top + 0.022, top, dy) * sstep(w + rimW, w - rimW, Math.abs(dx)) * sstep(w - rimW * 2, w, Math.abs(dx));
    const rim = inBody * Math.max(onTop, onShoulder * 0.9);
    // mesa: óvalo achatado (luz sobre un plano, no un montículo)
    const ty = top + h;
    const ovalR = Math.hypot(dx / 0.175, (dy - ty) / (0.175 * 0.3));
    const table = sstep(1.05, 0.35, ovalR) * sstep(ty - 0.004, ty + 0.002, dy);
    const smoke = (N.fbm(x * 3, y * 5) - 0.5) * 0.03 * halo;
    let v = 0.03 + 0.12 * halo * halo + 0.04 * halo + 0.7 * flame + 0.45 * core + 0.28 * table + smoke;
    v = mix(v, 0.68 + 0.12 * (lit - 0.7), inBody);
    v = mix(v, 0.04, wick * 0.9);
    let ov = over(null, MESA, table * 0.88);
    ov = over(ov, CERA, inBody * 0.7);
    ov = over(ov, RIM, rim * 0.96);
    ov = over(ov, CORE, core * 0.99);
    return { v, c: 0, ...(ov || {}) };
  },

  // Ira: incendio desde abajo, lenguas de fuego, humo cruzado por diagonales, crestas negras
  fuego(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const dx = (x - fx) * k.ax;
    const up = Math.max(0, fy + 0.15 - y);
    const tongues = N.fbm(x * 5 * k.ax, y * 2.2 * k.ay + 3);
    const flame = sstep(0.35 + up * 1.2, 0.75 + up * 0.8, tongues + 0.55 - Math.abs(dx) * 1.6) * sstep(0.15, 0.5, y);
    const core = glow(dist(x, y, fx, fy, k), p.radius, p.hardness);
    const smoke = N.fbm(x * 2 * k.ax + 9, y * 3);
    const brk = sstep(0.4, 0.65, N.fbm(x * 3 + 21, y * 3));
    const diag = (Math.max(0, Math.sin((x * 1.2 + y * 1.6) * 9 + smoke * 6)) ** 8 * 0.12 + Math.max(0, Math.sin((x * 1.4 - y * 1.2) * 8 + smoke * 5)) ** 10 * 0.1) * brk;
    const ridge = sstep(0.0, 0.02, y - (0.86 + 0.06 * Math.sin(x * 7) + 0.05 * (N.fbm(x * 6, 1) - 0.5)));
    let v = 0.12 + 0.18 * (smoke - 0.5) + 0.62 * core + 0.55 * flame * (0.5 + 0.5 * core) + diag * (1 - flame);
    v = mix(v, 0.03, ridge * (1 - core * 0.5));
    return { v, c: 0 };
  },

  // Calma: marina al atardecer. Cielo en degradado (sin turquesa), disco de sol #F3E6C4
  // con halo, y el turquesa #4FB0A5 solo en el agua.
  marina(x, y, k, N, p) {
    const [fx, fy] = p.focus, hz = 0.685;
    const d = dist(x, y, fx, fy, k);
    const g = glow(d, p.radius, p.hardness);
    const SUN = [243, 230, 196]; // #F3E6C4
    const SKY0 = [14, 33, 36]; // #0E2124
    const SKY40 = [31, 68, 72]; // #1F4448
    const WARM = [124, 160, 147]; // 35% de #F3E6C4 sobre #3C7A78
    const TEAL = [79, 176, 165]; // #4FB0A5, solo en el agua
    const disk = sstep(0.054, 0.046, d);
    const halo = Math.exp(-((d / 0.18) ** 2));
    if (y < hz) {
      const streak = N.fbm(x * 1.0 * k.ax, y * 14 * k.ay);
      const sky = y <= 0.40
        ? mix3(SKY0, SKY40, sstep(0, 0.40, y))
        : y < 0.55
          ? mix3(SKY40, WARM, sstep(0.40, 0.55, y))
          : WARM;
      const v = 0.12 + 0.18 * (y / hz) + 0.35 * g + 0.12 * (streak - 0.5) + 0.9 * disk + 0.28 * halo;
      let ov = { col: sky, w: 0.94 };
      ov = over(ov, mix3(sky, SUN, 0.6), halo * 0.6 * (1 - disk));
      ov = over(ov, SUN, disk);
      return { v, c: 0, ...ov };
    }
    const t = (y - hz) / (1 - hz);
    const col = Math.exp(-Math.pow((x - fx) * k.ax / (0.05 + 0.12 * t), 2));
    const rip = 0.55 + 0.45 * Math.sin(y * 220 * (1 - t * 0.5) + N.n2(x * 6, y * 40) * 5);
    const v = 0.3 - t * 0.2 + 0.06 * (N.fbm(x * 2, y * 20) - 0.5) + col * rip * (0.55 - t * 0.25) + g * 0.25;
    const deep = mix3([14, 33, 36], TEAL, 0.5);
    const water = mix3(deep, TEAL, sstep(1, 0.12, t) * 0.9);
    let ov = { col: water, w: 0.9 };
    ov = over(ov, mix3(TEAL, SUN, 0.5), col * rip * (0.75 - t * 0.3));
    return { v, c: 0, ...ov };
  },

  // Nostalgia: interior al atardecer. Ventana arriba a la derecha (marco oscuro, 4 vidrios)
  // que proyecta un solo trapecio en el piso, con las 4 divisiones, en diagonal abajo-izquierda.
  // Silla simple (respaldo, asiento, 2 patas) con rim light hacia la ventana.
  interior(x, y, k, N, p) {
    const X = x * k.ax, Y = y * k.ay;
    const { wx, wy, hw, hh, dX, dY, floorY } = INTERIOR;
    const inx = sstep(hw + 0.01, hw - 0.01, Math.abs(X - wx)), iny = sstep(hh + 0.01, hh - 0.01, Math.abs(Y - wy));
    const mull = sstep(0.026, 0.018, Math.abs(X - wx)) + sstep(0.026, 0.018, Math.abs(Y - wy));
    const pane = inx * iny * (1 - Math.min(1, mull));
    const g = glow(Math.hypot(X - wx, Y - wy), p.radius * 1.2, p.hardness);
    const beam = sstep(0, 0.02, rayHitRect(X, Y, wx, wy, hw, hh, dX, dY));
    const mullV = sstep(0, 0.016, rayHitRect(X, Y, wx, wy, 0.03, hh, dX, dY));
    const mullH = sstep(0, 0.016, rayHitRect(X, Y, wx, wy, hw, 0.03, dX, dY));
    const paneProj = beam * (1 - Math.max(mullV, mullH) * 0.96);
    const onFloor = sstep(floorY - 0.01, floorY + 0.02, Y);
    // un solo trapecio en el piso, con las 4 divisiones del marco, sin manchas sueltas
    const patch = paneProj * onFloor * sstep(1.66, 1.58, Y);
    const rays = paneProj * (1 - onFloor) * sstep(wy + hh, wy + hh + 0.04, Y) * (0.16 + 0.06 * N.fbm(x * 4, y * 4));
    // silla simple, a la derecha del trapecio (en sombra), con rim hacia la ventana
    const WOOD = [74, 49, 33], RIM = [232, 199, 154];
    const px = 0.0055;
    const seatX = 0.64, seatY = 1.26, seatW = 0.24, seatH = 0.045;
    const backX = seatX - seatW + 0.03, backY0 = 0.92, backY1 = seatY + seatH * 0.45, backW = 0.048;
    const legW = 0.028, legTop = seatY + seatH * 0.45, legBot = 1.50;
    const leg1X = backX + 0.014, leg2X = seatX + seatW - 0.055;
    const inX = (cx, hw) => sstep(hw, hw - 0.007, Math.abs(X - cx));
    const inY = (y0, y1) => sstep(y0 - 0.005, y0 + 0.005, Y) * sstep(y1 + 0.005, y1 - 0.005, Y);
    const seat = inX(seatX, seatW) * sstep(seatH, seatH - 0.006, Math.abs(Y - seatY));
    const back = inX(backX, backW) * inY(backY0, backY1);
    const leg = (lx) => inX(lx, legW) * inY(legTop, legBot);
    const chair = Math.max(seat, back, leg(leg1X), leg(leg2X));
    // rim light de 2 px en los bordes que miran a la ventana (derecha y, en el asiento, arriba)
    const right = (cx, hw, y0, y1) => sstep(cx + hw - px * 2.2, cx + hw - px * 0.3, X) * sstep(cx + hw + px, cx + hw, X) * inY(y0, y1);
    const rim = Math.max(
      right(backX, backW, backY0, backY1),
      right(seatX, seatW, seatY - seatH, seatY + seatH),
      right(leg2X, legW, legTop, legBot),
      inX(seatX, seatW) * sstep(seatY - seatH, seatY - seatH + px * 2, Y) * sstep(seatY - seatH - px, seatY - seatH, Y),
    );
    const baseboard = sstep(0.006, 0.0, Math.abs(Y - floorY));
    let wall = 0.16 + 0.22 * g + 0.07 * (N.fbm(x * 3, y * 3) - 0.5) - 0.05 * onFloor;
    let v = wall + rays + 0.8 * patch - baseboard * 0.05;
    v = mix(v, 0.9 + 0.1 * g, pane);
    v = mix(v, 0.28, chair * 0.95);
    v = mix(v, 0.72, rim * 0.9);
    const frameDark = sstep(hw + 0.06, hw + 0.04, Math.abs(X - wx)) * sstep(hh + 0.06, hh + 0.04, Math.abs(Y - wy)) * (1 - pane);
    v = mix(v, 0.03, Math.min(1, frameDark + Math.min(1, mull) * inx * iny));
    let ov = over(null, [232, 199, 154], patch * 0.62 + rays * 0.35);
    ov = over(ov, [42, 28, 18], Math.max(mullV, mullH) * onFloor * beam * 0.9);
    ov = over(ov, WOOD, chair * 0.95);
    ov = over(ov, RIM, Math.min(1, rim) * 0.96);
    return { v, c: (1 - g) * sstep(0.7, 0.1, x) * 0.55, ...(ov || {}) };
  },

  // Euforia: estallido central. Núcleo claro, anillo naranja #FFB347 entre 0.12 y 0.2,
  // magenta medio solo en los rayos que salen del anillo, violeta oscuro en los bordes (~45%).
  estallido(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const dx = (x - fx) * k.ax, dy = (y - fy) * k.ay;
    const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const rays = Math.pow(N.n2(a * 3.2 + 10, 0.5) * 0.55 + N.n2(a * 9 + 3, 1.5) * 0.45, 2.7);
    const g = glow(d, p.radius, p.hardness);
    const DARK = [26, 6, 32]; // #1A0620
    const VIO = [91, 15, 94]; // #5B0F5E
    const MAG = [194, 30, 122]; // #C21E7A
    const ORNG = [255, 179, 71]; // #FFB347
    const CORE_C = [255, 246, 168]; // #FFF6A8
    const ring = sstep(0.11, 0.125, d) * sstep(0.21, 0.19, d);
    const core = sstep(0.12, 0.08, d);
    const ray = rays * sstep(0.18, 0.22, d) * Math.exp(-Math.max(0, d - 0.2) * 0.85);
    const sec = glow(dist(x, y, 0.2, 0.2, k), 0.12, 0.6) * 0.12 + glow(dist(x, y, 0.82, 0.72, k), 0.14, 0.6) * 0.1;
    let v = 0.06 + 0.55 * core + 0.4 * ring + ray * 0.5 + 0.12 * g * sstep(0.2, 0.45, d) + sec * 0.1
      + 0.07 * (N.fbm(x * 3, y * 3) - 0.5);
    const field = mix3(DARK, VIO, sstep(0.65, 0.18, d) * 0.7);
    let ov = { col: field, w: 0.96 };
    ov = over(ov, MAG, sstep(0.1, 0.32, ray) * 0.92);
    ov = over(ov, ORNG, ring);
    ov = over(ov, CORE_C, core);
    return { v, c: 0, ...ov };
  },

  // Misterio: nocturno; luna a contraluz arriba, montañas, un camino que lleva a la luz, estrellas
  nocturno(x, y, k, N, p) {
    const [fx, fy] = p.focus, hz = 0.6;
    const g = glow(dist(x, y, fx, fy, k), p.radius, p.hardness);
    const moon = sstep(0.05, 0.04, dist(x, y, fx, fy, k));
    const mt = hz - 0.14 + 0.08 * N.fbm(x * 4 * k.ax, 2) + 0.06 * Math.abs(Math.sin(x * 5 + 1));
    const mountains = sstep(mt - 0.005, mt + 0.005, y);
    const rim = Math.exp(-Math.pow((y - mt) / 0.008, 2)) * 0.25 * (1 - Math.abs(x - fx) * 1.2);
    const sky = 0.14 + 0.28 * (1 - y / hz) * 0.4 + 0.55 * g + 0.6 * moon + (N.n2(x * 160, y * 160) > 0.93 ? 0.35 : 0) * (1 - g);
    // camino: se angosta hacia el horizonte, debajo de la luna
    const t = (y - hz) / (1 - hz);
    const road = y > hz ? sstep(0.04 + t * 0.32, 0.02 + t * 0.26, Math.abs(x - fx) * k.ax) : 0;
    const ground = 0.08 + 0.06 * (N.fbm(x * 4, y * 8) - 0.5) + road * (0.42 - t * 0.2);
    const v = y < mt ? sky : mix(0.07 + rim, ground, sstep(hz - 0.02, hz + 0.02, y));
    return { v: v + rim * (y < mt ? 1 : 0), c: 0 };
  },

  // Amor: dos siluetas grandes que se acercan frente con frente, a contraluz; la luz entre ellas
  abrazo(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const g = glow(dist(x, y, fx, fy, k), p.radius, p.hardness);
    const X = (x - 0.5) * k.ax, Y = y * k.ay, hy = 0.43 * k.ay;
    let mass = 0, rim = 0;
    for (const s of [-1, 1]) {
      const hx = s * 0.15;
      // cabeza levemente inclinada hacia el centro
      const dx = X - hx, dy = Y - hy;
      const t = -0.3 * s, rx = dx * Math.cos(t) - dy * Math.sin(t), ry = dx * Math.sin(t) + dy * Math.cos(t);
      const head = sstep(1.04, 0.96, Math.hypot(rx / 0.12, ry / 0.155));
      // cuello y hombros: del borde interno hacia afuera, ensanchándose hacia abajo
      const dn = Y - (hy + 0.12);
      const inner = s * 0.075 + s * Math.max(0, dn) * 0.12 - s * sstep(0, 0.1, dn) * 0.03;
      const body = sstep(-0.02, 0.03, dn) * sstep(-0.01, 0.01, s * (X - inner));
      const shoulder = sstep(-0.04, 0.0, dn + 0.02) * sstep(0.18, 0.1, Math.abs(X - hx - s * 0.12)) * sstep(-0.01, 0.06, dn);
      const m = Math.max(head, body, shoulder);
      // borde iluminado del lado que mira a la luz (interno y superior)
      const edgeIn = Math.exp(-Math.pow((rx + s * 0.11) / 0.025, 2)) * head + Math.exp(-Math.pow((X - inner) / 0.02, 2)) * body;
      mass = Math.max(mass, m);
      rim = Math.max(rim, edgeIn * (1 - sstep(0.1, 0.45, Math.max(0, dy))));
    }
    const winL = sstep(0.55, 0.0, x) * 0.1 * (1 - y);
    const bg = 0.16 + 0.62 * g + winL + 0.1 * (N.fbm(x * 2.5, y * 2.5) - 0.5);
    const v = mix(bg, 0.05 + 0.08 * N.fbm(x * 4, y * 4) + rim * 0.55, mass * 0.94);
    return { v, c: 0 };
  },
};
