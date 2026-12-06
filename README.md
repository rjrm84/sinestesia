# Sinestesia

**La música pinta. Los cuadros suenan.**

Sinestesia es una PWA que traduce entre sonido e imagen:

| Modo | Entrada | Qué hace | Salida |
|---|---|---|---|
| **Música → Pintura** | Cualquier canción (MP3, WAV, M4A…) | Analiza tonalidad, tempo, energía, brillo y emoción. Claude decide qué pintaría y por qué. Después la canción pinta el cuadro en tiempo real, pincelada a pincelada. | Video de la canción pintando el cuadro y el cuadro firmado en PNG |
| **Pintura → Música** | Un cuadro, foto o escena | Claude (visión) lee la obra, la divide en escenas y compone tempo, tonalidad y acordes para cada una. La cámara recorre el cuadro mientras suena la música. | Video del recorrido con música |
| **En vivo** | Micrófono | Lo que suena en la sala pinta el lienzo al instante | Video y PNG |

Ejemplos: *Claro de luna* de Debussy pinta un nocturno con agua y niebla. *Melencolia I* de Durero suena como una pieza lenta en menor que pasa del ángel al poliedro, a la escalera y al cometa.

Los videos se exportan en **16:9, 9:16 (Reels/TikTok/Shorts) o 1:1**.

## Novedades

- **Orquesta con instrumentos grabados de verdad**: cuerdas por secciones (sostenido, staccato, pizzicato, trémolo), metales, maderas, arpa, timbales, percusión y piano de cola, grabados nota a nota con 2 capas de dinámica y round-robin (paquete propio en `public/samples/`, se descarga por instrumento solo cuando suena). Humanización, legato, swells, disposición orquestal en el estéreo, sala de conciertos real por convolución, compresor y limitador. Coro, celesta, clave y timbres étnicos o sintéticos vienen de la soundfont FluidR3_GM; síntesis propia como respaldo.
- **10 emociones con su teoría musical**: modo, escala, intervalos firma, progresiones, tempo, orquestación y arco dramático (intro → clímax con redoble de timbal → resolución o suspensión). La tarjeta «Las notas de la…» lo explica.
- **Línea de tiempo 1300 → 2026**: en Emoción, chips para elegir época (Automático + Medieval, Renacimiento, Barroco, Clásico, Romántico, Impresionismo, Jazz, Rock y pop, Electrónica). La emoción sigue eligiendo el clima; la época cambia instrumentación, armonía, ritmo y forma. Jazz, rock y electrónica van sintetizados en Web Audio (sin samples nuevos, salvo el saxo). Sin época elegida, suena exactamente como siempre.
- **20 movimientos artísticos y musicales**: los 17 de siempre (medieval a minimalismo, cada uno con su lenguaje: organum, polifonía, continuo, Alberti, rubato, planing, koto, patrones de Reich…) más jazz, rock y pop, y electrónica. El cuadro canta en su época; se puede cambiar.
- **Micrófono**: muestra la nota que cantas, su color, la afinación, el BPM y la intensidad.

## Retos por enlace (para redes)

Cada enlace abre la app lista para crear. Úsalos en la bio, en comentarios o en mensajes:

- `https://rjrm84.github.io/sinestesia/?modo=emocion&emocion=tristeza&epoca=barroco&formato=v`
- `https://rjrm84.github.io/sinestesia/?modo=cuadro&obra=la-noche-estrellada`
- `https://rjrm84.github.io/sinestesia/?modo=musica&pieza=grieg`

Emociones: `alegria, tristeza, incertidumbre, miedo, ira, calma, nostalgia, euforia, misterio, amor`. Épocas de la línea de tiempo: `medieval, renacimiento, barroco, neoclasicismo` (también `clasico`), `romanticismo`, `impresionismo`, `jazz`, `rock` (también `pop`), `electronica` (también `edm`). Siguen valiendo las demás (`gotico`, `rococo`, `popart`…). La portada muestra además un **reto del día** (igual para todos ese día) y cada video exportado lleva marca de agua y una pantalla final con el enlace.

## Épocas musicales (1300 → 2026)

