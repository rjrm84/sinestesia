// Integración con Claude: interpreta la música (→ dirección de arte) y lee cuadros (→ composición).
// La clave la pone el propio usuario y se guarda solo en su navegador.

import Anthropic from '@anthropic-ai/sdk';
import { ELEMENTS } from '../paint/scene.js';
import { STYLE_NAMES } from '../paint/painter.js';
import { EMOTION_IDS } from '../compose/emotion.js';
import { MOVEMENT_IDS, GENRE_IDS, GENRES, movementForGenre } from '../compose/movements.js';
import { redact } from '../robust/messages.js';
import { API_BASE, license } from '../api.js';
import { settings, describeLocalError } from './settings.js';

export { settings, MODELS, describeLocalError } from './settings.js';

function client() {
  if (settings.viaServer) {
    // Intermediario: la clave real vive en el servidor; aquí solo viaja la licencia Pro (si hay)
    const lic = license.get();
    return new Anthropic({
      apiKey: 'servidor-sinestesia', baseURL: `${API_BASE}/api/anthropic`, dangerouslyAllowBrowser: true, maxRetries: 1,
      defaultHeaders: lic ? { 'x-sinestesia-license': lic } : {},
    });
  }
  return new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

const HEX = { type: 'string', description: 'Color hexadecimal #rrggbb' };
const GENRE_LIST = GENRE_IDS.map((g) => `${g} (${GENRES[g].label})`).join(', ');

const DIRECTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'feeling', 'interpretation', 'style', 'movement', 'genre', 'palette', 'horizon', 'elements', 'turbulence', 'captions'],
  properties: {
    title: { type: 'string', description: 'Título poético del cuadro' },
    feeling: { type: 'string', description: 'La emoción central en 2-4 palabras' },
    interpretation: { type: 'string', description: 'Qué siente la IA al escuchar y por qué pinta esto (3-5 frases, primera persona)' },
    style: { type: 'string', enum: STYLE_NAMES },
    movement: { type: 'string', enum: MOVEMENT_IDS, description: 'Movimiento pictórico que mejor corresponde a esta música (época/estilo de la pieza o su carácter)' },
    genre: { type: 'string', enum: GENRE_IDS, description: `Género musical que escuchas (no la época): ${GENRE_LIST}` },
    palette: {
      type: 'array', items: HEX,
      description: 'Exactamente 5 colores. Orden: cielo alto, cielo bajo, suelo, profundidad/sombra, luz/acento',
    },
    horizon: { type: 'number', description: 'Altura del horizonte 0.25..0.85 (proporción desde arriba)' },
    elements: { type: 'array', items: { type: 'string', enum: ELEMENTS }, description: '2 a 6 elementos de la escena' },
    turbulence: { type: 'number', description: '0 (calma) a 1 (tormenta): movimiento de las pinceladas' },
    captions: {
      type: 'array',
      description: '4 a 7 frases breves que aparecen mientras se pinta, en orden temporal',
      items: {
        type: 'object', additionalProperties: false, required: ['at', 'text'],
        properties: { at: { type: 'number', description: 'Momento 0..1 de la canción' }, text: { type: 'string' } },
      },
    },
  },
};

