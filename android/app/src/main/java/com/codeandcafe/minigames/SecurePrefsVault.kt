package com.codeandcafe.minigames

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
import java.nio.charset.StandardCharsets
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware-backed Android Keystore (AES/GCM/NoPadding) encrypted vault for sensitive
 * session credentials (`token`, `userId`, `cnc_minigame_guest_token`) plus plain
 * SharedPreferences for non-sensitive UI & local arcade stats preferences.
 */
class SecurePrefsVault(context: Context) {

    private val appContext = context.applicationContext
    private val securePrefs: SharedPreferences =
        appContext.getSharedPreferences(SECURE_PREFS_NAME, Context.MODE_PRIVATE)
    private val uiPrefs: SharedPreferences =
        appContext.getSharedPreferences(UI_PREFS_NAME, Context.MODE_PRIVATE)
    private val kvPrefs: SharedPreferences =
        appContext.getSharedPreferences(KV_PREFS_NAME, Context.MODE_PRIVATE)

    fun getToken(): String? = synchronized(vaultLock) { readEncrypted(KEY_TOKEN) }

    fun setToken(value: String) = synchronized(vaultLock) {
        if (value.isBlank()) removeEncryptedLocked(KEY_TOKEN) else writeEncrypted(KEY_TOKEN, value)
    }

    fun removeToken() = synchronized(vaultLock) { removeEncryptedLocked(KEY_TOKEN) }

    fun getUserId(): String? = synchronized(vaultLock) { readEncrypted(KEY_USER_ID) }

    fun setUserId(value: String) = synchronized(vaultLock) {
        if (value.isBlank()) removeEncryptedLocked(KEY_USER_ID) else writeEncrypted(KEY_USER_ID, value)
    }

    fun removeUserId() = synchronized(vaultLock) { removeEncryptedLocked(KEY_USER_ID) }

    fun getTheme(): String = synchronized(vaultLock) {
        normalizeThemePreference(uiPrefs.getString(KEY_THEME, DEFAULT_THEME))
    }

    fun getThemePreference(): String = getTheme()

    fun setTheme(value: String) = synchronized(vaultLock) {
        uiPrefs.edit().putString(KEY_THEME, normalizeThemePreference(value)).apply()
    }

    fun setThemePreference(value: String) = setTheme(value)

    fun getThemePreset(): String = synchronized(vaultLock) {
        normalizeThemePreset(uiPrefs.getString(KEY_THEME_PRESET, DEFAULT_THEME_PRESET))
    }

    fun setThemePreset(value: String) = synchronized(vaultLock) {
        uiPrefs.edit().putString(KEY_THEME_PRESET, normalizeThemePreset(value)).apply()
    }

    fun getLocale(): String = synchronized(vaultLock) {
        normalizeLocale(uiPrefs.getString(KEY_LOCALE, DEFAULT_LOCALE))
    }

    fun setLocale(value: String) = synchronized(vaultLock) {
        uiPrefs.edit().putString(KEY_LOCALE, normalizeLocale(value)).apply()
    }

    fun wasNotificationPermissionAsked(): Boolean = synchronized(vaultLock) {
        uiPrefs.getBoolean(KEY_NOTIFICATION_PERMISSION_ASKED, false)
    }

    fun markNotificationPermissionAsked() = synchronized(vaultLock) {
        uiPrefs.edit().putBoolean(KEY_NOTIFICATION_PERMISSION_ASKED, true).apply()
    }

    fun getLastKeyboardHeightDp(): Int = synchronized(vaultLock) {
        val stored = uiPrefs.getInt(KEY_LAST_KEYBOARD_HEIGHT_DP, 0)
        if (stored in MIN_PERSISTED_KEYBOARD_HEIGHT_DP..MAX_PERSISTED_KEYBOARD_HEIGHT_DP) stored else 0
    }

    fun setLastKeyboardHeightDp(heightDp: Int) = synchronized(vaultLock) {
        val clamped = heightDp.coerceIn(
            MIN_PERSISTED_KEYBOARD_HEIGHT_DP,
            MAX_PERSISTED_KEYBOARD_HEIGHT_DP,
        )
        uiPrefs.edit().putInt(KEY_LAST_KEYBOARD_HEIGHT_DP, clamped).apply()
    }

    fun hasAuthSession(): Boolean = synchronized(vaultLock) {
        !readEncrypted(KEY_TOKEN).isNullOrBlank() && !readEncrypted(KEY_USER_ID).isNullOrBlank()
    }

