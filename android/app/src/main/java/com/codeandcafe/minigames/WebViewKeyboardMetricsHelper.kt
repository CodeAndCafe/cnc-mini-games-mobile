package com.codeandcafe.minigames

import android.os.Build
import kotlin.math.ceil
import kotlin.math.roundToInt

internal object WebViewKeyboardMetricsHelper {

    fun resolveSafeAreaInsetsDp(
        topPx: Int,
        bottomPx: Int,
        density: Float,
        imeVisible: Boolean,
    ): Pair<Int, Int> {
        val safeDensity = if (density.isFinite() && density > 0f) density else 1f
        val topDp = ceil(topPx.coerceAtLeast(0) / safeDensity).toInt().coerceAtLeast(0)
        val bottomDp = if (imeVisible) 0 else ceil(bottomPx.coerceAtLeast(0) / safeDensity).toInt().coerceAtLeast(0)
        return topDp to bottomDp
    }

    fun shouldDeferInitialWebViewMount(
        sdkInt: Int,
        initialTopDp: Int,
        initialBottomDp: Int,
    ): Boolean = sdkInt >= Build.VERSION_CODES.R && initialTopDp <= 0 && initialBottomDp <= 0

    fun computeImeBottomDp(density: Float, imeBottomPx: Int, imeVisible: Boolean): Int {
        if (!imeVisible || imeBottomPx <= 0) return 0
        val safeDensity = density.takeIf { it > 0f } ?: 1f
        return ceil(imeBottomPx / safeDensity).toInt().coerceAtLeast(0)
    }

    fun resolveSubtractedBottomPx(isEdgeToEdge: Boolean, navBottomPx: Int, closedBottomInsetPx: Int): Int {
        return if (isEdgeToEdge) navBottomPx.coerceAtLeast(0) else closedBottomInsetPx.coerceAtLeast(0)
    }

    fun computeRootPaddingBottomPx(
        isEdgeToEdge: Boolean,
        imeBottomPx: Int,
        imeVisible: Boolean,
        closedBottomInsetPx: Int,
        isImeAnimating: Boolean,
    ): Int {
        val safeIme = if (isImeAnimating || imeVisible) imeBottomPx.coerceAtLeast(0) else 0
        return if (isEdgeToEdge) safeIme else maxOf(closedBottomInsetPx.coerceAtLeast(0), safeIme)
    }

    fun computeAnimatedKeyboardHeightDp(imeBottomPx: Int, subtractedBottomPx: Int, density: Float): Int {
        val safeDensity = if (density.isFinite() && density > 0f) density else 1f
        val keyboardPx = maxOf(0, imeBottomPx.coerceAtLeast(0) - subtractedBottomPx.coerceAtLeast(0))
        return (keyboardPx / safeDensity).roundToInt().coerceAtLeast(0)
    }

    fun computeKeyboardMetrics(
        imeBottomPx: Int,
        navBottomPx: Int,
        density: Float,
        imeTypeVisible: Boolean,
        persistedHeightDp: Int,
        isEdgeToEdge: Boolean = true,
        closedBottomInsetPx: Int = 0,
    ): MobileWebViewHost.Companion.KeyboardMetricsSnapshot {
        val safeDensity = if (density.isFinite() && density > 0f) density else 1f
        val subtractedBottomPx = resolveSubtractedBottomPx(isEdgeToEdge, navBottomPx, closedBottomInsetPx)
        val keyboardPx = maxOf(0, imeBottomPx - subtractedBottomPx)
        val liveHeightDp = (keyboardPx / safeDensity).roundToInt().coerceAtLeast(0)
        val visible = imeTypeVisible && liveHeightDp >= MobileWebViewHost.MIN_VISIBLE_KEYBOARD_HEIGHT_DP
        val normalizedPersisted =
            if (persistedHeightDp in MobileWebViewHost.MIN_CLAMPED_KEYBOARD_HEIGHT_DP..MobileWebViewHost.MAX_CLAMPED_KEYBOARD_HEIGHT_DP) {
                persistedHeightDp
            } else 0
        val shouldPersistDp = if (visible && liveHeightDp >= MobileWebViewHost.MIN_PERSIST_KEYBOARD_HEIGHT_DP) {
            liveHeightDp.coerceIn(
                MobileWebViewHost.MIN_CLAMPED_KEYBOARD_HEIGHT_DP,
                MobileWebViewHost.MAX_CLAMPED_KEYBOARD_HEIGHT_DP,
            )
        } else null
        val effectiveHeightDp = shouldPersistDp ?: normalizedPersisted
        return MobileWebViewHost.Companion.KeyboardMetricsSnapshot(
            liveHeightDp = liveHeightDp,
            effectiveHeightDp = effectiveHeightDp,
            visible = visible,
            measured = effectiveHeightDp > 0,
            shouldPersistDp = shouldPersistDp,
        )
    }

    fun buildKeyboardMetricsJs(
        effectiveHeightDp: Int,
        liveHeightDp: Int,
        visible: Boolean,
        measured: Boolean,
        animating: Boolean,
        progress: Float,
    ): String {
        val safeDp = effectiveHeightDp.coerceAtLeast(0)
        val safeLiveDp = liveHeightDp.coerceAtLeast(0)
        val jsVisible = if (visible) "true" else "false"
        val jsMeasured = if (measured) "true" else "false"
        val jsAnimating = if (animating) "true" else "false"
        val clampedProgress = if (progress.isFinite()) (progress.coerceIn(0f, 1f) * 1000f).roundToInt() / 1000f else if (visible) 1f else 0f
        val cssPropStatement = if (safeDp > 0) {
            "document.documentElement.style.setProperty('--cnc-keyboard-height','${safeDp}px');"
        } else {
            "document.documentElement.style.removeProperty('--cnc-keyboard-height');"
        }
        return "(function(){try{if(document&&document.documentElement&&document.documentElement.style){$cssPropStatement" +
            "document.documentElement.style.setProperty('--cnc-ime-live-height','${safeLiveDp}px');}" +
            "window.__CNC_KEYBOARD_HEIGHT_DP__=$safeDp;window.__CNC_IME_LIVE_HEIGHT_DP__=$safeLiveDp;" +
            "window.dispatchEvent(new CustomEvent('cnc-keyboard-metrics',{detail:{heightDp:$safeDp,liveHeightDp:$safeLiveDp,visible:$jsVisible,measured:$jsMeasured,animating:$jsAnimating,progress:$clampedProgress}}));}catch(_e){}})()"
    }
}
