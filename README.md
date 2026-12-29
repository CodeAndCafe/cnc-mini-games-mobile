# CNC Mini Games Mobile (ReactLynx + Android APK)

Standalone cross-platform mobile arcade for **CNC Mini Games** (`https://mini-games.codeandcafe.com`), featuring 4 HD multiplayer & Solo AI games:
- **Ai La Ty Phu? (Vietnamese Monopoly)** - WebGL2 3D, 2.5D & 2D tabletop with full VN rules, auctions, trades, and ranked rematch.
- **Gunny II HD** - Destructible bitmap-terrain artillery PvP & PvE boss raids with wind physics, POW/Frost/Stealth items, and Mutual-KO draw verification.
- **UNO Dai Chien HD** - Classic, Party house rules, and No Mercy with multi-round scoring and server-authoritative resync.
- **Meo No (Exploding Kittens HD)** - Classic, Imploding, and Chaos modes with live Nope countdown windows, Defuse placement, and combo plays.

Built with **[Lynx](https://lynxjs.org)** (**ReactLynx + Rspeedy + TypeScript + SCSS**), a fullscreen **React 19 + Rsbuild** WebView host shell (`android-web-shell/`), desktop preview (`web-preview/`), and a native Kotlin **Android SDK 35** shell (`com.codeandcafe.minigames`).

## Architecture

- **Primary Experience (`src/`)**: 3-tab standalone Mobile Arcade (`Mini Game` Hub as default home, `Rankings` multi-game ELO leaderboard, and `Account` profile/guest claim + theme/language settings across `vi`, `en`, `ja` and 14 visual presets).
- **Shared Overlay Host (`android-web-shell/src/components/MinigameOverlayHost.tsx`)**: Unified lazy-loaded overlay mount shared by both `android-web-shell/` and `web-preview/`.
- **Unified Audio & Result Verification**:
  - Single lifecycle-managed Web Audio context (`android-web-shell/src/lib/arcadeAudio.ts`) that suspends on background and closes cleanly on unmount.
  - Standardized `GameResultEnvelope` deterministic verifier (`android-web-shell/src/lib/gameResultVerifier.ts`) validating both server-verified and local-verified outcomes with canonical SHA-256 digests and collision-free match deduplication.
- **Production Android APK (`android/`)**:
  - `applicationId = "com.codeandcafe.minigames"`, app name `"CNC Mini Games"`, `minSdk 26`, `targetSdk 35`, `compileSdk 35`.
  - Offline `WebViewAssetLoader` + `MimeAwareAssetsPathHandler` serving `index.html`, `main.web.bundle`, `.wasm`, and all 83 `.webp` game art assets from `android/app/src/main/assets/mobile/`.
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

# Build ReactLynx + Android WebView bundle + sync assets (including 83 .webp art files)
npm run build:android-assets

# Build desktop web preview (dist-web-preview/)
npm run build:web-preview

# Start local desktop preview server (http://localhost:3002 -> proxy :3001)
npm run preview:web
```

## Environment Configuration

See `.env.example`, `.env.development`, and `.env.production`:
- `PUBLIC_API_URL` defaults to `https://api.mini-games.codeandcafe.com` in production and `http://localhost:3001` in local development.
- Configure `scripts/verify-apk.sh` against your built release APK (`com.codeandcafe.minigames`, `CNC Mini Games`, `>= 83` `.webp` assets, zero localhost/secret leaks).