En el modo Emoción hay una línea de tiempo con chips. **Automático** (el valor por defecto) deja que la emoción elija el clima y no cambia la música respecto de antes. Si elegís una época, cambia la orquesta, la armonía, el ritmo y la forma; la emoción sigue mandando (la tristeza es más lenta y menor que la alegría en todas):

| Época | Año | Qué define el sonido |
|---|---|---|
| Medieval | 1300 | Cuartas y quintas sin terceras, organum paralelo, hoquetus, flauta dulce, fídula y laúd; tamboril sólo en lo alegre (ars nova) |
| Renacimiento | 1500 | Polifonía con imitación, laúd, flautas, violas y voces |
| Barroco | 1700 | Bajo continuo caminante, clave, cuerdas, trinos y círculo de quintas |
| Clásico | 1780 | Bajo Alberti, frases equilibradas, piano y cuerdas |
| Romántico | 1850 | Gran orquesta, rubato, cromatismo y arpegios |
| Impresionismo | 1900 | Acordes de novena en paralelo, arpa, flauta y celesta |
| Jazz | 1935 | Swing, acordes de 7ª/9ª, contrabajo caminando, piano a contratiempo, ride o escobillas, saxo |
| Rock y pop | 1965 | Backbeat (caja en 2 y 4), power chords, bajo eléctrico, guitarra con distorsión o arpegio limpio en las baladas |
| Electrónica | 2026 | Supersaw, pad con sidechain, pluck con eco, bajo ácido o 808, y un pulso por emoción (house, trance, techno, half-time, lo-fi, ambient, synthwave, deep house, breakbeat, IDM) |

Los enlaces de reto llevan la época (`?epoca=jazz`). Los ids de siempre y sinónimos como `clasico` o `edm` siguen andando.

## Cómo funciona

```
Música → Pintura
  audio ─► FFT / croma / onsets ─► resumen (tonalidad, BPM, curvas, emoción)
        └─► Claude: dirección de arte (paleta, estilo, elementos, subtítulos)
        └─► escena base invisible ─► pinceladas guiadas por energía, graves, brillo y nota dominante
        └─► MediaRecorder (lienzo + audio) ─► MP4/WebM

Pintura → Música
  imagen ─► Claude visión: escenas {bbox, acordes, pulsos, intensidad} + tempo y tonalidad
        └─► sintetizador Web Audio (pad, bajo, arpegio y campanas que "leen" la luz de la escena)
        └─► cámara Ken Burns escena por escena ─► MediaRecorder ─► video
```

**Sin clave de IA también funciona**: usa sinestesia clásica (tonalidad → color, al estilo de Scriabin) y una lectura de color, luz y bordes del cuadro. Con una clave de Claude, la interpretación es mucho más rica: reconoce las obras, su contexto y su iconografía.

## Uso

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`. **No hace falta ninguna clave**: la app anda completa sin IA. Si querés la interpretación con Claude (opcional), abrí **Ajustes › Avanzado** y pegá tu clave de la API de Anthropic. Por defecto la clave vive solo en la pestaña; con «Recordar» se guarda en este dispositivo (nunca en un servidor nuestro, y nunca se escribe en la consola). Siempre se envía directamente a `api.anthropic.com`. Modelo por defecto: `claude-opus-5-5`.

> **Seguridad:** la clave se usa desde el navegador. Usa una clave dedicada con límite de gasto. Para un despliegue público con usuarios, conviene pasar las llamadas por un pequeño proxy con cuotas (ver hoja de ruta). La versión de producción incluye una CSP que solo permite conexiones a la API de Anthropic.

## Pruebas

```bash
npm run lint         # ESLint (configuración mínima, eslint.config.js)
npm test             # unitarias con Vitest: análisis de audio, mapeo sonido→color, épocas, emociones, retos, errores amables
npm run test:smoke   # compila y abre la app en Chrome headless (vite preview): carga, tocar una emoción,
                     # sin errores de consola, lienzo pintado, sin conexión, micrófono denegado…
