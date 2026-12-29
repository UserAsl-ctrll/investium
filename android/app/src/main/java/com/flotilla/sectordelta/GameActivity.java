package com.flotilla.sectordelta;

import android.app.Activity;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import java.util.Collections;
import java.util.Map;

/** Full-screen portrait shell around the game, which is served from the APK's own assets. No network. */
public final class GameActivity extends Activity {
    private static final String HOST = "game.flotilla.invalid";
    private static final Map<String, String> TYPES = Map.of(
        "html", "text/html", "js", "text/javascript", "css", "text/css", "woff2", "font/woff2");

    private FrameLayout root;
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF10294A);
        // Keep the interface clear of the camera cutout.
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets cut = insets.getInsets(WindowInsets.Type.displayCutout());
                v.setPadding(cut.left, cut.top, cut.right, cut.bottom);
            }
            return insets;
        });
        setContentView(root);
        openGame();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
        }
    }

    private void openGame() {
        web = new WebView(this);
        web.setBackgroundColor(0xFF10294A);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true); // the game handles long presses
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // campaign progress
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serve(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost());
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // Out of memory in the renderer: start again rather than crash.
                root.removeView(view);
                view.destroy();
                openGame();
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private WebResourceResponse serve(Uri url) {
        String path = url.getPath() == null ? "" : url.getPath();
        String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
        if (HOST.equals(url.getHost()) && type != null) {
            try {
                WebResourceResponse r = new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, getAssets().open("www" + path));
                r.setResponseHeaders(Collections.singletonMap("Access-Control-Allow-Origin", "*"));
                return r;
            } catch (IOException missing) {
                // falls through to 404
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new java.io.ByteArrayInputStream(new byte[0]));
    }

    private void back() {
        web.evaluateJavascript("window.appBack ? window.appBack() : false", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { back(); }

    @Override
    protected void onPause() { web.onPause(); super.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() { root.removeAllViews(); web.destroy(); super.onDestroy(); }

    @Override
    @SuppressWarnings("deprecation")
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }
}
