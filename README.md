# Chronicle — Personal Story Wiki & Android Floating Quick-Capture

Chronicle is an offline-first, customizable personal story wiki for long-running novels, web serials, and series. It runs in the browser and compiles into a **100% free-tier native Android APK** with a system-wide **Floating Quick-Capture Arrow** that sits on top of e-readers and browsers.

## Build & Download the Android APK for Free (via GitHub Actions)

No Google Play fee, no paid hosting, and no local Android Studio install required:

1. **Push this repository to your GitHub account** (branch `main` or `master`).
2. **Wait ~3 minutes for GitHub Actions** (`Build Chronicle Android APK (Free)` in the **Actions** tab) to finish building.
   - If the Release step is skipped on a restricted repo, enable **Settings → Actions → General → Workflow permissions → Read and write permissions**, or grab the APK directly from **Actions → Build Chronicle Android APK → Artifacts → `Chronicle-Android-apk`**.
3. **Download `Chronicle-Android.apk`** from your repo's **Releases → Chronicle Android (Latest)** directly on your Android phone and install it (allow "Install unknown apps" for your browser if prompted).
4. **Enable the Floating Arrow**:
   - Open Chronicle on your phone.
   - Go to **Studio → Appearance → Native Android Floating Arrow**.
   - Tap **Grant "Display over other apps"**, toggle permission ON for Chronicle, then tap **Start System Floating Arrow**.
   - Switch to any e-reader app: tap the edge arrow to open Quick Capture, drag it to any edge, and tap `✕` to fold it back.

## Local Development

```bash
npm install
npm run dev
```

Run tests and type-check:

```bash
npm run lint
npx tsx --test src/utils/capturePresets.test.ts src/engine/formulaEngine.test.ts src/engine/workspaceHelpers.test.ts src/engine/androidBridge.test.ts
```

## Optional: Local Android Studio Build

```bash
npm run build
mkdir -p android-shell/app/src/main/assets/web
cp -r dist/* android-shell/app/src/main/assets/web/
# Open android-shell/ in Android Studio and run assembleDebug
```