npm run check        # las tres juntas
```

La prueba de humo usa `playwright-core` con el Chrome del sistema (`/usr/bin/google-chrome`; otra ruta con `CHROME_PATH=…`). Con `SHOTS_DIR=carpeta` guarda capturas a 390×844.

En cada pull request corre `.github/workflows/ci.yml` (lint, pruebas, compilación y prueba de humo).

## Despliegue

Cada push a `main` compila y publica en **GitHub Pages** (`.github/workflows/deploy.yml`), pero **solo si pasan** el lint, las pruebas y la prueba de humo; no hay aprobación manual, el único freno son las pruebas. En el repositorio, ve a *Settings → Pages → Source: GitHub Actions*. Para que un cambio no pueda llegar a `main` sin pasar el CI, se puede activar la protección de rama con el check «test» como requerido.

El service worker se versiona solo: el nombre de la caché sale del hash del build, así que cada versión limpia las cachés viejas al activarse.

## Servidor opcional: IA sin clave, galería de la comunidad y Pro

La carpeta [`server/`](server/README.md) contiene un Cloudflare Worker que añade tres cosas: interpretaciones con
Claude sin que cada persona ponga su clave (con cuota diaria), una galería pública donde publicar, dar «me gusta» y
denunciar, y la suscripción **Pro** con Stripe (sin marca de agua y más IA). Es opcional: si la app se compila sin la
variable `VITE_API_BASE`, todo eso queda oculto y Sinestesia funciona como siempre. Los pasos para ponerlo en línea
con tus cuentas de Cloudflare y Stripe están en [`server/README.md`](server/README.md).

## Estructura

```
src/
  audio/features.js    FFT, croma por picos, tonalidad (Krumhansl), tempo, emoción, análisis en vivo
  paint/painter.js     pintor generativo (estilos: impresionista, expresionista, acuarela, puntillista, abstracto, nocturno)
  paint/scene.js       escena base: luna, sol, agua, montañas, ciudad, figura, niebla…
  paint/direction.js   dirección de arte sin IA
  compose/image.js     lectura de un cuadro sin IA (color, luz, bordes, regiones)
  compose/movements.js épocas y movimientos (orquestación, armonía, pulsos 1300→2026)
  compose/synth.js     sintetizador y parser de acordes
  compose/tour.js      recorrido de cámara sincronizado con la música
  audio/modern.js      sintes y baterías de jazz, rock y electrónica (Web Audio)
  ai/claude.js         Claude: interpretMusic() y readPainting() con salidas JSON estructuradas
  recorder.js          grabación de video (MP4 si el navegador puede, si no WebM)
  robust/              avisos (toast), banner sin conexión, errores globales, mensajes amables y formatos de grabación
test/                  pruebas unitarias (Vitest) y prueba de humo con Chrome (smoke.mjs)
public/                manifest, service worker (offline), iconos y samples/ (paquete de muestras)
scripts/build-samples.py  genera public/samples/ desde las fuentes originales
docs/IDEAS.md          15 ideas del nicho, modelo de negocio y hoja de ruta
docs/ROADMAP-VIRAL.md  qué ya salió para que sea viral y qué viene
```

## Ideas y hoja de ruta

Ver [docs/IDEAS.md](docs/IDEAS.md): portadas y loops para músicos, cuadros "para escuchar" para personas ciegas, el "teléfono descompuesto" música → pintura → música, juego educativo, diario sinestésico, cámara sinestésica y más.

## Créditos

- Instrumentos grabados: VSCO-2 CE (CC0), Salamander Grand Piano (CC BY 3.0) y sala Usina del Arte de OpenAIR (CC BY 4.0). Detalle completo en [CREDITS.md](CREDITS.md).
- Instrumentos de respaldo: soundfont **FluidR3_GM** (Frank Wen), servida por [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) de Benjamin Gleitzman, licencia [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). El saxo del jazz usa el timbre *alto_sax* de esa soundfont. Los demás instrumentos de jazz, rock y electrónica (supersaw, pads, bajo, 808, batería, guitarra con distorsión) son síntesis propia en Web Audio, sin muestras.
- Obras de arte: Wikimedia Commons (dominio público).

## Licencia

MIT. Usa solo audio e imágenes sobre los que tengas derechos. Las obras de Debussy y Durero son de dominio público, pero muchas grabaciones y fotografías de ellas no lo son.
