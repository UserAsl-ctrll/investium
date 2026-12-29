# Guardianes del puente

Táctica en tiempo real para navegador y Android. Sin dependencias: abre `index.html` y juega.

| Qué quieres cambiar | Dónde |
|---|---|
| Vida, daño, precios, oleadas, dificultad, ventajas de cada ejército | `js/config.js` |
| Reglas de la batalla (sin pantalla, se prueba en Node) | `js/sim.js` |
| Aspecto y textos de un ejército | `js/army/<ejército>.js` |
| Esqueleto, texturas, caballo, tinta | `js/ink.js` |
| Escenario | `js/paint.js` |
| Menú, cámara, mandos | `js/main.js`, `style.css` |

**Añadir un ejército:** copia un archivo de `js/army/`, añade su línea en `FACTIONS` (`js/config.js`) y su `<script>` en `index.html`.

**Pruebas:** `node test/sim.test.js` juega partidas completas con todos los ejércitos (`node test/sim.test.js mongoles` para uno solo).

**APK:** `android/build.sh` genera `guardianes-del-puente.apk`. Va firmado con una clave de pruebas; para Google Play hace falta una clave privada propia.
