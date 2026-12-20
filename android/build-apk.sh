#!/usr/bin/env bash
# Build Bayanly-v1.0.0.apk without Gradle: aapt2 + javac + d8 + zipalign + apksigner.
# Requires: JDK 17, Android SDK platform 34 + build-tools 34, python3 with Pillow.
# Env: ANDROID_SDK_ROOT (or ANDROID_HOME), JAVA_HOME, KEYSTORE, KEYSTORE_PASS,
#      KEY_ALIAS, KEY_PASS, ICON_PNG (optional; default extracts the icon
#      embedded in ../public/logo.svg so the APK icon always matches the site).
set -euo pipefail
cd "$(dirname "$0")"

[ -n "${JAVA_HOME:-}" ] && PATH="$JAVA_HOME/bin:$PATH"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Set ANDROID_SDK_ROOT}}"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
KEYSTORE="${KEYSTORE:-$PWD/debug.keystore}"
KEYSTORE_PASS="${KEYSTORE_PASS:-android}"
KEY_ALIAS="${KEY_ALIAS:-androiddebugkey}"
KEY_PASS="${KEY_PASS:-android}"
OUT="${OUT:-$PWD/Bayanly-v1.0.0.apk}"
BUILD="$PWD/build"
rm -rf "$BUILD"
mkdir -p "$BUILD/res" "$BUILD/classes" "$BUILD/dex" "$BUILD/gen"

# --- Launcher mipmaps from the site icon (champagne) ---
python3 - "$BUILD" <<'PY'
import base64, io, os, re, sys
build = sys.argv[1]
icon_png = os.environ.get("ICON_PNG")
from PIL import Image
if icon_png and os.path.exists(icon_png):
    img = Image.open(icon_png).convert("RGB")
else:
    svg = open(os.path.join("..", "public", "logo.svg"), encoding="utf-8").read()
    m = re.search(r"data:image/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)", svg)
    if not m:
        raise SystemExit("No embedded icon found in ../public/logo.svg")
    img = Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert("RGB")
sizes = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for density, size in sizes.items():
    folder = os.path.join("app/src/main/res", f"mipmap-{density}")
    os.makedirs(folder, exist_ok=True)
    resized = img.resize((size, size), Image.LANCZOS)
    resized.save(os.path.join(folder, "ic_launcher.png"))
    resized.save(os.path.join(folder, "ic_launcher_round.png"))
print("mipmaps generated from", icon_png or "public/logo.svg")
PY

# --- Resources + manifest ---
"$BT/aapt2" compile --dir app/src/main/res -o "$BUILD/res.zip"
"$BT/aapt2" link -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest app/src/main/AndroidManifest.xml \
  --java "$BUILD/gen" \
  "$BUILD/res.zip"

# --- Compile + dex ---
find app/src/main/java "$BUILD/gen" -name '*.java' > "$BUILD/sources.txt"
JAVAC="${JAVA_HOME:+$JAVA_HOME/bin/}javac"
"$JAVAC" -encoding UTF-8 -source 17 -target 17 -classpath "$ANDROID_JAR" -d "$BUILD/classes" @"$BUILD/sources.txt"
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

# --- Package, align, sign ---
cp "$BUILD/unsigned.apk" "$BUILD/with-dex.apk"
(cd "$BUILD/dex" && zip -q "$BUILD/with-dex.apk" classes.dex)
"$BT/zipalign" -f 4 "$BUILD/with-dex.apk" "$BUILD/aligned.apk"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" --ks-pass "pass:$KEYSTORE_PASS" \
  --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEY_PASS" \
  --out "$OUT" "$BUILD/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT"
"$BT/aapt2" dump badging "$OUT"
ls -lh "$OUT"
