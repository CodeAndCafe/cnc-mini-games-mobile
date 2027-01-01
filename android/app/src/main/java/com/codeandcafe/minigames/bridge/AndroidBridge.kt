package com.codeandcafe.minigames.bridge

import android.net.Uri
import android.webkit.JavascriptInterface
import com.codeandcafe.minigames.SecurePrefsVault
import org.json.JSONObject

class AndroidBridge(
    private val vault: SecurePrefsVault,
    private val apiBaseUrl: String,
    private val getSystemTheme: () -> String,
    private val getSafeAreaTop: () -> Int = { 0 },
    private val getSafeAreaBottom: () -> Int = { 0 },
    private val onCanGoBackChanged: (Boolean) -> Unit,
    private val onThemeChanged: (String) -> Unit,
    private val onThemePreferenceChanged: (String) -> Unit,
    private val onThemePresetChanged: (String) -> Unit = {},
    private val onOpenRauthySso: (String) -> Unit,
    private val onOpenExternalUrl: (String) -> Boolean,
    private val onShareText: (String, String, String) -> Boolean = { _, _, _ -> false },
    private val onCopyToClipboard: (String) -> Boolean = { false },
    private val readKeyboardHeightDp: () -> Int = { 0 },
    private val readLiveKeyboardHeightDp: () -> Int = { 0 },
    private val readKeyboardVisible: () -> Boolean = { false },
    private val onSetKeyboardSlotState: (String) -> Boolean = { false },
    private val onHideKeyboard: () -> Boolean = { false },
    private val onHideKeyboardKeepingFocus: () -> Boolean = onHideKeyboard,
    private val hasNativeSplash: Boolean = false,
    private val readNativeSplashVisible: () -> Boolean = { hasNativeSplash },
    private val onWebReady: () -> Unit = {},
    private val onCheckAppUpdate: () -> Boolean = { false },
    private val onStartAppUpdate: () -> Boolean = { false },
    private val onSnoozeAppUpdate: () -> Boolean = { false },
) {

    @JavascriptInterface
    fun getInitialPropsJson(): String {
        val themePreference = vault.getThemePreference()
        val systemTheme = if (getSystemTheme() == "light") "light" else "dark"
        val resolvedTheme = when (themePreference) {
            "light" -> "light"
            "dark" -> "dark"
            else -> systemTheme
        }

        val json = JSONObject()
        json.put("apiBaseUrl", apiBaseUrl)
        vault.getToken()?.takeIf { it.isNotBlank() }?.let { json.put("token", it) }
        vault.getUserId()?.takeIf { it.isNotBlank() }?.let { json.put("userId", it) }
        json.put("theme", resolvedTheme)
        json.put("themePreference", themePreference)
        json.put("themePreset", vault.getThemePreset())
        json.put("systemTheme", systemTheme)
        json.put("locale", vault.getLocale())
        json.put("platform", "android")
        json.put("ssoSupported", true)
        json.put("safeAreaTop", getSafeAreaTop().coerceAtLeast(0))
        json.put("safeAreaBottom", getSafeAreaBottom().coerceAtLeast(0))
        json.put("nativeSplash", readNativeSplashVisible())
        json.put("keyboardHeightDp", readKeyboardHeightDp().coerceAtLeast(0))
        json.put("keyboardVisible", readKeyboardVisible())
        return json.toString()
    }

    @JavascriptInterface
    fun getStorage(key: String?): String? {
        val cleanKey = key?.trim().orEmpty()
        if (cleanKey.isEmpty()) return null
        return vault.getValue(cleanKey)
    }

    @JavascriptInterface
    fun setStorage(key: String?, value: String?) {
        val cleanKey = key?.trim().orEmpty()
        if (cleanKey.isEmpty() || value == null) return
        vault.setValue(cleanKey, value)
        when (cleanKey) {
            SecurePrefsVault.KEY_THEME -> {
                onThemePreferenceChanged(SecurePrefsVault.normalizeThemePreference(value))
            }
            SecurePrefsVault.KEY_THEME_PRESET -> {
                onThemePresetChanged(SecurePrefsVault.normalizeThemePreset(value))
            }
        }
    }

    @JavascriptInterface
    fun removeStorage(key: String?) {
        val cleanKey = key?.trim().orEmpty()
        if (cleanKey.isEmpty()) return
        vault.removeValue(cleanKey)
    }

    @JavascriptInterface
    fun setCanGoBack(canGoBack: Boolean) {
        onCanGoBackChanged(canGoBack)
    }

    @JavascriptInterface
    fun setTheme(theme: String?) {
        val trimmed = theme?.trim().orEmpty()
        if (trimmed == "system") {
            setThemePreference("system")
            return
        }
        onThemeChanged(if (trimmed == "light") "light" else "dark")
    }

    @JavascriptInterface
    fun setThemePreference(pref: String?) {
        val normalized = SecurePrefsVault.normalizeThemePreference(pref)
        vault.setThemePreference(normalized)
        onThemePreferenceChanged(normalized)
    }

    @JavascriptInterface
    fun setThemePreset(preset: String?) {
        val normalized = SecurePrefsVault.normalizeThemePreset(preset)
        vault.setThemePreset(normalized)
        onThemePresetChanged(normalized)
    }

    @JavascriptInterface
    fun openRauthySso(url: String?) {
        val trimmed = url?.trim().orEmpty()
        if (trimmed.isEmpty()) return
        onOpenRauthySso(trimmed)
    }

    @JavascriptInterface
    fun openExternalUrl(url: String?): Boolean {
        val trimmed = url?.trim().orEmpty()
        if (trimmed.isEmpty()) return false
        val uri = try {
            Uri.parse(trimmed)
        } catch (_: Throwable) {
            return false
        }
        if (!uri.scheme.equals("https", ignoreCase = true) || uri.host.isNullOrBlank()) {
            return false
        }
        return onOpenExternalUrl(trimmed)
    }

    @JavascriptInterface
    fun shareText(title: String?, text: String?, url: String?): Boolean {
        val cleanTitle = title?.trim().orEmpty().take(300)
        val cleanText = text?.trim().orEmpty().take(2000)
        val cleanUrl = url?.trim().orEmpty().take(2048)
        if (cleanUrl.isNotEmpty()) {
            val uri = try {
                Uri.parse(cleanUrl)
            } catch (_: Throwable) {
                return false
            }
            if (!uri.scheme.equals("https", ignoreCase = true) || uri.host.isNullOrBlank()) {
                return false
            }
        }
        if (cleanTitle.isEmpty() && cleanText.isEmpty() && cleanUrl.isEmpty()) {
            return false
        }
        return onShareText(cleanTitle, cleanText, cleanUrl)
    }

    @JavascriptInterface
    fun copyToClipboard(text: String?): Boolean {
        val cleanText = text?.trim().orEmpty()
        if (cleanText.isEmpty() || cleanText.length > 8192) {
            return false
        }
        return onCopyToClipboard(cleanText)
    }

    @JavascriptInterface
    fun getKeyboardHeightDp(): Int = readKeyboardHeightDp().coerceAtLeast(0)

    @JavascriptInterface
    fun getLiveKeyboardHeightDp(): Int = readLiveKeyboardHeightDp().coerceAtLeast(0)

    @JavascriptInterface
    fun setKeyboardSlotState(payloadJson: String?): Boolean {
        val trimmed = payloadJson?.trim().orEmpty()
        if (trimmed.isEmpty() || trimmed.length > MAX_SLOT_PAYLOAD_LENGTH) return false
        return onSetKeyboardSlotState(trimmed)
    }

    @JavascriptInterface
    fun hideKeyboard(): Boolean = onHideKeyboard()

    @JavascriptInterface
    fun hideKeyboardKeepingFocus(): Boolean = onHideKeyboardKeepingFocus()

    @JavascriptInterface
    fun isKeyboardVisible(): Boolean = readKeyboardVisible()

    @JavascriptInterface
    fun getSafeAreaInsetsJson(): String {
        val json = JSONObject()
        json.put("safeAreaTop", getSafeAreaTop().coerceAtLeast(0))
        json.put("safeAreaBottom", getSafeAreaBottom().coerceAtLeast(0))
        return json.toString()
    }

    @JavascriptInterface
    fun isNativeSplashVisible(): Boolean = readNativeSplashVisible()

    /** Looks for a newer version now and always answers through `window.__cncAppUpdate`. */
    @JavascriptInterface
    fun checkAppUpdate(): Boolean = onCheckAppUpdate()

    /** Opens the download of the version the native side verified. No address comes from JS. */
    @JavascriptInterface
    fun startAppUpdate(): Boolean = onStartAppUpdate()

    @JavascriptInterface
    fun snoozeAppUpdate(): Boolean = onSnoozeAppUpdate()

    @JavascriptInterface
    fun notifyWebReady() {
        onWebReady()
    }

    companion object {
        private const val MAX_SLOT_PAYLOAD_LENGTH = 256
    }
}