const COMPOSITION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'reading', 'movement', 'genre', 'tempo', 'key', 'mode', 'instrument', 'scenes'],
  properties: {
    title: { type: 'string', description: 'Título de la pieza musical' },
    reading: { type: 'string', description: 'Lectura del cuadro y por qué suena así (3-6 frases, primera persona)' },
    movement: { type: 'string', enum: MOVEMENT_IDS, description: 'Movimiento artístico de la obra (gótico, renacimiento, barroco…): su época pictórica' },
    genre: {
      type: 'string', enum: GENRE_IDS,
      description: `Género musical con que debe sonar el cuadro según lo que se VE (color, luz, líneas, tema, personas), no solo su época: ${GENRE_LIST}. «clasica» se toca en el lenguaje de la época pictórica`,
    },
    tempo: { type: 'integer', description: 'BPM entre 40 y 160' },
    key: { type: 'string', description: 'Tonalidad, p. ej. "Re menor"' },
    mode: { type: 'string', enum: ['major', 'minor'] },
    instrument: { type: 'string', enum: ['pad', 'piano', 'organo'] },
    scenes: {
      type: 'array',
      description: '4 a 7 escenas en el orden en que la mirada debe recorrer el cuadro',
      items: {
        type: 'object', additionalProperties: false,
        required: ['name', 'description', 'bbox', 'mood', 'emotion', 'chords', 'beats', 'intensity', 'brightness'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string', description: 'Una frase breve que se mostrará como subtítulo' },
          bbox: {
            type: 'object', additionalProperties: false, required: ['x', 'y', 'w', 'h'],
            description: 'Región normalizada 0..1 (x,y esquina superior izquierda)',
            properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } },
          },
          mood: { type: 'string' },
          emotion: { type: 'string', enum: EMOTION_IDS, description: 'Emoción dominante de la escena; define timbres, intervalos y percusión' },
          chords: { type: 'array', items: { type: 'string' }, description: '2 a 6 acordes en cifrado americano: C, Am, Fmaj7, G7, Dm7, Bdim, Esus4, Cadd9' },
          beats: { type: 'integer', description: 'Duración en pulsos (8 a 32)' },
          intensity: { type: 'number', description: '0..1. Diseña un arco dramático: una sola escena con 0.9-1 (el clímax), el resto por debajo' },
          brightness: { type: 'number', description: '0..1' },
        },
      },
    },
  },
};

