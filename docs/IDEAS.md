# Sinestesia: ideas para lo que sigue

> Documento de ideación. Base actual: PWA (Vite + JS vanilla + Web Audio + Canvas + Claude API desde el navegador) con dos modos:
> **Música → Pintura** (análisis en tiempo real + dirección de arte de Claude + pintura en vivo + grabación de video) y
> **Pintura → Música** (lectura con visión, escenas con bbox, tempo/tonalidad/acordes, Ken Burns + sintetizador + grabación).
>
> Leyenda de dificultad: **S** = días, reutiliza casi todo lo existente · **M** = 1–3 semanas, módulo nuevo · **L** = más de un mes o requiere backend/infra.

---

## Piezas reutilizables que ya tenemos

Antes de las ideas, conviene nombrar lo que ya existe, porque casi todas las propuestas lo recombinan:

| Pieza | Qué hace hoy | Reutilización |
|---|---|---|
| Analizador de audio | Energía, centroide, croma, mayor/menor, onsets | Cualquier entrada de audio: micrófono, MIDI renderizado, voz |
| "Director de arte" (Claude) | Emoción → paleta, estilo, escena | Cualquier fuente emocional: texto, voz, foto |
| Pintor en vivo (Canvas) | Pinceladas guiadas por parámetros | Cualquier flujo de parámetros en el tiempo |
| Lector de cuadros (Claude visión) | Escenas + bbox + armonía | Fotos, cámara, dibujos infantiles, portadas |
| Sintetizador Web Audio | Acordes por escena | Cualquier progresión que proponga Claude |
| Ken Burns + grabador | Cámara virtual + MediaRecorder | Toda salida compartible |

---

## Las ideas

### 1. Canvas para músicos (portada + loop vertical)
**Gancho:** "Sube tu demo, sal con la portada y el loop animado de tu lanzamiento."

- **Cómo funciona:** El músico sube su pista. Se reutiliza Música → Pintura, pero con dos salidas fijas: (a) una imagen cuadrada de portada (el último fotograma del lienzo, más un render "limpio" sin la animación de trazo) y (b) un video vertical 9:16 de 3–8 s que se repite sin corte. Para el loop: se elige el tramo de mayor energía (con los onsets se detecta el estribillo de forma aproximada), se pinta y se hace un fundido cruzado entre el final y el inicio del Canvas. Claude añade tipografía sugerida (nombre del artista y del tema) con fuentes web y una frase de concepto.
- **Para quién:** Músicos independientes, productores de bedroom pop o lo-fi, sellos pequeños.
- **Por qué es innovadora:** El arte sale *de* la música (tonalidad, tempo, dinámica), no de un prompt de texto escrito aparte. La portada y la canción comparten ADN de forma demostrable.
- **Dificultad:** **S–M** (falta exportar en formato vertical, hacer el loop sin corte y la capa tipográfica).

### 2. Cuadro para escuchar (accesibilidad para personas ciegas o con baja visión)
**Gancho:** "Recorre un cuadro con el dedo y escúchalo."

- **Cómo funciona:** Se reutilizan las escenas con bbox del modo Pintura → Música. Cada región recibe un timbre y un motivo propios. Con un `PannerNode`/`StereoPannerNode` se coloca cada región en el espacio estéreo según su x, y la altura del sonido depende de su y. El usuario explora con el dedo o el ratón: al entrar en una región suena su motivo y se lee una audiodescripción breve generada por Claude (Web Speech API `speechSynthesis`). Hay vibración háptica (`navigator.vibrate`) en los bordes de las regiones. También hay un modo "recorrido guiado" que usa el Ken Burns existente con narración.
- **Para quién:** Personas ciegas o con baja visión, museos con programas de accesibilidad, docentes de educación inclusiva.
- **Por qué es innovadora:** La audiodescripción habitual es lineal y verbal. Esta es espacial, musical y se explora al ritmo de cada persona: la composición del cuadro se *oye*.
- **Dificultad:** **M** (hacen falta pruebas con usuarios reales; la accesibilidad de la propia interfaz con ARIA y foco es obligatoria).

