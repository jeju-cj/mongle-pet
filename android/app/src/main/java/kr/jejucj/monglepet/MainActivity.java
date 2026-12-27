package kr.jejucj.monglepet;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 몽글펫 앱. 인터넷이 있으면 웹 주소에서 최신 게임을 받아 오고, 없으면 앱에 넣어 둔 게임을 연다.
 * 저장은 폰 안에만 된다. 사진 저장·공유, 위젯, 떠다니는 펫, 알림, 위치(날씨용)를 웹 게임에 이어 준다.
 */
public class MainActivity extends Activity {
    private static final String APP_URL = "https://jeju-cj.github.io/mongle-pet/";
    private static final String LOCAL_HOST = "appassets.androidplatform.net";
    private static final String LOCAL_URL = "https://" + LOCAL_HOST + "/www/index.html";
    private WebView web;
    private boolean onLocal = false;
    private boolean wantOverlay = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFFFFF4EA);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setCacheMode(online() ? WebSettings.LOAD_NO_CACHE : WebSettings.LOAD_CACHE_ELSE_NETWORK); // always the newest game when online
        web.addJavascriptInterface(new Bridge(), "MonglePet");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith(APP_URL) || LOCAL_HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!LOCAL_HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || !path.startsWith("/www/")) return null;
                try {
                    InputStream in = getAssets().open(path.substring(1));
                    return new WebResourceResponse(mime(path), "utf-8", in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
                }
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && r.getUrl().toString().startsWith(APP_URL)) openLocal();
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse res) {
                if (r.isForMainFrame() && r.getUrl().toString().startsWith(APP_URL) && res.getStatusCode() >= 400) openLocal();
            }
        });
        if (state != null) web.restoreState(state); else web.loadUrl(online() ? APP_URL : LOCAL_URL);
        if (!online()) onLocal = true;
        Reminder.schedule(this, Store.prefs(this).getBoolean("notify", true));
    }

    private void openLocal() {
        if (onLocal) return;
        onLocal = true;
        web.post(() -> web.loadUrl(LOCAL_URL));
    }

    private boolean online() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            NetworkInfo ni = cm.getActiveNetworkInfo();
            return ni != null && ni.isConnected();
        } catch (Exception e) { return true; }
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.__appBack ? window.__appBack() : false", v -> {
            if (!"true".equals(v)) { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
        });
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); FloatingPet.setAppInFront(false); }

    @Override protected void onStop() { super.onStop(); FloatingPet.setAppInFront(false); FloatingPet.ensure(this); }

    @Override
    protected void onResume() {
        super.onResume();
        FloatingPet.setAppInFront(true);
        FloatingPet.ensure(this);
        web.onResume();
        if (onLocal && online()) { onLocal = false; web.loadUrl(APP_URL); return; }
        flushPending();
        if (wantOverlay && canOverlay()) { wantOverlay = false; startOverlay(true); }
    }

    /** 위젯에서 누른 밥·쓰담을 게임에 전한다. */
    private void flushPending() {
        JSONArray a = Store.takePending(this);
        for (int i = 0; i < a.length(); i++) {
            String k = a.optString(i);
            if ("feed".equals(k) || "pet".equals(k)) web.evaluateJavascript("window.monglePetAction && window.monglePetAction('" + k + "')", null);
        }
    }

    private boolean canOverlay() { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this); }

    private void startOverlay(boolean on) {
        Intent i = new Intent(this, FloatingPet.class);
        Store.prefs(this).edit().putBoolean("overlay_on", on).apply();
        if (!on) { FloatingPet.stoppedByUser = true; stopService(i); return; }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
        try { if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i); } catch (Exception e) { }
    }

    private Uri saveToGallery(String b64, String name) {
        try {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/몽글펫");
                Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return null;
                try (OutputStream out = getContentResolver().openOutputStream(uri)) { out.write(bytes); }
                return uri;
            }
            if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 3);
                return null;
            }
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "몽글펫");
            dir.mkdirs();
            File f = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytes); }
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DATA, f.getAbsolutePath());
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            return getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        } catch (Exception e) { return null; }
    }

    /** 웹 게임에서 부르는 기능 */
    class Bridge {
        @JavascriptInterface
        public boolean saveImage(String b64, String name) { return saveToGallery(b64, name) != null; }

        @JavascriptInterface
        public void shareImage(String b64) {
            Uri uri = saveToGallery(b64, "monglepet_" + System.currentTimeMillis() + ".jpg");
            if (uri == null) return;
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("image/jpeg");
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivity(Intent.createChooser(i, "인증샷 공유하기")); } catch (Exception e) { }
            });
        }

        @JavascriptInterface
        public void saveState(String json) {
            Store.saveState(MainActivity.this, json); PetWidget.refresh(MainActivity.this);
            // the walking strip only needs redrawing when sleeping/awake changes (e.g. the baby grew up)
            if (Store.asleep(MainActivity.this) != Store.prefs(MainActivity.this).getBoolean("walk_asleep", false)) WalkWidget.refresh(MainActivity.this);
        }

        @JavascriptInterface
        public void setSprites(String json) {
            Store.saveSprites(MainActivity.this, json);
            PetWidget.refresh(MainActivity.this);
            WalkWidget.refresh(MainActivity.this);
            if (FloatingPet.running) startOverlay(true);
        }

        @JavascriptInterface
        public String getLocation() {
            if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                if (!Store.prefs(MainActivity.this).getBoolean("asked_loc", false)) {
                    Store.prefs(MainActivity.this).edit().putBoolean("asked_loc", true).apply();
                    runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, 1));
                }
                return null;
            }
            try {
                LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
                Location best = null;
                for (String p : lm.getProviders(true)) {
                    Location l = lm.getLastKnownLocation(p);
                    if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                }
                return best == null ? null : best.getLatitude() + "," + best.getLongitude();
            } catch (Exception e) { return null; }
        }

        @JavascriptInterface
        public void setOverlay(boolean on) {
            runOnUiThread(() -> {
                if (on && !canOverlay()) {
                    wantOverlay = true;
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { }
                    return;
                }
                startOverlay(on);
            });
        }

        @JavascriptInterface
        public void setNotify(boolean on) {
            Store.prefs(MainActivity.this).edit().putBoolean("notify", on).apply();
            Reminder.schedule(MainActivity.this, on);
            if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2));
        }

        @JavascriptInterface
        public void ready() { runOnUiThread(MainActivity.this::flushPending); }

        @JavascriptInterface
        public boolean isApp() { return true; }

        @JavascriptInterface
        public boolean canOverlay() { return MainActivity.this.canOverlay(); }

        /** 'home': 바탕화면에 있을 때만, 'all': 모든 화면 위 */
        @JavascriptInterface
        public void setOverlayMode(String m) {
            Store.prefs(MainActivity.this).edit().putString("overlay_mode", "home".equals(m) ? "home" : "all").apply();
            if ("home".equals(m) && !Store.usageAccess(MainActivity.this)) {
                runOnUiThread(() -> { try { startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)); } catch (Exception e) { } });
            }
        }

        /** 바탕화면에 '몽글펫 산책' 위젯을 놓는 시스템 창을 띄운다 (폰이 지원하면). */
        @JavascriptInterface
        public boolean pinWalkWidget() {
            try {
                AppWidgetManager wm = AppWidgetManager.getInstance(MainActivity.this);
                if (Build.VERSION.SDK_INT >= 26 && wm.isRequestPinAppWidgetSupported()) {
                    return wm.requestPinAppWidget(new android.content.ComponentName(MainActivity.this, WalkWidget.class), null, null);
                }
            } catch (Exception e) { }
            return false;
        }

        @JavascriptInterface
        public boolean hasWalkWidget() {
            return AppWidgetManager.getInstance(MainActivity.this).getAppWidgetIds(new android.content.ComponentName(MainActivity.this, WalkWidget.class)).length > 0;
        }

        @JavascriptInterface
        public boolean hasUsageAccess() { return Store.usageAccess(MainActivity.this); }

        @JavascriptInterface
        public String overlayMode() { return Store.prefs(MainActivity.this).getString("overlay_mode", "all"); }

    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == 1 && res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED)
            web.evaluateJavascript("window.monglePetWeather && window.monglePetWeather()", null);
    }
}
