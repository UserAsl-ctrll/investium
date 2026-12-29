# Guardianes del puente

Táctica en tiempo real para navegador y Android. Sin dependencias: abre `index.html` y juega.

| Qué quieres cambiar | Dónde |
|---|---|
| Vida, daño, precios, oleadas, dificultad, ventajas de cada ejército | `js/config.js` |
| Reglas de la batalla (sin pantalla, se prueba en Node) | `js/sim.js` |
| Nombres, textos, colores y emblema de un ejército | `js/armies.js` |
| Aspecto de las figuras (modelos 3D en código) | `tools/figuras/ejercitos/<ejército>.py` |
| Cuerpo, poses, caballo, telas, materiales | `tools/figuras/kit.py` |
| Carga y dibujo de los sprites | `js/figures.js` |
| Escenario | `js/paint.js` |
| Menú, cámara, mandos | `js/main.js`, `style.css` |

**Retocar una figura:** edita su función en `tools/figuras/ejercitos/`, mírala con `python tools/figuras/render.py muestra japon guard --out /tmp/fig` y genérala con `tools/figuras/hornear.sh japon-guard`. Eso reescribe `sprites/` y `js/sprites.js` (no se editan a mano). Requisitos en la cabecera de `hornear.sh`.

**Añadir un ejército:** copia un archivo de `ejercitos/` con sus seis papeles (`inf cap guard shot siege hero`), genera sus sprites y añade su ficha en `js/armies.js` y su línea en `FACTIONS` (`js/config.js`).

**Pruebas:** `node test/sim.test.js` juega partidas completas con todos los ejércitos (`node test/sim.test.js mongoles` para uno solo).

**APK:** `android/build.sh` genera `guardianes-del-puente.apk`. Va firmado con una clave de pruebas; para Google Play hace falta una clave privada propia.
