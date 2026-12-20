// Cómo suena el clima: cada mes de una ciudad, leído de su historial (Open-Meteo, datos ERA5),
// se convierte en una emoción, una época musical, una duración y eventos sonoros (lluvia, viento,
// nieve, sol). Funciones puras: la red vive en src/ui/climate.js.

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthName = (m) => MONTHS[m];
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

/**
 * Promedios por mes a partir de datos diarios de Open-Meteo (archive-api, `daily`).
 * @returns {Array<{month, tmax, tmin, tmean, rain, wetDays, wind, sun, daylight, days}>}
 */
export function monthlyFromDaily(daily) {
  const by = Array.from({ length: 12 }, () => ({ tmax: [], tmin: [], rain: [], wind: [], sun: [], day: [] }));
  const n = daily?.time?.length || 0;
  for (let i = 0; i < n; i++) {
    const m = Number(String(daily.time[i]).slice(5, 7)) - 1;
    if (!(m >= 0 && m < 12)) continue;
    const b = by[m];
    const push = (arr, v) => { if (Number.isFinite(v)) arr.push(v); };
    push(b.tmax, daily.temperature_2m_max?.[i]);
    push(b.tmin, daily.temperature_2m_min?.[i]);
    push(b.rain, daily.precipitation_sum?.[i]);
    push(b.wind, daily.wind_speed_10m_max?.[i]);
    push(b.sun, daily.sunshine_duration?.[i] / 3600);
    push(b.day, daily.daylight_duration?.[i] / 3600);
  }
  return by.map((b, month) => {
    const tmax = mean(b.tmax), tmin = mean(b.tmin);
    return {
      month, tmax, tmin, tmean: (tmax + tmin) / 2,
      rain: mean(b.rain), wetDays: b.rain.length ? b.rain.filter((r) => r >= 1).length / b.rain.length : 0,
      wind: mean(b.wind), sun: mean(b.sun), daylight: mean(b.day), days: b.tmax.length,
    };
  });
}

/** Clima templado genérico (sin conexión): una curva anual según la latitud. */
export function typicalClimate(lat = 40) {
  const south = lat < 0;
  const a = Math.abs(lat);
  return Array.from({ length: 12 }, (_, month) => {
    const ph = Math.cos(((month - (south ? 0.5 : 6.5)) / 12) * 2 * Math.PI); // 1 en pleno verano
    const tmean = 22 - a * 0.35 + ph * (4 + a * 0.22);
    const daylight = 12 + ph * (a / 90) * 7;
    return { month, tmax: tmean + 5, tmin: tmean - 5, tmean, rain: 2.2 - ph * 0.8, wetDays: 0.3 - ph * 0.12, wind: 18 - ph * 3, sun: daylight * (0.45 + ph * 0.25), daylight, days: 30 };
  });
}

/** Estación del mes según el hemisferio (en el trópico: temporada seca o de lluvias). */
export function seasonOf(month, lat, rain = 0) {
  if (Math.abs(lat) < 23.5) return rain >= 4 ? 'lluvias' : 'seca';
  const north = ['invierno', 'invierno', 'primavera', 'primavera', 'primavera', 'verano', 'verano', 'verano', 'otoño', 'otoño', 'otoño', 'invierno'];
  const s = north[month];
  if (lat >= 0) return s;
  return { invierno: 'verano', verano: 'invierno', primavera: 'otoño', otoño: 'primavera' }[s];
}

// El clima es de hoy: suena con géneros actuales (las épocas antiguas quedan para los cuadros)
const SEASON = {
  primavera: { emoji: '🌸', movement: 'folk', why: 'la primavera suena a guitarra acústica y canción que brota' },
  verano: { emoji: '☀️', movement: 'rock', why: 'el verano suena a pop de ventanas abiertas' },
  otoño: { emoji: '🍂', movement: 'lofi', why: 'el otoño suena a lo-fi: hojas, café y nostalgia' },
  invierno: { emoji: '❄️', movement: 'electronica', why: 'el invierno suena a sintetizador amplio y frío, como la noche larga' },
  lluvias: { emoji: '🌧️', movement: 'lofi', why: 'la temporada de lluvias suena a lo-fi junto a la ventana' },
  seca: { emoji: '🌞', movement: 'folk', why: 'la temporada seca suena a guitarra y camino' },
};

