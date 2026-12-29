# CNC Mini Games Android APK Build Tracking

Release binaries (`release/*.apk`) are excluded from git via `.gitignore`; this file and `SHA256SUMS.txt` track verified release builds.

## v1.0.0 (`versionCode = 1`)

- **Build Date (UTC)**: `2026-12-29`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.0-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.0` (`versionCode = 1`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **Baked Production API URL**: `https://api-mini-games.codeandcafe.com`
- **WebViewAssetLoader Origin**: `https://mini-games.codeandcafe.com/_mobile/`
- **Authentication**:
  - `cnc-blog` Username/Email + Password: `POST https://api-mini-games.codeandcafe.com/api/users/login`
  - Rauthy OIDC SSO Start URL: `https://api-mini-games.codeandcafe.com/auth/rauthy`
  - Rauthy Callback Interception: `https://mini-games.codeandcafe.com/auth/sso-callback`
  - Profile / Logout: `GET /api/users/profile`, `GET /auth/logout`
  - Account Portal: `https://sso.codeandcafe.com/`
- **Locale**: Vietnamese-only (`vi`, `en`/`ja` bundles & language switcher removed)
- **APK Size**: `3,886,650` bytes (`3.71 MiB`)
- **SHA-256**: `60996a60881968de3ef96d6b0fd06449d17cb5192e35c722e9fe9633af68835b`
- **Offline Assets Bundled**: `112` files (`4564.3 KiB`, including `main.35b4806aee.web.bundle`, `1` `.wasm` module, `19` JS bundles, and all `83` `.webp` mini-game art assets, `112/112` SHA-256 sync parity)
- **Signing**: Release PKCS12 keystore (`codeandcafe-release`, non-debug, APK Signature Scheme v2 + v3 verified at `minSdk 26`, `zipalign -c -p 4` passed)
- **Gradle Build & Unit Tests (`ghcr.io/cirruslabs/android-sdk:35`)**:
  - Command: `./gradlew --no-daemon clean testReleaseUnitTest assembleRelease`
  - Result: **BUILD SUCCESSFUL** (`lintVitalRelease` passed, R8 minification & resource shrinking enabled)
  - JUnit (`com.codeandcafe.minigames.MiniGamesAndroidShellTest`): **4/4 passed** (0 failures, 0 errors, 0 skipped)
- **APK Verification (`scripts/verify-apk.sh`)**: **21 passed, 0 failed** (package ID, version, SDK 26/35, label, non-debuggable, permissions, adaptive icons, zipalign, apksigner v2+v3 non-debug, offline assets + 83 `.webp`, `https://api-mini-games.codeandcafe.com` in bundle + DEX, zero `localhost:3001`/stale `games-api` or legacy 4th-level API subdomain/legacy SSO portal/host-path/secret leaks)
- **JS/TS/Vitest Gates**:
  - `npm run check`: **PASS** (0 errors across root, `android-web-shell`, `web-preview`)
  - `npm test`: **PASS** (`23/23` files, `92/92` tests: `test:lynx` 8/8 files, 34/34 tests; `test:shell` 15/15 files, 58/58 tests)