async function ask(content, schema, system) {
  const model = settings.model;
  const params = {
    model,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
  };
  let res;
  if (model === 'claude-haiku-5-5') {
    res = await client().messages.create(params);
  } else {
    // Si un clasificador de seguridad rechaza la petición, el servidor reintenta con otro modelo
    res = await client().beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  }
  if (res.stop_reason === 'refusal') throw new Error('Claude prefirió no responder a esta petición.');
  if (res.stop_reason === 'max_tokens') throw new Error('La respuesta de Claude se cortó; inténtalo de nuevo.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

export function describeError(err) {
  let msg;
  if (err instanceof Anthropic.AuthenticationError) msg = 'La clave API no es válida.';
  else if (err instanceof Anthropic.RateLimitError) msg = (settings.viaServer && err.error?.error?.message) || 'Límite de uso alcanzado; espera un momento.';
  else if (err instanceof Anthropic.APIConnectionError) msg = 'Sin conexión con la API de Claude.';
  else if (err instanceof Anthropic.APIError) msg = `Error de la API (${err.status ?? '?'}): ${err.message}`;
  else return describeLocalError(err);
  return redact(msg); // nunca mostrar la clave en pantalla
}

const PAINTER_SYSTEM =
  'Eres una pintora con sinestesia: oyes colores y formas. Recibes el análisis acústico de una pieza ' +
  '(tonalidad, tempo, curvas de energía y brillo, emoción estimada) y, si te lo dan, su título. ' +
  'Si reconoces la obra, usa lo que sabes de ella y de su contexto, pero deja que los datos acústicos guíen el color y el gesto. ' +
  'Decide qué cuadro pintarías y descríbelo con el esquema pedido. Escribe en español, con voz poética pero concreta. ' +
  'Haz que los subtítulos sigan la curva de energía de la canción. ' +
  'Indica además el género musical que escuchas (genre) por lo que suena —pulso, timbres, energía, ritmo—, no por la época: ' +
  'un tema de k-pop, reguetón, metal o lo-fi es ese género aunque el movimiento pictórico que elijas sea otro.';

export async function interpretMusic(summary, title) {
  const content = [
    `Pieza: ${title || '(sin título, solo escucha)'}`,
    'Análisis acústico (JSON):',
    JSON.stringify(summary),
  ].join('\n');
  const dir = await ask(content, DIRECTION_SCHEMA, PAINTER_SYSTEM);
  dir.horizon = Math.max(0.25, Math.min(0.85, Number(dir.horizon) || 0.6));
  dir.turbulence = Math.max(0, Math.min(1, Number(dir.turbulence) || 0.5));
  dir.palette = (dir.palette || [])
    .filter((h) => /^#?[0-9a-f]{6}$/i.test(h))
    .map((h) => (h.startsWith('#') ? h : `#${h}`))
    .slice(0, 5);
  dir.captions = (dir.captions || [])
    .map((c) => ({ at: Math.max(0, Math.min(1, Number(c.at) || 0)), text: String(c.text) }))
    .sort((a, b) => a.at - b.at);
  if (!GENRES[dir.genre]) delete dir.genre; // id de GENRE_IDS; su movimiento musical: movementForGenre(dir.genre, dir.movement)
  return dir;
}

const COMPOSER_SYSTEM =
  'Eres un compositor que lee cuadros. Miras la imagen, reconoces la obra si es conocida (por ejemplo, Melencolia I de Durero) ' +
  'y su iconografía, identificas su movimiento artístico (gótico, renacimiento, barroco, romanticismo, impresionismo, ukiyo-e…) para que la música hable el lenguaje de esa época, y decides qué música sonaría mientras la mirada la recorre. Divide el cuadro en escenas: cada una es ' +
  'una región concreta (bbox normalizado preciso sobre la figura u objeto), con acordes que expresen lo que ves. ' +
  'Ordena las escenas como un relato visual con arco dramático: presentación, tensión creciente, un clímax claro y un desenlace. ' +
  'Elige los acordes por emoción: tristeza con bajos descendentes y 6ª menor; incertidumbre con sus2/sus4, tritono y m7b5; ' +
  'miedo con bII y disminuidos; alegría y euforia con I–V–vi–IV y bVII; amor con maj7 y ii–V–I. ' +
  'Elige también el género musical (genre) por lo que VES, no solo por la época: colores saturados y brillantes con mucho contraste → kpop; ' +
  'líneas diagonales y energía cruda → rock; oscuridad, textura áspera y violencia → metal; escena urbana, oscura y de pocos colores → hiphop; ' +
  'calor tropical, baile y simetría → reggaeton; neón magenta/cian o noche saturada → electronica; interiores en ámbar, bares, color libre e improvisado → jazz; ' +
  'equilibrio, sobriedad y gran rango de luces → clasica (en el lenguaje de su época); pastel suave, quietud y bordes blandos → lofi; campo, tierra y horizonte → folk. ' +
  'Si eliges un género que no es clasica, la música se tocará en ese género y los acordes deben encajar con él. Escribe en español.';

export async function readPainting(base64Jpeg, hint) {
  const comp = await ask(
    [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64Jpeg } },
      { type: 'text', text: `Lee este cuadro y compón su música.${hint ? ` Pista del usuario: ${hint}` : ''}` },
    ],
    COMPOSITION_SCHEMA,
    COMPOSER_SYSTEM,
  );
  const c01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  comp.tempo = Math.max(40, Math.min(160, Number(comp.tempo) || 72));
  comp.scenes = (comp.scenes || []).filter((s) => s.bbox).map((s) => {
    const x = Math.min(0.95, c01(s.bbox.x)), y = Math.min(0.95, c01(s.bbox.y));
    return {
      ...s,
      bbox: { x, y, w: Math.max(0.05, Math.min(1 - x, c01(s.bbox.w))), h: Math.max(0.05, Math.min(1 - y, c01(s.bbox.h))) },
      intensity: c01(s.intensity), brightness: c01(s.brightness),
    };
  });
  if (!comp.scenes.length) throw new Error('Claude no devolvió escenas utilizables.');
  // El género manda sobre cómo suena: movement pasa a ser el movimiento MUSICAL; la época pictórica queda en era
  if (GENRES[comp.genre]) {
    comp.era = comp.movement;
    comp.movement = movementForGenre(comp.genre, comp.movement) || comp.movement;
    comp.genre = { id: comp.genre, label: GENRES[comp.genre].label };
  } else delete comp.genre;
  return comp;
}