// El color del lugar: un instrumento que suena a ese país sobre el género de la estación
const REGIONS = [
  { cc: ['NO', 'SE', 'IS', 'FI', 'DK', 'FO'], lead: 'violin', drone: true, name: 'un violín nórdico (como el Hardanger) sobre un bordón' },
  { cc: ['IE'], lead: 'bagpipe', drone: true, name: 'una gaita irlandesa' },
  { cc: ['ES'], lead: 'guitar', name: 'una guitarra española' },
  { cc: ['PT'], lead: 'guitar', name: 'una guitarra de fado' },
  { cc: ['FR', 'IT'], lead: 'accordion', name: 'un acordeón de café' },
  { cc: ['AT', 'DE', 'CH', 'CZ', 'HU'], lead: 'violin', name: 'un violín de vals' },
  { cc: ['RU', 'UA', 'BY', 'PL'], lead: 'accordion', name: 'un bayán (acordeón del este)' },
  { cc: ['GR', 'TR', 'CY'], lead: 'dulcimer', name: 'cuerdas pulsadas del Mediterráneo oriental' },
  { cc: ['EG', 'MA', 'DZ', 'TN', 'SA', 'AE', 'JO', 'LB', 'IR', 'IQ', 'SY', 'QA', 'KW', 'OM', 'IL', 'PS'], lead: 'oboe', drone: true, name: 'un oboe que recuerda al ney y la zurna' },
  { cc: ['IN', 'PK', 'NP', 'BD', 'LK'], lead: 'sitar', drone: true, name: 'un sitar sobre un bordón' },
  { cc: ['JP'], lead: 'koto', name: 'un koto japonés' },
  { cc: ['KR'], lead: 'koto', name: 'un gayageum (cítara coreana)' },
  { cc: ['CN', 'TW', 'HK', 'MO', 'VN', 'TH'], lead: 'dulcimer', name: 'un yangqin (cítara de Asia)' },
  { cc: ['MX'], lead: 'trumpet', name: 'una trompeta de mariachi' },
  { cc: ['CU', 'DO', 'PR'], lead: 'trumpet', name: 'una trompeta del Caribe' },
  { cc: ['AR', 'UY'], lead: 'accordion', name: 'un bandoneón de tango' },
  { cc: ['BR'], lead: 'guitar', name: 'una guitarra de bossa nova' },
  { cc: ['PE', 'BO', 'EC', 'CL'], lead: 'panflute', name: 'una zampoña andina' },
  { cc: ['CO', 'VE', 'PA'], lead: 'accordion', name: 'un acordeón de vallenato' },
  { cc: ['US', 'CA'], lead: 'sax', name: 'un saxo de blues' },
  { cc: ['GB'], lead: 'guitar', name: 'una guitarra de pub británico' },
  { cc: ['NG', 'GH', 'SN', 'ML', 'KE', 'TZ', 'ZA', 'CI', 'CM', 'ET', 'UG', 'JM', 'HT'], lead: 'marimba', name: 'una marimba' },
];
/** Instrumento que da el color del país (código ISO de dos letras) o null. */
export function regionFlavor(cc) {
  const c = String(cc || '').toUpperCase();
  return REGIONS.find((r) => r.cc.includes(c)) || null;
}

/**
 * Lectura musical de un mes.
 * @param {object} c  promedios del mes (monthlyFromDaily)
 * @param {{lat?: number, city?: string}} where
 */
