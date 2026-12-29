package com.codeandcafe.minigames

import android.app.Application
import android.os.Looper
import android.webkit.CookieManager
import androidx.webkit.WebViewCompat
import java.util.concurrent.atomic.AtomicBoolean

class CodeAndCafeApplication : Application() {

    override fun onCreate() {
        super.onCreate()
        scheduleBackgroundWarmUp()
        scheduleIdleWebViewProviderWarmUp()
    }

    private fun scheduleBackgroundWarmUp() {
        if (!bgWarmUpStarted.compareAndSet(false, true)) {
            return
        }
        val appCtx = applicationContext
        Thread(
            {
                try {
                    SecurePrefsVault(appCtx).warmUp()
                } catch (_: Throwable) {
                    // Ignore keystore/storage warmup errors; lazy reads still handle recovery.
                }
                try {
                    WebViewCompat.getCurrentWebViewPackage(appCtx)
                } catch (_: Throwable) {
                    // Ignore when WebView package metadata is unavailable.
                }
            },
            "cnc-minigames-warmup",
        ).apply {
            isDaemon = true
            priority = Thread.NORM_PRIORITY
        }.start()
    }

    private fun scheduleIdleWebViewProviderWarmUp() {
        if (!webViewWarmUpScheduled.compareAndSet(false, true)) {
            return
        }
        try {
            Looper.myQueue().addIdleHandler {
                try {
                    CookieManager.getInstance()
                } catch (_: Throwable) {
                    // Ignore devices without a WebView provider.
                }
                false
            }
        } catch (_: Throwable) {
            // Ignore when Looper queue is unavailable.
        }
    }

    companion object {
        private val bgWarmUpStarted = AtomicBoolean(false)
        private val webViewWarmUpScheduled = AtomicBoolean(false)
    }
}
