package net.helpsec.myhome.twa;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * בית נוצץ – אפליקציה עצמאית מבוססת WebView.
 * כל הדפים נפתחים בתוך האפליקציה; לא נפתח אף פעם דפדפן חיצוני.
 * נתמכים: התחברות (עוגיות נשמרות), העלאת תמונות, חלונות הדפסה (window.open + print),
 * הורדת קבצי CSV/JSON (blob) ושמירתם בתיקיית ההורדות.
 */
public class MainActivity extends Activity {

    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final String BRIDGE = "BeitNotzetz";

    private FrameLayout root;
    private WebView webView;
    private ProgressBar progress;
    private View popupContainer;
    private WebView popupView;
    private ValueCallback<Uri[]> fileCallback;
    private String host;

    /** סקריפט שמוזרק לכל דף: הדפסה, חלונות קופצים והורדת blob דרך הגשר הנייטיבי. */
    private static final String SHIM =
            "(function(){if(window.__bnApp)return;window.__bnApp=1;" +
            "window.print=function(){" + BRIDGE + ".printTop(document.title||'')};" +
            "var O=window.open;window.open=function(){var w=O.apply(window,arguments);" +
            "try{if(w){w.print=function(){" + BRIDGE + ".printTop('')}}}catch(e){}return w};" +
            "var C=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){" +
            "var h=this.href||'';if(this.hasAttribute('download')&&(h.indexOf('blob:')===0||h.indexOf('data:')===0)){" +
            "var n=this.getAttribute('download')||'file';fetch(h).then(function(r){return r.blob()}).then(function(b){" +
            "var fr=new FileReader();fr.onload=function(){" + BRIDGE + ".saveFile(n,b.type||'application/octet-stream',String(fr.result).split(',')[1])};" +
            "fr.readAsDataURL(b)});return}return C.apply(this,arguments)};" +
            "document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[download]'):null;" +
            "if(a&&!e.defaultPrevented){var h=a.href||'';if(h.indexOf('blob:')===0||h.indexOf('data:')===0){e.preventDefault();a.click()}}},true);" +
            "})();";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        host = getString(R.string.hostName);

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.backgroundColor));
        webView = createWebView();
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setIndeterminate(false);
        progress.setMax(100);
        root.addView(progress, new FrameLayout.LayoutParams(-1, dp(4), Gravity.TOP));
        setContentView(root);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, false);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(startUrl(getIntent()));
        }
    }

    private String startUrl(Intent intent) {
        Uri data = intent != null ? intent.getData() : null;
        if (data != null && "https".equals(data.getScheme()) && host.equalsIgnoreCase(data.getHost())) {
            return data.toString();
        }
        return getString(R.string.launchUrl);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getData() != null) {
            closePopup();
            webView.loadUrl(startUrl(intent));
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private WebView createWebView() {
        WebView wv = new WebView(this);
        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " BeitNotzetzApp/1.0");
        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        wv.addJavascriptInterface(new Bridge(), BRIDGE);
        wv.setWebViewClient(new AppWebViewClient());
        wv.setWebChromeClient(new AppChromeClient());
        wv.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) ->
                downloadUrl(url, userAgent, contentDisposition, mimeType));
        return wv;
    }

    // ---------- ניווט: הכול נשאר בתוך האפליקציה ----------

    private boolean handleUrl(WebView view, Uri uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if (scheme.equals("http") || scheme.equals("https") || scheme.equals("about")
                || scheme.equals("blob") || scheme.equals("data") || scheme.equals("javascript")) {
            return false; // נטען בתוך ה-WebView – בלי דפדפן חיצוני
        }
        // tel:, mailto:, whatsapp: וכד' – פותחים את האפליקציה המתאימה (לא דפדפן)
        try {
            Intent i = scheme.equals("intent")
                    ? Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                    : new Intent(Intent.ACTION_VIEW, uri);
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            i.setComponent(null);
            i.setSelector(null);
            startActivity(i);
        } catch (Exception e) {
            toast("אין באפליקציה תמיכה בקישור הזה");
        }
        return true;
    }

    private class AppWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return handleUrl(view, request.getUrl());
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(SHIM, null);
            CookieManager.getInstance().flush();
            if (view == webView) progress.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && view == webView) {
                String html = "<!doctype html><html lang='he' dir='rtl'><meta name='viewport' content='width=device-width,initial-scale=1'>"
                        + "<body style='font-family:Arial,sans-serif;background:#f2f5ff;color:#302b59;display:grid;place-items:center;min-height:90vh;text-align:center'>"
                        + "<div><div style='font-size:60px'>🏠📡</div><h2>אין חיבור לבית נוצץ</h2>"
                        + "<p>בדקו את החיבור לאינטרנט ונסו שוב.</p>"
                        + "<button style='border:0;border-radius:14px;background:#765ce4;color:#fff;font-size:18px;padding:14px 28px' "
                        + "onclick=\"location.href='" + getString(R.string.launchUrl) + "'\">🔄 נסו שוב</button></div></body></html>";
                view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            }
        }
    }

    // ---------- חלונות קופצים, העלאת קבצים, התקדמות ----------

    private class AppChromeClient extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            if (view != webView) return;
            progress.setVisibility(newProgress < 100 ? View.VISIBLE : View.GONE);
            progress.setProgress(newProgress);
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            closePopup();
            popupView = createWebView();
            popupContainer = buildPopupContainer(popupView);
            root.addView(popupContainer, new FrameLayout.LayoutParams(-1, -1));
            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(popupView);
            resultMsg.sendToTarget();
            return true;
        }

        @Override
        public void onCloseWindow(WebView window) {
            if (window == popupView) closePopup();
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                Intent pick = params.createIntent();
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                startActivityForResult(Intent.createChooser(pick, "בחירת תמונה"), FILE_CHOOSER_REQUEST);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                toast("לא נמצאה אפליקציה לבחירת קבצים");
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
                fileCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private View buildPopupContainer(WebView wv) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(Color.WHITE);
        box.setClickable(true);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(getColor(R.color.colorPrimary));
        bar.setPadding(dp(8), dp(4), dp(8), dp(4));

        Button close = toolbarButton("✕ סגירה");
        close.setOnClickListener(v -> closePopup());
        Button print = toolbarButton("🖨️ הדפסה");
        print.setOnClickListener(v -> printWebView(wv, "בית נוצץ"));
        View spacer = new View(this);
        bar.addView(close);
        bar.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));
        bar.addView(print);

        box.addView(bar, new LinearLayout.LayoutParams(-1, ViewGroup.LayoutParams.WRAP_CONTENT));
        box.addView(wv, new LinearLayout.LayoutParams(-1, 0, 1f));
        return box;
    }

    private Button toolbarButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setBackgroundColor(Color.TRANSPARENT);
        b.setTextSize(16);
        return b;
    }

    private void closePopup() {
        if (popupContainer != null) {
            root.removeView(popupContainer);
            popupContainer = null;
        }
        if (popupView != null) {
            popupView.destroy();
            popupView = null;
        }
    }

    // ---------- הדפסה ----------

    private void printWebView(WebView wv, String title) {
        String job = (title == null || title.trim().isEmpty()) ? "בית נוצץ" : title.trim();
        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
        if (pm == null) return;
        pm.print(job, wv.createPrintDocumentAdapter(job),
                new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
    }

    // ---------- הורדות ----------

    private void downloadUrl(String url, String userAgent, String contentDisposition, String mimeType) {
        if (url == null) return;
        if (url.startsWith("blob:") || url.startsWith("data:")) {
            return; // מטופל ע"י הסקריפט המוזרק (saveFile)
        }
        try {
            String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setMimeType(mimeType);
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null) req.addRequestHeader("Cookie", cookies);
            req.addRequestHeader("User-Agent", userAgent);
            req.setTitle(name);
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(req);
            toast("ההורדה התחילה: " + name);
        } catch (Exception e) {
            toast("ההורדה נכשלה");
        }
    }

    private void saveBytes(String name, String mime, byte[] bytes) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new IllegalStateException("insert failed");
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(bytes);
                }
            } else {
                File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                try (OutputStream out = new FileOutputStream(new File(dir, safe))) {
                    out.write(bytes);
                }
            }
            toast("✅ הקובץ נשמר בהורדות: " + safe);
        } catch (Exception e) {
            toast("שמירת הקובץ נכשלה");
        }
    }

    // ---------- גשר JavaScript ----------

    private class Bridge {
        @JavascriptInterface
        public void printTop(String title) {
            runOnUiThread(() -> printWebView(popupView != null ? popupView : webView, title));
        }

        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (Exception e) {
                runOnUiThread(() -> toast("שמירת הקובץ נכשלה"));
                return;
            }
            runOnUiThread(() -> saveBytes(name, mime, bytes));
        }
    }

    // ---------- מחזור חיים וכפתור חזור ----------

    @Override
    public void onBackPressed() {
        if (popupView != null) {
            if (popupView.canGoBack()) popupView.goBack();
            else closePopup();
        } else if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
        webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        closePopup();
        if (webView != null) webView.destroy();
        super.onDestroy();
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