export function readMonth(c, { lat = 40, city = '', countryCode = '' } = {}) {
  const sunFrac = c.daylight > 0 ? clamp(c.sun / c.daylight) : 0.5;
  const T = c.tmean;
  const season = seasonOf(c.month, lat, c.rain);
  const S = SEASON[season];
  let movement = S.movement;
  let why = S.why;
  if (season === 'verano' && T >= 26 && sunFrac > 0.55) { movement = 'reggaeton'; why = 'un verano de calor suena a fiesta: reguetón al sol'; }
  if (season === 'invierno' && T >= 8 && c.rain >= 2.5) { movement = 'lofi'; why = 'un invierno templado y lluvioso suena a lo-fi junto a la ventana'; }
  let emotion;
  if (c.rain >= 6 && c.wind >= 30) emotion = 'miedo'; // temporal
  else if (c.rain >= 5) emotion = T < 12 ? 'tristeza' : 'nostalgia';
  else if (c.wind >= 32) emotion = 'incertidumbre';
  else if (sunFrac > 0.6 && T > 22) emotion = 'euforia';
  else if (sunFrac > 0.5 && T > 12) emotion = 'alegria';
  else if (T < 3 && sunFrac < 0.4) emotion = 'misterio';
  else if (T < 9) emotion = sunFrac > 0.45 ? 'calma' : 'nostalgia';
  else emotion = season === 'otoño' ? 'nostalgia' : season === 'primavera' ? 'amor' : 'calma';
  const intensity = Math.round((0.45 + 0.35 * sunFrac + 0.2 * clamp(c.wind / 40)) * 100) / 100;
  const seconds = Math.round(clamp(15 + c.daylight * 1.2, 20, 35));
  const fx = [];
  if (c.rain >= 1) fx.push({ kind: 'drops', at: 0, dur: Math.round(seconds * clamp(c.rain / 5, 0.3, 1)) });
  if (c.wind >= 22) fx.push({ kind: 'wind', at: 0.1, dur: Math.round(seconds * clamp(c.wind / 45, 0.3, 0.9)) });
  if (T <= 1) fx.push({ kind: 'grains', at: 0.2, dur: Math.round(seconds * 0.6) }); // nieve, cristales de hielo
  if (sunFrac > 0.55) fx.push({ kind: 'bell', at: 0.15, midi: 84 }); // el sol asoma
  if (emotion === 'miedo') fx.push({ kind: 'impact', at: 0.5 }); // un trueno
  const flavor = regionFlavor(countryCode);
  if (flavor?.drone) fx.push({ kind: 'drone', at: 0, dur: seconds });
  if (flavor) why += `, con ${flavor.name}`;
  const r1 = (x) => (Number.isFinite(x) ? Math.round(x) : '–');
  const where = city ? `${city} en ${monthName(c.month)}` : `${monthName(c.month)[0].toUpperCase()}${monthName(c.month).slice(1)}`;
  const text = `${where}: ${r1(c.tmin)}–${r1(c.tmax)} °C, ${r1(c.sun)} h de sol de ${r1(c.daylight)} h de luz, ` +
    `${c.rain >= 0.5 ? `${c.rain.toFixed(1)} mm de lluvia al día (llueve ${Math.round(c.wetDays * 100)} % de los días)` : 'casi sin lluvia'}, ` +
    `viento de ${r1(c.wind)} km/h. Suena a ${season} ${S.emoji}: ${why}.`;
  return { month: c.month, season, emoji: S.emoji, emotion, movement, lead: flavor?.lead, intensity, seconds, fx, text, title: `${where[0].toUpperCase()}${where.slice(1)}`, sunFrac };
}

/** Color de un mes para el calendario: temperatura (azul → rojo) y sol (luz). */
export function monthColor(c) {
  const k = clamp((c.tmean + 5) / 40);
  const hue = 220 - k * 210;
  const light = 30 + clamp(c.daylight > 0 ? c.sun / c.daylight : 0.5) * 35;
  return `hsl(${Math.round(hue)} 70% ${Math.round(light)}%)`;
}
