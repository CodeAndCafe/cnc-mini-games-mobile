# CNC Mini Games Android APK Build Tracking

Release binaries (`release/*.apk`) and local dry-run manifests (`release/latest.json`) are excluded from git via `.gitignore`; this file and `SHA256SUMS.txt` track verified release builds.

## v1.0.3 (`versionCode = 4`) - Live on S3

- **Build Date (UTC)**: `2026-12-30`
- **Published At (UTC)**: `2026-12-30T06:19:25Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.3-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.3` (`versionCode = 4`, visible in Account/Profile UI as `v1.0.3 (build 4)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **Baked Production API URL**: `https://api-mini-games.codeandcafe.com`
- **WebViewAssetLoader Origin**: `https://mini-games.codeandcafe.com/_mobile/`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`, verified HTTP 200 + SHA-256):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.3-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **Authentication**:
  - `cnc-blog` Username/Email + Password: `POST https://api-mini-games.codeandcafe.com/api/users/login`
  - Rauthy OIDC SSO Start URL: `https://api-mini-games.codeandcafe.com/auth/rauthy`
  - Rauthy Callback Interception: `https://mini-games.codeandcafe.com/auth/sso-callback`
  - Profile / Logout: `GET /api/users/profile`, `GET /auth/logout`
  - Account Portal: `https://sso.codeandcafe.com/`
- **Locale**: Vietnamese-only (`vi`, `en`/`ja` bundles & language switcher removed)
- **APK Size**: `5,490,118` bytes (`5.24 MiB`)
- **SHA-256**: `fe275de2051028c813dd447fe152a7060c40806f981d51c0c7df708d307b0c7f`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Offline Assets Bundled**: `164` files (`6447.5 KiB`, including `main.1ee7a96a04.web.bundle`, `1` `.wasm` module `b66aed45d6.module.wasm`, `21` JS bundles covering all 6 games with Gunny v2 1-4P PvP/PvE, buffed 3-phase Stage 3 Mathias, Stage 4 Frost Empress, Stage 5 Sky Dragon, 5 PvE Boss Modes, and cinematic Boss VFX/SFX, plus all `131` `.webp` mini-game art assets, `164/164` SHA-256 sync parity)
- **Signing**: Release PKCS12 keystore (`cnc-mini-games-release`, `CN=Code and Cafe Mini Games, O=Code and Cafe, C=VN`, RSA-4096, non-debug, APK Signature Scheme v2 + v3 verified at `minSdk 26`, `zipalign -c -p 4` passed)
- **Gradle Build & Unit Tests (`ghcr.io/cirruslabs/android-sdk:35`)**:
  - Command: `./gradlew --no-daemon clean testReleaseUnitTest lintVitalRelease assembleRelease`
  - Result: **BUILD SUCCESSFUL** (`testReleaseUnitTest` and `lintVitalRelease` passed, R8 minification & resource shrinking enabled)
- **APK Verification (`scripts/verify-apk.sh`)**: **21 passed, 0 failed** (package ID, version `1.0.3` / `versionCode=4`, SDK 26/35, label, non-debuggable, permissions, adaptive icons, zipalign, apksigner v2+v3 non-debug, offline assets + 131 `.webp`, `https://api-mini-games.codeandcafe.com` in bundle + DEX, zero `localhost:3001`/stale `games-api` or legacy 4th-level API subdomain/legacy SSO portal/host-path/secret leaks)
- **JS/TS/Vitest Gates**:
  - `npm run check`: **PASS** (0 errors across root, `android-web-shell`, `web-preview`)
  - `npm test`: **PASS** (`31/31` files, `135/135` tests: `test:lynx` 12/12 files, 49/49 tests incl. `appVersion.test.tsx`; `test:shell` 19/19 files, 86/86 tests)

## v1.0.2 (`versionCode = 3`) - Superseded

- **Published At (UTC)**: `2026-12-30T05:44:43Z`
- **APK Size**: `5,348,306` bytes (`5.10 MiB`, 6 games incl. Exploding Kittens 25/25 comic cards, Bomberman 2D anime overhaul & Catalog-First Home, 129 `.webp` assets)
- **SHA-256**: `db77e88740e9ea04f375b0c1186d14b63517e8dce6469f0343e1badb5b68be34`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.2-release.apk`

## v1.0.1 (`versionCode = 2`) - Superseded

- **Published At (UTC)**: `2026-12-30T05:01:39Z`
- **APK Size**: `4,327,615` bytes (`4.13 MiB`, 6 games incl. Cờ Cá Ngựa HD, 87 `.webp` assets)
- **SHA-256**: `b374c579ee9b6ae0d4377bf17e84ae840652c6a8d856ac86aeaa1376fbff956f`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.1-release.apk`

## v1.0.0 (`versionCode = 1`) - Superseded

- **Published At (UTC)**: `2026-12-30T01:59:09Z`
- **APK Size**: `4,145,475` bytes (`3.95 MiB`, 5 games, 85 `.webp` assets)
- **SHA-256**: `3440847e7076aae4e54d16d9ca4c26af78d25ede20341335950f25584ea431bf`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.0-release.apk`