### 3. Teléfono descompuesto (cadena de traducciones)
**Gancho:** "Clair de Lune → cuadro → música → cuadro… ¿en qué se convierte después de 6 saltos?"

- **Cómo funciona:** Se encadenan los dos modos existentes. Una canción genera una pintura; esa pintura (captura del canvas) entra en Pintura → Música; la música generada se renderiza con `OfflineAudioContext` y vuelve a entrar en Música → Pintura, y así hasta N veces. Se guarda cada eslabón (imagen, acordes y el texto de interpretación de Claude). La salida final es un video "árbol genealógico" que muestra la deriva, más una ficha con lo que se conservó (por ejemplo, "la tonalidad menor sobrevivió 5 saltos") y lo que se perdió.
- **Para quién:** Creadores de contenido en Reels/TikTok, clases de arte sobre interpretación, curiosos.
- **Por qué es innovadora:** Convierte la traducción entre sentidos en un experimento visible. El formato tiene una mecánica viral natural ("lo que queda de tu canción favorita después de 6 traducciones").
- **Dificultad:** **S–M** (casi todo es orquestación; hay que controlar el coste en llamadas a la API).

### 4. ¿Qué cuadro está sonando? (juego educativo)
**Gancho:** "Escucha 20 segundos y adivina cuál de estos 4 cuadros los compuso."

- **Cómo funciona:** Se trabaja con una colección curada de obras de dominio público (Durero, Vermeer, Hokusai, Turner, Kandinsky…). Las composiciones se pregeneran con Pintura → Música y se guardan como JSON de acordes, que es barato y no requiere llamar a Claude en vivo. Se muestran 4 miniaturas y suena la pieza; tras responder, Claude explica *por qué* (por ejemplo: "tonalidad menor y tempo lento por la figura abatida en primer plano; el arco iris disonante en el cielo"). Hay modo inverso: oyes una obra clásica y eliges la pintura que generaría.
- **Para quién:** Escuelas (primaria y secundaria), docentes de artes plásticas y música, familias.
- **Por qué es innovadora:** Enseña a *leer* emoción y estructura en dos lenguajes a la vez, y la explicación razonada convierte el acierto o el error en aprendizaje.
- **Dificultad:** **S** (el contenido pregenerado abarata y hace predecible la experiencia).

### 5. Diario sinestésico (bienestar y apoyo a musicoterapia)
**Gancho:** "Cuenta tu día en 30 segundos; guárdalo como un cuadro y una melodía."

- **Cómo funciona:** El usuario graba voz o escribe. Del audio se extraen rasgos de prosodia (energía, tono medio y variabilidad con autocorrelación, velocidad aproximada), y Claude interpreta el texto. Con eso se genera una miniatura pintada y una pieza corta de 20–40 s. Todo se guarda en local (IndexedDB) y la vista de calendario muestra los colores del mes. Hay un modo "sesión" para terapeutas: el paciente elige y ajusta colores y acordes, y el terapeuta exporta la secuencia.
- **Para quién:** Personas que quieren llevar un diario emocional, musicoterapeutas y arteterapeutas (como herramienta de apoyo, no de diagnóstico).
- **Por qué es innovadora:** Un registro emocional no verbal y estético, que no obliga a ponerle nombre a la emoción.
- **Dificultad:** **M**. *Cuidado:* aviso explícito de que no es una herramienta clínica; privacidad por diseño (local primero); no inferir diagnósticos; dirigir a recursos de ayuda si el texto lo amerita.

### 6. Pintar tocando (instrumento en vivo)
**Gancho:** "Tu piano es el pincel."

