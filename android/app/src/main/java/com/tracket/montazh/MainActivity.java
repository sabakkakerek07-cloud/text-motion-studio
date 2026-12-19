package com.tracket.montazh;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Locale;

/**
 * Обёртка «Монтажа»: редактор лежит внутри APK (assets/www) и открывается
 * с безопасного адреса https://appassets.androidplatform.net — так работают
 * WebCodecs, IndexedDB (проекты) и WebAssembly. Серверов, аккаунтов и рекламы нет.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int PICK = 41;

    private WebView web;
    private ValueCallback<Uri[]> fileCb;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        setContentView(web);
        hideBars();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);               // системный размер шрифта не ломает интерфейс
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(true);
        WebView.setWebContentsDebuggingEnabled(true);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", this::serveAsset)
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] mimes = mimesOf(p.getAcceptTypes());
                if (mimes.length == 1) i.setType(mimes[0]);
                else { i.setType("*/*"); if (mimes.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, mimes); }
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(i, PICK); }
                catch (Exception e) { fileCb = null; cb.onReceiveValue(null); return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Saver(), "AndroidSaver");

        if (b != null) web.restoreState(b);
        else web.loadUrl(START);
    }

    /** Файлы редактора из assets/www с правильными типами (wasm должен быть application/wasm). */
    private WebResourceResponse serveAsset(String path) {
        if (path.isEmpty() || path.endsWith("/")) path += "index.html";
        try {
            InputStream in = getAssets().open("www/" + path);
            String mime = mimeOf(path);
            boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json");
            WebResourceResponse r = new WebResourceResponse(mime, text ? "utf-8" : null, in);
            HashMap<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-cache");
            h.put("Access-Control-Allow-Origin", "*");
            r.setResponseHeaders(h);
            return r;
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
        }
    }

    private static String mimeOf(String p) {
        String l = p.toLowerCase(Locale.ROOT);
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js") || l.endsWith(".mjs")) return "text/javascript";
        if (l.endsWith(".json")) return "application/json";
        if (l.endsWith(".wasm")) return "application/wasm";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    private static String[] mimesOf(String[] accept) {
        ArrayList<String> out = new ArrayList<>();
        boolean any = false;
        if (accept != null) for (String a : accept) {
            if (a == null) continue;
            for (String t : a.split(",")) {
                t = t.trim().toLowerCase(Locale.ROOT);
                if (t.isEmpty()) continue;
                if (t.contains("/")) { if (!out.contains(t)) out.add(t); }
                else any = true; // расширения (.json, .ttf …) — показываем все файлы
            }
        }
        if (any || out.isEmpty()) return new String[]{"*/*"};
        return out.toArray(new String[0]);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != PICK || fileCb == null) return;
        Uri[] uris = null;
        if (res == RESULT_OK && data != null) {
            ClipData cd = data.getClipData();
            if (cd != null && cd.getItemCount() > 0) {
                uris = new Uri[cd.getItemCount()];
                for (int i = 0; i < cd.getItemCount(); i++) uris[i] = cd.getItemAt(i).getUri();
            } else if (data.getData() != null) uris = new Uri[]{data.getData()};
        }
        fileCb.onReceiveValue(uris);
        fileCb = null;
    }

    /** Сохранение готового ролика: JS передаёт файл кусками, мы пишем в «Фильмы/Montazh» (или «Загрузки/Montazh»). */
    private class Saver {
        private final HashMap<Integer, Object[]> open = new HashMap<>();
        private int next = 1;

        @JavascriptInterface
        public synchronized int begin(String name, String mime) {
            try {
                if (mime == null || mime.isEmpty()) mime = "application/octet-stream";
                boolean video = mime.startsWith("video/");
                String rel = (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS) + "/Montazh";
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri coll = video ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                        : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                ContentResolver cr = getContentResolver();
                Uri u = cr.insert(coll, v);
                if (u == null) return 0;
                OutputStream os = cr.openOutputStream(u);
                int id = next++;
                open.put(id, new Object[]{u, os, rel});
                return id;
            } catch (Exception e) {
                return 0;
            }
        }

        @JavascriptInterface
        public synchronized boolean chunk(int id, String b64) {
            Object[] o = open.get(id);
            if (o == null) return false;
            try { ((OutputStream) o[1]).write(Base64.decode(b64, Base64.DEFAULT)); return true; }
            catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public synchronized String end(int id, boolean ok) {
            Object[] o = open.remove(id);
            if (o == null) return "";
            Uri u = (Uri) o[0];
            ContentResolver cr = getContentResolver();
            try { ((OutputStream) o[1]).close(); } catch (Exception ignored) { }
            if (!ok) { try { cr.delete(u, null, null); } catch (Exception ignored) { } return ""; }
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(u, v, null, null);
            final String where = (String) o[2];
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "Сохранено: " + where, Toast.LENGTH_LONG).show());
            return where;
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.__androidBack&&window.__androidBack())?1:0", v -> {
            if (!"1".equals(v)) moveTaskToBack(true);
        });
    }

    @Override
    public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        if (f) hideBars();
    }

    private void hideBars() {
        getWindow().setDecorFitsSystemWindows(false);
        WindowInsetsController c = getWindow().getInsetsController();
        if (c != null) {
            c.hide(WindowInsets.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle o) {
        super.onSaveInstanceState(o);
        web.saveState(o);
    }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); hideBars(); }
}
