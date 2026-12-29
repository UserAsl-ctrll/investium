#!/usr/bin/env bash
# Genera los sprites del juego a partir de los modelos.  Todo: ./hornear.sh   Solo unas figuras: ./hornear.sh japon-inf europa-hero
# Necesita Python 3.13 con:  pip install bpy==5.3.1 numpy pillow scipy     (PY=ruta/al/python para usar otro)
set -euo pipefail
cd "$(dirname "$0")"; PY=${PY:-python3}; export HILOS=1
[ $# -gt 0 ] || set -- $(for a in japon europa sultanato mongoles hierro; do for r in siege hero inf guard shot cap; do echo $a-$r; done; done)
printf '%s\n' "$@" | xargs -P "$(nproc)" -I{} sh -c "$PY render.py hornear {} 2>&1 | grep -E '^listo|Error|line' || true"
$PY render.py indice
