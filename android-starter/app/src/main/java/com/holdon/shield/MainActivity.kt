package com.holdon.shield

import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.net.Uri
import android.net.VpnService
import android.os.Bundle
import android.provider.Settings
import android.webkit.*
import org.json.JSONArray
import org.json.JSONObject

/** Hosts the HoldOn web app (assets/www/index.html) and exposes the native powers to it as window.HoldOnNative. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var pending: String? = null
    private var loaded = false

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        web = WebView(this); setContentView(web)
        web.settings.javaScriptEnabled = true; web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false; web.settings.allowContentAccess = false
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(v: WebView, url: String) { loaded = true; deliver() }
            // Only our own local page may talk to the bridge. Everything else opens in the real browser.
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (r.url.toString().startsWith("file:///android_asset/")) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, r.url)) }; return true
            }
        }
        web.addJavascriptInterface(Native(), "HoldOnNative")
        web.loadUrl("file:///android_asset/www/index.html")
        handle(intent)
        Blocklist.load(this)
        Thread { FeedUpdater.update(this) }.start()
        if (android.os.Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 1)
    }

    override fun onNewIntent(i: Intent) { super.onNewIntent(i); handle(i) }

    /** A scam notification was tapped: open the Help Center for it. Only the score, family and top reason are passed, never the message text. */
    private fun handle(i: Intent?) {
        if (i?.getBooleanExtra("help", false) == true) {
            pending = JSONObject().put("score", i.getIntExtra("score", 0)).put("family", i.getStringExtra("family") ?: JSONObject.NULL)
                .put("why", i.getStringExtra("why") ?: "").toString()
            deliver()
        }
    }
    private fun deliver() {
        val p = pending ?: return
        if (!loaded) return
        pending = null
        web.evaluateJavascript("window.holdonIncoming&&window.holdonIncoming($p)", null)
    }

    override fun onActivityResult(rc: Int, res: Int, d: Intent?) {
        if (rc == 10 && res == RESULT_OK) startService(Intent(this, DnsShieldService::class.java))
    }

    inner class Native {
        @JavascriptInterface fun status(): String {
            val lis = Settings.Secure.getString(contentResolver, "enabled_notification_listeners").orEmpty()
            val rm = getSystemService(RoleManager::class.java)
            return JSONObject().put("notif", lis.contains(packageName)).put("dns", DnsShieldService.running)
                .put("call", rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)).put("listSize", Blocklist.size())
                .put("blockedDns", DnsShieldService.blocked.get()).put("hide", Prefs.of(this@MainActivity).getBoolean("hideScams", false)).toString()
        }
        @JavascriptInterface fun openNotificationAccess() = runOnUiThread { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
        @JavascriptInterface fun startDns() = runOnUiThread {
            val i = VpnService.prepare(this@MainActivity)
            if (i != null) startActivityForResult(i, 10) else startService(Intent(this@MainActivity, DnsShieldService::class.java))
        }
        @JavascriptInterface fun stopDns() = runOnUiThread { startService(Intent(this@MainActivity, DnsShieldService::class.java).setAction("STOP")) }
        @JavascriptInterface fun requestCallGuard() = runOnUiThread {
            val rm = getSystemService(RoleManager::class.java)
            startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING), 11)
        }
        @JavascriptInterface fun setContacts(bank: String, trusted: String) { Prefs.of(this@MainActivity).edit().putString("bankNumber", bank).putString("trustedNumber", trusted).apply() }
        @JavascriptInterface fun setHide(on: Boolean) { Prefs.of(this@MainActivity).edit().putBoolean("hideScams", on).apply() }
        @JavascriptInterface fun addBlock(kind: String, v: String) {
            val key = if (kind == "phone") "personalNumbers" else "personalDomains"
            val p = Prefs.of(this@MainActivity); val s = HashSet(p.getStringSet(key, emptySet()) ?: emptySet()); s.add(v.lowercase())
            p.edit().putStringSet(key, s).apply(); Blocklist.load(this@MainActivity)
        }
        @JavascriptInterface fun audit(): String {
            val a = JSONArray()
            AppAuditor.scan(this@MainActivity).forEach { a.put(JSONObject().put("pkg", it.pkg).put("label", it.label).put("score", it.score).put("why", JSONArray(it.why))) }
            return a.toString()
        }
        @JavascriptInterface fun appSettings(pkg: String) = runOnUiThread { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg"))) }
        @JavascriptInterface fun uninstall(pkg: String) = runOnUiThread { startActivity(Intent(Intent.ACTION_DELETE, Uri.parse("package:$pkg"))) }
    }
}
