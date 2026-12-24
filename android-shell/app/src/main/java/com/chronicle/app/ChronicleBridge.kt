package com.chronicle.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.webkit.JavascriptInterface
import androidx.core.content.ContextCompat

/**
 * Exposed to Chronicle's web UI as window.ChronicleAndroid so Settings -> Appearance
 * and the ?overlay=1 quick-capture window can control Android's system-wide floating arrow.
 */
class ChronicleBridge(
    private val context: Context,
    private val sourceTag: String,
    private val onCollapseOverlay: (() -> Unit)? = null,
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun isNativeAndroid(): Boolean = true

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun hasOverlayPermission(): Boolean = Settings.canDrawOverlays(context)

    @JavascriptInterface
    fun requestOverlayPermission() {
        mainHandler.post {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
    }

    @JavascriptInterface
    fun isOverlayRunning(): Boolean = FloatingArrowService.isRunning

    @JavascriptInterface
    fun startOverlay() {
        mainHandler.post {
            if (!Settings.canDrawOverlays(context)) {
                requestOverlayPermission()
                return@post
            }
            val current = OverlayPrefs.load(context)
            OverlayPrefs.save(context, current.copy(enabled = true))
            val intent = Intent(context, FloatingArrowService::class.java).apply {
                action = FloatingArrowService.ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }
    }

    @JavascriptInterface
    fun stopOverlay() {
        mainHandler.post {
            val current = OverlayPrefs.load(context)
            OverlayPrefs.save(context, current.copy(enabled = false))
            val intent = Intent(context, FloatingArrowService::class.java).apply {
                action = FloatingArrowService.ACTION_STOP
            }
            context.startService(intent)
        }
    }

    @JavascriptInterface
    fun updateOverlayConfig(
        enabled: Boolean,
        side: String,
        yPercent: Int,
        opacity: Float,
        compact: Boolean,
    ) {
        mainHandler.post {
            val current = OverlayPrefs.load(context)
            val config = current.copy(
                enabled = enabled,
                side = if (side == "left") "left" else "right",
                yPercent = yPercent.coerceIn(10, 88),
                opacity = opacity.coerceIn(0.0f, 1.0f),
                compact = compact,
            )
            OverlayPrefs.save(context, config)
            if (FloatingArrowService.isRunning) {
                val intent = Intent(context, FloatingArrowService::class.java).apply {
                    action = FloatingArrowService.ACTION_APPLY_CONFIG
                }
                context.startService(intent)
            }
        }
    }

    @JavascriptInterface
    fun updateOverlayStyle(
        shape: String,
        size: String,
        color: String,
    ) {
        mainHandler.post {
            val current = OverlayPrefs.load(context)
            val config = current.copy(
                shape = OverlayPrefs.sanitizeShape(shape),
                size = OverlayPrefs.sanitizeSize(size),
                color = OverlayPrefs.sanitizeColor(color),
            )
            OverlayPrefs.save(context, config)
            if (FloatingArrowService.isRunning) {
                val intent = Intent(context, FloatingArrowService::class.java).apply {
                    action = FloatingArrowService.ACTION_APPLY_CONFIG
                }
                context.startService(intent)
            }
        }
    }

    @JavascriptInterface
    fun openMainApp(route: String?, entryId: String?) {
        mainHandler.post {
            val intent = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                if (!route.isNullOrBlank()) putExtra(OverlayPrefs.EXTRA_ROUTE, route)
                if (!entryId.isNullOrBlank()) putExtra(OverlayPrefs.EXTRA_ENTRY_ID, entryId)
            }
            context.startActivity(intent)
        }
    }

    @JavascriptInterface
    fun collapseOverlay() {
        mainHandler.post {
            onCollapseOverlay?.invoke()
        }
    }

    @JavascriptInterface
    fun notifyDatabaseUpdated() {
        val intent = Intent(OverlayPrefs.ACTION_DB_UPDATED).apply {
            setPackage(context.packageName)
            putExtra(OverlayPrefs.EXTRA_SOURCE, sourceTag)
        }
        context.sendBroadcast(intent)
    }
}