    fun warmUp() = synchronized(vaultLock) {
        uiPrefs.getString(KEY_THEME, DEFAULT_THEME)
        uiPrefs.getString(KEY_THEME_PRESET, DEFAULT_THEME_PRESET)
        uiPrefs.getString(KEY_LOCALE, DEFAULT_LOCALE)
        readEncrypted(KEY_TOKEN)
        readEncrypted(KEY_USER_ID)
        readEncrypted(KEY_GUEST_TOKEN)
    }

    fun getValue(key: String): String? = synchronized(vaultLock) {
        val cleanKey = key.trim()
        if (cleanKey.isEmpty()) return@synchronized null
        when (cleanKey) {
            // Never expose member JWT secrets through general KV storage.get
            KEY_TOKEN,
            KEY_USER_ID,
            -> null
            // Guest token is encrypted with AndroidKeyStore AES-GCM and readable by the arcade runtime
            KEY_GUEST_TOKEN -> readEncrypted(KEY_GUEST_TOKEN)
            KEY_THEME -> uiPrefs.getString(KEY_THEME, null)
            KEY_THEME_PRESET -> uiPrefs.getString(KEY_THEME_PRESET, null)
            KEY_LOCALE -> uiPrefs.getString(KEY_LOCALE, null)
            KEY_LAST_KEYBOARD_HEIGHT_DP,
            KEY_MOBILE_KEYBOARD_HEIGHT_DP,
            -> {
                val stored = getLastKeyboardHeightDp()
                if (stored > 0) stored.toString() else kvPrefs.getString(cleanKey, null)
            }
            else -> if (isValidAppStorageKey(cleanKey)) kvPrefs.getString(cleanKey, null) else null
        }
    }

    fun setValue(key: String, value: String): Boolean = synchronized(vaultLock) {
        val cleanKey = key.trim()
        if (cleanKey.isEmpty()) return@synchronized false
        when (cleanKey) {
            KEY_TOKEN -> {
                if (value.isBlank()) removeEncryptedLocked(KEY_TOKEN) else writeEncrypted(KEY_TOKEN, value)
                true
            }
            KEY_USER_ID -> {
                if (value.isBlank()) removeEncryptedLocked(KEY_USER_ID) else writeEncrypted(KEY_USER_ID, value)
                true
            }
            KEY_GUEST_TOKEN -> {
                if (value.isBlank()) {
                    removeEncryptedLocked(KEY_GUEST_TOKEN)
                } else {
                    writeEncrypted(KEY_GUEST_TOKEN, value)
                }
                kvPrefs.edit().remove(KEY_GUEST_TOKEN).apply()
                true
            }
            KEY_THEME -> {
                uiPrefs.edit().putString(KEY_THEME, normalizeThemePreference(value)).apply()
                true
            }
            KEY_THEME_PRESET -> {
                uiPrefs.edit().putString(KEY_THEME_PRESET, normalizeThemePreset(value)).apply()
                true
            }
            KEY_LOCALE -> {
                uiPrefs.edit().putString(KEY_LOCALE, normalizeLocale(value)).apply()
                true
            }
            KEY_LAST_KEYBOARD_HEIGHT_DP,
            KEY_MOBILE_KEYBOARD_HEIGHT_DP,
            -> {
                val parsed = value.trim().toDoubleOrNull()?.toInt()
                if (parsed != null && parsed in MIN_PERSISTED_KEYBOARD_HEIGHT_DP..MAX_PERSISTED_KEYBOARD_HEIGHT_DP) {
                    uiPrefs.edit().putInt(KEY_LAST_KEYBOARD_HEIGHT_DP, parsed).apply()
                }
                kvPrefs.edit().putString(cleanKey, value.take(64)).apply()
                true
            }
            else -> {
                if (!isValidAppStorageKey(cleanKey) || value.length > MAX_KV_VALUE_LENGTH) {
                    return@synchronized false
                }
                val allKeys = kvPrefs.all.keys
                if (!allKeys.contains(cleanKey) && allKeys.size >= MAX_KV_KEYS) {
                    val evictKey = allKeys.firstOrNull()
                    if (evictKey != null) {
                        kvPrefs.edit().remove(evictKey).putString(cleanKey, value).apply()
                    } else {
                        kvPrefs.edit().putString(cleanKey, value).apply()
                    }
                } else {
                    kvPrefs.edit().putString(cleanKey, value).apply()
                }
                true
            }
        }
    }

