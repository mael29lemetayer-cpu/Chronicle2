package com.chronicle.app

import android.content.Context
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.IOException
import java.net.URLConnection

/**
 * Serves the bundled Vite build from assets/web/ over https://appassets.androidplatform.net/
 * so MainActivity and FloatingArrowService share the exact same HTTPS origin & IndexedDB
 * database 100% offline with zero servers or billing.
 */
object ChronicleAssetLoader {
    fun create(context: Context): WebViewAssetLoader {
        val appContext = context.applicationContext
        return WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/", WebAssetsPathHandler(appContext))
            .build()
    }

    private class WebAssetsPathHandler(private val context: Context) : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse? {
            val cleanPath = path.trimStart('/').ifEmpty { "index.html" }
            val assetPath = "web/$cleanPath"
            return try {
                val stream = context.assets.open(assetPath)
                WebResourceResponse(guessMimeType(cleanPath), "UTF-8", stream)
            } catch (_: IOException) {
                // SPA fallback for client-side routes (e.g. /index.html)
                if (!cleanPath.contains('.')) {
                    try {
                        val fallback = context.assets.open("web/index.html")
                        WebResourceResponse("text/html", "UTF-8", fallback)
                    } catch (_: IOException) {
                        null
                    }
                } else {
                    null
                }
            }
        }

        private fun guessMimeType(path: String): String {
            val lower = path.lowercase()
            return when {
                lower.endsWith(".html") -> "text/html"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
                lower.endsWith(".css") -> "text/css"
                lower.endsWith(".json") -> "application/json"
                lower.endsWith(".svg") -> "image/svg+xml"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
                lower.endsWith(".webp") -> "image/webp"
                lower.endsWith(".woff2") -> "font/woff2"
                lower.endsWith(".woff") -> "font/woff"
                lower.endsWith(".ttf") -> "font/ttf"
                lower.endsWith(".ico") -> "image/x-icon"
                else -> URLConnection.guessContentTypeFromName(lower) ?: "application/octet-stream"
            }
        }
    }
}
