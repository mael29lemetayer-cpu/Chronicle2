# Keep @JavascriptInterface methods exposed to Chronicle WebView
-keepattributes JavascriptInterface
-keepclassmembers class com.chronicle.app.ChronicleBridge {
    @android.webkit.JavascriptInterface <methods>;
}