- **Cómo funciona:** La entrada es un micrófono (`getUserMedia`) o un teclado MIDI (Web MIDI API). Cada nota es una pincelada: la altura define la posición vertical, la velocidad el grosor y el acorde la familia de color (rueda de quintas → rueda cromática). El analizador existente sigue funcionando en tiempo real. Cada 8–16 compases se envía a Claude un resumen (tonalidad detectada, densidad, dinámica), y Claude responde con una actualización de la dirección de arte, como "cambia a una paleta de crepúsculo e introduce horizonte". Así, el músico improvisa y el "director" ajusta el rumbo de la escena.
- **Para quién:** Músicos en directo, streamers de música en Twitch/YouTube, estudiantes de instrumento.
- **Por qué es innovadora:** Une la respuesta inmediata de un visualizador con una intención artística que evoluciona. No reacciona solo a la señal: entiende hacia dónde va la pieza.
- **Dificultad:** **M** (la latencia de Web MIDI es buena; con micrófono hace falta una detección de tono robusta).

### 7. Cámara sinestésica (el mundo suena)
**Gancho:** "Apunta el móvil a un paisaje y escucha su banda sonora."

- **Cómo funciona:** Se usa la cámara trasera con `getUserMedia`. Cada fotograma se analiza en local de forma barata: color dominante (k-means sobre una versión de 64×64 px), brillo, saturación y movimiento (diferencia entre fotogramas). Eso controla en tiempo real un pad ambiental continuo. Cada 10–15 s, o cuando el usuario pulsa, se envía una captura a Claude con visión para el "giro armónico": nueva tonalidad, progresión y carácter, como "mercado concurrido → mixolidio, percusión ligera". Se graba la cámara y el audio juntos.
- **Para quién:** Viajeros, creadores de contenido, fotógrafos, actividades al aire libre en escuelas.
- **Por qué es innovadora:** Lleva Pintura → Música al mundo real y en vivo. Une un bucle local de baja latencia con decisiones de alto nivel de la IA.
- **Dificultad:** **M**.

### 8. Una canción, cinco pintores (comparador de estilos)
**Gancho:** "Clair de Lune según Monet, Van Gogh, Mondrian, Hokusai y Rothko, lado a lado."

- **Cómo funciona:** Un solo análisis de audio alimenta N instancias del pintor, cada una con una dirección de arte de Claude limitada a un movimiento o artista (vocabulario de trazo, paleta histórica, reglas de composición). Se renderizan en una cuadrícula sincronizada y se exporta un video 2×2 o 1×5. Cada panel muestra 2 líneas de "por qué este pintor lo vería así".
- **Para quién:** Docentes de historia del arte, creadores de contenido educativo, museos.
- **Por qué es innovadora:** Enseña estilo por contraste y con la misma música como variable controlada. Es un formato de video muy compartible.
- **Dificultad:** **S–M** (lo principal es el rendimiento de varios canvas; conviene usar `OffscreenCanvas` en workers).

### 9. Exposición sinfónica (suite a partir de una sala de museo)
**Gancho:** "Una sala, una suite: cada cuadro es un movimiento."

- **Cómo funciona:** Se suben de 3 a 8 obras (o se elige una colección). Claude recibe todas a la vez y diseña un *arco*: orden, tonalidades relacionadas (modulaciones a tonalidades vecinas), contraste de tempo y un leitmotiv que reaparece. Después se ejecuta Pintura → Música por obra, con transiciones armónicas entre movimientos y una cámara que "camina" de un cuadro a otro. El resultado es un video tipo visita guiada.
- **Para quién:** Museos y galerías (exposiciones temporales, contenidos para redes), curadores, profesores.
- **Por qué es innovadora:** Pasa de "un cuadro, una pieza" a la dramaturgia de una colección, que es exactamente como piensa un curador.
- **Dificultad:** **M**.

### 10. Poema → cuadro + música (tercer modo: texto)
**Gancho:** "Pega un poema o la letra de tu canción y míralo pintarse mientras suena."

- **Cómo funciona:** Claude segmenta el texto en estrofas y para cada una devuelve emoción, imágenes visuales, armonía y tempo. El pintor y el sintetizador ejecutan la secuencia, y el texto aparece sincronizado como subtítulo. Opcionalmente se lee en voz alta con `speechSynthesis` sobre la música.
- **Para quién:** Docentes de lengua y literatura, poetas, compositores de letras, creadores de contenido.
- **Por qué es innovadora:** Cierra el triángulo palabra–imagen–sonido usando los motores que ya existen. La lectura poética guía a la vez la armonía y la paleta.
- **Dificultad:** **S**.

