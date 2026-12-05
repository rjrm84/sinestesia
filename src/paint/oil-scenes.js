// Composiciones de valor para el óleo: cada emoción tiene un "boceto" de luces y sombras
// (horizonte, masa focal, formas) que después se cubre con pinceladas. Devuelven:
//   v: valor 0..1 antes de la curva de claroscuro; c: máscara del contracolor (0..1)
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

/** Distancia en unidades del lado corto. */
const dist = (x, y, fx, fy, k) => Math.hypot((x - fx) * k.ax, (y - fy) * k.ay);
/** Luz que cae desde el foco: hardness 0 = difusa, 1 = vela. */
const glow = (d, r, hard) => Math.exp(-Math.pow(d / r, 1.2 + hard * 1.4));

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

  // Miedo: una vela en la oscuridad, una figura apenas sugerida, iluminada desde abajo
  vela(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const dx = (x - fx) * k.ax, dy = (y - fy) * k.ay;
    // llama en forma de gota
    const flame = Math.exp(-((dx / 0.012) ** 2 + (Math.max(0, -dy) / 0.045 + Math.max(0, dy) / 0.015) ** 2));
    const halo = glow(Math.hypot(dx, dy * 0.9), p.radius, p.hardness);
    // vela (cilindro) bajo la llama
    const body = sstep(0.03, 0.022, Math.abs(dx)) * sstep(fy + 0.025, fy + 0.04, y) * sstep(fy + 0.24, fy + 0.22, y);
    const bodyLit = body * (0.55 - (y - fy) * 1.2 + 0.25 * (dx < 0 ? 0.3 : 1));
    // mesa que recibe la luz
    const table = sstep(fy + 0.215, fy + 0.235, y) * Math.exp(-((dx / 0.35) ** 2)) * Math.exp(-(y - fy - 0.22) * 6);
    // rostro/figura arriba, iluminado desde abajo
    const fig = Math.exp(-(((x - fx) * k.ax / 0.15) ** 2 + ((y - (fy - 0.2)) * k.ay / 0.22) ** 2));
    const figLit = fig * sstep(fy - 0.4, fy - 0.08, y) * 0.32;
    const smoke = (N.fbm(x * 3, y * 5) - 0.5) * 0.06 * halo;
    const v = 0.04 + 0.95 * flame + 0.3 * halo * halo + 0.12 * halo + bodyLit * 0.45 + table * 0.3 + figLit + smoke;
    return { v, c: 0 };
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

  // Calma: marina al atardecer, horizonte bajo, el sol se refleja en una columna sobre el agua
  marina(x, y, k, N, p) {
    const [fx, fy] = p.focus, hz = 0.665;
    const g = glow(dist(x, y, fx, fy, k), p.radius, p.hardness);
    if (y < hz) {
      const streak = N.fbm(x * 1.0 * k.ax, y * 14 * k.ay);
      const v = 0.3 + 0.3 * (y / hz) + 0.5 * g + 0.22 * (streak - 0.5);
      return { v, c: 0.2 * (1 - g) };
    }
    const t = (y - hz) / (1 - hz);
    const col = Math.exp(-Math.pow((x - fx) * k.ax / (0.05 + 0.12 * t), 2));
    const rip = 0.55 + 0.45 * Math.sin(y * 220 * (1 - t * 0.5) + N.n2(x * 6, y * 40) * 5);
    const v = 0.34 - t * 0.2 + 0.08 * (N.fbm(x * 2, y * 20) - 0.5) + col * rip * (0.6 - t * 0.25) + g * 0.3;
    return { v, c: 0.25 * (1 - col) };
  },

  // Nostalgia: interior al atardecer; la ventana a la derecha, un charco de luz en el piso, un jarrón
  interior(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const floor = 0.72;
    // ventana: rectángulo blando
    const win = sstep(0.13, 0.09, Math.abs(x - fx) * k.ax) * sstep(0.2, 0.15, Math.abs(y - fy) * k.ay);
    const mullion = sstep(0.008, 0.0, Math.abs(x - fx) * k.ax) + sstep(0.008, 0.0, Math.abs(y - fy) * k.ay);
    const g = glow(dist(x, y, fx, fy, k), p.radius, p.hardness);
    // la luz cae en diagonal hacia el piso, a la izquierda
    const lx = fx - (y - fy) * 0.75;
    const shaft = y > fy ? Math.exp(-Math.pow((x - lx) * k.ax / (0.12 + (y - fy) * 0.25), 2)) * sstep(floor - 0.05, floor + 0.05, y) * 0.5 : 0;
    // mesa + jarrón con rim light
    const vx = 0.36, vy = 0.6;
    const vase = sstep(0.07, 0.06, Math.hypot((x - vx) * k.ax, (y - vy) * k.ay * 0.65)) * sstep(vy - 0.13, vy - 0.1, y);
    const table = sstep(0.004, 0.0, Math.abs(y - 0.66) - 0.012) * sstep(0.62, 0.55, Math.abs(x - 0.36) * 2);
    const rim = vase * sstep(vx - 0.01, vx + 0.07, x) * 0.5;
    const wall = 0.2 + 0.25 * g + 0.08 * (N.fbm(x * 3, y * 3) - 0.5) - (y > floor ? 0.06 : 0);
    let v = wall + 0.7 * win * (1 - mullion * 0.8) + shaft + rim;
    v = mix(v, 0.08, vase * (1 - rim) * 0.85 + table * 0.6);
    return { v, c: (1 - g) * sstep(0.6, 0.2, x) * 0.8 };
  },

  // Euforia: estallido central de luz con rayos y anillos; varias luces secundarias
  estallido(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const dx = (x - fx) * k.ax, dy = (y - fy) * k.ay;
    const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const rays = Math.pow(N.n2(a * 3.2 + 10, 0.5) * 0.6 + N.n2(a * 9 + 3, 1.5) * 0.4, 2.2);
    const g = glow(d, p.radius, p.hardness);
    const ring = Math.exp(-(((d - 0.5) / 0.12) ** 2)) * 0.06;
    const sec = glow(dist(x, y, 0.2, 0.2, k), 0.12, 0.6) * 0.35 + glow(dist(x, y, 0.82, 0.72, k), 0.14, 0.6) * 0.3;
    const v = 0.1 + 0.65 * g + rays * 0.7 * Math.exp(-d * 1.1) + ring + sec + 0.12 * (N.fbm(x * 3, y * 3) - 0.5);
    return { v, c: 0 };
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
      rim = Math.max(rim, edgeIn * (1 - sstep(0.1, 0.45, Math.max(0, dy))) );
    }
    const winL = sstep(0.55, 0.0, x) * 0.1 * (1 - y);
    const bg = 0.16 + 0.62 * g + winL + 0.1 * (N.fbm(x * 2.5, y * 2.5) - 0.5);
    const v = mix(bg, 0.05 + 0.08 * N.fbm(x * 4, y * 4) + rim * 0.55, mass * 0.94);
    return { v, c: 0 };
  },
};
