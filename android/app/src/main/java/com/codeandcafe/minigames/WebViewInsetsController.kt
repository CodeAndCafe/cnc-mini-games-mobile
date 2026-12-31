package com.codeandcafe.minigames

import android.os.Build
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsCompat

internal class WebViewInsetsController(
    private val activity: AppCompatActivity,
    private val rootContainer: View,
    private val enableEdgeToEdgeOnApi30Plus: Boolean,
    private val onSafeAreaUpdated: (topDp: Int, bottomDp: Int) -> Unit = { _, _ -> },
    private val onImeUpdated: (
        imeBottomDp: Int,
        liveHeightDp: Int,
        imeVisible: Boolean,
        animating: Boolean,
        progress: Float,
    ) -> Unit,
    private val onWindowInsetsUpdated: (
        windowInsets: WindowInsetsCompat,
        isEdgeToEdge: Boolean,
        closedBottomInsetPx: Int,
        animating: Boolean,
        progress: Float,
    ) -> Unit,
    private val onFirstEdgeToEdgeInsets: (() -> Unit)? = null,
) {
    private val isEdgeToEdge: Boolean =
        enableEdgeToEdgeOnApi30Plus && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R

    @Volatile private var currentSafeAreaTopDp: Int = 0
    @Volatile private var currentSafeAreaBottomDp: Int = 0
    @Volatile private var currentImeBottomDp: Int = 0
    @Volatile private var currentLiveHeightDp: Int = 0
    @Volatile private var currentImeVisible: Boolean = false
    @Volatile private var isImeAnimating: Boolean = false
    @Volatile private var lastClosedBottomInsetPx: Int = 0
    @Volatile private var lastSideLeftPx: Int = 0
    @Volatile private var lastSideRightPx: Int = 0
    @Volatile private var lastNonImeTopPx: Int = 0
    @Volatile private var lastNavBottomPx: Int = 0

    fun seedInitialSafeArea(topDp: Int, bottomDp: Int) {
        currentSafeAreaTopDp = topDp.coerceAtLeast(0)
        currentSafeAreaBottomDp = bottomDp.coerceAtLeast(0)
    }

    fun getSafeAreaTopDp(): Int = currentSafeAreaTopDp
    fun getSafeAreaBottomDp(): Int = currentSafeAreaBottomDp
    fun getImeBottomDp(): Int = currentImeBottomDp
    fun getLiveKeyboardHeightDp(): Int = currentLiveHeightDp
    fun isImeVisible(): Boolean = currentImeVisible
    fun isImeAnimating(): Boolean = isImeAnimating
    fun isEdgeToEdgeMode(): Boolean = isEdgeToEdge
    fun getClosedBottomInsetPx(): Int = lastClosedBottomInsetPx

    fun install() {
        if (isEdgeToEdge && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                activity.window.isStatusBarContrastEnforced = false
            }
            activity.window.isNavigationBarContrastEnforced = false
        } else {
            WindowCompat.setDecorFitsSystemWindows(activity.window, true)
        }

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            applyWindowInsets(view, windowInsets)
            WindowInsetsCompat.CONSUMED
        }

        // Keep WindowInsetsAnimationCompat for gesture reconciliation in onEnd without
        // resizing the Chromium WebView surface or streaming evaluateJavascript on every onProgress frame.
        ViewCompat.setWindowInsetsAnimationCallback(
            rootContainer,
            object : WindowInsetsAnimationCompat.Callback(DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
                override fun onPrepare(animation: WindowInsetsAnimationCompat) {
                    super.onPrepare(animation)
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0) {
                        isImeAnimating = true
                    }
                }

                override fun onProgress(
                    insets: WindowInsetsCompat,
                    runningAnimations: MutableList<WindowInsetsAnimationCompat>,
                ): WindowInsetsCompat {
                    return insets
                }

                override fun onEnd(animation: WindowInsetsAnimationCompat) {
                    super.onEnd(animation)
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0) {
                        isImeAnimating = false
                        val rootInsets = ViewCompat.getRootWindowInsets(rootContainer) ?: return
                        applyWindowInsets(rootContainer, rootInsets)
                    }
                }
            },
        )

        ViewCompat.requestApplyInsets(rootContainer)
    }

    private fun applyRootPaddingIfChanged(
        view: View,
        left: Int,
        top: Int,
        right: Int,
        bottom: Int,
    ) {
        if (
            view.paddingLeft != left ||
            view.paddingTop != top ||
            view.paddingRight != right ||
            view.paddingBottom != bottom
        ) {
            view.setPadding(left, top, right, bottom)
        }
    }

    private fun applyWindowInsets(view: View, windowInsets: WindowInsetsCompat) {
        val density = activity.resources.displayMetrics.density
        val systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())
        val displayCutout = windowInsets.getInsets(WindowInsetsCompat.Type.displayCutout())
        val navBars = windowInsets.getInsets(WindowInsetsCompat.Type.navigationBars())
        val imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime())

        val sideLeft = maxOf(systemBars.left, displayCutout.left)
        val sideRight = maxOf(systemBars.right, displayCutout.right)
        val topPx = maxOf(systemBars.top, displayCutout.top)
        val navBottomPx = maxOf(navBars.bottom, systemBars.bottom, displayCutout.bottom)

        lastSideLeftPx = sideLeft
        lastSideRightPx = sideRight
        lastNavBottomPx = navBottomPx

        val imeVisible = if (isEdgeToEdge) {
            windowInsets.isVisible(WindowInsetsCompat.Type.ime())
        } else {
            windowInsets.isVisible(WindowInsetsCompat.Type.ime()) || imeInsets.bottom > 0
        }
        val progress = if (imeVisible) 1f else 0f

        if (isEdgeToEdge) {
            lastNonImeTopPx = 0
            val bottomPadding = WebViewKeyboardMetricsHelper.computeRootPaddingBottomPx(true, imeInsets.bottom, imeVisible, 0, false)
            applyRootPaddingIfChanged(view, sideLeft, 0, sideRight, bottomPadding)
            val (topDp, bottomDp) = WebViewKeyboardMetricsHelper.resolveSafeAreaInsetsDp(topPx, navBottomPx, density, imeVisible)
            val safeChanged = topDp != currentSafeAreaTopDp || bottomDp != currentSafeAreaBottomDp
            currentSafeAreaTopDp = topDp
            currentSafeAreaBottomDp = bottomDp
            onFirstEdgeToEdgeInsets?.invoke()
            if (safeChanged) onSafeAreaUpdated(topDp, bottomDp)
        } else {
            lastNonImeTopPx = topPx
            if (!imeVisible) lastClosedBottomInsetPx = maxOf(systemBars.bottom, displayCutout.bottom)
            val bottomPadding = WebViewKeyboardMetricsHelper.computeRootPaddingBottomPx(false, imeInsets.bottom, imeVisible, lastClosedBottomInsetPx, false)
            applyRootPaddingIfChanged(view, sideLeft, topPx, sideRight, bottomPadding)
            currentSafeAreaTopDp = 0
            currentSafeAreaBottomDp = 0
        }

        val subtractedBottomPx = WebViewKeyboardMetricsHelper.resolveSubtractedBottomPx(isEdgeToEdge, navBottomPx, lastClosedBottomInsetPx)
        val imeBottomDp = WebViewKeyboardMetricsHelper.computeImeBottomDp(density, imeInsets.bottom, imeVisible)
        val liveHeightDp = if (imeVisible) {
            WebViewKeyboardMetricsHelper.computeAnimatedKeyboardHeightDp(imeInsets.bottom, subtractedBottomPx, density)
        } else 0

        val imeChanged = imeBottomDp != currentImeBottomDp || liveHeightDp != currentLiveHeightDp || imeVisible != currentImeVisible
        currentImeBottomDp = imeBottomDp
        currentLiveHeightDp = liveHeightDp
        currentImeVisible = imeVisible

        if (imeChanged) onImeUpdated(imeBottomDp, liveHeightDp, imeVisible, false, progress)
        onWindowInsetsUpdated(windowInsets, isEdgeToEdge, lastClosedBottomInsetPx, false, progress)
    }
}
