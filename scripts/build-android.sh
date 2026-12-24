#!/usr/bin/env bash
# Build the TwiShell preview APK with the raw Android SDK tools (no Gradle).
#
# Requirements:
#   - JDK 17+ on PATH (javac, keytool)
#   - Android SDK with platforms/android-35 and build-tools/35.0.0
#   - ANDROID_SDK_ROOT or ANDROID_HOME pointing at the SDK
#   - python3 (used to add classes.dex without recompressing resources.arsc)
#
# Output: docs/download/twishell-preview.apk (debug-signed)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
if [ -z "$SDK" ] || [ ! -d "$SDK" ]; then
  echo "Android SDK not found. Set ANDROID_SDK_ROOT (or ANDROID_HOME)." >&2
  exit 1
fi

BUILD_TOOLS="${BUILD_TOOLS_DIR:-$SDK/build-tools/35.0.0}"
ANDROID_JAR="${ANDROID_JAR:-$SDK/platforms/android-35/android.jar}"

for tool in aapt2 d8 zipalign apksigner; do
  if [ ! -x "$BUILD_TOOLS/$tool" ]; then
    echo "Missing $BUILD_TOOLS/$tool (install build-tools;35.0.0)." >&2
    exit 1
  fi
done
for tool in javac keytool python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing required tool: $tool" >&2
    exit 1
  fi
done
if [ ! -f "$ANDROID_JAR" ]; then
  echo "Missing platform jar: $ANDROID_JAR (install platforms;android-35)." >&2
  exit 1
fi

OUT="$ROOT/android/build"
APK_DIR="$ROOT/docs/download"
APK="$APK_DIR/twishell-preview.apk"
WWW="$ROOT/android/assets/www"

rm -rf "$OUT"
mkdir -p "$OUT/res" "$OUT/classes" "$OUT/dex" "$OUT/gen" "$APK_DIR"

echo "[1/7] Copying the live site into WebView assets"
rm -rf "$WWW"
mkdir -p "$WWW"
(
  cd "$ROOT/docs"
  tar -cf - \
    --exclude='./download' \
    --exclude='./__qa*' \
    --exclude='./assets/preview-*.png' \
    --exclude='.DS_Store' \
    .
) | ( cd "$WWW" && tar -xf - )

echo "[2/7] Compiling resources"
"$BUILD_TOOLS/aapt2" compile --dir "$ROOT/android/res" -o "$OUT/res.zip"

echo "[3/7] Linking APK resources and manifest"
"$BUILD_TOOLS/aapt2" link \
  -o "$OUT/base-unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT/android/AndroidManifest.xml" \
  -A "$ROOT/android/assets" \
  --min-sdk-version 28 \
  --target-sdk-version 35 \
  --version-code 1 \
  --version-name "0.1.0" \
  --java "$OUT/gen" \
  "$OUT/res.zip"

echo "[4/7] Compiling Java"
find "$ROOT/android/java" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options \
  -bootclasspath "$ANDROID_JAR" -classpath "$ANDROID_JAR" \
  -d "$OUT/classes" @"$OUT/sources.txt"

echo "[5/7] Dexing classes"
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
"$BUILD_TOOLS/d8" --min-api 28 --lib "$ANDROID_JAR" --output "$OUT/dex" @"$OUT/classes.txt"

# Add classes.dex without disturbing resources.arsc (which must stay stored).
python3 - "$OUT/base-unsigned.apk" "$OUT/dex/classes.dex" <<'PY'
import shutil
import sys
import zipfile

apk, dex = sys.argv[1], sys.argv[2]
tmp = apk + ".tmp"
shutil.copyfile(apk, tmp)
with zipfile.ZipFile(tmp, "a", zipfile.ZIP_DEFLATED) as z:
    z.write(dex, "classes.dex")
shutil.move(tmp, apk)
PY

echo "[6/7] Aligning and signing (debug key)"
"$BUILD_TOOLS/zipalign" -f 4 "$OUT/base-unsigned.apk" "$OUT/base-aligned.apk"

KEYSTORE="${TWISHELL_KEYSTORE:-$ROOT/android/debug.keystore}"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=TwiShell Debug,O=TwiShell,C=US" >/dev/null 2>&1
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
  --ks-key-alias androiddebugkey --v4-signing-enabled false \
  --out "$APK" "$OUT/base-aligned.apk"
rm -f "$APK.idsig"

echo "[7/7] Verifying"
"$BUILD_TOOLS/apksigner" verify --print-certs "$APK" | head -n 4
"$BUILD_TOOLS/aapt2" dump badging "$APK" | grep -E "^(package|sdkVersion|targetSdkVersion|application-label|launchable-activity)" || true
echo "Built $APK ($(du -h "$APK" | cut -f1))"
