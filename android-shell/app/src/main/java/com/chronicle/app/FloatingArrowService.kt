package com.chronicle.app

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Foreground Service drawing Chronicle's draggable edge arrow and expandable
 * Quick-Capture WebView window (?overlay=1) above any other Android app (e.g. e-readers).
 */
class FloatingArrowService : Service() {

    private lateinit var windowManager: WindowManager
    private lateinit var assetLoader: WebViewAssetLoader

    private var arrowView: FrameLayout? = null
    private var arrowParams: WindowManager.LayoutParams? = null
    private var arrowIconView: ImageView? = null

    private var drawerContainer: LinearLayout? = null
    private var drawerParams: WindowManager.LayoutParams? = null
    private var overlayWebView: WebView? = null
    private var isExpanded = false

    private val dbSyncReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == OverlayPrefs.ACTION_DB_UPDATED) {
                val src = intent.getStringExtra(OverlayPrefs.EXTRA_SOURCE)
                if (src != SOURCE_OVERLAY) {
                    overlayWebView?.evaluateJavascript(
                        "window.dispatchEvent(new Event('chronicle-sync-db'));",
                        null
                    )
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        assetLoader = ChronicleAssetLoader.create(this)
        isRunning = true

        ContextCompat.registerReceiver(
            this,
            dbSyncReceiver,
            IntentFilter(OverlayPrefs.ACTION_DB_UPDATED),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        broadcastState()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_APPLY_CONFIG -> {
                applySavedConfigToViews()
                return START_STICKY
            }
            else -> {
                if (!Settings.canDrawOverlays(this)) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                startInForeground()
                if (arrowView == null) {
                    attachEdgeArrow()
                } else {
                    applySavedConfigToViews()
                }
                return START_STICKY
            }
        }
    }

    override fun onDestroy() {
        isRunning = false
        try {
            unregisterReceiver(dbSyncReceiver)
        } catch (_: IllegalArgumentException) {
            // ignore
        }
        detachDrawer()
        detachEdgeArrow()
        broadcastState()
        super.onDestroy()
    }

    private fun startInForeground() {
        val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.overlay_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.overlay_channel_desc)
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)

        val openAppIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, FloatingArrowService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_overlay_arrow)
            .setContentTitle(getString(R.string.overlay_notif_title))
            .setContentText(getString(R.string.overlay_notif_text))
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openAppIntent)
            .addAction(0, getString(R.string.overlay_action_open), openAppIntent)
            .addAction(0, getString(R.string.overlay_action_stop), stopIntent)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun attachEdgeArrow() {
        val config = OverlayPrefs.load(this)
        val dm = screenMetrics()
        val spec = computeArrowSpec(config)

        val params = WindowManager.LayoutParams(
            spec.widthPx,
            spec.heightPx,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = if (config.side == "left") spec.edgeInsetPx else dm.widthPixels - spec.widthPx - spec.edgeInsetPx
            y = ((dm.heightPixels * config.yPercent) / 100f - spec.heightPx / 2f)
                .roundToInt()
                .coerceIn(dp(48), dm.heightPixels - spec.heightPx - dp(48))
        }

        val icon = ImageView(this).apply {
            setImageResource(R.drawable.ic_overlay_arrow)
            rotation = if (config.side == "left") 180f else 0f
            scaleType = ImageView.ScaleType.CENTER_INSIDE
            setColorFilter(spec.iconColor)
        }

        val container = FrameLayout(this).apply {
            alpha = config.opacity
            background = makeArrowDrawable(config, spec)
            elevation = if (config.shape == "chevron") 0f else dp(6).toFloat()
            addView(
                icon,
                FrameLayout.LayoutParams(spec.iconPx, spec.iconPx, Gravity.CENTER)
            )
        }

        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0
        var dragging = false
        val touchSlop = dp(8)

        container.setOnTouchListener { _, event ->
            val currentParams = arrowParams ?: return@setOnTouchListener false
            val w = currentParams.width
            val h = currentParams.height
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = currentParams.x
                    startY = currentParams.y
                    dragging = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).roundToInt()
                    val dy = (event.rawY - downRawY).roundToInt()
                    if (!dragging && (abs(dx) > touchSlop || abs(dy) > touchSlop)) {
                        dragging = true
                    }
                    if (dragging) {
                        val metrics = screenMetrics()
                        currentParams.x = (startX + dx).coerceIn(0, metrics.widthPixels - w)
                        currentParams.y = (startY + dy).coerceIn(dp(36), metrics.heightPixels - h - dp(36))
                        windowManager.updateViewLayout(container, currentParams)
                    }
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (dragging) {
                        val saved = OverlayPrefs.load(this)
                        val liveSpec = computeArrowSpec(saved)
                        val metrics = screenMetrics()
                        val snapSide = if (currentParams.x + w / 2 < metrics.widthPixels / 2) "left" else "right"
                        currentParams.x = if (snapSide == "left") liveSpec.edgeInsetPx else metrics.widthPixels - w - liveSpec.edgeInsetPx
                        val yPercent = (((currentParams.y + h / 2f) / metrics.heightPixels) * 100f)
                            .roundToInt()
                            .coerceIn(10, 88)
                        val updated = saved.copy(side = snapSide, yPercent = yPercent)
                        OverlayPrefs.save(this, updated)
                        container.background = makeArrowDrawable(updated, liveSpec)
                        icon.rotation = if (snapSide == "left") 180f else 0f
                        windowManager.updateViewLayout(container, currentParams)
                    } else {
                        expandDrawer()
                    }
                    true
                }
                else -> false
            }
        }

        arrowIconView = icon
        arrowView = container
        arrowParams = params
        windowManager.addView(container, params)
    }

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    private fun expandDrawer() {
        if (isExpanded) return
        isExpanded = true
        arrowView?.visibility = View.GONE

        val config = OverlayPrefs.load(this)
        val dm = screenMetrics()
        val widthFraction = if (config.compact) 0.90f else 0.96f
        val heightFraction = if (config.compact) 0.64f else 0.78f
        val drawerWidth = (dm.widthPixels * widthFraction).roundToInt().coerceAtLeast(dp(300))
        val drawerHeight = (dm.heightPixels * heightFraction).roundToInt().coerceAtLeast(dp(360))

        val params = WindowManager.LayoutParams(
            drawerWidth,
            drawerHeight,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = ((dm.widthPixels - drawerWidth) / 2f).roundToInt()
            y = ((dm.heightPixels - drawerHeight) / 3f).roundToInt().coerceAtLeast(dp(32))
            softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            elevation = dp(12).toFloat()
            clipToOutline = true
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#FFFFFF"))
                cornerRadius = dp(16).toFloat()
                setStroke(dp(1), Color.parseColor("#CBD5E1"))
            }
        }

        // Native drag bar at top of floating window so user can move it freely over their e-reader
        val dragBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#1E1B4B"))
            setPadding(dp(12), dp(6), dp(12), dp(6))
        }
        val dragHint = TextView(this).apply {
            text = "⋮⋮  Chronicle Quick Capture"
            setTextColor(Color.WHITE)
            textSize = 12f
        }
        val collapseBtn = TextView(this).apply {
            text = "✕"
            setTextColor(Color.WHITE)
            textSize = 14f
            gravity = Gravity.CENTER
            setPadding(dp(10), dp(2), dp(6), dp(2))
            contentDescription = "Collapse to floating arrow"
            setOnClickListener { collapseDrawer() }
        }
        dragBar.addView(
            dragHint,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        dragBar.addView(
            collapseBtn,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        dragBar.setOnTouchListener { _, event ->
            val p = drawerParams ?: return@setOnTouchListener false
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX
                    downY = event.rawY
                    startX = p.x
                    startY = p.y
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val metrics = screenMetrics()
                    p.x = (startX + (event.rawX - downX).roundToInt())
                        .coerceIn(0, (metrics.widthPixels - p.width).coerceAtLeast(0))
                    p.y = (startY + (event.rawY - downY).roundToInt())
                        .coerceIn(dp(24), (metrics.heightPixels - dp(120)).coerceAtLeast(dp(24)))
                    windowManager.updateViewLayout(root, p)
                    true
                }
                else -> false
            }
        }

        val webView = overlayWebView ?: WebView(this).apply {
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                allowFileAccess = false
                allowContentAccess = true
            }
            addJavascriptInterface(
                ChronicleBridge(
                    context = this@FloatingArrowService,
                    sourceTag = SOURCE_OVERLAY,
                    onCollapseOverlay = { collapseDrawer() }
                ),
                "ChronicleAndroid"
            )
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    pendingFileCallback?.onReceiveValue(null)
                    pendingFileCallback = filePathCallback
                    // Temporarily hide overlay drawer so Android's system photo picker is completely unobstructed
                    drawerContainer?.visibility = View.INVISIBLE
                    onFilePickerDone = {
                        drawerContainer?.post {
                            drawerContainer?.visibility = View.VISIBLE
                        }
                    }
                    return try {
                        val pickerIntent = Intent(this@FloatingArrowService, FilePickerActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            putExtra(FilePickerActivity.EXTRA_ACCEPT_TYPES, fileChooserParams?.acceptTypes)
                            putExtra(
                                FilePickerActivity.EXTRA_ALLOW_MULTIPLE,
                                fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                            )
                        }
                        startActivity(pickerIntent)
                        true
                    } catch (_: Exception) {
                        deliverFilePickerResult(null)
                        false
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
            }
            loadUrl(OverlayPrefs.OVERLAY_URL)
        }
        overlayWebView = webView

        // Ensure fresh IndexedDB state when re-opening overlay
        webView.evaluateJavascript("window.dispatchEvent(new Event('chronicle-sync-db'));", null)

        root.addView(
            dragBar,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        root.addView(
            webView,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        drawerContainer = root
        drawerParams = params
        windowManager.addView(root, params)
    }

    private fun collapseDrawer() {
        if (!isExpanded) return
        isExpanded = false
        drawerContainer?.let { container ->
            // Detach WebView cleanly without destroying so next open is instant
            overlayWebView?.let { wv -> container.removeView(wv) }
            try {
                windowManager.removeView(container)
            } catch (_: IllegalArgumentException) {
                // ignore
            }
        }
        drawerContainer = null
        drawerParams = null
        arrowView?.visibility = View.VISIBLE
    }

    private fun applySavedConfigToViews() {
        val config = OverlayPrefs.load(this)
        if (!config.enabled) {
            stopSelf()
            return
        }
        val arrow = arrowView ?: return
        val params = arrowParams ?: return
        val dm = screenMetrics()
        val spec = computeArrowSpec(config)

        params.width = spec.widthPx
        params.height = spec.heightPx
        arrow.alpha = config.opacity.coerceIn(0.0f, 1.0f)
        arrow.background = makeArrowDrawable(config, spec)
        arrow.elevation = if (config.shape == "chevron") 0f else dp(6).toFloat()

        arrowIconView?.apply {
            rotation = if (config.side == "left") 180f else 0f
            setColorFilter(spec.iconColor)
            layoutParams = FrameLayout.LayoutParams(spec.iconPx, spec.iconPx, Gravity.CENTER)
        }

        params.x = if (config.side == "left") spec.edgeInsetPx else dm.widthPixels - spec.widthPx - spec.edgeInsetPx
        params.y = ((dm.heightPixels * config.yPercent) / 100f - spec.heightPx / 2f)
            .roundToInt()
            .coerceIn(dp(48), dm.heightPixels - spec.heightPx - dp(48))

        try {
            windowManager.updateViewLayout(arrow, params)
        } catch (_: IllegalArgumentException) {
            // ignore if detached
        }
    }

    private fun detachEdgeArrow() {
        arrowView?.let {
            try {
                windowManager.removeView(it)
            } catch (_: IllegalArgumentException) {
                // ignore
            }
        }
        arrowView = null
        arrowParams = null
        arrowIconView = null
    }

    private fun detachDrawer() {
        drawerContainer?.let { container ->
            overlayWebView?.let { wv -> container.removeView(wv) }
            try {
                windowManager.removeView(container)
            } catch (_: IllegalArgumentException) {
                // ignore
            }
        }
        drawerContainer = null
        drawerParams = null
        overlayWebView?.destroy()
        overlayWebView = null
        isExpanded = false
    }

    private data class ArrowVisualSpec(
        val widthPx: Int,
        val heightPx: Int,
        val iconPx: Int,
        val edgeInsetPx: Int,
        val fillColor: Int,
        val strokeColor: Int,
        val iconColor: Int,
    )

    private fun computeArrowSpec(config: OverlayConfig): ArrowVisualSpec {
        val scale = when (config.size) {
            "xs" -> 0.78f
            "sm" -> 0.90f
            "lg" -> 1.24f
            else -> 1.0f
        }
        val (baseW, baseH, baseIcon, insetDp) = when (config.shape) {
            "circle" -> intArrayOf(42, 42, 20, 6)
            "pill" -> intArrayOf(32, 52, 19, 6)
            "bookmark" -> intArrayOf(34, 52, 20, 0)
            "chevron" -> intArrayOf(32, 48, 24, 2)
            else -> intArrayOf(30, 52, 20, 0)
        }
        val parsedFill = if (config.color.isNotBlank()) {
            try {
                Color.parseColor(config.color)
            } catch (_: IllegalArgumentException) {
                Color.parseColor("#3730A3")
            }
        } else {
            Color.parseColor("#3730A3")
        }
        val r = Color.red(parsedFill)
        val g = Color.green(parsedFill)
        val b = Color.blue(parsedFill)
        val luminance = (0.299f * r + 0.587f * g + 0.114f * b)
        val contrastIcon = if (luminance > 170f) Color.parseColor("#0F172A") else Color.WHITE
        val iconColor = if (config.shape == "chevron") parsedFill else contrastIcon
        val strokeColor = Color.argb(
            180,
            (r + (255 - r) * 0.35f).roundToInt().coerceIn(0, 255),
            (g + (255 - g) * 0.35f).roundToInt().coerceIn(0, 255),
            (b + (255 - b) * 0.35f).roundToInt().coerceIn(0, 255),
        )
        return ArrowVisualSpec(
            widthPx = dp((baseW * scale).roundToInt()),
            heightPx = dp((baseH * scale).roundToInt()),
            iconPx = dp((baseIcon * scale).roundToInt()),
            edgeInsetPx = dp(insetDp),
            fillColor = parsedFill,
            strokeColor = strokeColor,
            iconColor = iconColor,
        )
    }

    private fun makeArrowDrawable(config: OverlayConfig, spec: ArrowVisualSpec): GradientDrawable {
        if (config.shape == "chevron") {
            return GradientDrawable().apply {
                setColor(Color.TRANSPARENT)
            }
        }
        return GradientDrawable().apply {
            setColor(spec.fillColor)
            setStroke(dp(1), spec.strokeColor)
            when (config.shape) {
                "circle" -> {
                    shape = GradientDrawable.OVAL
                }
                "pill" -> {
                    cornerRadius = dp(999).toFloat()
                }
                "bookmark" -> {
                    val r = dp(4).toFloat()
                    cornerRadii = if (config.side == "left") {
                        floatArrayOf(0f, 0f, r, r, r, r, 0f, 0f)
                    } else {
                        floatArrayOf(r, r, 0f, 0f, 0f, 0f, r, r)
                    }
                }
                else -> {
                    val r = dp(14).toFloat()
                    cornerRadii = if (config.side == "left") {
                        floatArrayOf(0f, 0f, r, r, r, r, 0f, 0f)
                    } else {
                        floatArrayOf(r, r, 0f, 0f, 0f, 0f, r, r)
                    }
                }
            }
        }
    }

    private fun screenMetrics(): DisplayMetrics = resources.displayMetrics

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

    private fun broadcastState() {
        val intent = Intent(OverlayPrefs.ACTION_OVERLAY_STATE).apply {
            setPackage(packageName)
        }
        sendBroadcast(intent)
    }

    companion object {
        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        private var pendingFileCallback: ValueCallback<Array<Uri>>? = null

        @Volatile
        private var onFilePickerDone: (() -> Unit)? = null

        fun deliverFilePickerResult(uris: Array<Uri>?) {
            val cb = pendingFileCallback
            pendingFileCallback = null
            cb?.onReceiveValue(uris)
            val restore = onFilePickerDone
            onFilePickerDone = null
            restore?.invoke()
        }

        const val ACTION_START = "com.chronicle.app.action.START_OVERLAY"
        const val ACTION_STOP = "com.chronicle.app.action.STOP_OVERLAY"
        const val ACTION_APPLY_CONFIG = "com.chronicle.app.action.APPLY_CONFIG"

        private const val CHANNEL_ID = "chronicle_floating_arrow"
        private const val NOTIFICATION_ID = 4201
        private const val SOURCE_OVERLAY = "overlay"
    }
}
