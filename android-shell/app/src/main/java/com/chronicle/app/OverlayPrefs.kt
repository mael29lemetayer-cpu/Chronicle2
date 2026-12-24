package com.chronicle.app

import android.content.Context

data class OverlayConfig(
    val enabled: Boolean = true,
    val side: String = "right",
    val yPercent: Int = 50,
    val opacity: Float = 0.9f,
    val compact: Boolean = true,
)

object OverlayPrefs {
    private const val PREFS_NAME = "chronicle_overlay_prefs"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_SIDE = "side"
    private const val KEY_Y_PERCENT = "y_percent"
    private const val KEY_OPACITY = "opacity"
    private const val KEY_COMPACT = "compact"

    const val BASE_ORIGIN = "https://appassets.androidplatform.net"
    const val MAIN_URL = "$BASE_ORIGIN/index.html"
    const val OVERLAY_URL = "$BASE_ORIGIN/index.html?overlay=1"

    const val ACTION_DB_UPDATED = "com.chronicle.app.ACTION_DB_UPDATED"
    const val ACTION_OVERLAY_STATE = "com.chronicle.app.ACTION_OVERLAY_STATE"
    const val EXTRA_SOURCE = "source"
    const val EXTRA_ROUTE = "route"
    const val EXTRA_ENTRY_ID = "entryId"

    fun load(context: Context): OverlayConfig {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val side = prefs.getString(KEY_SIDE, "right").let { if (it == "left") "left" else "right" }
        val yPercent = prefs.getInt(KEY_Y_PERCENT, 50).coerceIn(10, 88)
        val opacity = prefs.getFloat(KEY_OPACITY, 0.9f).coerceIn(0.3f, 1.0f)
        return OverlayConfig(
            enabled = prefs.getBoolean(KEY_ENABLED, true),
            side = side,
            yPercent = yPercent,
            opacity = opacity,
            compact = prefs.getBoolean(KEY_COMPACT, true),
        )
    }

    fun save(context: Context, config: OverlayConfig) {
        val safeSide = if (config.side == "left") "left" else "right"
        val safeY = config.yPercent.coerceIn(10, 88)
        val safeOpacity = config.opacity.coerceIn(0.3f, 1.0f)
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ENABLED, config.enabled)
            .putString(KEY_SIDE, safeSide)
            .putInt(KEY_Y_PERCENT, safeY)
            .putFloat(KEY_OPACITY, safeOpacity)
            .putBoolean(KEY_COMPACT, config.compact)
            .apply()
    }
}
