# Bayanly for Android

A lightweight Android app (WebView wrapper) around the live Bayanly web app:
<https://grammar-checker-one.vercel.app>

The wrapper approach is deliberate: Bayanly's AI features run through the web
app's server API routes, so loading the live site keeps every feature working
(grammar check, email, rewrite/translate, AI detect, scan) and always
up to date. Bring-your-own-key still applies — no API key is embedded in the
APK; your key, history and theme are stored on-device in WebView storage.

## Download

Get the APK from the [GitHub Releases](https://github.com/Afnas-shan/grammar-checker/releases)
page (`Bayanly-v1.0.0.apk`). Open it on your phone and allow
"install unknown apps" for your browser/file manager when Android asks.
Internet is required.

## Build it yourself

No Gradle needed — the build uses `aapt2 + javac + d8 + zipalign + apksigner`:

- JDK 17, Android SDK platform 34 + build-tools 34.0.0, Python 3 with Pillow
- A signing keystore (`KEYSTORE` env var; debug keystore is fine for sideloading)

```bash
export ANDROID_SDK_ROOT=$HOME/Android/Sdk
export KEYSTORE=$PWD/debug.keystore
bash android/build-apk.sh   # writes android/Bayanly-v1.0.0.apk
```

Launcher mipmaps are generated at build time from the icon embedded in
`public/logo.svg`, so the APK icon always matches the website. The adaptive
icon (API 26+) is a vector in champagne ivory + muted gold.

CI: `.github/workflows/android.yml` builds the APK on every push touching
`android/**` and publishes it as a GitHub Release asset. It uses the
`ANDROID_KEYSTORE_BASE64` secret if set, otherwise an embedded open-source
debug keystore (consistent signature for sideload updates; never use a debug
key for Play Store distribution).

Package: `app.bayanly` · Version 1.0.0 (versionCode 1) · minSdk 26 · targetSdk 34
