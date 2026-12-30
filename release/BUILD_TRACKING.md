# CNC Mini Games Android APK Build Tracking

Release binaries (`release/*.apk`) and local dry-run manifests (`release/latest.json`) are excluded from git via `.gitignore`; this file and `SHA256SUMS.txt` track verified release builds.

## v1.0.10 (`versionCode = 11`) - Live on S3

- **Build Date (UTC)**: `2026-12-30`
- **Published At (UTC)**: `2026-12-30T16:54:43Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.10-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.10` (`versionCode = 11`, visible in Account/Profile UI as `v1.0.10 (build 11)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **Baked Production API URL**: `https://api-mini-games.codeandcafe.com`
- **WebViewAssetLoader Origin**: `https://mini-games.codeandcafe.com/_mobile/`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`, verified HTTP 200 + SHA-256):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.10-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **Authentication**:
  - `cnc-blog` Username/Email + Password: `POST https://api-mini-games.codeandcafe.com/api/users/login`
  - Rauthy OIDC SSO Start URL: `https://api-mini-games.codeandcafe.com/auth/rauthy`
  - Rauthy Callback Interception: `https://mini-games.codeandcafe.com/auth/sso-callback`
  - Profile / Logout: `GET /api/users/profile`, `GET /auth/logout`
  - Account Portal: `https://sso.codeandcafe.com/`
- **Locale**: Vietnamese-only (`vi`)
- **APK Size**: `8,119,705` bytes (`7.74 MiB`)
- **SHA-256**: `83b5c5b7786c0bdb1a452b0a956ed90907a4ab2796b0e4d53cf7d00a569e1f00`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Nâng cấp toàn diện hình ảnh Vườn Mây: bổ sung 5 bộ artwork mới gồm 18 món đặc sản, 4 ngọc nguyên tố, 4 thời tiết, 4 công cụ, 4 chân dung NPC chibi, 3 biểu tượng chế độ, 4 bước hướng dẫn và 2 bầu trời Hoàng Hôn & Tinh Vân cho tầng 3-6.
  - Chuyển toàn bộ lựa chọn trong Vườn Mây sang thẻ hình ảnh trực quan (hạt giống, chậu phép, ngọc khảm, lai tạo chọn bằng ô hình, xưởng máy, khí cầu, chợ mây, hàng xóm và linh thú) kèm thanh gợi ý bước tiếp theo 1 chạm.
  - Cải thiện luật đếm ngược lượt bắn, xử lý hết giờ và nhịp tấn công Boss trong Gunny HD.
- **Offline Assets Bundled**: `193` files (`9383.3 KiB`, including `main.184c060bc0.web.bundle`, `1` `.wasm` module `b66aed45d6.module.wasm`, `24` JS bundles covering all 8 games including lazy `skygarden-game` chunk `18.2 kB` gzip + CSS `2.9 kB` gzip, plus all `155` `.webp` art assets, `193/193` SHA-256 sync parity)
- **Signing**: Release PKCS12 keystore (`cnc-mini-games-release`, `CN=Code and Cafe Mini Games, O=Code and Cafe, C=VN`, RSA-4096, non-debug, APK Signature Scheme v2 + v3 verified at `minSdk 26`, `zipalign -c -p 4` passed)
- **Gradle Build & Unit Tests (`ghcr.io/cirruslabs/android-sdk:35`)**:
  - Command: `./gradlew --no-daemon clean testReleaseUnitTest lintVitalRelease assembleRelease`
  - Result: **BUILD SUCCESSFUL** (`testReleaseUnitTest` and `lintVitalRelease` passed, R8 minification & resource shrinking enabled)
- **APK Verification (`scripts/verify-apk.sh`)**: **21 passed, 0 failed** (package ID, version `1.0.10` / `versionCode=11`, SDK 26/35, label, non-debuggable, permissions, adaptive icons, zipalign, apksigner v2+v3 non-debug, offline assets + 155 `.webp`, `https://api-mini-games.codeandcafe.com` in bundle + DEX, zero `localhost:3001`/stale `games-api`/host-path/secret leaks)
- **JS/TS/Vitest Gates**:
  - `npm run check`: **PASS** (0 errors across root, `android-web-shell`, `web-preview`)
  - `npm test`: **PASS** (`45/45` files, `205/205` tests: `test:lynx` 17/17 files, 77/77 tests incl. `appVersion.test.tsx`, `minigameSkygarden.test.tsx`, & `gunnyTurnRules.test.ts`; `test:shell` 28/28 files, 128/128 tests incl. `skygardenEngineAndBridge.test.tsx`)

## v1.0.9 (`versionCode = 10`) - Superseded

- **Published At (UTC)**: `2026-12-30T14:47:28Z`
- **APK Size**: `7,483,918` bytes (`7.14 MiB`, Mini-Game #8 Vuon May / Sky Garden launch: 6 cloud tiers, 24 plants + 8 secret hybrids, 12 magic pots, 6 machines, airship & market, 4 pets, neighbor visits, 150 `.webp` assets)
- **SHA-256**: `26453a00dceedbdc1ea9c27e89e3f61093d665eebf03c2a7cbb2061b51ee280a`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.9-release.apk`

## v1.0.8 (`versionCode = 9`) - Superseded

- **Published At (UTC)**: `2026-12-30T13:06:45Z`
- **APK Size**: `6,370,457` bytes (`6.08 MiB`, Light Mode contrast fixes, redesigned 8-tab Leaderboard layout, year-round snowfall with live-arena FPS auto-pause, 143 `.webp` assets)
- **SHA-256**: `b4077eee1c8dca8fa6529233435e5dad141614331252c06dec7ee2157777b1fb`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.8-release.apk`

## v1.0.7 (`versionCode = 8`) - Superseded

- **Published At (UTC)**: `2026-12-30T11:29:20Z`
- **APK Size**: `6,368,587` bytes (`6.07 MiB`, canonical Vietnamese Ludo 4 rules + Monopoly `visitUpgrade` option & rebalanced rent/fine economy, 143 `.webp` assets)
- **SHA-256**: `dd5c5232a5e3df23f9ac5f7d46d687692801b87ba18744d87a253afc80b1cdbc`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.7-release.apk`

## v1.0.6 (`versionCode = 7`) - Superseded

- **Published At (UTC)**: `2026-12-30T10:33:19Z`
- **APK Size**: `6,365,690` bytes (`6.07 MiB`, unified 7-game hub live room counts, Quick-Rejoin strip, 1-tap Quick-Join, room names/privacy/passwords, Ready/Kick, Host live `/config`, waiting-only `pagehide` guard + 60s reclaim, 143 `.webp` assets)
- **SHA-256**: `f15df5c550c64b6153d60bc8c3f372febf67cdc584c37517ddd93816f7b80a61`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.6-release.apk`

## v1.0.5 (`versionCode = 6`) - Superseded

- **Published At (UTC)**: `2026-12-30T09:25:58Z`
- **APK Size**: `6,350,284` bytes (`6.06 MiB`, canonical Vietnamese CCW Co Ca Ngua + Pass-Through Sweep Kick + 3D/2.5D/2D sculpted horses, Gunny II hand-painted 5-map terrain, Monopoly perf/sync, 7-game responsive landscape UX, 143 `.webp` assets)
- **SHA-256**: `a0afe6ef5234f7b6d62793f3fbed336925dcfb41e44c76b155bef88fc4a77cd5`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.5-release.apk`

## v1.0.4 (`versionCode = 5`) - Superseded

- **Published At (UTC)**: `2026-12-30T07:48:21Z`
- **APK Size**: `6,291,922` bytes (`6.00 MiB`, 7 games incl. Bau Cua 3D Studio-HD, Global Leaderboard v2, Kittens 2-10P Party Pack, Gunny II Boss telemetry, 143 `.webp` assets)
- **SHA-256**: `b5fb591ac46182063850a9050ae345256d50e1103e3705bbcbe09190e8cafa08`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.4-release.apk`

## v1.0.3 (`versionCode = 4`) - Superseded

- **Published At (UTC)**: `2026-12-30T06:19:25Z`
- **APK Size**: `5,490,118` bytes (`5.24 MiB`, 6 games incl. Gunny v2 1-4P PvP/PvE, Stage 4 Frost Empress, Stage 5 Sky Dragon, 5 PvE Boss Modes, 131 `.webp` assets)
- **SHA-256**: `fe275de2051028c813dd447fe152a7060c40806f981d51c0c7df708d307b0c7f`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.3-release.apk`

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
