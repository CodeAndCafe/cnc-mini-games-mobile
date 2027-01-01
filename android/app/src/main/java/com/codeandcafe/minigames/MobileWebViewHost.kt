package com.codeandcafe.minigames

import android.annotation.SuppressLint
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.drawable.ColorDrawable
import android.view.View
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import com.codeandcafe.minigames.bridge.AndroidBridge

class MobileWebViewHost(
    private val activity: AppCompatActivity,
    private val vault: SecurePrefsVault,
    private val getSafeAreaTop: () -> Int = { 0 },
    private val getSafeAreaBottom: () -> Int = { 0 },
    private val getIsForeground: () -> Boolean,
    private val onCanGoBackChanged: (Boolean) -> Unit,
    private val onOpenRauthySso: (String) -> Unit,
    private val onWebReadyExtra: () -> Unit = {},
    private val onCheckAppUpdate: () -> Boolean = { false },
    private val onStartAppUpdate: () -> Boolean = { false },
    private val onSnoozeAppUpdate: () -> Boolean = { false },
) {
    lateinit var rootContainer: FrameLayout
        private set
    private lateinit var webViewContainer: FrameLayout

    var webView: WebView? = null
        private set

    private val overlaysController = WebViewOverlaysController(
        activity = activity,
        onRetryMount = { mountWebView() },
    )

    private val eventDispatcher = WebViewEventDispatcher(
        activity = activity,
        getWebView = { webView },
        getIsForeground = getIsForeground,
    )

    private var insetsController: WebViewInsetsController? = null

    @Volatile
    private var currentKeyboardVisible: Boolean = false

    @Volatile
    private var currentLiveKeyboardHeightDp: Int = 0

    @Volatile
    private var currentKeyboardAnimating: Boolean = false

    @Volatile
    private var currentSlotStateJson: String? = null

    fun installRootViews(): FrameLayout {
        rootContainer = FrameLayout(activity).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            isFocusable = true
            isFocusableInTouchMode = true
            defaultFocusHighlightEnabled = false
        }

        webViewContainer = FrameLayout(activity).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            )
        }

        rootContainer.addView(webViewContainer)
        overlaysController.installOverlays(rootContainer)

        activity.setContentView(rootContainer)
        applyTheme(resolveEffectiveTheme(vault.getThemePreference()), vault.getThemePreset())
        return rootContainer
    }

    internal fun installInsets(
        enableEdgeToEdgeOnApi30Plus: Boolean,
        initialSafeAreaTopDp: Int = 0,
        initialSafeAreaBottomDp: Int = 0,
        onFirstEdgeToEdgeInsets: (() -> Unit)? = null,
    ): WebViewInsetsController {
        val controller = WebViewInsetsController(
            activity = activity,
            rootContainer = rootContainer,
            enableEdgeToEdgeOnApi30Plus = enableEdgeToEdgeOnApi30Plus,
            onSafeAreaUpdated = { topDp, bottomDp ->
                if (eventDispatcher.pageFinished) {
                    eventDispatcher.dispatchSafeAreaInsets(topDp, bottomDp)
                }
            },
            onImeUpdated = { imeBottomDp, liveHeightDp, imeVisible, animating, progress ->
                currentLiveKeyboardHeightDp = liveHeightDp
                currentKeyboardAnimating = animating
                if (eventDispatcher.pageFinished) {
                    eventDispatcher.dispatchImeInsets(
                        imeBottomDp = imeBottomDp,
                        imeVisible = imeVisible,
                        liveHeightDp = liveHeightDp,
                        animating = animating,
                        progress = progress,
                    )
                }
            },
            onWindowInsetsUpdated = { windowInsets, isEdgeToEdge, closedBottomInsetPx, animating, progress ->
                onWindowInsetsUpdated(
                    windowInsets = windowInsets,
                    isEdgeToEdge = isEdgeToEdge,
                    closedBottomInsetPx = closedBottomInsetPx,
                    animating = animating,
                    progress = progress,
                )
            },
            onFirstEdgeToEdgeInsets = onFirstEdgeToEdgeInsets,
        )
        controller.seedInitialSafeArea(initialSafeAreaTopDp, initialSafeAreaBottomDp)
        insetsController = controller
        controller.install()
        return controller
    }

    fun getSafeAreaTopDp(): Int = insetsController?.getSafeAreaTopDp() ?: getSafeAreaTop()

    fun getSafeAreaBottomDp(): Int = insetsController?.getSafeAreaBottomDp() ?: getSafeAreaBottom()

    @SuppressLint("SetJavaScriptEnabled")
    fun mountWebView() {
        overlaysController.hideErrorOverlay()
        destroyWebView()
        overlaysController.showSplashOverlay()

        val created = try {
            WebView(activity)
        } catch (_: Throwable) {
            overlaysController.showErrorOverlay(activity.getString(R.string.error_webview_unavailable))
            return
        }

        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        created.layoutParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT,
        )
        created.overScrollMode = View.OVER_SCROLL_NEVER
        created.setBackgroundColor(
            WebViewThemeAndIntentsHelper.resolvePresetCanvasColor(
                resolveEffectiveTheme(vault.getThemePreference()) == "light",
                vault.getThemePreset(),
            ),
        )

        created.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            textZoom = computeTextZoom()
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(APP_DOMAIN)
            .addPathHandler(MOBILE_PATH_PREFIX, MimeAwareAssetsPathHandler(activity, "mobile"))
            .build()

        created.addJavascriptInterface(buildAndroidBridge(), BRIDGE_NAME)
        created.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?,
            ) {
                callback?.invoke(origin, false, false)
            }
        }
        created.webViewClient = buildWebViewClient(assetLoader)

        eventDispatcher.onWebViewReset()
        webView = created
        webViewContainer.addView(created)
        ViewCompat.requestApplyInsets(rootContainer)
        created.loadUrl(ENTRY_URL)
    }

    fun destroyWebView() {
        overlaysController.cancelSplashFailsafe()
        val current = webView ?: return
        webView = null
        eventDispatcher.onWebViewReset()
        webViewContainer.removeView(current)
        try {
            current.stopLoading()
            current.removeJavascriptInterface(BRIDGE_NAME)
            current.loadUrl("about:blank")
            current.destroy()
        } catch (_: Throwable) {
            // Ignore cleanup failures.
        }
    }

    fun onConfigurationChanged(newConfig: Configuration) {
        val systemTheme = WebViewThemeAndIntentsHelper.getSystemTheme(newConfig)
        val effectiveTheme = resolveEffectiveTheme(vault.getThemePreference(), newConfig)
        applyTheme(effectiveTheme, vault.getThemePreset())
        webView?.settings?.textZoom = computeTextZoom(newConfig)
        eventDispatcher.dispatchSystemThemeChanged(systemTheme)
    }

    fun onResume() {
        webView?.onResume()
    }

    fun onPause() {
        webView?.onPause()
    }

    fun onDestroy() {
        destroyWebView()
    }

    fun dispatchAndroidBack(): Boolean = eventDispatcher.dispatchAndroidBack()

    fun dispatchAppResumed() = eventDispatcher.dispatchAppResumed()

    fun dispatchAppUpdate(updateJson: String) = eventDispatcher.dispatchAppUpdate(updateJson)

    fun dispatchAppForegroundChanged(isForeground: Boolean) =
        eventDispatcher.dispatchAppForegroundChanged(isForeground)

    fun dispatchSsoSession(token: String, userId: String) =
        eventDispatcher.dispatchSsoSession(token, userId)

    fun computeTextZoom(config: Configuration = activity.resources.configuration): Int =
        WebViewThemeAndIntentsHelper.computeTextZoom(config)

    fun getPersistedKeyboardHeightDp(): Int = vault.getLastKeyboardHeightDp()

    fun getLiveKeyboardHeightDp(): Int = currentLiveKeyboardHeightDp

    fun isKeyboardVisible(): Boolean = currentKeyboardVisible

    fun setKeyboardSlotState(payloadJson: String): Boolean {
        currentSlotStateJson = payloadJson
        return true
    }

    fun hideKeyboard(clearWebViewFocus: Boolean = true): Boolean {
        return WebViewThemeAndIntentsHelper.hideKeyboard(
            activity = activity,
            rootContainerProvider = { if (::rootContainer.isInitialized) rootContainer else null },
            webViewProvider = { webView },
            clearWebViewFocus = clearWebViewFocus,
        )
    }

    fun onWindowInsetsUpdated(
        windowInsets: WindowInsetsCompat,
        isEdgeToEdge: Boolean = insetsController?.isEdgeToEdgeMode() ?: true,
        closedBottomInsetPx: Int = insetsController?.getClosedBottomInsetPx() ?: 0,
        animating: Boolean = false,
        progress: Float = if (currentKeyboardVisible) 1f else 0f,
    ) {
        val imeBottomPx = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom
        val navBottomPx = windowInsets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom
        val imeTypeVisible = if (isEdgeToEdge) {
            windowInsets.isVisible(WindowInsetsCompat.Type.ime())
        } else {
            windowInsets.isVisible(WindowInsetsCompat.Type.ime()) || imeBottomPx > 0
        }
        val density = activity.resources.displayMetrics.density
        val persistedDp = vault.getLastKeyboardHeightDp()

        val snapshot = computeKeyboardMetrics(
            imeBottomPx = imeBottomPx,
            navBottomPx = navBottomPx,
            density = density,
            imeTypeVisible = imeTypeVisible,
            persistedHeightDp = persistedDp,
            isEdgeToEdge = isEdgeToEdge,
            closedBottomInsetPx = closedBottomInsetPx,
        )

        if (!animating && snapshot.shouldPersistDp != null && snapshot.shouldPersistDp != persistedDp) {
            vault.setLastKeyboardHeightDp(snapshot.shouldPersistDp)
        }
        currentKeyboardVisible = snapshot.visible || (animating && snapshot.liveHeightDp > 0)
        currentLiveKeyboardHeightDp = if (currentKeyboardVisible) snapshot.liveHeightDp else 0
        currentKeyboardAnimating = animating

        if (eventDispatcher.pageFinished) {
            eventDispatcher.dispatchKeyboardMetrics(
                effectiveHeightDp = snapshot.effectiveHeightDp,
                visible = currentKeyboardVisible,
                measured = snapshot.measured,
                force = false,
                liveHeightDp = currentLiveKeyboardHeightDp,
                animating = animating,
                progress = progress,
            )
        }
    }

    fun pushCurrentKeyboardMetrics(force: Boolean = false) {
        val persistedDp = vault.getLastKeyboardHeightDp()
        val effectiveDp = persistedDp.coerceAtLeast(0)
        eventDispatcher.dispatchKeyboardMetrics(
            effectiveHeightDp = effectiveDp,
            visible = currentKeyboardVisible,
            measured = effectiveDp > 0,
            force = force,
            liveHeightDp = currentLiveKeyboardHeightDp,
            animating = currentKeyboardAnimating,
            progress = if (currentKeyboardVisible) 1f else 0f,
        )
    }

    fun dismissSplashOverlay(immediate: Boolean = false) {
        overlaysController.dismissSplashOverlay(immediate)
    }

    private fun buildAndroidBridge(): AndroidBridge {
        return AndroidBridge(
            vault = vault,
            apiBaseUrl = BuildConfig.API_BASE_URL,
            getSystemTheme = {
                WebViewThemeAndIntentsHelper.getSystemTheme(activity.resources.configuration)
            },
            getSafeAreaTop = getSafeAreaTop,
            getSafeAreaBottom = getSafeAreaBottom,
            onCanGoBackChanged = { canGoBack ->
                activity.runOnUiThread { onCanGoBackChanged(canGoBack) }
            },
            onThemeChanged = { nextTheme ->
                activity.runOnUiThread { applyTheme(nextTheme, vault.getThemePreset()) }
            },
            onThemePreferenceChanged = { pref ->
                activity.runOnUiThread { applyTheme(resolveEffectiveTheme(pref), vault.getThemePreset()) }
            },
            onThemePresetChanged = { preset ->
                activity.runOnUiThread {
                    applyTheme(resolveEffectiveTheme(vault.getThemePreference()), preset)
                }
            },
            onOpenRauthySso = { url ->
                activity.runOnUiThread { onOpenRauthySso(url) }
            },
            onOpenExternalUrl = { url ->
                WebViewThemeAndIntentsHelper.openTrustedExternalUrl(activity, url)
            },
            onShareText = { title, text, url ->
                WebViewThemeAndIntentsHelper.shareTextWithChooser(activity, title, text, url)
            },
            onCopyToClipboard = { text ->
                WebViewThemeAndIntentsHelper.copyTextToClipboard(activity, text)
            },
            readKeyboardHeightDp = { getPersistedKeyboardHeightDp() },
            readLiveKeyboardHeightDp = { getLiveKeyboardHeightDp() },
            readKeyboardVisible = { isKeyboardVisible() },
            onSetKeyboardSlotState = { payloadJson -> setKeyboardSlotState(payloadJson) },
            onHideKeyboard = { hideKeyboard(clearWebViewFocus = true) },
            onHideKeyboardKeepingFocus = { hideKeyboard(clearWebViewFocus = false) },
            hasNativeSplash = true,
            readNativeSplashVisible = { overlaysController.isSplashVisible() },
            onWebReady = {
                dismissSplashOverlay(immediate = false)
                activity.runOnUiThread { onWebReadyExtra() }
            },
            onCheckAppUpdate = onCheckAppUpdate,
            onStartAppUpdate = onStartAppUpdate,
            onSnoozeAppUpdate = onSnoozeAppUpdate,
        )
    }

    private fun buildWebViewClient(assetLoader: WebViewAssetLoader): WebViewClient {
        return object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest,
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest,
            ): Boolean {
                val uri = request.url ?: return true
                if (WebViewThemeAndIntentsHelper.isAppMobileUri(uri)) {
                    return false
                }
                if (uri.scheme.equals("https", ignoreCase = true)) {
                    WebViewThemeAndIntentsHelper.openExternalBrowser(activity, uri)
                }
                return true
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                if (WebViewThemeAndIntentsHelper.shouldShowSplashOnPageStarted(url)) {
                    val isLight = resolveEffectiveTheme(vault.getThemePreference()) == "light"
                    val bgColor = WebViewThemeAndIntentsHelper.resolvePresetCanvasColor(isLight, vault.getThemePreset())
                    view?.setBackgroundColor(bgColor)
                    overlaysController.updateSplashTheme(isLight, bgColor)
                    overlaysController.showSplashOverlay()
                    eventDispatcher.onWebViewReset()
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                eventDispatcher.onPageFinished(
                    pushKeyboardMetrics = { pushCurrentKeyboardMetrics(force = true) },
                    syncSafeArea = {
                        val ctrl = insetsController
                        if (ctrl != null) {
                            if (ctrl.isEdgeToEdgeMode()) {
                                eventDispatcher.dispatchSafeAreaInsets(
                                    ctrl.getSafeAreaTopDp(),
                                    ctrl.getSafeAreaBottomDp(),
                                )
                            }
                            if (ctrl.isImeVisible() || ctrl.getImeBottomDp() > 0) {
                                eventDispatcher.dispatchImeInsets(
                                    imeBottomDp = ctrl.getImeBottomDp(),
                                    imeVisible = ctrl.isImeVisible(),
                                    liveHeightDp = ctrl.getLiveKeyboardHeightDp(),
                                    animating = ctrl.isImeAnimating(),
                                )
                            }
                        }
                    },
                )
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError,
            ) {
                if (request.isForMainFrame) {
                    overlaysController.showErrorOverlay(activity.getString(R.string.error_page_failed))
                }
            }

            override fun onReceivedHttpError(
                view: WebView,
                request: WebResourceRequest,
                errorResponse: WebResourceResponse,
            ) {
                if (request.isForMainFrame && errorResponse.statusCode >= 400) {
                    overlaysController.showErrorOverlay(activity.getString(R.string.error_page_failed))
                }
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: RenderProcessGoneDetail,
            ): Boolean {
                destroyWebView()
                overlaysController.showErrorOverlay(activity.getString(R.string.error_page_failed))
                return true
            }
        }
    }

    private fun resolveEffectiveTheme(
        preference: String,
        config: Configuration = activity.resources.configuration,
    ): String = WebViewThemeAndIntentsHelper.resolveEffectiveTheme(preference, config)

    private fun applyTheme(theme: String, preset: String = vault.getThemePreset()) {
        val isLight = theme == "light"
        val bgColor = WebViewThemeAndIntentsHelper.resolvePresetCanvasColor(isLight, preset)
        try {
            activity.window.setBackgroundDrawable(ColorDrawable(bgColor))
        } catch (_: Throwable) {
            // Ignore teardown window errors.
        }
        rootContainer.setBackgroundColor(bgColor)
        webViewContainer.setBackgroundColor(bgColor)
        webView?.setBackgroundColor(bgColor)
        overlaysController.updateSplashTheme(isLight, bgColor)

        val controller = WindowInsetsControllerCompat(activity.window, activity.window.decorView)
        controller.isAppearanceLightStatusBars = isLight
        controller.isAppearanceLightNavigationBars = isLight
    }

    companion object {
        const val APP_DOMAIN = "mini-games.codeandcafe.com"
        const val MOBILE_PATH_PREFIX = "/_mobile/"
        const val ENTRY_URL = "https://mini-games.codeandcafe.com/_mobile/index.html"
        const val BRIDGE_NAME = "AndroidBridge"

        const val COLOR_BG_DARK = 0xFF07080C.toInt()
        const val COLOR_BG_LIGHT = 0xFFF2F2F7.toInt()
        const val COLOR_AMBER = 0xFFD9823B.toInt()

        const val MIN_VISIBLE_KEYBOARD_HEIGHT_DP = 120
        const val MIN_PERSIST_KEYBOARD_HEIGHT_DP = 160
        const val MIN_CLAMPED_KEYBOARD_HEIGHT_DP = SecurePrefsVault.MIN_PERSISTED_KEYBOARD_HEIGHT_DP
        const val MAX_CLAMPED_KEYBOARD_HEIGHT_DP = SecurePrefsVault.MAX_PERSISTED_KEYBOARD_HEIGHT_DP

        const val SPLASH_FAILSAFE_TIMEOUT_MS = 4500L
        const val SPLASH_FADE_DURATION_MS = 160L
        const val INITIAL_INSETS_WAIT_FAILSAFE_MS = 60L
        const val SPLASH_WORDMARK_LETTER_SPACING = 0f
        const val SPLASH_TEXT_HORIZONTAL_PADDING_DP = 8

        internal fun resolveSafeAreaInsetsDp(
            topPx: Int,
            bottomPx: Int,
            density: Float,
            imeVisible: Boolean,
        ): Pair<Int, Int> = WebViewKeyboardMetricsHelper.resolveSafeAreaInsetsDp(
            topPx = topPx,
            bottomPx = bottomPx,
            density = density,
            imeVisible = imeVisible,
        )

        internal fun shouldDeferInitialWebViewMount(
            sdkInt: Int,
            initialTopDp: Int,
            initialBottomDp: Int,
        ): Boolean = WebViewKeyboardMetricsHelper.shouldDeferInitialWebViewMount(
            sdkInt = sdkInt,
            initialTopDp = initialTopDp,
            initialBottomDp = initialBottomDp,
        )

        internal data class KeyboardMetricsSnapshot(
            val liveHeightDp: Int,
            val effectiveHeightDp: Int,
            val visible: Boolean,
            val measured: Boolean,
            val shouldPersistDp: Int?,
        )

        internal fun computeKeyboardMetrics(
            imeBottomPx: Int,
            navBottomPx: Int,
            density: Float,
            imeTypeVisible: Boolean,
            persistedHeightDp: Int,
            isEdgeToEdge: Boolean = true,
            closedBottomInsetPx: Int = 0,
        ): KeyboardMetricsSnapshot = WebViewKeyboardMetricsHelper.computeKeyboardMetrics(
            imeBottomPx = imeBottomPx,
            navBottomPx = navBottomPx,
            density = density,
            imeTypeVisible = imeTypeVisible,
            persistedHeightDp = persistedHeightDp,
            isEdgeToEdge = isEdgeToEdge,
            closedBottomInsetPx = closedBottomInsetPx,
        )
    }
}
