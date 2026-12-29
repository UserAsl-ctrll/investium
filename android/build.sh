#!/usr/bin/env bash
# Genera guardianes-del-puente.apk. Uso: android/build.sh   (necesita JDK 17+, curl, unzip y zip)
# Descarga una vez las herramientas oficiales de Android en ANDROID_KIT; no hace falta Gradle ni Android Studio.
set -euo pipefail
cd "$(dirname "$0")"
VERSION_CODE=4 VERSION_NAME=3.0          # sube ambos en cada entrega
KIT=${ANDROID_KIT:-$HOME/.cache/android-kit}
TOOLS=$KIT/bt/android-15 JAR=$KIT/platforms/android-35/android.jar URL=https://dl.google.com/android/repository
get() { mkdir -p "$KIT"; curl -fsSo "$KIT/tmp.zip" "$URL/$1"; unzip -qo "$KIT/tmp.zip" -d "$KIT/$2"; rm "$KIT/tmp.zip"; }
[ -f "$JAR" ] || get platform-35_r02.zip platforms
[ -x "$TOOLS/aapt2" ] || get build-tools_r35_linux.zip bt

OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT/assets" "$OUT/classes"
cp -r ../index.html ../style.css ../js ../fonts ../sprites "$OUT/assets/"; rm -f "$OUT"/assets/sprites/*.json
"$TOOLS/aapt2" compile --dir res -o "$OUT/res.zip"
"$TOOLS/aapt2" link -o "$OUT/app.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$OUT/assets" --min-sdk-version 24 --target-sdk-version 35 \
  --version-code $VERSION_CODE --version-name $VERSION_NAME "$OUT/res.zip"
javac -nowarn -source 11 -target 11 -classpath "$JAR" -d "$OUT/classes" $(find src -name '*.java') 2>&1 | grep -v -E 'warning|JAVA_TOOL' || true
"$TOOLS/d8" --release --min-api 24 --lib "$JAR" --output "$OUT" $(find "$OUT/classes" -name '*.class')
(cd "$OUT" && zip -q app.apk classes.dex)
"$TOOLS/zipalign" -f 4 "$OUT/app.apk" "$OUT/aligned.apk"
# Clave de pruebas: sirve para instalar a mano y actualizar encima. Para Google Play usa una clave tuya y privada.
"$TOOLS/apksigner" sign --ks debug.keystore --ks-pass pass:android --ks-key-alias debug --out ../guardianes-del-puente.apk "$OUT/aligned.apk"
rm -f ../guardianes-del-puente.apk.idsig
"$TOOLS/apksigner" verify --min-sdk-version 24 ../guardianes-del-puente.apk && ls -l ../guardianes-del-puente.apk
