# Publicar Sinestesia en Google Play (Trusted Web Activity)

Estado: **todo el material está preparado en el repo**; falta lo que solo puede hacer la persona dueña
de la cuenta (crear la cuenta de desarrollador, pagar, firmar, subir). Requisitos verificados el
**7 de diciembre de 2026** (fuentes al final).

La app de Android es una **Trusted Web Activity (TWA)**: un contenedor mínimo que abre
`https://rjrm84.github.io/sinestesia/` en Chrome a pantalla completa, sin barra de direcciones. Se genera
con [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) a partir del manifest web. Cada
despliegue de la web actualiza la app al instante; solo hay que subir un AAB nuevo si cambian el
icono, el nombre, los accesos directos o los requisitos de API.

---

## 0. Qué hay en el repo

| Ruta | Qué es |
| --- | --- |
| `public/manifest.webmanifest` | Manifest con `id`, `display_override`, `shortcuts`, `screenshots`, iconos maskable y monocromo |
| `public/icons/icon-maskable-{192,512}.png`, `icon-maskable.svg` | Icono maskable (fondo a sangre, dibujo dentro de la zona segura del 80 %) |
| `public/icons/icon-monochrome-512.png` | Icono monocromo para iconos temáticos de Android 13+ |
| `public/icons/shortcuts/*-96.png` | Iconos de los accesos directos (Emoción, Cuadro, Micrófono) |
| `public/icons/screens/*.jpg` | Capturas reales para el manifest (narrow 1080×1920 y wide 1920×1080) |
| `public/privacidad.html`, `public/terminos.html` | Política de privacidad y términos (ES + resumen EN). **Completar `[EMAIL DE CONTACTO]` y `[NOMBRE DEL RESPONSABLE]`** |
| `src/platform.js` | `isTWA()`, `platform()`, `canSellDigitalGoods()` |
| `android/twa-manifest.json` | Configuración de Bubblewrap lista |
| `android/assetlinks.template.json` | Plantilla de Digital Asset Links |
| `android/.gitignore` | Evita subir la clave de firma y el proyecto generado |
| `public/.well-known/README.txt` | Aviso: esa carpeta solo sirve con dominio propio (opción B) |
| `store/ficha-es.md`, `store/listing-en.md` | Textos de la ficha (límites comprobados) |
| `store/cuestionarios.md` | Respuestas para IARC, Seguridad de los datos, público objetivo, anuncios… |
| `store/graphics/` | Icono 512, gráfico destacado 1024×500 y capturas PNG para Play |
| `store/tools/render-assets.mjs` | Regenera iconos, gráfico destacado y capturas con Chrome (playwright-core, sin dependencias nuevas) |
| `store/tools/check-listing.mjs` | Comprueba los límites de caracteres de la ficha |

---

## 1. Integración pendiente en `src/main.js` (la hace otro agente / el equipo)

Imprescindible antes de enviar a revisión:

1. **Ocultar la compra con Stripe en la app de Play** (política de pagos):
   ```js
   import { canSellDigitalGoods } from './platform.js';
   // donde hoy se hace `$('btn-pro').hidden = false;`
   if (canSellDigitalGoods()) $('btn-pro').hidden = false;
   // y en el listener de #btn-pro, por si acaso:
   if (!canSellDigitalGoods()) return;
   ```
   Además: no mostrar en la TWA ningún texto, precio ni enlace que invite a comprar Pro fuera
   («Hazte Pro», «más barato en la web», etc.: eso es *steering* y también está prohibido). Una licencia
   Pro **ya comprada en la web** puede seguir funcionando en la app (no se vende nada dentro), pero sin
   mencionar dónde comprarla. La vuelta de Stripe (`?pro=ok&session_id=…`) nunca ocurre en la TWA.
   `platform.js` debe importarse **pronto** (antes de que se toque la URL), porque al cargarse lee y
   quita `?source=twa` de la barra de direcciones.
