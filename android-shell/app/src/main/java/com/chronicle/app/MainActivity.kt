package com.chronicle.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileChooserCallback
        fileChooserCallback = null
        val uris = FilePickerActivity.extractUris(result.resultCode, result.data)
            ?: WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback?.onReceiveValue(uris)
    }

    private val syncReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                OverlayPrefs.ACTION_DB_UPDATED -> {
                    val src = intent.getStringExtra(OverlayPrefs.EXTRA_SOURCE)
                    if (src != SOURCE_MAIN) {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new Event('chronicle-sync-db'));",
                            null
                        )
                    }
                }
                OverlayPrefs.ACTION_OVERLAY_STATE -> {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('chronicle-android-overlay-state'));",
                        null
                    )
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        assetLoader = ChronicleAssetLoader.create(this)

        webView = WebView(this).apply {
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                setSupportMultipleWindows(false)
            }
            addJavascriptInterface(ChronicleBridge(this@MainActivity, SOURCE_MAIN), "ChronicleAndroid")
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    val acceptTypes = fileChooserParams?.acceptTypes
                    val allowMultiple =
                        fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                    return try {
                        val chooserIntent = FilePickerActivity.buildFilePickerIntent(
                            acceptTypes,
                            allowMultiple
                        )
                        fileChooserLauncher.launch(chooserIntent)
                        true
                    } catch (_: Exception) {
                        try {
                            val fallback = fileChooserParams?.createIntent()
                                ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                    addCategory(Intent.CATEGORY_OPENABLE)
                                    type = FilePickerActivity.resolvePrimaryMimeType(acceptTypes)
                                }
                            fileChooserLauncher.launch(fallback)
                            true
                        } catch (_: Exception) {
                            fileChooserCallback = null
                            false
                        }
                    }
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url
                    val url = uri.toString()
                    if (url.startsWith(OverlayPrefs.BASE_ORIGIN)) {
                        return false
                    }
                    if (uri.scheme == "https" || uri.scheme == "http") {
                        try {
                            val externalIntent = Intent(Intent.ACTION_VIEW, uri).apply {
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            }
                            this@MainActivity.startActivity(externalIntent)
                        } catch (_: Exception) {
                            // no browser available
                        }
                    }
                    return true
                }
            }
        }

        setContentView(webView)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        requestNotificationPermissionIfNeeded()
        loadInitialUrl(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val route = intent.getStringExtra(OverlayPrefs.EXTRA_ROUTE)
        val entryId = intent.getStringExtra(OverlayPrefs.EXTRA_ENTRY_ID)
        if (!route.isNullOrBlank() || !entryId.isNullOrBlank()) {
            loadInitialUrl(intent)
        }
    }

    override fun onResume() {
        super.onResume()
        val filter = IntentFilter().apply {
            addAction(OverlayPrefs.ACTION_DB_UPDATED)
            addAction(OverlayPrefs.ACTION_OVERLAY_STATE)
        }
        ContextCompat.registerReceiver(
            this,
            syncReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )

        // Notify WebView of latest overlay permission/service status after returning from Android settings
        webView.evaluateJavascript(
            "window.dispatchEvent(new Event('chronicle-android-overlay-state'));",
            null
        )

        // Auto-start overlay if user already granted permission and enabled the floating arrow
        val cfg = OverlayPrefs.load(this)
        if (cfg.enabled && Settings.canDrawOverlays(this) && !FloatingArrowService.isRunning) {
            val svc = Intent(this, FloatingArrowService::class.java).apply {
                action = FloatingArrowService.ACTION_START
            }
            ContextCompat.startForegroundService(this, svc)
        }
    }

    override fun onPause() {
        super.onPause()
        try {
            unregisterReceiver(syncReceiver)
        } catch (_: IllegalArgumentException) {
            // already unregistered
        }
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    private fun loadInitialUrl(launchIntent: Intent?) {
        val route = launchIntent?.getStringExtra(OverlayPrefs.EXTRA_ROUTE)
        val entryId = launchIntent?.getStringExtra(OverlayPrefs.EXTRA_ENTRY_ID)
        val uriBuilder = Uri.parse(OverlayPrefs.MAIN_URL).buildUpon()
        if (!route.isNullOrBlank()) uriBuilder.appendQueryParameter("route", route)
        if (!entryId.isNullOrBlank()) uriBuilder.appendQueryParameter("entryId", entryId)
        webView.loadUrl(uriBuilder.build().toString())
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    REQ_POST_NOTIFICATIONS
                )
            }
        }
    }

    companion object {
        private const val SOURCE_MAIN = "main"
        private const val REQ_POST_NOTIFICATIONS = 1001
    }
}