    fun removeValue(key: String): Boolean = synchronized(vaultLock) {
        val cleanKey = key.trim()
        if (cleanKey.isEmpty()) return@synchronized false
        when (cleanKey) {
            KEY_TOKEN -> {
                removeEncryptedLocked(KEY_TOKEN)
                true
            }
            KEY_USER_ID -> {
                removeEncryptedLocked(KEY_USER_ID)
                true
            }
            KEY_GUEST_TOKEN -> {
                removeEncryptedLocked(KEY_GUEST_TOKEN)
                kvPrefs.edit().remove(KEY_GUEST_TOKEN).apply()
                true
            }
            KEY_THEME -> {
                uiPrefs.edit().remove(KEY_THEME).apply()
                true
            }
            KEY_THEME_PRESET -> {
                uiPrefs.edit().remove(KEY_THEME_PRESET).apply()
                true
            }
            KEY_LOCALE -> {
                uiPrefs.edit().remove(KEY_LOCALE).apply()
                true
            }
            KEY_LAST_KEYBOARD_HEIGHT_DP,
            KEY_MOBILE_KEYBOARD_HEIGHT_DP,
            -> {
                uiPrefs.edit().remove(KEY_LAST_KEYBOARD_HEIGHT_DP).apply()
                kvPrefs.edit().remove(cleanKey).apply()
                true
            }
            else -> {
                if (!isValidAppStorageKey(cleanKey)) return@synchronized false
                kvPrefs.edit().remove(cleanKey).apply()
                true
            }
        }
    }

    private fun removeEncryptedLocked(key: String) {
        volatileFallback.remove(key)
        secretCache.put(key, null)
        securePrefs.edit().remove(key).apply()
    }

