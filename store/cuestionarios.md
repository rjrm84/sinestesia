# Respuestas sugeridas para Play Console → «Contenido de la app»

> Revisar antes de enviar: describen la app **tal como está hoy** (servidor opcional con IA, galería y
> cuotas activo; compra Pro **oculta** en la app de Play gracias a `canSellDigitalGoods()`).
> Si cambia algo (p. ej. se apaga la galería en la TWA), hay que actualizar estas respuestas.
> Las preguntas exactas de la consola cambian de vez en cuando; estas son las respuestas de fondo.

## 1. Política de privacidad
URL: `https://rjrm84.github.io/sinestesia/privacidad.html` (completar antes `[EMAIL DE CONTACTO]` y `[NOMBRE DEL RESPONSABLE]`).

## 2. Acceso a la app
«Toda la funcionalidad está disponible sin restricciones de acceso» (no hay cuentas ni inicio de sesión).

## 3. Anuncios
«No, mi app no contiene anuncios».

## 4. Público objetivo y contenido
- Grupos de edad: **13–15, 16–17 y 18+** (no marcar menores de 13: activaría la política de Familias, que exige SDK certificados y restricciones extra sobre IA y contenido de usuarios).
- ¿Podría atraer a niños sin querer? Responder con honestidad: el estilo es artístico y adulto; si la consola lo marca como atractivo para niños, se pide una revisión adicional (ver docs/PLAYSTORE.md, riesgos).

## 5. Clasificación de contenido (cuestionario IARC)
- Correo: [EMAIL DE CONTACTO]
- **Categoría**: «Todos los demás tipos de apps» (no es juego). Alternativa si la consola insiste por la galería: «Redes sociales, foros, blogs y contenido generado por usuarios».
- Violencia: **No** en contenido propio. *Nota*: la biblioteca incluye obras clásicas de dominio público con escenas dramáticas (Goya, «Saturno devorando a su hijo», «El 3 de mayo de 1808»; Géricault, «La balsa de la Medusa»). Son pinturas históricas, no gráficas ni realistas; si la pregunta pide «representaciones de violencia en obras artísticas o históricas», responder **Sí, no realista / fantasía o artística** — como mucho sube a PEGI 7 / Everyone 10+.
- Miedo / horror: No (o «Sí, leve» si se considera «El grito» o «La isla de los muertos»; no cambia la clasificación general).
- Sexualidad / desnudos: Sí, **desnudez artística no sexual** solo si se considera «El nacimiento de Venus» (Botticelli). Responder «desnudez no sexual en contexto artístico/educativo». Si se prefiere evitar la pregunta, quitar esa obra de la biblioteca en la versión de Play.
- Lenguaje soez: No.
- Sustancias controladas (drogas, alcohol, tabaco): No.
- Apuestas o juegos de azar (incluso simulados): No.
- **Interacción entre usuarios / contenido generado por usuarios**: **Sí** — los usuarios pueden publicar imágenes y títulos en una galería pública (moderada, con denuncias). No hay chat ni mensajes privados.
- ¿Comparte la ubicación del usuario con otros?: No.
- ¿Compras digitales dentro de la app?: **No** (en la TWA no se ofrece Pro).
- ¿Contenido generado por IA?: **Sí** — textos (títulos, interpretaciones) generados por Claude a partir de la imagen o canción elegida; las imágenes y la música las genera un algoritmo propio, no un modelo de IA generativa de imágenes.
- ¿Navegador web sin restricciones?: No (la TWA solo muestra rjrm84.github.io/sinestesia; los enlaces externos se abren en Chrome).
- Resultado esperado: **PEGI 3 / ESRB Everyone / USK 0** (o PEGI 7 por las obras clásicas), con el descriptor interactivo **«Los usuarios interactúan»**.

## 6. Seguridad de los datos (Data safety)

### Recogida y seguridad
| Pregunta | Respuesta |
| --- | --- |
| ¿Tu app recoge o comparte alguno de los tipos de datos de usuario requeridos? | **Sí** |
| ¿Todos los datos se cifran en tránsito? | **Sí** (todo va por HTTPS/TLS) |
| ¿Ofreces una forma de solicitar la eliminación de datos? | **Sí** — por correo a [EMAIL DE CONTACTO] (no hay cuentas). Los contadores de cuotas se borran en ≤ 30 días |

### Tipos de datos
| Categoría → tipo | ¿Recogido? | ¿Compartido? | Efímero | Obligatorio u opcional | Finalidad |
| --- | --- | --- | --- | --- | --- |
| Fotos y videos → **Fotos** (la imagen que el usuario elige para «Leer el cuadro» con IA) | Sí | No (Anthropic actúa como proveedor de servicios: no cuenta como «compartir») | **Sí** (se procesa y se descarta) | Opcional | Funcionalidad de la app |
| Actividad en la app → **Otro contenido generado por usuarios** (imagen y título publicados en la galería) | Sí | No | No | Opcional | Funcionalidad de la app |
| Archivos y documentos / Audio → **Archivos de música** | **No**: solo se envía un resumen numérico (tempo, tonalidad, energía) calculado en el dispositivo, no el audio. Si se prefiere ser conservador, declararlo como Audio → «Otros archivos de audio», efímero, opcional, funcionalidad | — | — | — | — |
| Audio → **Grabaciones de voz o sonido** (micrófono) | **No**: se procesa solo en el dispositivo; no sale de él | — | — | — | — |
| Dispositivo u otros identificadores → **ID del dispositivo u otros** (hash con sal de la IP para cuotas y un voto por persona) | Sí | No | No | Obligatorio (si el servidor está activo) | Prevención de fraudes, seguridad y cumplimiento |
| Información financiera / compras | **No** en la app de Play (Pro no se vende en la TWA) | — | — | — | — |
| Ubicación, contactos, información personal, mensajes, salud, calendario, historial web | No | — | — | — | — |

Notas:
- Lo que se guarda **solo en el dispositivo** (localStorage, caché) **no** es «recogida» según Google y no se declara.
- Los SDK de terceros: no hay ninguno en la app Android (Bubblewrap solo incluye androidx.browser / android-browser-helper, que no recogen datos). Los dominios externos que se cargan (Google Fonts, Wikimedia, gleitz.github.io) reciben la IP como cualquier visita web; no son SDK.
- Si se desactiva la galería y la IA en la TWA, se puede responder «No recoge datos».

## 7. Otras declaraciones
- **Apps gubernamentales / financieras / de salud / noticias**: No.
- **Permisos sensibles**: ninguno en el AAB (el micrófono lo pide Chrome dentro de la TWA mediante delegación; si la consola pregunta por `RECORD_AUDIO`, responder que no se declara en el manifest de Android). Comprobar con `aapt dump permissions` o en Play Console → «Explorador de App Bundle» tras subir.
- **ID de publicidad**: «No usa el ID de publicidad» (Bubblewrap no lo incluye; Android 13+ requiere declararlo explícitamente).
- **Compras dentro de la app**: No.
- **IA generativa** (si la consola lo pregunta): Sí, texto generado por Claude; hay denuncias dentro de la app (ver docs/PLAYSTORE.md → integración pendiente del botón «Reportar»).
