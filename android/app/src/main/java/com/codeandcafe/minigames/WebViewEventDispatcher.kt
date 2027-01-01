package com.codeandcafe.minigames

import android.os.Looper
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject

internal class WebViewEventDispatcher(
    private val activity: AppCompatActivity,
    private val getWebView: () -> WebView?,
    private val getIsForeground: () -> Boolean,
) {
    @Volatile
    var pageFinished: Boolean = false
        private set

    @Volatile
    private var lastDispatchedKeyboardHeightDp: Int = -1

    @Volatile
    private var lastDispatchedKeyboardLiveHeightDp: Int = -1

    @Volatile
    private var lastDispatchedKeyboardVisible: Boolean? = null

    @Volatile
    private var lastDispatchedKeyboardMeasured: Boolean? = null

    @Volatile
    private var lastDispatchedKeyboardAnimating: Boolean? = null

    @Volatile
    private var lastDispatchedKeyboardProgress: Float = -1f

    @Volatile
    private var lastDispatchedSafeAreaTopDp: Int = -1

    @Volatile
    private var lastDispatchedSafeAreaBottomDp: Int = -1

    @Volatile
    private var lastDispatchedImeBottomDp: Int = -1

    @Volatile
    private var lastDispatchedImeLiveHeightDp: Int = -1

    @Volatile
    private var lastDispatchedImeVisible: Boolean? = null

    @Volatile
    private var lastDispatchedImeAnimating: Boolean? = null

    @Volatile
    private var pendingForegroundState: Boolean? = null

    fun onWebViewReset() {
        pageFinished = false
        lastDispatchedKeyboardHeightDp = -1
        lastDispatchedKeyboardLiveHeightDp = -1
        lastDispatchedKeyboardVisible = null
        lastDispatchedKeyboardMeasured = null
        lastDispatchedKeyboardAnimating = null
        lastDispatchedKeyboardProgress = -1f
        lastDispatchedSafeAreaTopDp = -1
        lastDispatchedSafeAreaBottomDp = -1
        lastDispatchedImeBottomDp = -1
        lastDispatchedImeLiveHeightDp = -1
        lastDispatchedImeVisible = null
        lastDispatchedImeAnimating = null
    }

    fun onPageFinished(
        pushKeyboardMetrics: () -> Unit,
        syncSafeArea: () -> Unit,
    ) {
        pageFinished = true
        pushKeyboardMetrics()
        syncSafeArea()
        val queuedForeground = pendingForegroundState
        pendingForegroundState = null
        evaluateAppForegroundChanged(queuedForeground ?: getIsForeground())
    }

    fun dispatchAndroidBack(): Boolean {
        val current = getWebView() ?: return false
        current.evaluateJavascript("window.__cncAndroidBack && window.__cncAndroidBack()", null)
        return true
    }

    fun dispatchAppResumed() {
        activity.runOnUiThread {
            if (!pageFinished || getWebView() == null) return@runOnUiThread
            getWebView()?.evaluateJavascript(
                "window.__cncAppResumed && window.__cncAppResumed()",
                null,
            )
        }
    }

    fun dispatchAppForegroundChanged(isForeground: Boolean) {
        activity.runOnUiThread {
            if (!pageFinished || getWebView() == null) {
                pendingForegroundState = isForeground
                return@runOnUiThread
            }
            pendingForegroundState = null
            evaluateAppForegroundChanged(isForeground)
        }
    }

    fun dispatchAppUpdate(updateJson: String) {
        val quotedJson = JSONObject.quote(updateJson)
        activity.runOnUiThread {
            getWebView()?.evaluateJavascript(
                "window.__cncAppUpdate && window.__cncAppUpdate($quotedJson)",
                null,
            )
        }
    }

    fun dispatchSystemThemeChanged(systemTheme: String) {
        val quotedTheme = JSONObject.quote(systemTheme)
        getWebView()?.evaluateJavascript(
            "window.__cncSystemThemeChanged && window.__cncSystemThemeChanged($quotedTheme)",
            null,
        )
    }

    fun dispatchSsoSession(token: String, userId: String) {
        val quotedToken = JSONObject.quote(token)
        val quotedUserId = JSONObject.quote(userId)
        activity.runOnUiThread {
            getWebView()?.evaluateJavascript(
                "window.__cncSsoSession && window.__cncSsoSession($quotedToken, $quotedUserId)",
                null,
            )
        }
    }

    fun dispatchSafeAreaInsets(topDp: Int, bottomDp: Int) {
        val safeTop = topDp.coerceAtLeast(0)
        val safeBottom = bottomDp.coerceAtLeast(0)
        if (safeTop == lastDispatchedSafeAreaTopDp && safeBottom == lastDispatchedSafeAreaBottomDp) {
            return
        }
        val current = getWebView() ?: return
        lastDispatchedSafeAreaTopDp = safeTop
        lastDispatchedSafeAreaBottomDp = safeBottom
        current.evaluateJavascript(
            "window.__cncSafeAreaInsets && window.__cncSafeAreaInsets($safeTop, $safeBottom)",
            null,
        )
    }

    fun dispatchImeInsets(
        imeBottomDp: Int,
        imeVisible: Boolean,
        liveHeightDp: Int = imeBottomDp,
        animating: Boolean = false,
        progress: Float = if (imeVisible) 1f else 0f,
    ) {
        val safeImeBottom = imeBottomDp.coerceAtLeast(0)
        val safeLiveHeight = liveHeightDp.coerceAtLeast(0)
        if (
            safeImeBottom == lastDispatchedImeBottomDp &&
            safeLiveHeight == lastDispatchedImeLiveHeightDp &&
            imeVisible == lastDispatchedImeVisible &&
            animating == lastDispatchedImeAnimating
        ) {
            return
        }
        val current = getWebView() ?: return
        lastDispatchedImeBottomDp = safeImeBottom
        lastDispatchedImeLiveHeightDp = safeLiveHeight
        lastDispatchedImeVisible = imeVisible
        lastDispatchedImeAnimating = animating
        val jsVisible = if (imeVisible) "true" else "false"
        val jsAnimating = if (animating) "true" else "false"
        val clampedProgress = if (progress.isFinite()) progress.coerceIn(0f, 1f) else 0f
        current.evaluateJavascript(
            "window.__cncImeInsets && window.__cncImeInsets($safeImeBottom, $jsVisible, $safeLiveHeight, $jsAnimating, $clampedProgress)",
            null,
        )
    }

    fun dispatchKeyboardMetrics(
        effectiveHeightDp: Int,
        visible: Boolean,
        measured: Boolean,
        force: Boolean,
        liveHeightDp: Int = if (visible) effectiveHeightDp else 0,
        animating: Boolean = false,
        progress: Float = if (visible) 1f else 0f,
    ) {
        val safeDp = effectiveHeightDp.coerceAtLeast(0)
        val safeLiveDp = liveHeightDp.coerceAtLeast(0)
        val clampedProgress = if (progress.isFinite()) progress.coerceIn(0f, 1f) else 0f
        val unchanged = !force &&
            safeDp == lastDispatchedKeyboardHeightDp &&
            safeLiveDp == lastDispatchedKeyboardLiveHeightDp &&
            visible == lastDispatchedKeyboardVisible &&
            measured == lastDispatchedKeyboardMeasured &&
            animating == lastDispatchedKeyboardAnimating &&
            clampedProgress == lastDispatchedKeyboardProgress
        if (unchanged) return

        val runEval = {
            if (!activity.isDestroyed && pageFinished && getWebView() != null) {
                lastDispatchedKeyboardHeightDp = safeDp
                lastDispatchedKeyboardLiveHeightDp = safeLiveDp
                lastDispatchedKeyboardVisible = visible
                lastDispatchedKeyboardMeasured = measured
                lastDispatchedKeyboardAnimating = animating
                lastDispatchedKeyboardProgress = clampedProgress
                val js = WebViewKeyboardMetricsHelper.buildKeyboardMetricsJs(
                    effectiveHeightDp = safeDp,
                    liveHeightDp = safeLiveDp,
                    visible = visible,
                    measured = measured,
                    animating = animating,
                    progress = clampedProgress,
                )
                getWebView()?.evaluateJavascript(js, null)
            }
        }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            runEval()
        } else {
            activity.runOnUiThread(runEval)
        }
    }

    private fun evaluateAppForegroundChanged(isForeground: Boolean) {
        val jsFlag = if (isForeground) "true" else "false"
        getWebView()?.evaluateJavascript(
            "window.__cncAppForegroundChanged && window.__cncAppForegroundChanged($jsFlag)",
            null,
        )
    }
}
