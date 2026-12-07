PLANTILLA — este directorio NO sirve para la verificación de la app de Google Play mientras la web
viva en https://rjrm84.github.io/sinestesia/ (subcarpeta de un "project site").

Android busca el archivo SIEMPRE en la raíz del origen:
    https://rjrm84.github.io/.well-known/assetlinks.json
y lo de public/.well-known/ se publicaría en
    https://rjrm84.github.io/sinestesia/.well-known/assetlinks.json   ← Android NO lo mira.

Usá este directorio solo con la opción B de docs/PLAYSTORE.md (dominio propio con CNAME, la app en la
raíz del dominio). En ese caso copiá android/assetlinks.template.json aquí como assetlinks.json, con
el SHA-256 real, y cambiá host/startUrl en android/twa-manifest.json.
