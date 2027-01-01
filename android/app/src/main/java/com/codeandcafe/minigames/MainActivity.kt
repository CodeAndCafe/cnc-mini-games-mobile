package com.codeandcafe.minigames

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsCompat
import com.codeandcafe.minigames.update.AppUpdateController
import com.codeandcafe.minigames.update.AppUpdateNotifier
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : AppCompatActivity() {

    private lateinit var vault: SecurePrefsVault
    private lateinit var webViewHost: MobileWebViewHost
    private lateinit var ssoDialogController: RauthySsoDialogController
    private lateinit var appUpdateController: AppUpdateController

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) {
            // Either answer is final: new versions are still offered inside the app.
        }

    @Volatile
    private var isActivityResumed: Boolean = false

    @Volatile
    private var seededSafeAreaTopDp: Int = 0

    @Volatile
    private var seededSafeAreaBottomDp: Int = 0

    @Volatile
    private var initialWebViewMounted: Boolean = false

    private var pendingInitialMountRunnable: Runnable? = null

    private val backPressedCallback = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() {
            if (!webViewHost.dispatchAndroidBack()) {
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        vault = SecurePrefsVault(this)
        applyInitialEdgeToEdgeBarStyle()
        seedInitialSafeAreaInsetsFromWindowMetrics()

        ssoDialogController = RauthySsoDialogController(
            activity = this,
            vault = vault,
            computeTextZoom = { config ->
                if (config != null) webViewHost.computeTextZoom(config) else webViewHost.computeTextZoom()
            },
            onSessionAuthenticated = { token, userId ->
                webViewHost.dispatchSsoSession(token, userId)
            },
        )

        appUpdateController = AppUpdateController(
            activity = this,
            dispatchToWeb = { updateJson -> webViewHost.dispatchAppUpdate(updateJson) },
        )
        if (intent?.action == AppUpdateNotifier.ACTION_OPEN_UPDATE && savedInstanceState == null) {
            appUpdateController.onOpenRequested()
        }

        webViewHost = MobileWebViewHost(
            activity = this,
            vault = vault,
            getSafeAreaTop = {
                if (::webViewHost.isInitialized) webViewHost.getSafeAreaTopDp() else seededSafeAreaTopDp
            },
            getSafeAreaBottom = {
                if (::webViewHost.isInitialized) webViewHost.getSafeAreaBottomDp() else seededSafeAreaBottomDp
            },
            getIsForeground = { isActivityResumed },
            onCanGoBackChanged = { canGoBack ->
                backPressedCallback.isEnabled = canGoBack
            },
            onOpenRauthySso = { url ->
                ssoDialogController.open(url)
            },
            onWebReadyExtra = {
                appUpdateController.onWebReady()
                requestNotificationPermissionOnce()
            },
            onCheckAppUpdate = { appUpdateController.checkNow() },
            onStartAppUpdate = { appUpdateController.startDownload() },
            onSnoozeAppUpdate = { appUpdateController.snooze() },
        )

        val rootContainer = webViewHost.installRootViews()
        webViewHost.installInsets(
            enableEdgeToEdgeOnApi30Plus = true,
            initialSafeAreaTopDp = seededSafeAreaTopDp,
            initialSafeAreaBottomDp = seededSafeAreaBottomDp,
            onFirstEdgeToEdgeInsets = {
                if (!initialWebViewMounted) {
                    mountInitialWebViewOnce()
                }
            },
        )
        onBackPressedDispatcher.addCallback(this, backPressedCallback)
        if (MobileWebViewHost.shouldDeferInitialWebViewMount(
                Build.VERSION.SDK_INT,
                seededSafeAreaTopDp,
                seededSafeAreaBottomDp,
            )
        ) {
            val failsafeMount = Runnable {
                mountInitialWebViewOnce()
            }
            pendingInitialMountRunnable = failsafeMount
            rootContainer.postDelayed(
                failsafeMount,
                MobileWebViewHost.INITIAL_INSETS_WAIT_FAILSAFE_MS,
            )
        } else {
            mountInitialWebViewOnce()
        }
    }

    private fun applyInitialEdgeToEdgeBarStyle() {
        val pref = vault.getThemePreference()
        val isLight = when (pref) {
            "light" -> true
            "dark" -> false
            else -> {
                val nightModeFlags =
                    resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
                nightModeFlags != Configuration.UI_MODE_NIGHT_YES
            }
        }
        val barStyle = if (isLight) {
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        } else {
            SystemBarStyle.dark(Color.TRANSPARENT)
        }
        val initialCanvasColor = WebViewThemeAndIntentsHelper.resolvePresetCanvasColor(
            isLight,
            vault.getThemePreset(),
        )
        try {
            window.setBackgroundDrawable(ColorDrawable(initialCanvasColor))
        } catch (_: Throwable) {
            // Ignore OEM window background errors.
        }
        try {
            enableEdgeToEdge(
                statusBarStyle = barStyle,
                navigationBarStyle = barStyle,
            )
        } catch (_: Throwable) {
            // Fall back to default edge-to-edge configuration.
        }
    }

    private fun seedInitialSafeAreaInsetsFromWindowMetrics() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            return
        }
        try {
            val metricsInsets = WindowInsetsCompat.toWindowInsetsCompat(
                windowManager.currentWindowMetrics.windowInsets,
            )
            var systemBars = metricsInsets.getInsets(WindowInsetsCompat.Type.systemBars())
            var displayCutout = metricsInsets.getInsets(WindowInsetsCompat.Type.displayCutout())
            var topPx = maxOf(systemBars.top, displayCutout.top)
            var bottomPx = maxOf(systemBars.bottom, displayCutout.bottom)
            if (topPx == 0 && bottomPx == 0) {
                window.decorView.rootWindowInsets?.let { rawRoot ->
                    val rootCompat = WindowInsetsCompat.toWindowInsetsCompat(rawRoot)
                    systemBars = rootCompat.getInsets(WindowInsetsCompat.Type.systemBars())
                    displayCutout = rootCompat.getInsets(WindowInsetsCompat.Type.displayCutout())
                    topPx = maxOf(systemBars.top, displayCutout.top)
                    bottomPx = maxOf(systemBars.bottom, displayCutout.bottom)
                }
            }
            val density = resources.displayMetrics.density
            val (topDp, bottomDp) = MobileWebViewHost.resolveSafeAreaInsetsDp(
                topPx = topPx,
                bottomPx = bottomPx,
                density = density,
                imeVisible = false,
            )
            seededSafeAreaTopDp = topDp
            seededSafeAreaBottomDp = bottomDp
        } catch (_: Throwable) {
            // Ignore when currentWindowMetrics is unavailable.
        }
    }

    private fun mountInitialWebViewOnce() {
        if (initialWebViewMounted || isFinishing || isDestroyed) {
            return
        }
        initialWebViewMounted = true
        pendingInitialMountRunnable?.let { runnable ->
            pendingInitialMountRunnable = null
            webViewHost.rootContainer.removeCallbacks(runnable)
        }
        webViewHost.mountWebView()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        webViewHost.onConfigurationChanged(newConfig)
        if (::ssoDialogController.isInitialized) {
            ssoDialogController.onConfigurationChanged(newConfig)
        }
    }

    override fun onResume() {
        super.onResume()
        isActivityResumed = true
        webViewHost.onResume()
        webViewHost.dispatchAppResumed()
        webViewHost.dispatchAppForegroundChanged(true)
        appUpdateController.onResume()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.action == AppUpdateNotifier.ACTION_OPEN_UPDATE) {
            appUpdateController.onOpenRequested()
        }
    }

    override fun onStart() {
        super.onStart()
        isStartedForUser.set(true)
    }

    override fun onStop() {
        isStartedForUser.set(false)
        super.onStop()
    }

    /** Asked a single time, right after the first start, so it never interrupts a game later. */
    private fun requestNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        if (isFinishing || isDestroyed || !isActivityResumed) return
        if (vault.wasNotificationPermissionAsked()) return
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) return
        vault.markNotificationPermissionAsked()
        try {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } catch (_: Throwable) {
            // The in-app notice does not need this permission.
        }
    }

    override fun onPause() {
        isActivityResumed = false
        webViewHost.dispatchAppForegroundChanged(false)
        webViewHost.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        if (::ssoDialogController.isInitialized) {
            ssoDialogController.dismiss()
        }
        pendingInitialMountRunnable?.let { runnable ->
            pendingInitialMountRunnable = null
            if (::webViewHost.isInitialized) {
                webViewHost.rootContainer.removeCallbacks(runnable)
            }
        }
        webViewHost.onDestroy()
        super.onDestroy()
    }

    companion object {
        private val isStartedForUser = AtomicBoolean(false)

        /** True while the app is on screen, so the in-app notice can replace a notification. */
        internal fun isVisibleToUser(): Boolean = isStartedForUser.get()

        internal fun isTrustedRauthyStartUrl(rawUrl: String): Boolean =
            RauthySsoDialogController.isTrustedRauthyStartUrl(rawUrl)
    }
}
