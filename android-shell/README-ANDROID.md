# Chronicle Native Android Shell (100% Free, Zero Billing)

This folder wraps **Chronicle** in a lightweight native Android Kotlin shell (`com.chronicle.app`) so the **Floating Quick-Capture Arrow** can float **above other Android apps** (Kindle, Moon+ Reader, Mihon, browsers, etc.) using Android's `SYSTEM_ALERT_WINDOW` permission.

## Zero-Cost Guarantee
- **No Google Play Console fee** (sideload the APK directly onto your phone).
- **No paid cloud databases or hosting** — both the main Chronicle window and the floating overlay WebView load the bundled web app offline from `https://appassets.androidplatform.net/` via AndroidX `WebViewAssetLoader` and share the exact same local **IndexedDB** storage.
- **No paid CI/CD** — build the APK for free with GitHub Actions (public repo) or locally with free Android Studio / Gradle.

---

## Option A — Build the APK Automatically for Free (GitHub Actions)
1. Push this project (including `.github/workflows/build-android-apk.yml`) to a **free GitHub repository**.
2. Open the **Actions** tab → select **Build Chronicle Android APK (Free)** → click **Run workflow**.
3. When it finishes (~3 minutes), download **`Chronicle-debug-apk`** from the workflow run's **Artifacts** section.
4. Copy `app-debug.apk` to your Android phone and tap it to install (enable *Install unknown apps* if prompted).

## Option B — Build Locally for Free (Android Studio or CLI)
1. Build the Chronicle web bundle (skip if you downloaded the pre-bundled ZIP from Chronicle Studio, which already includes `app/src/main/assets/web/`):
   ```bash
   npm install
   npm run build
   mkdir -p android-shell/app/src/main/assets/web
   cp -r dist/* android-shell/app/src/main/assets/web/
   ```
2. Open the `android-shell/` folder in **Android Studio** (free) and click **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or run `gradle assembleDebug` inside `android-shell/`).
3. Install `android-shell/app/build/outputs/apk/debug/app-debug.apk` on your Android phone.

---

## Enabling the Floating Arrow Over Other Apps
1. Launch **Chronicle** on your Android device.
2. Open **Studio → Appearance → Floating Quick-Capture Arrow**.
3. Tap **Grant "Draw Over Apps" Permission** and enable **Allow display over other apps** for Chronicle.
4. Tap **Start System Floating Arrow**. A translucent draggable arrow will dock on the screen edge and stay available over your e-reader.
5. Drag it vertically or across to the other edge; tap it to expand the Quick-Capture & Quick-Note drawer right above your book. Every entry, connection, and note saves directly into your local Chronicle database.