    private fun readEncrypted(key: String): String? {
        volatileFallback[key]?.let { return it }
        if (secretCache.contains(key)) {
            return secretCache.get(key)
        }
        val encoded = securePrefs.getString(key, null)
        if (encoded == null) {
            secretCache.put(key, null)
            return null
        }
        return try {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            if (combined.size <= GCM_IV_LENGTH_BYTES) {
                securePrefs.edit().remove(key).apply()
                secretCache.put(key, null)
                return null
            }
            val iv = combined.copyOfRange(0, GCM_IV_LENGTH_BYTES)
            val ciphertext = combined.copyOfRange(GCM_IV_LENGTH_BYTES, combined.size)
            val secretKey = getOrCreateSecretKey(allowRegenerate = false)
            if (secretKey == null) {
                secretCache.put(key, null)
                return null
            }
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
            val decoded = String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8)
            secretCache.put(key, decoded)
            decoded
        } catch (ex: Exception) {
            Log.w(TAG, "Encrypted entry invalidated or unreadable; clearing entry for $key")
            securePrefs.edit().remove(key).apply()
            secretCache.put(key, null)
            if (ex is GeneralSecurityException) {
                resetKeystoreEntry()
            }
            null
        }
    }

    private fun writeEncrypted(key: String, plaintext: String) {
        try {
            val secretKey = getOrCreateSecretKey(allowRegenerate = true)
            if (secretKey == null) {
                volatileFallback[key] = plaintext
                secretCache.put(key, plaintext)
                return
            }
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, secretKey)
            val iv = cipher.iv
            val ciphertext = cipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))
            val combined = ByteArray(iv.size + ciphertext.size)
            System.arraycopy(iv, 0, combined, 0, iv.size)
            System.arraycopy(ciphertext, 0, combined, iv.size, ciphertext.size)
            val encoded = Base64.encodeToString(combined, Base64.NO_WRAP)
            volatileFallback.remove(key)
            secretCache.put(key, plaintext)
            securePrefs.edit().putString(key, encoded).apply()
        } catch (_: Exception) {
            Log.w(TAG, "Keystore encryption failed for $key; holding in volatile memory only")
            volatileFallback[key] = plaintext
            secretCache.put(key, plaintext)
        }
    }

    private fun getOrCreateSecretKey(allowRegenerate: Boolean): SecretKey? {
        cachedSecretKey?.let { return it }
        return try {
            val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
            val existing = keyStore.getEntry(KEYSTORE_ALIAS, null)
            val resolved = if (existing is KeyStore.SecretKeyEntry) {
                existing.secretKey
            } else if (allowRegenerate) {
                generateSecretKey()
            } else {
                null
            }
            if (resolved != null) cachedSecretKey = resolved
            resolved
        } catch (_: Exception) {
            if (!allowRegenerate) return null
            resetKeystoreEntry()
            try {
                generateSecretKey().also { cachedSecretKey = it }
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun generateSecretKey(): SecretKey {
        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    private fun resetKeystoreEntry() {
        cachedSecretKey = null
        secretCache.clear()
        try {
            val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
            if (keyStore.containsAlias(KEYSTORE_ALIAS)) {
                keyStore.deleteEntry(KEYSTORE_ALIAS)
            }
        } catch (_: Exception) {
            // Ignore cleanup failure.
        }
    }

    internal class SecretValueCache {
        private val lock = Any()
        private val entries = HashMap<String, String?>()

        fun contains(key: String): Boolean = synchronized(lock) { entries.containsKey(key) }
        fun get(key: String): String? = synchronized(lock) { entries[key] }
        fun put(key: String, value: String?) = synchronized(lock) { entries[key] = value }
        fun clear() = synchronized(lock) { entries.clear() }
    }

    companion object {
        private const val TAG = "SecurePrefsVault"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEYSTORE_ALIAS = "cnc_minigames_token_key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_IV_LENGTH_BYTES = 12
        private const val GCM_TAG_LENGTH_BITS = 128

        private const val SECURE_PREFS_NAME = "cnc_minigames_secure_prefs"
        private const val UI_PREFS_NAME = "cnc_minigames_ui_prefs"
        private const val KV_PREFS_NAME = "cnc_minigames_kv_prefs"

        const val MAX_KV_VALUE_LENGTH = 131_072
        const val MAX_KV_KEYS = 64
        private val APP_STORAGE_KEY_REGEX = Regex("^[a-zA-Z0-9_.:-]{1,128}$")

        private val vaultLock = Any()
        private val volatileFallback = mutableMapOf<String, String>()
        internal val secretCache = SecretValueCache()

        @Volatile
        private var cachedSecretKey: SecretKey? = null

        const val KEY_TOKEN = "token"
        const val KEY_USER_ID = "userId"
        const val KEY_GUEST_TOKEN = "cnc_minigame_guest_token"
        const val KEY_THEME = "theme"
        const val KEY_THEME_PRESET = "themePreset"
        const val KEY_LOCALE = "locale"
        const val KEY_NOTIFICATION_PERMISSION_ASKED = "notificationPermissionAsked"
        const val KEY_LAST_KEYBOARD_HEIGHT_DP = "last_keyboard_height_dp"
        const val KEY_MOBILE_KEYBOARD_HEIGHT_DP = "cnc_mobile_keyboard_height_dp"

        const val MIN_PERSISTED_KEYBOARD_HEIGHT_DP = 180
        const val MAX_PERSISTED_KEYBOARD_HEIGHT_DP = 520

        const val DEFAULT_THEME = "system"
        const val DEFAULT_THEME_PRESET = "apple-glass"
        const val DEFAULT_LOCALE = "vi"

        private val ALLOWED_APP_STORAGE_EXACT_KEYS = setOf(
            KEY_THEME,
            KEY_THEME_PRESET,
            KEY_LOCALE,
            KEY_LAST_KEYBOARD_HEIGHT_DP,
            "snowfallEnabled",
        )

        fun isValidAppStorageKey(key: String): Boolean {
            val clean = key.trim()
            if (clean.isEmpty() || clean == KEY_TOKEN || clean == KEY_USER_ID) {
                return false
            }
            if (!APP_STORAGE_KEY_REGEX.matches(clean)) {
                return false
            }
            if (clean in ALLOWED_APP_STORAGE_EXACT_KEYS) {
                return true
            }
            return clean.startsWith("cnc_")
        }

        fun normalizeThemePreference(raw: String?): String = when (raw) {
            "light", "dark", "system" -> raw
            else -> DEFAULT_THEME
        }

        fun normalizeThemePreset(raw: String?): String = when (raw) {
            "apple-glass",
            "espresso-roast",
            "cyber-indigo",
            "matcha-zen",
            "nordic-aurora",
            "rose-noir",
            "catppuccin",
            "tokyo-night",
            "dracula",
            "gruvbox",
            "solarized",
            "kanagawa",
            "monokai-pro",
            "geist-mono",
            -> raw
            else -> DEFAULT_THEME_PRESET
        }

        fun normalizeLocale(raw: String?): String = DEFAULT_LOCALE
    }
}