### 11. Mapa emocional de una canción (herramienta de análisis)
**Gancho:** "Ve la forma de tu canción: dónde sube, dónde duele, dónde respira."

- **Cómo funciona:** Se analiza la pista completa sin reproducirla en tiempo real (`OfflineAudioContext`), con energía, croma y onsets por ventana. Se detectan secciones por novedad espectral (matriz de autosimilitud simple sobre croma). Claude etiqueta cada sección (intro, verso, estribillo, puente) y su emoción, y señala posibles problemas ("el segundo estribillo no crece respecto al primero"). Se exporta un PNG o PDF tipo partitura de colores para la sala de ensayo o para el productor.
- **Para quién:** Productores, compositores, estudiantes de producción musical, profesores de análisis.
- **Por qué es innovadora:** Convierte la sinestesia en una herramienta de trabajo: el color como lenguaje de crítica musical.
- **Dificultad:** **M**.

### 12. Respira con el cuadro (biofeedback ligero)
**Gancho:** "Una pintura que respira a tu ritmo y te lleva a 6 respiraciones por minuto."

- **Cómo funciona:** Se elige un cuadro o una pintura generada. El Ken Burns y la armonía se mueven en ciclos de inhalación y exhalación: zoom lento, swell del pad y cambio de acorde entre tónica y subdominante. La frecuencia baja de forma gradual desde el ritmo de inicio del usuario hasta unas 6 respiraciones por minuto. Opcionalmente se detecta la respiración por micrófono (envolvente de energía de baja frecuencia cerca del micro). Claude elige qué escenas del cuadro son "calmantes" para la fase final.
- **Para quién:** Usuarios de bienestar, salas de espera, musicoterapeutas, pausas activas en escuelas o empresas.
- **Por qué es innovadora:** La respiración guiada casi siempre usa formas abstractas. Aquí el acompañante es una obra de arte real que respira.
- **Dificultad:** **S** (sin detección por micrófono) o **M** (con ella). Mismas precauciones que en la idea 5: no hacer promesas clínicas.

### 13. Duetos a distancia (modo colaborativo)
**Gancho:** "Tú pones el bajo, tu amiga la melodía; el cuadro es de los dos."

- **Cómo funciona:** Una sala por enlace, con WebRTC DataChannel y un servidor de señalización mínimo. Cada participante controla una voz (teclado en pantalla o MIDI) y una capa del lienzo. Solo se envían eventos, no audio, y cada navegador sintetiza todo en local, lo que da baja latencia. Claude actúa como director común cada N compases y se graba el resultado conjunto.
- **Para quién:** Clases de música a distancia, amigos, talleres en vivo, eventos.
- **Por qué es innovadora:** La creación sinestésica deja de ser una herramienta individual y pasa a ser un juego social con un artefacto compartible.
- **Dificultad:** **L** (necesita servidor, sincronización de reloj y moderación).

### 14. El taller del pintor (modo didáctico paso a paso)
**Gancho:** "No solo pinta: te explica cada decisión mientras la toma."

- **Cómo funciona:** Durante Música → Pintura se activa una capa de anotaciones. En cada cambio de dirección de arte aparece una nota breve, como "cambio a menor → enfriamos la paleta hacia azules; un onset fuerte da un trazo con impasto". Al final se genera una "lámina de clase" con fotogramas clave y sus explicaciones (PDF). Hay ejercicios: el alumno predice el color antes del cambio.
- **Para quién:** Docentes y alumnos de música y arte, autodidactas.
- **Por qué es innovadora:** Hace explícita la lógica de la traducción, es decir, convierte una caja negra en un currículo.
- **Dificultad:** **S** (Claude ya produce la interpretación; falta mostrarla con su momento exacto en la pieza).

### 15. Dibujo infantil → canción de cuna
**Gancho:** "El dibujo de tu hija, convertido en su canción."

