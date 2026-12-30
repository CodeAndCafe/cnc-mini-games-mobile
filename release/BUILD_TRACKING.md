# CNC Mini Games Android APK Build Tracking

Release binaries (`release/*.apk`) and local dry-run manifests (`release/latest.json`) are excluded from git via `.gitignore`; this file and `SHA256SUMS.txt` track verified release builds.

## v1.0.6 (`versionCode = 7`) - Live on S3

- **Build Date (UTC)**: `2026-12-30`
- **Published At (UTC)**: `2026-12-30T10:33:19Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.6-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.6` (`versionCode = 7`, visible in Account/Profile UI as `v1.0.6 (build 7)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **Baked Production API URL**: `https://api-mini-games.codeandcafe.com`
- **WebViewAssetLoader Origin**: `https://mini-games.codeandcafe.com/_mobile/`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`, verified HTTP 200 + SHA-256):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.6-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **Authentication**:
  - `cnc-blog` Username/Email + Password: `POST https://api-mini-games.codeandcafe.com/api/users/login`
  - Rauthy OIDC SSO Start URL: `https://api-mini-games.codeandcafe.com/auth/rauthy`
  - Rauthy Callback Interception: `https://mini-games.codeandcafe.com/auth/sso-callback`
  - Profile / Logout: `GET /api/users/profile`, `GET /auth/logout`
  - Account Portal: `https://sso.codeandcafe.com/`
- **Locale**: Vietnamese-only (`vi`)
- **APK Size**: `6,365,690` bytes (`6.07 MiB`)
- **SHA-256**: `f15df5c550c64b6153d60bc8c3f372febf67cdc584c37517ddd93816f7b80a61`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Nâng cấp sảnh chờ và tạo phòng thống nhất cho cả 7 mini-games: hiển thị số phòng mở, người online trực tiếp và thanh vào lại phòng đang mở.
  - Thêm nút Vào Nhanh 1 chạm, tên phòng tùy chọn, mật khẩu bảo vệ phòng riêng tư, nút Sẵn sàng và tính năng chủ phòng mời ra (Kick).
  - Hỗ trợ chủ phòng chỉnh cấu hình trực tiếp trong phòng chờ (kể cả Cờ Tỷ Phú, Gunny, Đặt Bom), tự giữ chỗ 60 giây khi rớt mạng và tối ưu bố cục xoay ngang.
- **Offline Assets Bundled**: `178` files (`7510.9 KiB`, including `main.7e1f8bb68c.web.bundle`, `1` `.wasm` module `b66aed45d6.module.wasm`, `22` JS bundles covering all 7 games with unified hub live room counts, Quick-Rejoin strip, 1-tap Quick-Join, room names/privacy/passwords, Ready toggle, Host Kick, Host live `/config` across all 7 games, waiting-only `pagehide` leave guard + 60s active-match reclaim, `room_kicked` SSE notices, and landscape 2-column lobby layout, plus all `143` `.webp` art assets, `178/178` SHA-256 sync parity)
- **Signing**: Release PKCS12 keystore (`cnc-mini-games-release`, `CN=Code and Cafe Mini Games, O=Code and Cafe, C=VN`, RSA-4096, non-debug, APK Signature Scheme v2 + v3 verified at `minSdk 26`, `zipalign -c -p 4` passed)
- **Gradle Build & Unit Tests (`ghcr.io/cirruslabs/android-sdk:35`)**:
  - Command: `./gradlew --no-daemon clean testReleaseUnitTest lintVitalRelease assembleRelease`
  - Result: **BUILD SUCCESSFUL** (`testReleaseUnitTest` and `lintVitalRelease` passed, R8 minification & resource shrinking enabled)
- **APK Verification (`scripts/verify-apk.sh`)**: **21 passed, 0 failed** (package ID, version `1.0.6` / `versionCode=7`, SDK 26/35, label, non-debuggable, permissions, adaptive icons, zipalign, apksigner v2+v3 non-debug, offline assets + 143 `.webp`, `https://api-mini-games.codeandcafe.com` in bundle + DEX, zero `localhost:3001`/stale `games-api` or legacy 4th-level API subdomain/legacy SSO portal/host-path/secret leaks)
- **JS/TS/Vitest Gates**:
  - `npm run check`: **PASS** (0 errors across root, `android-web-shell`, `web-preview`)
  - `npm test`: **PASS** (`42/42` files, `185/185` tests: `test:lynx` 15/15 files, 65/65 tests incl. `appVersion.test.tsx` & `unifiedLobby.test.tsx`; `test:shell` 27/27 files, 120/120 tests incl. `roomPresenceGuard.test.ts`)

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
