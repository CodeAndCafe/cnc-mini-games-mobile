# CNC Mini Games Mobile (ReactLynx + Android APK)

Standalone cross-platform mobile arcade for **CNC Mini Games** (`https://mini-games.codeandcafe.com`), featuring 6 HD multiplayer & Solo AI games:
- **Ai La Ty Phu? (Vietnamese Monopoly)** - WebGL2 3D, 2.5D & 2D tabletop with full VN rules, auctions, trades, and ranked rematch.
- **Gunny II HD** - Destructible bitmap-terrain artillery PvP & PvE boss raids with wind physics, POW/Frost/Stealth items, and Mutual-KO draw verification.
- **UNO Dai Chien HD** - Classic, Party house rules, and No Mercy with multi-round scoring and server-authoritative resync.
- **Meo No (Exploding Kittens HD)** - Classic, Imploding, and Chaos modes with live Nope countdown windows, Defuse placement, and combo plays.
- **Dat Boom Dai Chien HD (Bomber)** - 10 handcrafted campaign stages + Secret Stage #11 (`server_404`), 12 tracked Easter Eggs, 2 multi-phase bosses, AI Battle Royale, and Online PvP rooms.
- **Co Ca Ngua HD (Ludo)** - 60fps animated 3D dice bounce, parabolic horse gallop, capture knockback arcs, stair-climb crown locks (`6-5-4-3`), Classic VN 2-dice & Turbo Arcade 1-dice modes, 4 themes, and Online PvP rooms.