- **Cómo funciona:** Se fotografía el dibujo y se usa Pintura → Música con un perfil "infantil": tempo moderado, mayor, melodía cantable dentro de una sexta, timbres de caja de música o marimba. Claude identifica los personajes del dibujo ("un sol con cara, un perro morado") y propone una letra corta de 4 versos para cantar. El video muestra el recorrido de cámara por el dibujo.
- **Para quién:** Familias, educación infantil, regalos (abuelos y celebraciones).
- **Por qué es innovadora:** Valora la creación del niño y la devuelve como algo nuevo. Es emotivo y muy compartible.
- **Dificultad:** **S**. *Cuidado:* privacidad de menores. Las imágenes no se guardan en el servidor y no se pide información personal.

---

## Resumen comparativo

| # | Idea | Público principal | Dificultad | Reutiliza |
|---|---|---|---|---|
| 1 | Canvas para músicos | Músicos indie | S–M | Música→Pintura, grabador |
| 2 | Cuadro para escuchar | Accesibilidad, museos | M | Escenas bbox, sinte, Ken Burns |
| 3 | Teléfono descompuesto | Creadores | S–M | Ambos modos |
| 4 | ¿Qué cuadro está sonando? | Escuelas | S | Pintura→Música (pregenerado) |
| 5 | Diario sinestésico | Bienestar / terapia | M | Director de arte, pintor |
| 6 | Pintar tocando | Músicos en vivo | M | Analizador, pintor |
| 7 | Cámara sinestésica | Creadores, viajeros | M | Visión, sinte |
| 8 | Una canción, cinco pintores | Educación, creadores | S–M | Música→Pintura |
| 9 | Exposición sinfónica | Museos | M | Pintura→Música |
| 10 | Poema → cuadro + música | Lengua, poetas | S | Pintor, sinte |
| 11 | Mapa emocional | Productores | M | Analizador |
| 12 | Respira con el cuadro | Bienestar | S–M | Ken Burns, sinte |
| 13 | Duetos a distancia | Clases, social | L | Todo + WebRTC |
| 14 | El taller del pintor | Educación | S | Música→Pintura |
| 15 | Dibujo infantil → canción | Familias | S | Pintura→Música |

---

## Diferenciadores frente a lo que ya existe

Categorías de herramientas cercanas (generales, sin datos de mercado):

- **Visualizadores de audio** (los de reproductores, plugins de VJ y plantillas de video): reaccionan a la señal (volumen, frecuencias) con formas genéricas. No *interpretan*: no saben si la pieza es melancólica o triunfal, ni construyen una escena con intención.
- **Generadores texto-a-imagen:** producen una imagen fija a partir de un prompt escrito por el usuario. La música no participa: el usuario tiene que describir lo que siente.
- **Generadores texto-a-música:** crean audio a partir de una descripción. No "leen" una obra visual concreta ni explican por qué suena así; el resultado suele ser una caja negra.
- **Audioguías y apps de museo:** casi siempre son narración lineal grabada, sin componente generativo ni exploración espacial.

**Lo que nos distingue:**

1. **Bidireccional y encadenable.** Sonido → imagen e imagen → sonido con el mismo vocabulario interno (tonalidad ↔ paleta, tempo ↔ ritmo de trazo, escenas ↔ secciones). Ningún generador de un solo sentido permite el "teléfono descompuesto" ni las suites.
2. **Se basa en la obra, no en un prompt.** La entrada es una canción o un cuadro reales, y la salida se puede rastrear hasta rasgos medibles (croma, onsets, bbox).
3. **Explicable.** Claude justifica cada decisión. Eso habilita usos educativos y terapéuticos que una caja negra no permite.
4. **En vivo y en el dispositivo.** Pintura y síntesis ocurren en tiempo real en el navegador. La IA decide el rumbo y el cliente ejecuta, lo que da baja latencia, bajo coste por minuto y funcionamiento sin conexión parcial (PWA).
5. **Pensado para compartir.** La grabación a video es nativa, sin pasar por un editor externo.
6. **Mínima generación de medios con IA.** No generamos píxeles ni audio con modelos pesados, sino *decisiones* que ejecutan motores deterministas. Es más barato, más controlable y con menos fricción de derechos sobre el resultado.

---

## Modelo de negocio posible