2. **Accesos directos `?modo=`**: el manifest y la TWA abren `./?modo=emocion`, `./?modo=cuadro` y
   `./?modo=vivo`. Hoy `main.js` no lee `modo`. Añadir al arrancar:
   ```js
   const MODO_TAB = { emocion: 'tab-emotion', musica: 'tab-music', cuadro: 'tab-paint', vivo: 'tab-live' };
   const modo = new URLSearchParams(location.search).get('modo');
   if (MODO_TAB[modo]) { selectTab($(MODO_TAB[modo])); $('main').scrollIntoView(); }
   ```
   (En «vivo» **no** activar el micrófono solo: que lo active la persona con el botón).
3. **Términos antes de publicar en la galería** (política de contenido generado por usuarios): la
   primera vez que alguien toca «Publicar», mostrar un aviso con enlace a `./terminos.html` y un botón
   «Acepto y publico»; guardar la aceptación en `localStorage`.
4. **Denunciar resultados de la IA** (política de contenido generado por IA): junto a la lectura de la
   IA («Leer el cuadro», interpretación de la canción) un botón «Reportar» que permita avisar sin salir
   de la app (p. ej. `POST /api/report-ai` en el servidor, o como mínimo un `mailto:` con el texto). La
   galería ya tiene «denunciar».
5. **Enlaces a privacidad y términos** en el pie y en Ajustes: `./privacidad.html` y `./terminos.html`.
6. *(Recomendado)* Bloquear/ocultar obras: la política de contenido de usuarios pide que las apps con
   contenido público permitan bloquear a otros usuarios. Como la galería es anónima, lo razonable es un
   «Ocultar esta obra» local (guardar ids ocultos en `localStorage`) además de «Denunciar».

Otros detalles para el equipo:
- `server/`: el texto de privacidad dice que los contadores diarios (`usage`) y votos se conservan
  **como máximo 30 días**. Hoy no hay borrado automático: añadir un *Cron Trigger* del Worker que haga
  `DELETE FROM usage WHERE day < date('now','-30 day')`, o cambiar el texto de `privacidad.html`.
- `server/` → `ALLOWED_ORIGINS` ya incluye `https://rjrm84.github.io` (la TWA usa el mismo origen que la web).

---

## 2. Decisiones tomadas

- **Paquete**: `io.github.rjrm84.sinestesia` (no se puede cambiar después de publicar).
- **Detección de la TWA**: `startUrl` = `/sinestesia/?source=twa` (y `&source=twa` en los accesos
  directos de Android). `src/platform.js` considera TWA si `document.referrer` empieza por
  `android-app://` **o** si hay `source=twa` **y** es Android en modo app (standalone/fullscreen). Lo
  guarda en `sessionStorage` (`sinestesia:platform`) y borra el parámetro de la URL para que no viaje en
  los enlaces compartidos.
- **Pagos**: en la TWA no se vende nada (`canSellDigitalGoods() === false`). Integrar Google Play
  Billing (Digital Goods API + Payment Request) sería posible más adelante; requiere productos en Play
  Console, validar compras en `server/` con la API de Google Play Developer y activar `playBilling` en
  `twa-manifest.json`.
- **minSdk 24** (Android 7.0, el valor por defecto de Bubblewrap). **targetSdk 36**: lo fija la
  plantilla de Bubblewrap 1.28.x, que cumple el requisito vigente (API 36 para apps nuevas y
  actualizaciones desde el 31-ago-2026).
- **Notificaciones**: desactivadas (`enableNotifications: false`).
- **Micrófono**: no se declara `RECORD_AUDIO` en Android: lo pide Chrome dentro de la TWA (se ve el
  diálogo de permisos de Chrome para el sitio).
- **Fallback**: `customtabs` (si el teléfono no tiene un navegador compatible con TWA, abre una Custom Tab).

---

## 3. Pasos para la persona dueña (en orden)