Built with **[Lynx](https://lynxjs.org)** (**ReactLynx + Rspeedy + TypeScript + SCSS**), a fullscreen **React 19 + Rsbuild** WebView host shell (`android-web-shell/`), desktop preview (`web-preview/`), and a native Kotlin **Android SDK 35** shell (`com.codeandcafe.minigames`).

## Architecture

- **Primary Experience (`src/`)**: 3-tab standalone Vietnamese (`vi`) Mobile Arcade (`Mini Game` Hub as default home, `Rankings` multi-game ELO leaderboard, and `Account` profile/guest claim + 14 Theme Presets & Dark/Light settings).
- **Shared Overlay Host (`android-web-shell/src/components/MinigameOverlayHost.tsx`)**: Unified lazy-loaded overlay mount shared by both `android-web-shell/` and `web-preview/`.
- **Unified Audio & Result Verification**:
  - Single lifecycle-managed Web Audio context (`android-web-shell/src/lib/arcadeAudio.ts`) that suspends on background and closes cleanly on unmount.
  - Standardized `GameResultEnvelope` deterministic verifier (`android-web-shell/src/lib/gameResultVerifier.ts`) validating both server-verified and local-verified outcomes with canonical SHA-256 digests and collision-free match deduplication.
- **Production Android APK (`android/`)**:
  - `applicationId = "com.codeandcafe.minigames"`, app name `"CNC Mini Games"`, `minSdk 26`, `targetSdk 35`, `compileSdk 35`.
  - Offline `WebViewAssetLoader` + `MimeAwareAssetsPathHandler` serving `index.html`, `main.web.bundle`, `.wasm`, and all 87 `.webp` game art assets from `android/app/src/main/assets/mobile/`.
  - Android Keystore (`AES/GCM/NoPadding`) encryption for auth `token`, `userId`, and `cnc_minigame_guest_token` (never mirrored to unencrypted `localStorage`).
  - Hardware Back button stack delegating into active mini-game overlays and leave-confirmation dialogs.

## Development

> **Windows PowerShell note**: If ExecutionPolicy blocks `.ps1` shims, run npm/npx via `cmd /c npm ...` and chain commands with `;`.

```bash
# Install dependencies
npm install

# Typecheck root ReactLynx + android-web-shell + web-preview
npm run check

# Run BOTH Vitest test suites (ReactLynx + android-web-shell)
npm test

# Build ReactLynx + Android WebView bundle + sync assets (including 87 .webp art files)
npm run build:android-assets

# Build desktop web preview (dist-web-preview/)
npm run build:web-preview

# Start local desktop preview server (http://localhost:3002 -> proxy :3001)
npm run preview:web
```

## Environment Configuration

See `.env.example`, `.env.development`, and `.env.production`:
- `PUBLIC_API_URL` defaults to `https://api-mini-games.codeandcafe.com` in production and `http://localhost:3001` in local development.
- Configure `scripts/verify-apk.sh` against your built release APK (`com.codeandcafe.minigames`, `CNC Mini Games`, `>= 87` `.webp` assets, zero localhost/secret leaks).

## Building, Signing & Publishing the Release APK to S3

### 1. Prepare a Release Signing Keystore (Outside Git)

Never commit `.p12`, `.jks`, `.keystore`, `keystore.pass`, `keystore.properties`, passwords, or `.apk` binaries to git. Store the PKCS12 keystore outside the repository (for example `~/.secrets/cnc-mini-games/cnc-mini-games-release.p12` with its password in `~/.secrets/cnc-mini-games/keystore.pass`):

```bash
keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore ~/.secrets/cnc-mini-games/cnc-mini-games-release.p12 \
  -alias cnc-mini-games-release \
  -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 10000 \
  -dname "CN=Code and Cafe Mini Games, O=Code and Cafe, C=VN"
```

### 2. Build Offline Assets & Signed Release APK (Docker Android SDK 35)

```bash
npm run build:android-assets

docker run --rm \
  -v "$(pwd):/work" \
  -v "cnc_android_gradle_cache:/root/.gradle" \
  -v "$HOME/.secrets/cnc-mini-games:/secrets:ro" \
  -w /work/android \
  ghcr.io/cirruslabs/android-sdk:35 \
  bash -c 'set -euo pipefail; read -r PW < /secrets/keystore.pass || true; export ANDROID_KEYSTORE_PATH=/secrets/cnc-mini-games-release.p12 ANDROID_KEY_ALIAS=cnc-mini-games-release ANDROID_KEYSTORE_PASSWORD=$PW ANDROID_KEY_PASSWORD=$PW; unset PW; ./gradlew --no-daemon clean testReleaseUnitTest assembleRelease'

cp android/app/build/outputs/apk/release/app-release.apk release/cnc-mini-games-v1.0.0-release.apk

docker run --rm \
  -v "$(pwd):/work:ro" \
  ghcr.io/cirruslabs/android-sdk:35 \
  bash /work/scripts/verify-apk.sh /work/release/cnc-mini-games-v1.0.0-release.apk
```

### 3. Publish Signed APK & `latest.json` to `s3.codeandcafe.com`

`scripts/publish-s3-release.mjs` uses zero external dependencies (Node built-in `node:crypto` + `fetch`, AWS SigV4 path-style with Cloudflare-WAF-safe `User-Agent` excluded from `SignedHeaders`), targets the shared `cnc-blog` bucket under prefix `releases/android/mini-games`, and **auto-loads local credentials from `~/.secrets/s3-release.env`** (or `S3_ENV_FILE`) when `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` are not set in the environment:

```bash
# Dry-run: generate release/latest.json locally and inspect upload plan (no S3 credentials needed)
npm run release:s3 -- --dry-run

# Live publish using ~/.secrets/s3-release.env (creates bucket if missing, uploads versioned APK + latest APK + latest.json, verifies public HTTP 200 + SHA-256)
npm run release:s3 -- --ensure-bucket

# Or override credentials explicitly (for CI/CD)
S3_ACCESS_KEY_ID=<access-key> S3_SECRET_ACCESS_KEY=<secret-key> npm run release:s3 -- --ensure-bucket
```

See also `../AGENTS.md` for the full release runbook covering both `cnc-mini-games` and `cnc-blog`.