| Segmento | Qué paga | Formato | Ideas que lo sostienen |
|---|---|---|---|
| **Creadores de Reels/TikTok y músicos indie** | Exportaciones sin marca de agua, 1080p/vertical, loops tipo Canvas, estilos premium | Freemium + suscripción mensual o packs de créditos | 1, 3, 7, 8, 10 |
| **Museos y galerías** | Instalación personalizada de su colección, recorridos accesibles, suites por sala, contenidos para redes | Licencia anual por institución + proyecto de puesta en marcha | 2, 9, 4 |
| **Escuelas y docentes** | Cuentas de aula, colección curada de dominio público, láminas didácticas, panel docente | Licencia por centro o por aula; gratis para docentes individuales | 4, 8, 10, 14 |
| **Musicoterapia / arteterapia / bienestar** | Modo sesión, exportación para el profesional, privacidad local, biblioteca de piezas calmantes | Suscripción profesional; la versión personal puede ser gratuita | 5, 12 |
| **Familias / regalo** | Video + impresión de la "canción del dibujo" | Pago por unidad | 15 |

**Notas operativas:**
- **Clave de API:** hoy Claude se llama desde el navegador. Para cobrar (y no exponer claves) hace falta un **proxy ligero** (por ejemplo, una función serverless) que guarde la clave, aplique cuotas por usuario y registre el consumo. Es prerrequisito de cualquier plan de pago.
- **Coste controlado:** hay que cachear las interpretaciones por hash de archivo (la misma canción o cuadro no se vuelve a pagar), pregenerar contenido curado y usar modelos más pequeños para pasos simples como el etiquetado.
- **Derechos:** en la colección curada, usar solo obras de dominio público. Para canciones subidas por el usuario, se procesan en el dispositivo y no se redistribuyen; el usuario es responsable de lo que publica.

---

## Hoja de ruta en 3 fases

### Fase 1: "Compartible" (próximas 2–4 semanas)
Objetivo: que cada sesión termine en un video que la gente quiera publicar, y validar la tracción con creadores.
1. **Exportación vertical 9:16 + loop sin corte** (base de la idea 1). Es lo de mayor impacto con menor esfuerzo.
2. **Teléfono descompuesto** (idea 3). Es la mecánica viral y solo orquesta lo que ya existe.
3. **Taller del pintor** (idea 14). Las anotaciones dan contexto al video y abren el uso educativo.
4. **Poema → cuadro + música** (idea 10). Es el tercer modo con muy poco código.
5. **Infra mínima:** caché por hash, manejo de errores y límites de la API, marca de agua opcional.

### Fase 2: "Instituciones" (1–3 meses)
Objetivo: primeros clientes de pago fuera del consumidor individual.
1. **Proxy de API + cuentas + cuotas**, que es el prerrequisito para cobrar.
2. **¿Qué cuadro está sonando?** (idea 4) con colección curada de dominio público, como piloto con 1–2 escuelas.
3. **Cuadro para escuchar** (idea 2), como piloto con un museo o una asociación de personas ciegas. Diseñar *con* usuarios, no solo para ellos.
4. **Exposición sinfónica** (idea 9), para mostrar a museos.
5. **Una canción, cinco pintores** (idea 8), que sirve de contenido para ambos públicos.

### Fase 3: "En vivo y bienestar" (3–6 meses)
Objetivo: diferenciación profunda y nuevos segmentos.
1. **Pintar tocando** con Web MIDI (idea 6), para streamers y músicos en directo.
2. **Cámara sinestésica** (idea 7).
3. **Respira con el cuadro + Diario sinestésico** (ideas 12 y 5), con asesoría de un musicoterapeuta, privacidad local y avisos claros.
4. **Mapa emocional** (idea 11) como herramienta pro.
5. **Duetos a distancia** (idea 13), solo si las fases anteriores muestran uso recurrente que lo justifique.

**Criterio de priorización usado:** (reutilización de lo existente) × (capacidad de generar contenido compartible o ingresos) ÷ (riesgo técnico o ético). Por eso lo terapéutico va al final, aunque su valor potencial es alto: exige validación profesional.