### Paso 1 · Completar los textos legales y desplegar la web
1. En `public/privacidad.html` y `public/terminos.html`, reemplazar `[EMAIL DE CONTACTO]` y
   `[NOMBRE DEL RESPONSABLE]`.
2. Integrar lo del apartado 1 en `main.js`, hacer *merge* y desplegar (GitHub Actions → Pages).
3. Comprobar que responden:
   ```bash
   curl -sI https://rjrm84.github.io/sinestesia/privacidad.html | head -1
   curl -s  https://rjrm84.github.io/sinestesia/manifest.webmanifest | node -e 'JSON.parse(require("fs").readFileSync(0,"utf8")); console.log("manifest ok")'
   ```

### Paso 2 · Cuenta de desarrollador de Google Play
1. Crear la cuenta en <https://play.google.com/console/signup> (cuenta **personal** u **organización**;
   la de organización necesita número D-U-N-S y **no** exige la prueba cerrada del paso 6). Pago único de
   **25 USD**.
2. Verificar identidad (documento) y, si la consola lo pide, el teléfono y el correo de contacto. Desde
   2026 Google aplica la **verificación de desarrolladores de Android**: en Play Console se hace en la
   misma cuenta; registrar el paquete `io.github.rjrm84.sinestesia` cuando la consola lo pida.
3. Si es cuenta personal, tener presente la dirección pública: en cuentas personales que ofrecen
   compras se muestra; como la app no vende nada, no aplica.

### Paso 3 · Generar el proyecto Android y el AAB con Bubblewrap
Requisitos: Node 18+ (el repo usa 26). Bubblewrap descarga solo el JDK 17 y el Android SDK la primera
vez (aceptar la licencia del SDK cuando la pregunte).

```bash
cd android
# 3a. Crear la clave de SUBIDA (guardar el archivo y las contraseñas en un gestor de contraseñas;
#     nunca al repo: android/.gitignore ya la excluye)
keytool -genkeypair -v -keystore android.keystore -alias sinestesia-upload \
        -keyalg RSA -keysize 2048 -validity 10000

# 3b. Generar el proyecto a partir de android/twa-manifest.json (no pregunta nada)
npx @bubblewrap/cli@1.28 update --skipVersionUpgrade
#     Si tu versión de Bubblewrap exige `init` primero:
#     cp twa-manifest.json twa-manifest.mio.json
#     npx @bubblewrap/cli@1.28 init --manifest https://rjrm84.github.io/sinestesia/manifest.webmanifest
#     (responder con los mismos datos; al terminar)  cp twa-manifest.mio.json twa-manifest.json
#     npx @bubblewrap/cli@1.28 update --skipVersionUpgrade

# 3c. Diagnóstico y compilación (pide las contraseñas de la clave; en CI usar
#     BUBBLEWRAP_KEYSTORE_PASSWORD y BUBBLEWRAP_KEY_PASSWORD)
npx @bubblewrap/cli@1.28 doctor
npx @bubblewrap/cli@1.28 build
# → app-release-bundle.aab (para Play) y app-release-signed.apk (para probar en un teléfono)
```

Comprobar el `targetSdkVersion` generado: `grep -n targetSdk app/build.gradle` debe decir **36** o más.
Para versiones siguientes: subir `appVersionCode` (Bubblewrap lo hace con `update` sin
`--skipVersionUpgrade`) y volver a `build`.

### Paso 4 · Crear la app en Play Console y activar la firma de apps de Play
1. Play Console → **Crear app** → nombre «Sinestesia: música y pintura», idioma predeterminado
   **Español (Latinoamérica) – es-419**, App, Gratis. Aceptar las declaraciones.
2. **Probar y publicar → Pruebas internas → Crear versión** → subir `app-release-bundle.aab`. La
   **firma de apps de Play** se activa por defecto: Google guarda la clave de firma final y tu
   `android.keystore` queda como **clave de subida**.
