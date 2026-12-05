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

  // Miedo: una vela corta en la oscuridad; la luz cae en esfera (no en columna) y apenas toca la mesa
  vela(x, y, k, N, p) {
    const [fx, fy] = p.focus;
    const dx = (x - fx) * k.ax, dy = (y - fy) * k.ay;
    // llama chica en gota, con mecha oscura en la base
    const flame = Math.exp(-((dx / 0.011) ** 2 + (Math.max(0, -dy) / 0.04 + Math.max(0, dy) / 0.013) ** 2));
    // luz esférica desde la llama: cae igual para todos lados
    const r = Math.hypot(dx, dy);
    const halo = glow(r, p.radius, p.hardness);
    // vela: cilindro corto color hueso, iluminado desde arriba y apenas de costado
    const top = 0.035, h = 0.12, w = 0.05;
    const inBody = sstep(w, w - 0.006, Math.abs(dx)) * sstep(top - 0.004, top + 0.004, dy) * sstep(top + h + 0.004, top + h - 0.004, dy);
    const lit = 0.62 + 0.3 * Math.exp(-r / 0.1) - (dy - top) * 1.2 - 0.18 * Math.max(0, dx / w);
    const rimTop = sstep(top + 0.014, top, dy) * inBody * 0.35;
    // cera derretida: gota corrida a un costado
    const drip = sstep(0.006, 0.002, Math.abs(dx - 0.026)) * sstep(top + 0.02, top + 0.03, dy) * sstep(top + 0.075, top + 0.05, dy) * 0.12;
    const wick = sstep(0.006, 0.002, Math.abs(dx)) * sstep(-0.014, -0.008, dy) * sstep(top + 0.004, top - 0.004, dy);
    // mesa: charco chico de luz y sombra de la vela
    const ty = top + h;
    const table = sstep(ty - 0.004, ty + 0.012, dy) * Math.exp(-((dx / 0.2) ** 2 + ((dy - ty) / 0.05) ** 2)) * 0.12;
    const smoke = (N.fbm(x * 3, y * 5) - 0.5) * 0.05 * halo;
    let v = 0.03 + 0.22 * halo * halo + 0.06 * halo + 0.9 * flame + table + smoke;
    v = mix(v, 0.3 + 0.75 * (lit - 0.35) + rimTop + drip, inBody);
    v = mix(v, 0.05, wick * 0.85);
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

  // Calma: marina al atardecer; disco de sol claro sobre el horizonte, cielo más frío arriba,
  // banda cálida en el horizonte y una columna de reflejo sobre el agua
  marina(x, y, k, N, p) {
    const [fx, fy] = p.focus, hz = 0.685;
    const d = dist(x, y, fx, fy, k);
    const g = glow(d, p.radius, p.hardness);
    const disk = sstep(0.052, 0.04, d) * sstep(hz, hz - 0.01, y);
    if (y < hz) {
      const streak = N.fbm(x * 1.0 * k.ax, y * 14 * k.ay);
      const band = Math.exp(-Math.pow((y - (hz - 0.03)) / 0.07, 2));
      const v = 0.12 + 0.2 * (y / hz) + 0.22 * band + 0.4 * g + 0.16 * (streak - 0.5) + 0.8 * disk;
      return { v, c: 0 };
    }
    const t = (y - hz) / (1 - hz);
    const col = Math.exp(-Math.pow((x - fx) * k.ax / (0.05 + 0.12 * t), 2));
    const rip = 0.55 + 0.45 * Math.sin(y * 220 * (1 - t * 0.5) + N.n2(x * 6, y * 40) * 5);
    const v = 0.3 - t * 0.2 + 0.06 * (N.fbm(x * 2, y * 20) - 0.5) + col * rip * (0.55 - t * 0.25) + g * 0.25;
    return { v, c: 0 };
  },

  // Nostalgia: interior al atardecer. Ventana arriba a la derecha (marco oscuro, 4 vidrios) que
  // tira rayos diagonales; en el piso, el rectángulo de luz proyectado y una silla en sombra
  interior(x, y, k, N, p) {
    const X = x * k.ax, Y = y * k.ay;
    // ventana (en unidades del ancho): centro, medio ancho y medio alto
    const wx = 0.78, wy = 0.52, hw = 0.15, hh = 0.25;
    const inx = sstep(hw + 0.01, hw - 0.01, Math.abs(X - wx)), iny = sstep(hh + 0.01, hh - 0.01, Math.abs(Y - wy));
    const frame = inx * iny > 0 ? 0 : 0;
    const outer = 1;
    const mull = sstep(0.026, 0.018, Math.abs(X - wx)) + sstep(0.026, 0.018, Math.abs(Y - wy));
    const pane = inx * iny * (1 - Math.min(1, mull));
    const g = glow(Math.hypot(X - wx, Y - wy), p.radius * 1.2, p.hardness);
    // rayos: se trazan hacia atrás, a lo largo de la dirección de la luz, hasta el borde inferior de la ventana
    const dX = -0.5, dY = 0.866, bottom = wy + hh;
    const t = (Y - bottom) / dY;
    const x0 = X - dX * t;
    let shaft = 0;
    if (t > 0) {
      const inside = sstep(hw, hw - 0.01, Math.abs(x0 - wx));
      const bar = 1 - sstep(0.026, 0.016, Math.abs(x0 - wx)); // sombra del travesaño vertical
      shaft = inside * bar * Math.exp(-t * 0.75);
    }
    const floorY = 1.22;
    const onFloor = sstep(floorY - 0.02, floorY + 0.02, Y);
    // el piso recibe la luz como un paralelogramo (más fuerte que en el aire)
    const patch = shaft * onFloor * sstep(1.66, 1.58, Y);
    const rays = shaft * (1 - onFloor) * (0.1 + 0.07 * N.fbm(x * 6, y * 6));
    // silla en sombra (respaldo con listones, asiento y patas)
    const cx = 0.46, sy = 1.36;
    const bx = cx - 0.2;
    const back = sstep(0.05, 0.04, Math.abs(X - bx)) * sstep(0.84, 0.86, Y) * sstep(sy + 0.03, sy, Y)
      + sstep(0.24, 0.22, Math.abs(X - bx - 0.1)) * sstep(0.05, 0.035, Math.abs(Y - 0.9))
      + sstep(0.2, 0.18, Math.abs(X - bx - 0.1)) * sstep(0.03, 0.02, Math.abs(Y - 1.08));
    const seat = sstep(0.24, 0.22, Math.abs(X - cx)) * sstep(0.05, 0.035, Math.abs(Y - sy));
    const legs = (sstep(0.04, 0.03, Math.abs(X - (cx - 0.2))) + sstep(0.04, 0.03, Math.abs(X - (cx + 0.2)))) * sstep(sy, sy + 0.03, Y) * sstep(1.68, 1.64, Y);
    const chair = Math.min(1, Math.max(back, seat, legs));
    const baseboard = sstep(0.006, 0.0, Math.abs(Y - floorY));
    let wall = 0.16 + 0.22 * g + 0.07 * (N.fbm(x * 3, y * 3) - 0.5) - 0.05 * onFloor;
    let v = wall + rays + 0.85 * patch - baseboard * 0.05;
    v = mix(v, 0.9 + 0.1 * g, pane);
    v = mix(v, 0.03, (1 - pane) * (1 - outer) * 0.0);
    v = mix(v, 0.02, chair * 0.95);
    // marco oscuro alrededor de los vidrios
    const frameDark = sstep(hw + 0.06, hw + 0.04, Math.abs(X - wx)) * sstep(hh + 0.06, hh + 0.04, Math.abs(Y - wy)) * (1 - pane);
    v = mix(v, 0.03, Math.min(1, frameDark + Math.min(1, mull) * inx * iny));
    void frame;
    return { v, c: (1 - g) * sstep(0.7, 0.1, x) * 0.55 };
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
