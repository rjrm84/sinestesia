// Detección de altura monofónica (YIN, de Cheveigné & Kawahara 2002) para voz e instrumentos.
// Trabaja sobre un bloque del dominio temporal (p. ej. AnalyserNode.getFloatTimeDomainData).

const MIN_HZ = 60;
const MAX_HZ = 1500;
const THRESHOLD = 0.15; // umbral absoluto de YIN sobre la diferencia normalizada
const MAX_APERIODIC = 0.3; // por encima de esto el bloque es ruido/polifonía → sin altura
const SILENCE_RMS = 0.006; // ≈ −44 dBFS

let scratch = new Float32Array(0);

/**
 * @param {Float32Array} buf muestras en [-1, 1]
 * @param {number} sampleRate
 * @returns {{hz:number, midi:number, clarity:number} | null}
 */
export function detectPitch(buf, sampleRate) {
  const n = buf.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += buf[i];
  mean /= n;
  let rms = 0;
  for (let i = 0; i < n; i++) { const s = buf[i] - mean; rms += s * s; }
  rms = Math.sqrt(rms / n);
  if (!(rms > SILENCE_RMS)) return null;

  const minTau = Math.max(2, Math.floor(sampleRate / (MAX_HZ * 1.08)));
  // La ventana de integración debe cubrir al menos un periodo completo del tono más grave
  let maxTau = Math.ceil(sampleRate / MIN_HZ);
  if (maxTau > n / 2) maxTau = Math.floor(n / 2);
  const W = n - maxTau;
  if (W < minTau * 2) return null;

  if (scratch.length < maxTau + 2) scratch = new Float32Array(maxTau + 2);
  const d = scratch;

  // 1-2) Función de diferencia y diferencia normalizada por la media acumulada (CMNDF)
  d[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const diff = buf[i] - buf[i + tau];
      sum += diff * diff;
    }
    running += sum;
    d[tau] = running > 0 ? (sum * tau) / running : 1;
  }

  // 3) Primer mínimo por debajo del umbral (evita errores de octava hacia abajo)
  let tau = -1;
  for (let t = minTau; t < maxTau; t++) {
    if (d[t] < THRESHOLD) {
      while (t + 1 < maxTau && d[t + 1] < d[t]) t++;
      tau = t;
      break;
    }
  }
  // 4) Si nada cruza el umbral, el mínimo global (si es razonablemente periódico)
  if (tau < 0) {
    let best = minTau;
    for (let t = minTau + 1; t < maxTau; t++) if (d[t] < d[best]) best = t;
    if (d[best] > MAX_APERIODIC) return null;
    tau = best;
  }
  // No aceptar el borde del rango (sería un tono fuera de 60–1500 Hz)
  if (tau <= minTau || tau >= maxTau - 1) return null;

  // 5) Interpolación parabólica del mínimo
  const a = d[tau - 1], b = d[tau], c = d[tau + 1];
  const den = a - 2 * b + c;
  const shift = den > 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
  const period = tau + shift;
  const hz = sampleRate / period;
  if (hz < MIN_HZ * 0.97 || hz > MAX_HZ * 1.03) return null;
  const clarity = Math.max(0, Math.min(1, 1 - (b - 0.25 * (a - c) * shift)));
  return { hz, midi: 69 + 12 * Math.log2(hz / 440), clarity };
}