3. Copiar el **SHA-256 del certificado de firma de apps** en **Probar y publicar → Configuración →
   Integridad de la app → Firma de apps** («Certificado de la clave de firma de apps»). Ese es el que va
   en `assetlinks.json`. (Opcional: añadir también el SHA-256 de la clave de subida para probar el APK
   local; se obtiene con
   `keytool -list -v -keystore android.keystore -alias sinestesia-upload | grep SHA256`.)
4. Guardar el SHA-256 en el proyecto:
   ```bash
   npx @bubblewrap/cli@1.28 fingerprint add AA:BB:…:FF --name "Play App Signing"
   npx @bubblewrap/cli@1.28 fingerprint generateAssetLinks --output assetlinks.json
   ```
   (o editar a mano `android/assetlinks.template.json` y guardarlo como `assetlinks.json`).

### Paso 5 · Publicar `assetlinks.json` en la RAÍZ del origen
Android verifica la TWA leyendo **siempre**
**`https://rjrm84.github.io/.well-known/assetlinks.json`** — la raíz del origen, no
`/sinestesia/.well-known/`. Si no está ahí (o el SHA-256 no coincide), la app funciona pero muestra la
barra de direcciones de Chrome, y Play puede rechazarla por «webview spam / experiencia de navegador».
Un *project site* de GitHub Pages (`/sinestesia/`) **no** puede publicar en la raíz, así que hay dos
opciones:

**Opción A (recomendada, gratis): repositorio de usuario `rjrm84.github.io`**
```bash
gh repo create rjrm84/rjrm84.github.io --public --clone
cd rjrm84.github.io
mkdir -p .well-known
cp ../sinestesia/android/assetlinks.json .well-known/assetlinks.json
touch .nojekyll          # sin esto Jekyll ignora las carpetas que empiezan por punto
printf '<!doctype html><meta http-equiv="refresh" content="0;url=/sinestesia/">' > index.html
git add -A && git commit -m "Digital Asset Links para la app de Android" && git push
# GitHub → Settings → Pages → Deploy from a branch → main / (root)
```
Los *project sites* existentes (`/sinestesia/`) siguen funcionando igual. Ojo: la TWA confía en todo
el origen `rjrm84.github.io`, así que otros proyectos publicados bajo ese usuario también se verían sin
barra si se navega a ellos desde la app.

**Opción B: dominio propio** (p. ej. `sinestesia.app`)
1. Comprar el dominio, crear `public/CNAME` con el dominio y configurar DNS (registros A/AAAA de
   GitHub Pages o CNAME a `rjrm84.github.io`). La app pasa a vivir en la raíz del dominio.
2. Copiar el `assetlinks.json` a `public/.well-known/assetlinks.json` (y borrar el `README.txt`).
   Comprobar que el workflow de Pages incluye archivos ocultos en el artefacto
   (`actions/upload-pages-artifact` con `include-hidden-files: true` si hiciera falta) y añadir
   `public/.nojekyll` si se publica desde una rama.
3. En `android/twa-manifest.json` cambiar `host`, `startUrl` (`/?source=twa`), `iconUrl`,
   `webManifestUrl`, `fullScopeUrl` y las URLs de los accesos directos; `npx @bubblewrap/cli update`.
4. Actualizar `og:url`, `ALLOWED_ORIGINS` del servidor y las URLs de privacidad/ficha.
   Es **mejor decidir esto antes de la primera publicación**: cambiar el dominio después obliga a
   republicar la app y se pierden los datos locales (localStorage) de quien ya la usa.

Verificación:
```bash
curl -s https://rjrm84.github.io/.well-known/assetlinks.json
curl -s "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://rjrm84.github.io&relation=delegate_permission/common.handle_all_urls"
```
El segundo comando debe listar `io.github.rjrm84.sinestesia` con tu huella. En el teléfono
(con el APK de prueba): `adb install app-release-signed.apk` → abrir → **no** debe verse la barra de
direcciones. Si se ve, revisar la huella (Play vs. subida) y que el JSON sea válido.

