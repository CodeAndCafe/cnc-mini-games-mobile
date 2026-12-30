# CNC Mini Games Android APK Build Tracking

Release binaries (`release/*.apk`) and local dry-run manifests (`release/latest.json`) are excluded from git via `.gitignore`; this file and `SHA256SUMS.txt` track verified release builds.

## v1.0.0 (`versionCode = 1`)

- **Build Date (UTC)**: `2026-12-30`
- **Published At (UTC)**: `2026-12-30T01:49:33Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.0-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.0` (`versionCode = 1`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **Baked Production API URL**: `https://api-mini-games.codeandcafe.com`
- **WebViewAssetLoader Origin**: `https://mini-games.codeandcafe.com/_mobile/`
- **S3 Distribution Targets**:
  - Versioned APK: `https://s3.codeandcafe.com/cnc-mini-games/releases/android/cnc-mini-games-v1.0.0-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-mini-games/releases/android/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-mini-games/releases/android/latest.json`
- **Authentication**:
  - `cnc-blog` Username/Email + Password: `POST https://api-mini-games.codeandcafe.com/api/users/login`
  - Rauthy OIDC SSO Start URL: `https://api-mini-games.codeandcafe.com/auth/rauthy`
  - Rauthy Callback Interception: `https://mini-games.codeandcafe.com/auth/sso-callback`
  - Profile / Logout: `GET /api/users/profile`, `GET /auth/logout`
  - Account Portal: `https://sso.codeandcafe.com/`
- **Locale**: Vietnamese-only (`vi`, `en`/`ja` bundles & language switcher removed)
- **APK Size**: `4,145,475` bytes (`3.95 MiB`)
- **SHA-256**: `3440847e7076aae4e54d16d9ca4c26af78d25ede20341335950f25584ea431bf`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Offline Assets Bundled**: `116` files (`4955.3 KiB`, including `main.34b2cfe17c.web.bundle`, `1` `.wasm` module `b66aed45d6.module.wasm`, `20` JS bundles covering all 5 games including Bomber / Dat Boom Dai Chien HD, and all `85` `.webp` mini-game art assets, `116/116` SHA-256 sync parity)
- **Signing**: Release PKCS12 keystore (`cnc-mini-games-release`, `CN=Code and Cafe Mini Games, O=Code and Cafe, C=VN`, RSA-4096, non-debug, APK Signature Scheme v2 + v3 verified at `minSdk 26`, `zipalign -c -p 4` passed)
- **Gradle Build & Unit Tests (`ghcr.io/cirruslabs/android-sdk:35`)**:
  - Command: `./gradlew --no-daemon clean testDebugUnitTest lintDebug testReleaseUnitTest lintVitalRelease assembleRelease`
  - Result: **BUILD SUCCESSFUL** (`lintDebug` and `lintVitalRelease` passed, R8 minification & resource shrinking enabled)
  - JUnit (`com.codeandcafe.minigames.MiniGamesAndroidShellTest`): **PASS** (0 failures, 0 errors, 0 skipped)
- **APK Verification (`scripts/verify-apk.sh`)**: **21 passed, 0 failed** (package ID, version, SDK 26/35, label, non-debuggable, permissions, adaptive icons, zipalign, apksigner v2+v3 non-debug, offline assets + 85 `.webp`, `https://api-mini-games.codeandcafe.com` in bundle + DEX, zero `localhost:3001`/stale `games-api` or legacy 4th-level API subdomain/legacy SSO portal/host-path/secret leaks)
- **JS/TS/Vitest Gates**:
  - `npm run check`: **PASS** (0 errors across root, `android-web-shell`, `web-preview`)
  - `npm test`: **PASS** (`27/27` files, `115/115` tests: `test:lynx` 10/10 files, 42/42 tests; `test:shell` 17/17 files, 73/73 tests)
