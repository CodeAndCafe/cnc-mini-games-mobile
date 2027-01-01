# CNC Mini Games Android APK Build Tracking

Release binaries (`release/*.apk`) and local dry-run manifests (`release/latest.json`) are excluded from git via `.gitignore`; this file and `SHA256SUMS.txt` track verified release builds.

## v1.0.19 (`versionCode = 20`) - Published & Verified

- **Build Date (UTC)**: `2027-01-01`
- **Published At (UTC)**: `2027-01-01T16:36:18Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.19-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.19` (`versionCode = 20`, visible in Account/Profile UI as `v1.0.19 (build 20)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.19-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **APK Size**: `10,464,190` bytes (`9.98 MiB`)
- **SHA-256**: `e427d8266ec31f460bba60823f885fad761fa5d0517c2762076a01529d45e0b7`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Ứng dụng tự báo khi có phiên bản mới và cho xem trước những gì thay đổi.
  - Chạm vào số phiên bản trong Tài khoản để kiểm tra bản mới bất cứ lúc nào.
- **Offline Assets Bundled**: `216` files (`216/216` SHA-256 sync parity)
- **Gradle & Verification**: `testDebugUnitTest` + `testReleaseUnitTest` + `lintVitalRelease` + `assembleRelease` BUILD SUCCESSFUL; `scripts/verify-apk.sh`: **21 passed, 0 failed**; S3 live HTTP 200 + SHA-256 verified.

## v1.0.18 (`versionCode = 19`) - Superseded (not published)

- **Build Date (UTC)**: `2027-01-01`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.18-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.18` (`versionCode = 19`, visible in Account/Profile UI as `v1.0.18 (build 19)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **APK Size**: `10,426,078` bytes (`9.94 MiB`)
- **SHA-256**: `db9a72d5540928a28e79fc82b72f8a41323c797585128277534b8200c46e2aae`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Nâng cấp toàn bộ framework và thư viện lõi lên bản mới nhất: ReactLynx 0.130, Rsbuild 2.4, TypeScript 6.0, AGP 8.9.3, Kotlin 2.1.21 và AndroidX mới nhất.
  - Đồng bộ ổn định với web arcade React 19 + Tailwind CSS 4 và Go 1.27 API.
- **Gradle & Verification**: `testReleaseUnitTest` + `lintRelease` + `assembleRelease` BUILD SUCCESSFUL; `scripts/verify-apk.sh`: **21 passed, 0 failed**.

## v1.0.17 (`versionCode = 18`) - Superseded

- **Build Date (UTC)**: `2026-12-31`
- **Published At (UTC)**: `2026-12-31T18:41:53Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.17-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.17` (`versionCode = 18`, visible in Account/Profile UI as `v1.0.17 (build 18)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.17-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **APK Size**: `10,408,081` bytes (`9.93 MiB`)
- **SHA-256**: `6b4b2dcb3b7adbd37fd48d3c8fcc47c20ecd3c61919cc11d3c2a5ff2e84d677b`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Làm mới màn chào năm mới: số 0 là nhật thực, có bản sáng và tối riêng, đồng bộ với web.
  - Dòng tạm biệt và lời chào hiện lần lượt. Vẫn bỏ qua được bất cứ lúc nào.
- **Offline Assets Bundled**: `213` files (`213/213` SHA-256 sync parity, `170` mini-game `.webp` art assets)
- **Gradle & Verification**: `testReleaseUnitTest` + `lintVitalRelease` + `assembleRelease` BUILD SUCCESSFUL; `scripts/verify-apk.sh`: **21 passed, 0 failed**; S3 live HTTP 200 + SHA-256 verified.

## v1.0.16 (`versionCode = 17`) - Superseded

- **Build Date (UTC)**: `2026-12-31`
- **Published At (UTC)**: `2026-12-31T09:52:18Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.16-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.16` (`versionCode = 17`, visible in Account/Profile UI as `v1.0.16 (build 17)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.16-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **APK Size**: `10,021,657` bytes (`9.56 MiB`)
- **SHA-256**: `4aa3dbf755bedf8fa1d6906c23dfc814944da905b8a9d41c021f98b774f63bbb`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Cập nhật phân quyền đăng nhập thành viên: hiển thị công khai 5 trò chơi cờ truyền thống (Cờ Vua, Cờ Tướng, Cờ Domino, Cờ Vây, Cờ Cá Ngựa HD) và mở khóa trọn bộ kho trò chơi thành viên cùng bảng xếp hạng đầy đủ sau khi đăng nhập tài khoản Code & Cafe.
  - Tối ưu hiệu năng hiển thị trên Android: giảm vẽ lại khung hình khi nhàn rỗi ở Cờ Cá Ngựa HD cùng các bàn cờ chiến thuật, đồng thời tối ưu bố cục màn hình gọn để tiết kiệm pin và mượt mà hơn.
  - Nâng cấp cảnh tương tác, bộ điều khiển nhanh và cơ chế đồng bộ dữ liệu thời gian thực cho các chế độ chơi thành viên.
- **Offline Assets Bundled**: `210` files (`11529.5 KiB`, `210/210` SHA-256 sync parity, `170` mini-game `.webp` art assets)
- **Gradle & Verification**: `testReleaseUnitTest` + `lintVitalRelease` + `assembleRelease` BUILD SUCCESSFUL; `scripts/verify-apk.sh`: **21 passed, 0 failed**; S3 live HTTP 200 + SHA-256 verified.

## v1.0.15 (`versionCode = 16`) - Superseded

- **Build Date (UTC)**: `2026-12-31`
- **Published At (UTC)**: `2026-12-31T06:29:19Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.15-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.15` (`versionCode = 16`, visible in Account/Profile UI as `v1.0.15 (build 16)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.15-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **APK Size**: `9,761,397` bytes (`9.31 MiB`)
- **SHA-256**: `84c48c56316106ba6e6e110544cc03a7d282846ef85c19dff0a6c344c19a28cc`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Đại tu toàn diện Vườn Mây (Sky Garden 2.0): giao diện toàn màn hình 7 lớp canvas 60fps phong cách cozy-fantasy với 6 bầu khí quyển (Nắng Mai, Hoàng Hôn, Anh Đào, Bão Sấm, Cực Quang, Ngân Hà) và 9 bộ đồ hoạ WebP mới.
  - Thêm tương tác trực tiếp trên đảo mây: vòng chọn chậu Radial Wheel, vuốt thu hoạch/tưới/gieo liên hoàn kèm âm thanh ngũ cung, 8 thú cưng tự di chuyển tương tác, khinh khí cầu cập bến, hào quang cường hoá chậu +1..+10 và hiệu ứng bay Vàng/XP vào HUD.
  - Mở rộng chiều sâu chơi lâu dài: 10 tầng mây (80 ô trồng), 18 màn chơi Hành Trình Mây kèm Boss và Lễ hội thời tiết, 36 loài cây, 16 chậu, 8 máy chế tạo & 24 đặc sản, 8 đồ trang trí đảo, 8 vật phẩm hỗ trợ, đột biến Lăng Kính 600%, chuỗi 7 ngày, Sổ Tay 30 bậc và thu hoạch ngoại tuyến.
- **Offline Assets Bundled**: `208` files (`11251.8 KiB`, `208/208` SHA-256 sync parity, `168` mini-game `.webp` art assets)
- **Gradle & Verification**: `testReleaseUnitTest` + `lintVitalRelease` + `assembleRelease` BUILD SUCCESSFUL; `scripts/verify-apk.sh`: **21 passed, 0 failed**; S3 live HTTP 200 + SHA-256 verified.

## v1.0.14 (`versionCode = 15`) - Superseded

- **Build Date (UTC)**: `2026-12-31`
- **Published At (UTC)**: `2026-12-31T03:47:49Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.14-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.14` (`versionCode = 15`, visible in Account/Profile UI as `v1.0.14 (build 15)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.14-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **APK Size**: `8,521,056` bytes (`8.13 MiB`)
- **SHA-256**: `d1043b45b2240390e227a1be5d7ace65a41b38345b72665db780725c5555e305`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Sửa lỗi chọn quân Cờ Tướng và Cờ Vua bị thả mất mỗi nhịp đồng hồ 1 giây, bổ sung vòng sáng chọn quân và hỗ trợ thao tác kéo thả quân mượt mà.
  - Tối ưu độ mượt khi mở và đóng bàn phím Android bằng cách bỏ resize WebView và JS IPC thừa trên từng khung hình onProgress.
- **Offline Assets Bundled**: `199` files (`9941.1 KiB`, `199/199` SHA-256 sync parity)
- **Gradle & Verification**: `testReleaseUnitTest` + `lintVitalRelease` + `assembleRelease` BUILD SUCCESSFUL; `scripts/verify-apk.sh`: **21 passed, 0 failed**; S3 live HTTP 200 + SHA-256 verified.

## v1.0.13 (`versionCode = 14`) - Superseded

- **Published At (UTC)**: `2026-12-31T02:28:25Z`
- **APK Size**: `8,521,163` bytes (`8.13 MiB`, Annual Jan 1 New Year Intro Overlay)
- **SHA-256**: `f4b5c597bca8ab4c1ed1aeca2f405014529922d59fb6c5affa4f8d4ef3f65f2f`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.13-release.apk`

<!-- Superseded detailed v1.0.13 notes collapsed below -->
- **Build Date (UTC)**: `2026-12-31`
- **Published At (UTC)**: `2026-12-31T02:28:25Z`
- **APK Artifact (local)**: `release/cnc-mini-games-v1.0.13-release.apk`
- **Application ID**: `com.codeandcafe.minigames`
- **Application Label**: `CNC Mini Games`
- **Version**: `1.0.13` (`versionCode = 14`, visible in Account/Profile UI as `v1.0.13 (build 14)`)
- **SDK Levels**: `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`
- **Baked Production API URL**: `https://api-mini-games.codeandcafe.com`
- **WebViewAssetLoader Origin**: `https://mini-games.codeandcafe.com/_mobile/`
- **S3 Distribution Targets** (shared `cnc-blog` bucket, prefix `releases/android/mini-games`):
  - Versioned APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.13-release.apk`
  - Stable Latest APK: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-latest.apk`
  - Release Manifest: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/latest.json`
- **Authentication**:
  - `cnc-blog` Username/Email + Password: `POST https://api-mini-games.codeandcafe.com/api/users/login`
  - Rauthy OIDC SSO Start URL: `https://api-mini-games.codeandcafe.com/auth/rauthy`
  - Rauthy Callback Interception: `https://mini-games.codeandcafe.com/auth/sso-callback`
  - Profile / Logout: `GET /api/users/profile`, `GET /auth/logout`
  - Account Portal: `https://sso.codeandcafe.com/`
- **Locale**: Vietnamese-only (`vi`)
- **APK Size**: `8,521,163` bytes (`8.13 MiB`)
- **SHA-256**: `f4b5c597bca8ab4c1ed1aeca2f405014529922d59fb6c5affa4f8d4ef3f65f2f`
- **Signer SHA-256**: `6b48a12740a263cbd4002ba74d7b5562f179caa9fb4a87d0078b590d2252317f`
- **Changelog (`vi`)**:
  - Ra mắt hiệu ứng Chào Mừng Năm Mới tự động vào ngày 01/01 hằng năm: gạt bỏ năm cũ, lăn số 3D sang năm mới kèm pháo hoa giấy ánh kim rồi tự ẩn mượt mà.
  - Hỗ trợ đổi nhiều chữ số động theo từng năm (2026 -> 2027, 2029 -> 2030), lưu trạng thái chỉ hiển thị 1 lần mỗi năm kèm nút Bỏ qua và chế độ giảm chuyển động.
  - Tối ưu hiển thị responsive cho màn hình di động 360px, tương thích chế độ Sáng/Tối và safe-area trên Android.
- **Offline Assets Bundled**: `199` files (`9939.8 KiB`, including `main.4f03911081.web.bundle`, `1` `.wasm` module `b66aed45d6.module.wasm`, `25` JS bundles covering all 12 games + New Year Intro Overlay, plus all `159` `.webp` art assets, `199/199` SHA-256 sync parity)
- **Signing**: Release PKCS12 keystore (`cnc-mini-games-release`, `CN=Code and Cafe Mini Games, O=Code and Cafe, C=VN`, RSA-4096, non-debug, APK Signature Scheme v2 + v3 verified at `minSdk 26`, `zipalign -c -p 4` passed)
- **Gradle Build & Unit Tests (`ghcr.io/cirruslabs/android-sdk:35`)**:
  - Command: `./gradlew --no-daemon clean testReleaseUnitTest lintVitalRelease assembleRelease`
  - Result: **BUILD SUCCESSFUL** (`testReleaseUnitTest` 4/4 passed and `lintVitalRelease` passed, R8 minification & resource shrinking enabled)
- **APK Verification (`scripts/verify-apk.sh`)**: **21 passed, 0 failed** (package ID, version `1.0.13` / `versionCode=14`, SDK 26/35, label, non-debuggable, permissions, adaptive icons, zipalign, apksigner v2+v3 non-debug, offline assets + 159 `.webp`, `https://api-mini-games.codeandcafe.com` in bundle + DEX, zero `localhost:3001`/stale `games-api`/host-path/secret leaks)
- **JS/TS/Vitest Gates**:
  - `npm run check`: **PASS** (0 errors across root, `android-web-shell`, `web-preview`)
  - `npm test`: **PASS** (`50/50` files, `229/229` tests: `test:lynx` 18/18 files, 79/79 tests incl. `appVersion.test.tsx`; `test:shell` 32/32 files, 150/150 tests incl. `newYearCelebration.test.tsx`)

## v1.0.12 (`versionCode = 13`) - Superseded

- **Published At (UTC)**: `2026-12-30T18:40:17Z`
- **APK Size**: `8,515,862` bytes (`8.12 MiB`, Domino & Go AI fix, single-tap Domino play, clean board engine reset)
- **SHA-256**: `9cc4560e60936fc09fecf2a18e7e3b8ff6472a0d3270ad475448b73a5f4e7a12`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.12-release.apk`

## v1.0.11 (`versionCode = 12`) - Superseded

- **Published At (UTC)**: `2026-12-30T17:53:39Z`
- **APK Size**: `8,515,253` bytes (`8.12 MiB`, Luxury 2027 Board Games Suite launch: Chess FIDE, Xiangqi 10x9, Domino 2-4P Monte Carlo, Go 9x9/13x13/19x19, 12 games total, 159 `.webp` assets)
- **SHA-256**: `c5d9f02099c6879b3adc282d917ea335588411584f7047e19d74810004043c4b`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.11-release.apk`

## v1.0.10 (`versionCode = 11`) - Superseded

- **Published At (UTC)**: `2026-12-30T16:54:43Z`
- **APK Size**: `8,119,705` bytes (`7.74 MiB`, Sky Garden Pack 2 visual overhaul with 5 new art packs, 100% illustrated cards/drawers/HUD, improved Gunny HD turn/timeout/boss rules, 155 `.webp` assets)
- **SHA-256**: `83b5c5b7786c0bdb1a452b0a956ed90907a4ab2796b0e4d53cf7d00a569e1f00`
- **Versioned APK**: `https://s3.codeandcafe.com/cnc-blog/releases/android/mini-games/cnc-mini-games-v1.0.10-release.apk`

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