### Paso 6 · Prueba cerrada (solo cuentas personales creadas después del 13-nov-2023)
- Requisito: **al menos 12 testers** inscritos en una **prueba cerrada** durante **14 días seguidos**
  antes de poder pedir acceso a producción. (Las cuentas de organización no lo necesitan.)
- **Probar y publicar → Pruebas → Prueba cerrada → Crear pista** → subir el mismo AAB → añadir testers
  por lista de correos (cuentas de Google) o Grupo de Google → compartir el enlace de inscripción.
- Consejo: invitar a 15–20 personas para cubrir bajas; quien se da de baja y vuelve reinicia sus 14 días.
  Pedirles que abran la app varias veces y dejen comentarios: en la solicitud de producción Google
  pregunta qué se aprendió en la prueba.
- Pasados los 14 días: **Panel → Solicitar acceso a producción** y responder el cuestionario.

### Paso 7 · Ficha de Play Store
- Textos: `store/ficha-es.md` (principal, es-419) y `store/listing-en.md` (traducción en-US).
  Validar límites con `node store/tools/check-listing.mjs`.
- Gráficos (`store/graphics/`): `play-icon-512.png`, `feature-graphic-1024x500.png`, capturas
  `screenshots/narrow-*.png` (teléfono) y `screenshots/wide-*.png` (tablet 7" y 10").
- Para regenerar (con la web servida en local):
  ```bash
  npm run build && npx vite preview --port 4173 &
  APP_URL=http://127.0.0.1:4173/ node store/tools/render-assets.mjs all
  ```
- Categoría **Música y audio**; correo de contacto; web; política de privacidad
  `https://rjrm84.github.io/sinestesia/privacidad.html`.

### Paso 8 · Contenido de la app (Políticas)
Responder con `store/cuestionarios.md`: política de privacidad, acceso a la app, anuncios (no),
clasificación de contenido (IARC), público objetivo (13+), Seguridad de los datos, ID de publicidad
(no), apps gubernamentales/financieras/salud (no).

### Paso 9 · Producción
Cuando Google conceda el acceso: **Producción → Crear versión** con el mismo AAB (o uno con
`appVersionCode` mayor), países, y **Enviar a revisión**. La primera revisión puede tardar varios días.

---

## 4. Riesgos y cómo mitigarlos

