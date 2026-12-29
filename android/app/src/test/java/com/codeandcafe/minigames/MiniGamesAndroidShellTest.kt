package com.codeandcafe.minigames

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MiniGamesAndroidShellTest {

    @Test
    fun `MimeAwareAssetsPathHandler sanitizes paths and resolves immutable MIME headers`() {
        assertEquals("index.html", MimeAwareAssetsPathHandler.sanitizeRelativePath(""))
        assertEquals("index.html", MimeAwareAssetsPathHandler.sanitizeRelativePath("/"))
        assertEquals(
            "minigames/gunny/arena-bridge.webp",
            MimeAwareAssetsPathHandler.sanitizeRelativePath("/minigames/gunny/arena-bridge.webp?v=1"),
        )
        assertNull(MimeAwareAssetsPathHandler.sanitizeRelativePath("../secret.txt"))
        assertNull(MimeAwareAssetsPathHandler.sanitizeRelativePath("foo\\bar.js"))
        assertNull(MimeAwareAssetsPathHandler.sanitizeRelativePath("foo%00bar.js"))

        assertEquals(
            "application/wasm" to null,
            MimeAwareAssetsPathHandler.resolveMimeAndEncoding("static/wasm/core.wasm"),
        )
        assertEquals(
            "image/webp" to null,
            MimeAwareAssetsPathHandler.resolveMimeAndEncoding("minigames/uno/card-back.webp"),
        )
        assertEquals(
            "application/octet-stream" to null,
            MimeAwareAssetsPathHandler.resolveMimeAndEncoding("static/bundle/main.web.bundle"),
        )
        assertEquals(
            MimeAwareAssetsPathHandler.CACHE_CONTROL_IMMUTABLE,
            MimeAwareAssetsPathHandler.resolveCacheControl("minigames/gunny/arena-bridge.webp"),
        )
        assertEquals(
            MimeAwareAssetsPathHandler.CACHE_CONTROL_NO_CACHE,
            MimeAwareAssetsPathHandler.resolveCacheControl("index.html"),
        )
    }

    @Test
    fun `SecurePrefsVault validates app KV keys and normalizes themes and locales`() {
        assertTrue(SecurePrefsVault.isValidAppStorageKey("cnc_minigame_guest_token"))
        assertTrue(SecurePrefsVault.isValidAppStorageKey("cnc_minigame_guest_profile"))
        assertTrue(SecurePrefsVault.isValidAppStorageKey("theme"))
        assertTrue(SecurePrefsVault.isValidAppStorageKey("themePreset"))
        assertFalse(SecurePrefsVault.isValidAppStorageKey("token"))
        assertFalse(SecurePrefsVault.isValidAppStorageKey("userId"))
        assertFalse(SecurePrefsVault.isValidAppStorageKey("arbitrary_key"))

        assertEquals("dark", SecurePrefsVault.normalizeThemePreference("dark"))
        assertEquals("system", SecurePrefsVault.normalizeThemePreference("invalid"))
        assertEquals("tokyo-night", SecurePrefsVault.normalizeThemePreset("tokyo-night"))
        assertEquals("apple-glass", SecurePrefsVault.normalizeThemePreset("unknown"))
        assertEquals("vi", SecurePrefsVault.normalizeLocale("vi"))
        assertEquals("vi", SecurePrefsVault.normalizeLocale("en"))
        assertEquals("vi", SecurePrefsVault.normalizeLocale("ja"))
        assertEquals("vi", SecurePrefsVault.normalizeLocale("fr"))
    }

    @Test
    fun `MobileWebViewHost pins standalone mini-games domain and keyboard metrics math`() {
        assertEquals("mini-games.codeandcafe.com", MobileWebViewHost.APP_DOMAIN)
        assertEquals(
            "https://mini-games.codeandcafe.com/_mobile/index.html",
            MobileWebViewHost.ENTRY_URL,
        )
        assertEquals(
            36 to 24,
            MobileWebViewHost.resolveSafeAreaInsetsDp(
                topPx = 108,
                bottomPx = 72,
                density = 3f,
                imeVisible = false,
            ),
        )
        assertEquals(
            36 to 0,
            MobileWebViewHost.resolveSafeAreaInsetsDp(
                topPx = 108,
                bottomPx = 72,
                density = 3f,
                imeVisible = true,
            ),
        )
        val km = MobileWebViewHost.computeKeyboardMetrics(
            imeBottomPx = 900,
            navBottomPx = 72,
            density = 3f,
            imeTypeVisible = true,
            persistedHeightDp = 0,
        )
        assertTrue(km.visible)
        assertTrue(km.measured)
        assertEquals(276, km.liveHeightDp)
        assertEquals(276, km.shouldPersistDp)
    }

    @Test
    fun `RauthySsoDialogController allows mini-games SSO hosts and rejects untrusted hosts`() {
        assertTrue(
            RauthySsoDialogController.isTrustedSsoComponents(
                "https",
                "api-mini-games.codeandcafe.com",
                "/auth/rauthy",
            ),
        )
        assertTrue(
            RauthySsoDialogController.isTrustedCallbackComponents(
                "https",
                "mini-games.codeandcafe.com",
                "/auth/sso-callback",
            ),
        )
        assertFalse(
            RauthySsoDialogController.isTrustedSsoComponents(
                "http",
                "api-mini-games.codeandcafe.com",
                "/auth/rauthy",
            ),
        )
        assertFalse(
            RauthySsoDialogController.isTrustedSsoComponents(
                "https",
                "evil.example.com",
                "/auth/rauthy",
            ),
        )
        assertFalse(
            RauthySsoDialogController.isTrustedCallbackComponents(
                "https",
                "evil.example.com",
                "/auth/sso-callback",
            ),
        )
    }
}