| Riesgo | Por qué | Mitigación |
| --- | --- | --- |
| **Pagos (Stripe)** | La política de pagos exige Google Play Billing para bienes digitales y prohíbe dirigir a pagos externos («Hazte Pro» con Stripe dentro de la TWA = rechazo o suspensión) | `canSellDigitalGoods()` oculta Pro en la TWA; nada de textos/enlaces a la compra web. A futuro: Play Billing vía Digital Goods API, o los programas de facturación alternativa/enlaces externos solo en los países elegibles e inscribiéndose |
| **Contenido de usuarios (galería)** | Política UGC: términos aceptados antes de publicar, moderación continua, denuncia dentro de la app y bloqueo en apps públicas | Términos ya escritos; integrar la aceptación (apartado 1.3) y «Ocultar obra». Revisar denuncias a diario. Alternativa simple para la v1: desactivar **publicar** en la TWA (solo ver) o la galería entera, y responder «no» a UGC |
| **IA generativa** | Política de contenido generado por IA: impedir contenido restringido y ofrecer denuncia dentro de la app | La IA solo produce títulos/interpretaciones a partir de prompts fijos de la app (sin texto libre del usuario), con el modelo de Anthropic y sus filtros. Integrar «Reportar» (apartado 1.4) |
| **Obras clásicas sensibles** | Desnudos artísticos (Botticelli) y escenas violentas (Goya) pueden subir la clasificación | Responder IARC con honestidad (ver `store/cuestionarios.md`); o quitarlas de la biblioteca en la versión de Play |
| **«Funcionalidad mínima» / webview** | Play rechaza apps que solo envuelven una web sin valor de app | La app funciona sin conexión, tiene accesos directos, pantalla completa y verificación de Digital Asset Links (sin barra). Comprobar que el *service worker* responde sin red |
| **assetlinks mal configurado** | Se ve la barra de Chrome → mala experiencia y posible rechazo | Paso 5; usar el SHA-256 de **firma de apps de Play**, no solo el de subida |
| **Cambio de dominio** | Cambiar el origen después rompe la verificación y los datos locales | Decidir A o B antes de publicar |
| **Prueba cerrada** | Sin 12 testers × 14 días no hay producción (cuentas personales) | Reunir testers desde el primer día; o usar cuenta de organización |
| **Requisitos de API** | Cada año sube el targetSdk mínimo (hoy 36) | Actualizar Bubblewrap (`npm view @bubblewrap/cli version`) y `bubblewrap update` + `build` cada año antes del 31 de agosto |
| **Privacidad** | La política debe coincidir con Seguridad de los datos | Mantener `privacidad.html` y `store/cuestionarios.md` sincronizados; implementar el borrado a 30 días en `server/` |
| **Clave de subida perdida** | Sin ella no se pueden subir versiones | Guardarla en un gestor de contraseñas con copia; con la firma de apps de Play se puede pedir a Google un reinicio de la clave de subida |

---

## 5. Fuentes (consultadas el 7-dic-2026)

- Requisito de API objetivo (API 36 desde el 31-ago-2026; prórroga hasta el 1-nov-2026): <https://developer.android.com/google/play/requirements/target-sdk> y <https://support.google.com/googleplay/android-developer/answer/11926878>
- Prueba cerrada para cuentas personales nuevas (12 testers, 14 días, cuentas creadas después del 13-nov-2023): <https://support.google.com/googleplay/android-developer/answer/14151465>
- Política de pagos (Play Billing obligatorio para bienes digitales; prohibido dirigir a otros métodos; programas de facturación alternativa y enlaces externos por país): <https://support.google.com/googleplay/android-developer/answer/9858738>
- Contenido generado por IA (denuncia dentro de la app): <https://support.google.com/googleplay/android-developer/answer/13985936>
- Contenido generado por usuarios (términos, moderación, denuncia, bloqueo): <https://support.google.com/googleplay/android-developer/answer/9876937>
- Seguridad de los datos (recogida = sale del dispositivo; proveedores de servicios no cuentan como compartir; procesamiento efímero; eliminación): <https://support.google.com/googleplay/android-developer/answer/10787469>
- Clasificación de contenido (IARC): <https://support.google.com/googleplay/android-developer/answer/9898843>
- Firma de apps de Play: <https://support.google.com/googleplay/android-developer/answer/9842756>
- Verificación de desarrolladores de Android (fase inicial 30-sep-2026 en Brasil, Indonesia, Singapur y Tailandia; global en 2027): <https://developer.android.com/developer-verification> y <https://android-developers.googleblog.com/2026/06/android-developer-verification.html>
- Bubblewrap CLI (comandos y campos de `twa-manifest.json`; versión 1.28.1, plantilla con `targetSdkVersion 36`): <https://github.com/GoogleChromeLabs/bubblewrap/tree/main/packages/cli> · <https://www.npmjs.com/package/@bubblewrap/cli>
- Digital Asset Links y TWA: <https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide> · <https://developers.google.com/digital-asset-links/v1/getting-started>
- Play Billing en una TWA (Digital Goods API): <https://developer.chrome.com/docs/android/trusted-web-activity/receive-payments-play-billing>
- Cuota de registro de 25 USD: <https://support.google.com/googleplay/android-developer/answer/6112435>
